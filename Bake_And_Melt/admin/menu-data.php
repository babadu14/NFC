<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    BakeMelt\jsonResponse(['error' => 'Method not allowed.'], 405);
}

BakeMelt\startAdminSession();
if (!BakeMelt\signedIn()) BakeMelt\jsonResponse(['error' => 'Sign in to view the editor.'], 401);
session_write_close();

try {
    BakeMelt\jsonResponse(['updates' => (object) BakeMelt\menuUpdates(BakeMelt\database(), true)]);
} catch (Throwable $error) {
    error_log('Bake & Melt editor menu read: ' . $error->getMessage());
    BakeMelt\jsonResponse(['error' => 'Menu updates are temporarily unavailable.'], 503);
}
