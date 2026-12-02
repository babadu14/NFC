<?php
declare(strict_types=1);

use Nfc\Accounts\AccountError;
use function Nfc\Accounts\{configuration, database, rateLimit, text, email, password, passwordAlgorithm, profile, publicUser, currentUser, rotateTokens, signIn, signOut, lookupBusiness, googleKeys, verifyGoogleIdentity};

require __DIR__ . '/account-core.php';
require_once __DIR__ . '/account-verification.php';
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

function reply(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit;
}

try {
    $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    $local = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
    if (!$secure && !$local) throw new AccountError('Use the secure website to sign in or register.', 426);
    session_name('nfc_account_session');
    ini_set('session.use_strict_mode', '1'); ini_set('session.use_only_cookies', '1');
    session_set_cookie_params(['httponly' => true, 'secure' => $secure, 'samesite' => 'Lax', 'path' => '/']);
    if (!session_start()) throw new AccountError('The account service is temporarily unavailable.', 503);
    if (!isset($_SESSION['account_csrf'], $_SESSION['google_nonce'])) rotateTokens();
    $config = configuration(); $db = database($config); $user = currentUser($db);
    $googleReady = is_string($config['google_client_id']) && preg_match('/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/D', $config['google_client_id']) && extension_loaded('openssl') && function_exists('curl_init');
    $businessReady = is_string($config['rs_user']) && $config['rs_user'] !== '' && is_string($config['rs_password']) && $config['rs_password'] !== '' && function_exists('curl_init');
    $state = static fn(?array $row): array => ['ok' => true, 'user' => $row ? publicUser($row) : null, 'csrf' => $_SESSION['account_csrf'], 'googleNonce' => $_SESSION['google_nonce'], 'googleClientId' => $googleReady ? $config['google_client_id'] : null, 'businessLookup' => (bool) $businessReady, 'emailVerification' => \Nfc\Accounts\emailVerificationState()];
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (($_GET['action'] ?? '') === 'designs') {
            if (!$user) throw new AccountError('Please sign in to view your saved designs.', 401);
            reply(200, \Nfc\Designs\read($db, (int) $user['id'], $_GET['id'] ?? null));
        }
        if (($_GET['action'] ?? '') === 'orders') {
            if (!$user) throw new AccountError('Please sign in to view your orders.', 401);
            $cursor = filter_var($_GET['after'] ?? $_GET['before'] ?? 0, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
            if ($cursor === false) throw new AccountError('Please check the order page.', 422);
            $view = $_GET['view'] ?? 'current';
            if (!is_string($view)) throw new AccountError('Please check the order page.', 422);
            reply(200, \Nfc\Orders\history($db, (int) $user['id'], $cursor, $view));
        }
        reply(200, $state($user));
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') { header('Allow: GET, POST'); throw new AccountError('Please use the account form.', 405); }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $expectedOrigin = ($secure ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
    if (($origin !== '' && strcasecmp($origin, $expectedOrigin) !== 0) || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site' || !hash_equals($_SESSION['account_csrf'], $_SERVER['HTTP_X_NFC_ACCOUNT_TOKEN'] ?? '')) throw new AccountError('Please refresh the page and try again.', 403);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) throw new AccountError('Please use the account form.', 415);
    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 4500000) throw new AccountError('Please check your account details.', 413);
    $raw = file_get_contents('php://input', false, null, 0, 4500001);
    if ($raw === false || strlen($raw) > 4500000) throw new AccountError('Please check your account details.', 413);
    try { $body = json_decode($raw, true, 16, JSON_THROW_ON_ERROR); } catch (JsonException $error) { throw new AccountError('Please check your account details.', 400); }
    if (!is_array($body)) throw new AccountError('Please check your account details.', 400);
    $action = $body['action'] ?? '';
    if ($action !== 'save-design' && strlen($raw) > 16384) throw new AccountError('Please check your account details.', 413);
    if (in_array($action, ['save-design', 'duplicate-design', 'delete-design'], true)) {
        if (!$user) throw new AccountError('Please sign in to save your designs.', 401);
        rateLimit($db, 'saved-designs', 90, 900, (string) $user['id']);
        reply(200, \Nfc\Designs\write($db, (int) $user['id'], $action, $body));
    }
    if ($action === 'forgot-password') {
        \Nfc\Accounts\requestPasswordRecovery($db, $body);
        reply(200, ['ok' => true]);
    }
    if ($action === 'reset-password') {
        \Nfc\Accounts\resetPassword($db, $body);
        signOut();
        reply(200, $state(null));
    }
    if ($action === 'email-code' || $action === 'verify-email') {
        if ($user) throw new AccountError('You are already signed in.', 409);
        if ($action === 'email-code') \Nfc\Accounts\requestEmailCode($db, $body);
        else \Nfc\Accounts\verifyEmailCode($db, $body);
        reply(200, $state(null));
    }
    if ($action === 'delete-order') {
        if (!$user) throw new AccountError('Please sign in to view your orders.', 401);
        rateLimit($db, 'delete-own-order', 60, 600, (string) $user['id']);
        reply(200, \Nfc\Orders\deleteFromHistory($db, (int) $user['id'], $body['id'] ?? null));
    }
    if ($action === 'confirm-order') {
        if (!$user) throw new AccountError('Please sign in to place your order.', 401);
        if (!\Nfc\Accounts\completeProfile($user)) throw new AccountError('Complete your profile before ordering.', 403);
        $fullName = $user['first_name'] . ' ' . $user['last_name'];
        if (text($body, 'name', 161) !== $fullName || email($body) !== strtolower($user['email'])) {
            unset($_SESSION['order_confirmation']);
            throw new AccountError('Your account details changed. Please reload and confirm them again.', 409);
        }
        $_SESSION['order_confirmation'] = ['id' => (int) $user['id'], 'name' => $fullName, 'email' => $user['email'], 'city' => $user['city'], 'address' => $user['address'], 'expires' => time() + 900];
        reply(200, ['ok' => true, 'user' => publicUser($user), 'confirmedUntil' => $_SESSION['order_confirmation']['expires']]);
    }
    if ($action === 'logout') { signOut(); reply(200, $state(null)); }
    if ($action === 'business') {
        rateLimit($db, 'business', 30, 600);
        $business = lookupBusiness($config, text($body, 'businessCode', 9));
        reply(200, ['ok' => true, 'business' => $business]);
    }
    if ($action === 'register') {
        rateLimit($db, 'register', 5, 3600);
        $address = email($body); $data = profile($body); $secret = password($body);
        \Nfc\Accounts\requireVerifiedSignupEmail($address);
        $hash = password_hash($secret, passwordAlgorithm());
        try {
            $insert = $db->prepare('INSERT INTO users(first_name,last_name,email,password_hash,account_type,business_code,business_name,city,address,email_verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
            $insert->execute([$data['first_name'], $data['last_name'], $address, $hash, $data['account_type'], $data['business_code'], $data['business_name'], $data['city'], $data['address'], time(), time()]);
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) === 19) throw new AccountError('An account with this email already exists. Please sign in.', 409, 'email');
            throw $error;
        }
        unset($_SESSION['verified_signup_email'], $_SESSION['signup_email_challenge']);
        signIn((int) $db->lastInsertId()); reply(201, $state(currentUser($db)));
    }
    if ($action === 'login') {
        // Limit both the IP and the IP/email pair; changing emails cannot bypass the first limit.
        rateLimit($db, 'login-ip', 30, 900);
        $address = email($body); rateLimit($db, 'login-email', 10, 900, $address);
        $secret = $body['password'] ?? null;
        if (!is_string($secret) || strlen($secret) > 1024) throw new AccountError('The email or password is incorrect.', 401);
        $query = $db->prepare('SELECT * FROM users WHERE email = ?'); $query->execute([$address]); $found = $query->fetch();
        // A fixed valid dummy hash gives unknown addresses the same costly password check.
        $dummy = defined('PASSWORD_ARGON2ID') && passwordAlgorithm() === PASSWORD_ARGON2ID
            ? '$argon2id$v=19$m=65536,t=4,p=1$MDhhcXlGNFdYYnlYNFoxMQ$6Ua4aZyDaW2p5aQ8oMI9SjcYCeYwFMtBiGNARppOdpk'
            : '$2y$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';
        $valid = password_verify($secret, $found['password_hash'] ?? $dummy);
        if (!$found || !$found['password_hash'] || !$valid) throw new AccountError('The email or password is incorrect.', 401);
        if (password_needs_rehash($found['password_hash'], passwordAlgorithm())) { $update = $db->prepare('UPDATE users SET password_hash = ? WHERE id = ?'); $update->execute([password_hash($secret, passwordAlgorithm()), $found['id']]); }
        signIn((int) $found['id'], (int) $found['session_version']); reply(200, $state(currentUser($db)));
    }
    if ($action === 'google') {
        rateLimit($db, 'google', 15, 900);
        if (!$googleReady) throw new AccountError('Google sign-in is not connected yet. Please use email and password.', 503);
        $credential = text($body, 'credential', 12000);
        $keys = googleKeys($config);
        try { $claims = verifyGoogleIdentity($credential, $config['google_client_id'], $_SESSION['google_nonce'], $keys); }
        catch (AccountError $error) {
            // Refresh only for an unknown key ID, rather than on every invalid token.
            $header = json_decode(base64_decode(strtr(explode('.', $credential)[0], '-_', '+/')) ?: '', true);
            if (is_array($header) && is_string($header['kid'] ?? null) && !in_array($header['kid'], array_column($keys['keys'], 'kid'), true)) {
                $claims = verifyGoogleIdentity($credential, $config['google_client_id'], $_SESSION['google_nonce'], googleKeys($config, true));
            } else throw $error;
        }
        $query = $db->prepare('SELECT * FROM users WHERE google_sub = ?'); $query->execute([$claims['sub']]); $found = $query->fetch();
        if (!$found) {
            $query = $db->prepare('SELECT id FROM users WHERE email = ?'); $query->execute([$claims['email']]);
            if ($query->fetch()) throw new AccountError('An account with this email already exists. Please sign in with your password.', 409);
            $first = text(['firstName' => $claims['given_name'] ?? ''], 'firstName', 80, false);
            $last = text(['lastName' => $claims['family_name'] ?? ''], 'lastName', 80, false);
            try {
                $insert = $db->prepare('INSERT INTO users(first_name,last_name,email,google_sub,profile_complete,email_verified_at,created_at) VALUES (?,?,?,?,0,?,?)');
                $insert->execute([$first, $last, $claims['email'], $claims['sub'], time(), time()]); $id = (int) $db->lastInsertId();
            } catch (PDOException $error) { throw new AccountError('Please try signing in again.', 409); }
        } else $id = (int) $found['id'];
        signIn($id, $found ? (int) $found['session_version'] : 0); reply(200, $state(currentUser($db)));
    }
    if ($action === 'profile') {
        if (!$user) throw new AccountError('Please sign in to continue.', 401);
        rateLimit($db, 'profile', 20, 900);
        if (array_key_exists('email', $body) && email($body) !== strtolower($user['email'])) throw new AccountError('Email cannot be changed.', 422, 'email');
        $data = profile($body, (bool) $user['profile_complete'], $user);
        $update = $db->prepare('UPDATE users SET first_name=?,last_name=?,account_type=?,business_code=?,business_name=?,city=?,address=?,profile_complete=1 WHERE id=?');
        $update->execute([$data['first_name'], $data['last_name'], $data['account_type'], $data['business_code'], $data['business_name'], $data['city'], $data['address'], $user['id']]);
        unset($_SESSION['business_lookup'], $_SESSION['order_confirmation']); reply(200, $state(currentUser($db)));
    }
    throw new AccountError('Please use the account form.', 400);
} catch (AccountError $error) {
    if ($error->status === 429) header('Retry-After: 900');
    reply($error->status, ['ok' => false, 'message' => $error->getMessage(), 'field' => $error->field]);
} catch (Throwable $error) {
    // Never return database paths, SQL, provider credentials, passwords or Google tokens.
    reply(503, ['ok' => false, 'message' => 'The account service is temporarily unavailable.']);
}
