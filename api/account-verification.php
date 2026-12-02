<?php
declare(strict_types=1);

namespace Nfc\Accounts;

use PDO;
use Throwable;

require_once __DIR__ . '/mail.php';

final class VerificationSMTP extends \Nfc\Mail\FastSMTP
{
    public bool $mailboxMissing = false;

    public function recipient($address, $dsn = '')
    {
        $accepted = parent::recipient($address, $dsn);
        if (!$accepted && ($this->getError()['smtp_code_ex'] ?? '') === '5.1.1') $this->mailboxMissing = true;
        return $accepted;
    }
}

function emailVerificationState(): array
{
    if (($_SESSION['signup_email_challenge']['expires'] ?? 0) <= time()) unset($_SESSION['signup_email_challenge']);
    if (($_SESSION['verified_signup_email']['expires'] ?? 0) <= time()) unset($_SESSION['verified_signup_email']);
    $challenge = $_SESSION['signup_email_challenge'] ?? [];
    $verified = $_SESSION['verified_signup_email'] ?? [];
    return ['verifiedEmail' => $verified['email'] ?? '', 'verifiedUntil' => $verified['expires'] ?? 0,
        'challengeEmail' => $challenge['email'] ?? '', 'expiresAt' => $challenge['expires'] ?? 0,
        'resendAt' => ($_SESSION['signup_email_last_sent']['at'] ?? 0) + 60];
}

function requestEmailCode(PDO $db, array $body): void
{
    $address = email($body);
    $query = $db->prepare('SELECT id FROM users WHERE email = ?'); $query->execute([$address]);
    if ($query->fetch()) throw new AccountError('An account with this email already exists. Please sign in.', 409, 'email');
    $state = emailVerificationState();
    if ($state['verifiedEmail'] === $address) return;
    $last = $_SESSION['signup_email_last_sent'] ?? [];
    if (($last['email'] ?? '') === $address && ($last['at'] ?? 0) > time() - 60) throw new AccountError('Please wait one minute before requesting another code.', 429);
    $config = \Nfc\Mail\configuration();
    if (!\Nfc\Mail\configured($config)) {
        $local = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
        throw new AccountError($local ? 'Email verification is not connected in this preview. Please use the published website.' : 'Email verification is temporarily unavailable. Please contact our team.', 503);
    }
    rateLimit($db, 'email-code-ip', 10, 3600);
    rateLimit($db, 'email-code-address', 5, 3600, $address, true);
    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $salt = bin2hex(random_bytes(32));
    $_SESSION['signup_email_last_sent'] = ['email' => $address, 'at' => time()];
    $_SESSION['signup_email_challenge'] = ['email' => $address, 'salt' => $salt,
        'hash' => hash_hmac('sha256', $code, $salt), 'expires' => time() + 600, 'attempts' => 0];
    unset($_SESSION['verified_signup_email']);
    $mail = \Nfc\Mail\mailer($config);
    $smtp = new VerificationSMTP(); $mail->setSMTPInstance($smtp);
    try {
        $mail->addAddress($address);
        $mail->Subject = 'NFC Tbilisi - email verification code';
        $mail->Body = "Your NFC Tbilisi verification code is: {$code}\n\nEnter this code on the registration page. It expires in 10 minutes.\nIf you did not request this code, you can ignore this email.\n\nNFC Tbilisi-ის ელფოსტის დადასტურების კოდია: {$code}\nკოდი მოქმედებს 10 წუთის განმავლობაში.";
        \Nfc\Mail\withoutSessionLock(static fn() => $mail->send());
    } catch (Throwable $error) {
        if (($_SESSION['signup_email_challenge']['salt'] ?? '') === $salt) unset($_SESSION['signup_email_challenge']);
        if ($smtp->mailboxMissing) throw new AccountError('This email address does not exist. Check the address and try again.', 422, 'email');
        throw new AccountError('We could not send a verification code. Check your email address and try again.', 503);
    }
}

function verifyEmailCode(PDO $db, array $body): void
{
    $address = email($body); $state = emailVerificationState();
    if ($state['verifiedEmail'] === $address) return;
    rateLimit($db, 'email-code-verify', 20, 900);
    $code = text($body, 'code', 6);
    $challenge = $_SESSION['signup_email_challenge'] ?? null;
    if (!preg_match('/^[0-9]{6}$/D', $code) || !is_array($challenge) || $challenge['email'] !== $address || $challenge['expires'] <= time()) {
        throw new AccountError('The verification code is incorrect or has expired.', 422, 'code');
    }
    $_SESSION['signup_email_challenge']['attempts']++;
    if (!hash_equals($challenge['hash'], hash_hmac('sha256', $code, $challenge['salt']))) {
        if ($_SESSION['signup_email_challenge']['attempts'] >= 5) {
            unset($_SESSION['signup_email_challenge']);
            throw new AccountError('Too many incorrect codes. Request a new code.', 422, 'code');
        }
        throw new AccountError('The verification code is incorrect or has expired.', 422, 'code');
    }
    $_SESSION['verified_signup_email'] = ['email' => $address, 'expires' => time() + 1800];
    unset($_SESSION['signup_email_challenge']);
}

function requireVerifiedSignupEmail(string $address): void
{
    if (emailVerificationState()['verifiedEmail'] !== $address) throw new AccountError('Verify your email address before creating your account.', 422, 'email');
}
