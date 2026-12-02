<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';

use BakeMelt as Menu;
use Nfc\Accounts\AccountError;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    Menu\jsonResponse(['error' => 'Method not allowed.'], 405);
}

Menu\startAdminSession();
if (!Menu\signedIn()) Menu\jsonResponse(['error' => 'Your session expired. Sign in again to publish.'], 401);
if (!Menu\validToken($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
    Menu\jsonResponse(['error' => 'Refresh the editor before publishing.'], 403);
}
session_write_close();

try {
    $multipart = str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/form-data');
    $body = $multipart ? ($_POST['item'] ?? null) : file_get_contents('php://input', false, null, 0, 80001);
    if ($multipart && $body === null && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 1900000) {
        Menu\jsonResponse(['error' => 'The photo must be under 2 MB after resizing.'], 413);
    }
    if (!is_string($body) || strlen($body) > 80000) Menu\jsonResponse(['error' => 'This update is invalid or too large.'], 400);
    $input = json_decode($body, true);
    if (!is_array($input)) Menu\jsonResponse(['error' => 'This update is invalid.'], 400);
    $action = $input['action'] ?? 'publish';
    if ($action === 'delete' || $action === 'restore') {
        Menu\jsonResponse(['item' => Menu\setEntryDeleted(Menu\database(), $input, $action === 'delete')]);
    }
    if ($action === 'settings') {
        $logo = Menu\validatePhoto($_FILES['photo'] ?? null);
        Menu\jsonResponse(['settings' => Menu\publishMenuSettings(Menu\database(), $input, $logo)]);
    }
    if ($action !== 'publish') Menu\jsonResponse(['error' => 'This update is invalid.'], 400);
    $photo = Menu\validatePhoto($_FILES['photo'] ?? null);
    Menu\jsonResponse(['item' => Menu\publishItem(Menu\database(), $input, $photo)]);
} catch (AccountError $error) {
    Menu\jsonResponse(['error' => $error->getMessage()], $error->status);
} catch (Throwable $error) {
    error_log('Bake & Melt menu publish: ' . $error->getMessage());
    Menu\jsonResponse(['error' => 'Could not publish the change. Please try again.'], 503);
}
