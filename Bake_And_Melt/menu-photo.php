<?php
declare(strict_types=1);

require_once __DIR__ . '/menu-store.php';

$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    BakeMelt\jsonResponse(['error' => 'Method not allowed.'], 405);
}

$id = $_GET['id'] ?? null;
$hash = $_GET['v'] ?? null;
if (!is_string($id) || !preg_match('/^[a-z0-9-]{1,80}$/D', $id)
    || !is_string($hash) || !preg_match('/^[a-f0-9]{64}$/D', $hash)) {
    BakeMelt\jsonResponse(['error' => 'Photo not found.'], 404);
}

try {
    $query = BakeMelt\database()->prepare('SELECT mime, data FROM menu_photos WHERE id = ? AND hash = ?');
    $query->execute([$id, $hash]);
    $photo = $query->fetch();
    if ($photo === false) BakeMelt\jsonResponse(['error' => 'Photo not found.'], 404);
    header('Content-Type: ' . $photo['mime']);
    header('X-Content-Type-Options: nosniff');
    header('Content-Security-Policy: default-src \'none\'; sandbox');
    header('Cache-Control: public, max-age=86400, immutable');
    header('Content-Length: ' . strlen($photo['data']));
    if ($method === 'GET') echo $photo['data'];
} catch (Throwable $error) {
    error_log('Bake & Melt menu photo: ' . $error->getMessage());
    BakeMelt\jsonResponse(['error' => 'The photo is temporarily unavailable.'], 503);
}
