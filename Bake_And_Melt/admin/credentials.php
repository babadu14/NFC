<?php
declare(strict_types=1);

$username = getenv('BAKE_MELT_ADMIN_USERNAME');
$salt = getenv('BAKE_MELT_ADMIN_SALT');
$hash = getenv('BAKE_MELT_ADMIN_HASH');

if ($username === false || $username === '' || $salt === false || $hash === false
    || preg_match('/\A[0-9a-f]{32}\z/i', $salt) !== 1
    || preg_match('/\A[0-9a-f]{64}\z/', $hash) !== 1) {
    return null;
}

return ['username' => $username, 'salt' => $salt, 'hash' => $hash];
