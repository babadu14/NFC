<?php
declare(strict_types=1);

namespace Nfc\Accounts;

use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use PDO;
use RuntimeException;
use Throwable;

require_once __DIR__ . '/order-history.php';
require_once __DIR__ . '/inventory.php';

spl_autoload_register(static function (string $class): void {
    $prefix = 'Firebase\\JWT\\';
    if (!str_starts_with($class, $prefix)) return;
    $name = substr($class, strlen($prefix));
    if (!preg_match('/^[A-Za-z]+$/D', $name)) return;
    $path = __DIR__ . '/vendor/php-jwt/' . $name . '.php';
    if (is_file($path)) require_once $path;
});

final class AccountError extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 400, public readonly string $field = '')
    {
        parent::__construct($message);
    }
}

function configuration(): array
{
    $documentRoot = realpath($_SERVER['DOCUMENT_ROOT'] ?? dirname(__DIR__));
    if (!$documentRoot) throw new AccountError('The account service is temporarily unavailable.', 503);
    $path = getenv('NFC_ACCOUNT_CONFIG') ?: dirname($documentRoot) . '/nfc-account-config.php';
    $config = is_file($path) ? require $path : [];
    if (!is_array($config)) $config = [];
    foreach (['storage' => 'NFC_ACCOUNT_STORAGE', 'google_client_id' => 'NFC_GOOGLE_CLIENT_ID', 'rs_user' => 'NFC_RS_USER', 'rs_password' => 'NFC_RS_PASSWORD'] as $key => $variable) {
        $value = getenv($variable);
        if ($value !== false) $config[$key] = $value;
    }
    return $config + ['storage' => dirname($documentRoot) . '/nfc-tbilisi-accounts', 'google_client_id' => '', 'rs_user' => '', 'rs_password' => ''];
}

function privateDirectory(array $config): string
{
    $path = $config['storage'];
    if (!is_string($path) || $path === '' || str_contains($path, "\0")) throw new AccountError('The account service is temporarily unavailable.', 503);
    if (!is_dir($path) && !@mkdir($path, 0700, true) && !is_dir($path)) throw new AccountError('The account service is temporarily unavailable.', 503);
    $resolved = realpath($path);
    $public = realpath($_SERVER['DOCUMENT_ROOT'] ?? dirname(__DIR__));
    $normalize = static fn(string $value): string => rtrim(str_replace('\\', '/', $value), '/');
    $directory = $normalize($resolved ?: '');
    $public = $normalize($public ?: '');
    if (PHP_OS_FAMILY === 'Windows') { $directory = strtolower($directory); $public = strtolower($public); }
    if ($directory === '' || $public === '' || $directory === $public || str_starts_with($directory, $public . '/')) {
        throw new AccountError('The account service is temporarily unavailable.', 503);
    }
    @chmod($resolved, 0700);
    return $resolved;
}

function database(array $config): PDO
{
    if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) throw new AccountError('The account service is temporarily unavailable.', 503);
    $file = privateDirectory($config) . '/accounts.sqlite';
    $db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    @chmod($file, 0600);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT,
        google_sub TEXT UNIQUE,
        account_type TEXT NOT NULL DEFAULT "individual" CHECK(account_type IN ("individual", "legal")),
        business_code TEXT,
        business_name TEXT,
        profile_complete INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT NOT NULL, happened_at INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS rate_bucket ON rate_limits(bucket, happened_at)');
    $columns = array_column($db->query('PRAGMA table_info(users)')->fetchAll(), 'name');
    foreach (['city' => "TEXT NOT NULL DEFAULT ''", 'address' => "TEXT NOT NULL DEFAULT ''", 'email_verified_at' => 'INTEGER', 'session_version' => 'INTEGER NOT NULL DEFAULT 0'] as $column => $type) {
        if (in_array($column, $columns, true)) continue;
        try { $db->exec('ALTER TABLE users ADD COLUMN ' . $column . ' ' . $type); }
        catch (\PDOException $error) {
            if (!in_array($column, array_column($db->query('PRAGMA table_info(users)')->fetchAll(), 'name'), true)) throw $error;
        }
    }
    require_once __DIR__ . '/saved-designs-core.php';
    \Nfc\Designs\initialize($db);
    require_once __DIR__ . '/password-recovery.php';
    initializeRecovery($db);
    \Nfc\Orders\initialize($db);
    \Nfc\Inventory\initialize($db);
    return $db;
}

function rateLimit(PDO $db, string $action, int $maximum, int $window, string $identity = '', bool $global = false): void
{
    $bucket = hash('sha256', $action . '|' . ($global ? '' : ($_SERVER['REMOTE_ADDR'] ?? '')) . '|' . $identity);
    $db->exec('BEGIN IMMEDIATE');
    try {
        $purge = $db->prepare('DELETE FROM rate_limits WHERE happened_at < ?'); $purge->execute([time() - 86400]);
        $query = $db->prepare('SELECT count(*) FROM rate_limits WHERE bucket = ? AND happened_at > ?');
        $query->execute([$bucket, time() - $window]);
        if ((int) $query->fetchColumn() >= $maximum) throw new AccountError('Too many attempts. Please wait a few minutes and try again.', 429);
        $insert = $db->prepare('INSERT INTO rate_limits(bucket, happened_at) VALUES (?, ?)'); $insert->execute([$bucket, time()]);
        $db->exec('COMMIT');
    } catch (Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
}

function text(array $source, string $key, int $maximum, bool $required = true): string
{
    $value = $source[$key] ?? '';
    if (!is_string($value) || !preg_match('//u', $value)) throw new AccountError('Please check this field.', 422, $key);
    $value = trim($value);
    if (($required && $value === '') || preg_match_all('/./us', $value) > $maximum || preg_match('/[\x00-\x1f\x7f]/', $value)) throw new AccountError('Please check this field.', 422, $key);
    return $value;
}

function email(array $source): string
{
    $value = strtolower(text($source, 'email', 254));
    if (!filter_var($value, FILTER_VALIDATE_EMAIL)) throw new AccountError('Enter a valid email address.', 422, 'email');
    return $value;
}

function passwordAlgorithm(): string|int
{
    return defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
}

function password(array $source): string
{
    $value = $source['password'] ?? null;
    if (!is_string($value) || !preg_match('//u', $value) || str_contains($value, "\0") || strlen($value) > 1024 || preg_match_all('/./us', $value) < 8 || preg_match_all('/./us', $value) > 128) {
        throw new AccountError('Use a password with 8 to 128 characters.', 422, 'password');
    }
    if (passwordAlgorithm() === PASSWORD_BCRYPT && strlen($value) > 72) throw new AccountError('Please use a shorter password.', 422, 'password');
    if (!is_string($source['passwordRepeat'] ?? null) || !hash_equals($value, $source['passwordRepeat'])) throw new AccountError('The passwords do not match.', 422, 'passwordRepeat');
    return $value;
}

function formatAddress(string $value): string
{
    return preg_replace_callback('/\p{L}/u', static fn(array $match): string => strtoupper($match[0]), trim($value), 1) ?? trim($value);
}

function profile(array $source, bool $editableBusiness = false, ?array $existing = null): array
{
    $data = ['first_name' => text($source, 'firstName', 80), 'last_name' => text($source, 'lastName', 80)];
    $city = text($source, 'city', 80);
    if (!isTbilisi($city)) throw new AccountError('Sorry, we only operate in Tbilisi.', 422, 'city');
    $data['city'] = 'Tbilisi'; $data['address'] = formatAddress(text($source, 'address', 240));
    $type = $source['accountType'] ?? '';
    if (!in_array($type, ['individual', 'legal'], true)) throw new AccountError('Choose an individual or a legal entity.', 422, 'accountType');
    $data += ['account_type' => $type, 'business_code' => null, 'business_name' => null];
    if ($type === 'legal') {
        $code = text($source, 'businessCode', 9);
        if (!preg_match('/^[0-9]{9}$/D', $code)) throw new AccountError('Enter the 9-digit business identification code.', 422, 'businessCode');
        if ($editableBusiness && is_array($existing) && ($existing['business_code'] ?? '') === $code && trim((string) ($existing['business_name'] ?? '')) !== '') {
            $data['business_code'] = $code;
            $data['business_name'] = $existing['business_name'];
            return $data;
        }
        $verified = $_SESSION['business_lookup'] ?? null;
        if (!is_array($verified) || ($verified['code'] ?? '') !== $code || ($verified['expires'] ?? 0) < time()) throw new AccountError('Look up the business code before continuing.', 422, 'businessCode');
        // New accounts and incomplete Google profiles still use the registry lookup.
        $data['business_code'] = $code; $data['business_name'] = $verified['name'];
    }
    return $data;
}

function publicUser(array $row): array
{
    return ['id' => (int) $row['id'], 'firstName' => $row['first_name'], 'lastName' => $row['last_name'], 'email' => $row['email'], 'accountType' => $row['account_type'], 'businessCode' => $row['business_code'], 'businessName' => $row['business_name'], 'city' => $row['city'] ?? '', 'address' => formatAddress($row['address'] ?? ''), 'emailVerified' => !empty($row['email_verified_at']), 'profileComplete' => completeProfile($row)];
}

function isTbilisi(string $city): bool
{
    return strtolower(trim($city)) === 'tbilisi' || trim($city) === 'თბილისი';
}

function completeProfile(array $row): bool
{
    return !empty($row['profile_complete']) && isTbilisi((string) ($row['city'] ?? '')) && trim((string) ($row['address'] ?? '')) !== '';
}

function currentUser(PDO $db): ?array
{
    if (!isset($_SESSION['account_id'])) return null;
    if (time() - ($_SESSION['auth_since'] ?? 0) > 43200 || time() - ($_SESSION['auth_seen'] ?? 0) > 7200) { signOut(); return null; }
    $query = $db->prepare('SELECT * FROM users WHERE id = ?'); $query->execute([$_SESSION['account_id']]);
    $user = $query->fetch();
    if (!$user || (int) ($user['session_version'] ?? 0) !== (int) ($_SESSION['account_version'] ?? 0)) { signOut(); return null; }
    $user['address'] = formatAddress($user['address'] ?? '');
    $_SESSION['auth_seen'] = time();
    return $user;
}

function rotateTokens(): void
{
    unset($_SESSION['order_confirmation'], $_SESSION['order_token'], $_SESSION['sent']);
    $_SESSION['account_csrf'] = bin2hex(random_bytes(32));
    $_SESSION['google_nonce'] = bin2hex(random_bytes(32));
}

function signIn(int $id, ?int $sessionVersion = null): void
{
    if (!session_regenerate_id(true)) throw new AccountError('Please try signing in again.', 503);
    if ($sessionVersion === null) {
        $query = database(configuration())->prepare('SELECT session_version FROM users WHERE id = ?');
        $query->execute([$id]);
        $sessionVersion = (int) $query->fetchColumn();
    }
    $_SESSION['account_version'] = $sessionVersion;
    $_SESSION['account_id'] = $id; $_SESSION['auth_since'] = $_SESSION['auth_seen'] = time();
    unset($_SESSION['business_lookup'], $_SESSION['verified_signup_email'], $_SESSION['signup_email_challenge']); rotateTokens();
}

function signOut(): void
{
    unset($_SESSION['account_id'], $_SESSION['account_version'], $_SESSION['auth_since'], $_SESSION['auth_seen'], $_SESSION['business_lookup'], $_SESSION['verified_signup_email'], $_SESSION['signup_email_challenge']);
    if (session_status() === PHP_SESSION_ACTIVE) session_regenerate_id(true);
    rotateTokens();
}

function http(string $url, string $method = 'GET', string $body = '', array $headers = []): string
{
    if (!function_exists('curl_init')) throw new AccountError('This connection is temporarily unavailable. Please try again later.', 503);
    $handle = curl_init($url); $response = '';
    curl_setopt_array($handle, [CURLOPT_RETURNTRANSFER => false, CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 12, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_HTTPHEADER => $headers,
        CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$response): int { if (strlen($response) + strlen($chunk) > 1048576) return 0; $response .= $chunk; return strlen($chunk); }]);
    if ($method === 'POST') curl_setopt_array($handle, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body]);
    $ok = curl_exec($handle); $status = curl_getinfo($handle, CURLINFO_RESPONSE_CODE); curl_close($handle);
    if ($ok === false || $status !== 200) throw new AccountError('This connection is temporarily unavailable. Please try again later.', 503);
    return $response;
}

function parseBusinessResponse(string $xml): string
{
    if (preg_match('/<!DOCTYPE|<!ENTITY/i', $xml)) throw new AccountError('The business could not be found. Check the code and try again.', 404, 'businessCode');
    $previous = libxml_use_internal_errors(true);
    try {
        $document = simplexml_load_string($xml, \SimpleXMLElement::class, LIBXML_NONET);
        $nodes = $document !== false ? $document->xpath('//*[local-name()="get_name_from_tinResult"]') : [];
        $name = trim((string) ($nodes[0] ?? ''));
    } finally { libxml_clear_errors(); libxml_use_internal_errors($previous); }
    if ($name === '' || strlen($name) > 1200 || !preg_match('/\p{L}/u', $name) || preg_match('/[\x00-\x1f\x7f]/', $name) || preg_match('/^(false|null|error|შეცდომა|ავტორიზაცი)/iu', $name)) throw new AccountError('The business could not be found. Check the code and try again.', 404, 'businessCode');
    return $name;
}

function lookupBusiness(array $config, string $code): array
{
    unset($_SESSION['business_lookup']);
    if (!preg_match('/^[0-9]{9}$/D', $code)) throw new AccountError('Enter the 9-digit business identification code.', 422, 'businessCode');
    if (!is_string($config['rs_user']) || $config['rs_user'] === '' || !is_string($config['rs_password']) || $config['rs_password'] === '') throw new AccountError('Business lookup is not connected yet. Please try again later.', 503);
    $escape = static fn(string $value): string => htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    $xml = '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><get_name_from_tin xmlns="http://tempuri.org/"><su>' . $escape($config['rs_user']) . '</su><sp>' . $escape($config['rs_password']) . '</sp><tin>' . $code . '</tin></get_name_from_tin></soap:Body></soap:Envelope>';
    $name = parseBusinessResponse(http('https://services.rs.ge/WayBillService/WayBillService.asmx', 'POST', $xml, ['Content-Type: text/xml; charset=utf-8', 'SOAPAction: "http://tempuri.org/get_name_from_tin"']));
    $_SESSION['business_lookup'] = ['code' => $code, 'name' => $name, 'expires' => time() + 600];
    return ['code' => $code, 'name' => $name];
}

function googleKeys(array $config, bool $force = false): array
{
    $cache = privateDirectory($config) . '/google-public-keys.json';
    $saved = is_file($cache) ? json_decode((string) file_get_contents($cache), true) : null;
    if (!$force && is_array($saved) && ($saved['expires'] ?? 0) > time() && is_array($saved['keys'] ?? null)) return ['keys' => $saved['keys']];
    $keys = json_decode(http('https://www.googleapis.com/oauth2/v3/certs'), true, 16, JSON_THROW_ON_ERROR);
    if (!is_array($keys['keys'] ?? null) || !$keys['keys']) throw new AccountError('Google sign-in could not be verified. Please try again.', 503);
    file_put_contents($cache, json_encode(['expires' => time() + 1800, 'keys' => $keys['keys']]), LOCK_EX); @chmod($cache, 0600);
    return $keys;
}

function verifyGoogleIdentity(string $credential, string $clientId, string $nonce, array $keys): array
{
    try {
        $keys['keys'] = array_values(array_filter($keys['keys'] ?? [], static fn($key): bool => is_array($key) && ($key['kty'] ?? '') === 'RSA' && ($key['alg'] ?? '') === 'RS256'));
        JWT::$leeway = 30;
        $claims = (array) JWT::decode($credential, JWK::parseKeySet($keys));
        if (!in_array($claims['iss'] ?? '', ['https://accounts.google.com', 'accounts.google.com'], true) || ($claims['aud'] ?? '') !== $clientId || (isset($claims['azp']) && $claims['azp'] !== $clientId) || !is_int($claims['exp'] ?? null) || !is_int($claims['iat'] ?? null) || ($claims['iat'] ?? 0) < time() - 7200 || ($claims['email_verified'] ?? false) !== true || !is_string($claims['nonce'] ?? null) || !hash_equals($nonce, $claims['nonce']) || !is_string($claims['sub'] ?? null) || !preg_match('/^[A-Za-z0-9_-]{1,255}$/D', $claims['sub'])) throw new RuntimeException('Invalid claims');
        $claims['email'] = email($claims);
        return $claims;
    } catch (Throwable $error) { throw new AccountError('Google sign-in could not be verified. Please try again.', 401); }
}
