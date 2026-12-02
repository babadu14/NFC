<?php
declare(strict_types=1);

namespace Nfc\Accounts;

use PDO;
use Throwable;

require_once __DIR__ . '/mail.php';

function initializeRecovery(PDO $db): void
{
    $db->exec('CREATE TABLE IF NOT EXISTS password_resets (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS password_reset_owner ON password_resets(user_id)');
    $db->exec('CREATE TABLE IF NOT EXISTS password_recovery_codes (email TEXT PRIMARY KEY, user_id INTEGER, code_hash TEXT NOT NULL, salt TEXT NOT NULL, issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)');
}

function recoveryUrl(string $token): string
{
    // Never construct a password reset link from the request Host header.
    $base = getenv('NFC_SITE_URL') ?: 'https://nfctbilisi.ge';
    $parts = parse_url($base);
    if (!$parts || ($parts['scheme'] ?? '') !== 'https' || empty($parts['host']) || (isset($parts['user']) || isset($parts['pass'])) || isset($parts['query']) || isset($parts['fragment'])) {
        throw new AccountError('Password recovery is temporarily unavailable. Please contact our team.', 503);
    }
    return rtrim($base, '/') . '/account/recovery.html#token=' . $token;
}

function createRecoveryToken(PDO $db, int $userId): string
{
    $token = bin2hex(random_bytes(32));
    $db->exec('BEGIN IMMEDIATE');
    try {
        $delete = $db->prepare('DELETE FROM password_resets WHERE user_id = ? OR expires_at <= ?');
        $delete->execute([$userId, time()]);
        $insert = $db->prepare('INSERT INTO password_resets(token_hash,user_id,expires_at) VALUES(?,?,?)');
        $insert->execute([hash('sha256', $token), $userId, time() + 1800]);
        $db->exec('COMMIT');
    } catch (Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
    return $token;
}

function requestPasswordRecovery(PDO $db, array $body): void
{
    rateLimit($db, 'password-recovery-ip', 10, 3600);
    $address = email($body);
    // Silently suppress per-address floods, regardless of whether an account exists.
    try { rateLimit($db, 'password-recovery-address', 3, 3600, $address, true); }
    catch (AccountError $error) { if ($error->status === 429) return; throw $error; }
    $config = \Nfc\Mail\configuration();
    if (!\Nfc\Mail\configured($config)) throw new AccountError('Password recovery is temporarily unavailable. Please contact our team.', 503);
    $query = $db->prepare('SELECT id,password_hash FROM users WHERE email = ?');
    $query->execute([$address]); $user = $query->fetch();
    // The API always gives the same response for password, Google-only and unknown accounts.
    // Send a neutral message to each valid address so SMTP timing does not reveal membership.
    $code = createRecoveryCode($db, $address, $user && $user['password_hash'] ? (int) $user['id'] : null);
    if ($code === null) return;
    try {
        $mail = \Nfc\Mail\mailer($config); $mail->addAddress($address);
        $mail->Subject = 'NFC Tbilisi — password reset code / პაროლის აღდგენის კოდი';
        $mail->Body = "Your NFC Tbilisi password reset code is: {$code}\n\nEnter this six-digit code on the password recovery page, then choose your new password. The code expires in 10 minutes and works once. Your password has not changed. If you did not request this code, ignore this email. Google-only accounts should continue signing in with Google.\n\nთქვენი NFC Tbilisi-ის პაროლის აღდგენის კოდია: {$code}\n\nპაროლის აღდგენის გვერდზე შეიყვანეთ ეს 6-ნიშნა კოდი და აირჩიეთ ახალი პაროლი. კოდი მოქმედებს 10 წუთის განმავლობაში და გამოიყენება მხოლოდ ერთხელ. თქვენი პაროლი ჯერ არ შეცვლილა. თუ კოდი თქვენ არ მოგითხოვიათ, უგულებელყავით ეს წერილი. თუ ანგარიშში Google-ით შედიხართ, კვლავ Google-ით შესვლა გამოიყენეთ.";
        \Nfc\Mail\withoutSessionLock(static fn() => $mail->send());
    } catch (Throwable $error) {
        // Do not expose provider errors or whether the recipient exists.
        error_log('NFC Tbilisi password recovery email could not be sent.');
    }
}

function createRecoveryCode(PDO $db, string $address, ?int $userId): ?string
{
    $db->exec('BEGIN IMMEDIATE');
    try {
        $query = $db->prepare('SELECT issued_at FROM password_recovery_codes WHERE email = ?');
        $query->execute([$address]); $previous = $query->fetchColumn();
        if ($previous !== false && (int) $previous > time() - 60) { $db->exec('COMMIT'); return null; }
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $salt = bin2hex(random_bytes(32));
        $db->prepare('DELETE FROM password_recovery_codes WHERE email = ? OR expires_at <= ?')->execute([$address, time()]);
        if ($userId !== null) $db->prepare('DELETE FROM password_resets WHERE user_id = ?')->execute([$userId]);
        $db->prepare('INSERT INTO password_recovery_codes(email,user_id,code_hash,salt,issued_at,expires_at) VALUES(?,?,?,?,?,?)')
            ->execute([$address, $userId, hash_hmac('sha256', $code, $salt), $salt, time(), time() + 600]);
        $db->exec('COMMIT'); return $code;
    } catch (Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
}

function resetPassword(PDO $db, array $body): void
{
    rateLimit($db, 'password-reset-ip', 20, 900);
    $token = array_key_exists('token', $body) ? text($body, 'token', 64) : null;
    $invalid = 'This reset link is invalid or has expired. Request a new link.';
    $codeInvalid = 'The reset code is incorrect or has expired. Request a new code.';
    $address = $token === null ? email($body) : null;
    $code = $token === null ? text($body, 'code', 6) : null;
    if ($token !== null && !preg_match('/^[a-f0-9]{64}$/D', $token)) throw new AccountError($invalid, 422);
    if ($token === null && !preg_match('/^[0-9]{6}$/D', $code)) throw new AccountError($codeInvalid, 422, 'code');
    $secret = password($body);
    $hash = password_hash($secret, passwordAlgorithm());
    $db->exec('BEGIN IMMEDIATE');
    try {
        if ($token !== null) {
            // Already-issued links remain valid until expiry or a new code request.
            $query = $db->prepare('SELECT r.user_id,u.email FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.expires_at > ? AND u.password_hash IS NOT NULL');
            $query->execute([hash('sha256', $token), time()]); $row = $query->fetch();
            if (!$row) throw new AccountError($invalid, 422);
        } else {
            $query = $db->prepare('SELECT * FROM password_recovery_codes WHERE email = ?');
            $query->execute([$address]); $challenge = $query->fetch();
            if (!$challenge || (int) $challenge['expires_at'] <= time() || (int) $challenge['attempts'] >= 5) throw new AccountError($codeInvalid, 422, 'code');
            $db->prepare('UPDATE password_recovery_codes SET attempts = attempts + 1 WHERE email = ?')->execute([$address]);
            if (!hash_equals($challenge['code_hash'], hash_hmac('sha256', $code, $challenge['salt'])) || $challenge['user_id'] === null) {
                $db->exec('COMMIT'); throw new AccountError($codeInvalid, 422, 'code');
            }
            $query = $db->prepare('SELECT id AS user_id,email FROM users WHERE id = ? AND email = ? AND password_hash IS NOT NULL');
            $query->execute([$challenge['user_id'], $address]); $row = $query->fetch();
            if (!$row) throw new AccountError($codeInvalid, 422, 'code');
        }
        $update = $db->prepare('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?');
        $update->execute([$hash, $row['user_id']]);
        $delete = $db->prepare('DELETE FROM password_resets WHERE user_id = ?'); $delete->execute([$row['user_id']]);
        $db->prepare('DELETE FROM password_recovery_codes WHERE user_id = ? OR email = ?')->execute([$row['user_id'], $row['email']]);
        $db->exec('COMMIT');
    } catch (Throwable $error) { if ($db->inTransaction()) $db->exec('ROLLBACK'); throw $error; }
    // Notify the owner, but never undo a successful reset if SMTP fails.
    try {
        $config = \Nfc\Mail\configuration();
        if (\Nfc\Mail\configured($config)) {
            $mail = \Nfc\Mail\mailer($config); $mail->addAddress($row['email']);
            $mail->Subject = 'NFC Tbilisi — your password has changed';
            $mail->Body = "Your NFC Tbilisi password was changed. All previous sessions have been signed out. If you did not make this change, contact our team immediately.\n\nთქვენი NFC Tbilisi-ის პაროლი შეიცვალა. ყველა წინა სესია დასრულებულია. თუ პაროლი თქვენ არ შეგიცვლიათ, დაუყოვნებლივ დაგვიკავშირდით.";
            \Nfc\Mail\withoutSessionLock(static fn() => $mail->send());
        }
    } catch (Throwable $error) { error_log('NFC Tbilisi password change notification could not be sent.'); }
}
