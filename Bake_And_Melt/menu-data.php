<?php
declare(strict_types=1);

require_once __DIR__ . '/menu-store.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    BakeMelt\jsonResponse(['error' => 'Method not allowed.'], 405);
}

try {
    BakeMelt\jsonResponse(['updates' => (object) BakeMelt\menuUpdates(BakeMelt\database())]);
} catch (Throwable $error) {
    error_log('Bake & Melt menu read: ' . $error->getMessage());
    BakeMelt\jsonResponse(['error' => 'Menu updates are temporarily unavailable.'], 503);
}
