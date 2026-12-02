<?php
declare(strict_types=1);

require_once __DIR__ . '/account-core.php';
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    http_response_code(405);
    header('Allow: GET');
    exit;
}

try {
    $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
    $quantity = \Nfc\Inventory\current($db)['quantity'];
    echo json_encode(['quantity' => $quantity !== null && $quantity < 10 ? $quantity : null]);
} catch (Throwable $error) {
    http_response_code(503);
    echo '{"quantity":null}';
}
