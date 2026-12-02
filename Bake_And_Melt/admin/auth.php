<?php
declare(strict_types=1);

namespace BakeMelt;

use Nfc\Accounts;

require_once dirname(__DIR__) . '/menu-store.php';

function startAdminSession(): void
{
    session_name('bake_melt_menu_admin');
    session_start([
        'use_strict_mode' => true,
        'use_only_cookies' => true,
        'cookie_path' => '/Bake_And_Melt/admin/',
        'cookie_secure' => ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['SERVER_PORT'] ?? '') === '443',
        'cookie_httponly' => true,
        'cookie_samesite' => 'Strict',
    ]);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function signedIn(): bool
{
    return ($_SESSION['expires'] ?? 0) > time();
}

function validToken(mixed $token): bool
{
    return is_string($token) && hash_equals($_SESSION['csrf'], $token);
}

function verifyCredentials(mixed $username, mixed $password): bool
{
    if (!is_string($username) || !is_string($password) || strlen($username) > 80 || strlen($password) > 256) return false;
    $credentials = require __DIR__ . '/credentials.php';
    if ($credentials === null) return false;
    $actualHash = hash_pbkdf2('sha256', $password, hex2bin($credentials['salt']), 600000, 64);
    $passwordMatches = hash_equals($credentials['hash'], $actualHash);
    return hash_equals($credentials['username'], trim($username)) && $passwordMatches;
}

function signIn(mixed $username, mixed $password): void
{
    $db = database();
    Accounts\rateLimit($db, 'bake-melt-login', 8, 900);
    Accounts\rateLimit($db, 'bake-melt-login-global', 40, 900, '', true);
    if (!verifyCredentials($username, $password)) {
        throw new Accounts\AccountError('Check your username and password.', 401);
    }
    session_regenerate_id(true);
    $_SESSION = ['expires' => time() + 8 * 3600, 'csrf' => bin2hex(random_bytes(32))];
}
