<?php
declare(strict_types=1);

use Nfc\Accounts\AccountError;

require __DIR__ . '/core.php';
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');

function adminReply(int $status, array $data, ?callable $afterResponse = null): never
{
    if ($afterResponse !== null) {
        session_write_close();
        ignore_user_abort(true);
    }
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($afterResponse !== null) {
        fastcgi_finish_request();
        $afterResponse();
    }
    exit;
}

function replyWithNotification(PDO $db, int $id, array $result): never
{
    if (function_exists('fastcgi_finish_request') && ($result['notification']['state'] ?? null) === 'pending') {
        adminReply(200, $result, static fn() => \Nfc\OrderNotifications\attempt($db, $id));
    }
    $result['notification'] = \Nfc\OrderNotifications\attempt($db, $id);
    adminReply(200, $result);
}

try {
    $secure = \Nfc\Admin\startSession();
    $admin = \Nfc\Admin\currentAdmin();
    $state = static fn(?string $name): array => ['ok' => true, 'user' => $name, 'csrf' => $_SESSION['admin_csrf']];
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if ($method === 'GET') {
        $action = $_GET['action'] ?? 'session';
        if ($action === 'session') adminReply(200, $state($admin));
        if ($action === 'notification') {
            if (!$admin) throw new AccountError('Sign in to view orders.', 401);
            $id = filter_var($_GET['id'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            if ($id === false) throw new AccountError('Please check the order page.', 422);
            $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
            adminReply(200, ['ok' => true, 'notification' => \Nfc\OrderNotifications\latest($db, $id)]);
        }
        if ($action !== 'orders') throw new AccountError('Please refresh the page and try again.', 400);
        if (!$admin) throw new AccountError('Sign in to view orders.', 401);
        $after = filter_var($_GET['after'] ?? 0, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
        if ($after === false) throw new AccountError('Please check the order page.', 422);
        $view = $_GET['view'] ?? 'current';
        $search = $_GET['q'] ?? '';
        $searchBy = $_GET['searchBy'] ?? 'customer'; $sort = $_GET['sort'] ?? 'oldest';
        $minimum = $_GET['minPrice'] ?? ''; $maximum = $_GET['maxPrice'] ?? '';
        foreach ([$view, $search, $searchBy, $sort, $minimum, $maximum] as $value) if (!is_string($value)) throw new AccountError('Please check the order page.', 422);
        $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
        adminReply(200, \Nfc\Admin\orders($db, $after, $view, $search, $searchBy, $sort, $minimum, $maximum));
    }
    if ($method !== 'POST') {
        header('Allow: GET, POST');
        throw new AccountError('Please use the sign-in form.', 405);
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $expected = ($secure ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
    if (($origin !== '' && strcasecmp($origin, $expected) !== 0) || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site' || !hash_equals($_SESSION['admin_csrf'], $_SERVER['HTTP_X_NFC_ADMIN_TOKEN'] ?? '')) {
        throw new AccountError('Please refresh the page and try again.', 403);
    }
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) throw new AccountError('Please use the sign-in form.', 415);
    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 4096) throw new AccountError('Please check your sign-in details.', 413);
    $raw = file_get_contents('php://input', false, null, 0, 4097);
    if ($raw === false || strlen($raw) > 4096) throw new AccountError('Please check your sign-in details.', 413);
    try { $body = json_decode($raw, true, 4, JSON_THROW_ON_ERROR); }
    catch (JsonException $error) { throw new AccountError('Please use the sign-in form.', 400); }
    if (!is_array($body)) throw new AccountError('Please use the sign-in form.', 400);
    if (($body['action'] ?? '') === 'logout') {
        \Nfc\Admin\signOut();
        adminReply(200, $state(null));
    }
    if (($body['action'] ?? '') === 'stock') {
        if (!$admin) throw new AccountError('Sign in to view orders.', 401);
        $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
        \Nfc\Accounts\rateLimit($db, 'admin-stock', 60, 600, $admin);
        $stock = \Nfc\Inventory\setQuantity($db, $body['quantity'] ?? null, $body['expectedRevision'] ?? null);
        adminReply(200, ['ok' => true, 'stock' => $stock]);
    }
    if (($body['action'] ?? '') === 'status') {
        if (!$admin) throw new AccountError('Sign in to view orders.', 401);
        $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
        \Nfc\Accounts\rateLimit($db, 'admin-status', 120, 600, $admin);
        $result = \Nfc\Admin\updateStatus($db, $body, $admin);
        replyWithNotification($db, $body['id'], $result);
    }
    if (in_array($body['action'] ?? '', ['cancel', 'delete', 'restore'], true)) {
        if (!$admin) throw new AccountError('Sign in to view orders.', 401);
        $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
        \Nfc\Accounts\rateLimit($db, 'admin-order-action', 120, 600, $admin);
        $result = \Nfc\Admin\orderAction($db, $body, $body['action'], $admin);
        if ($body['action'] === 'cancel') replyWithNotification($db, $body['id'], $result);
        adminReply(200, $result);
    }
    if (($body['action'] ?? '') === 'retry-email') {
        if (!$admin) throw new AccountError('Sign in to view orders.', 401);
        $id = $body['id'] ?? null;
        if (!is_int($id) || $id < 1) throw new AccountError('Please check the order page.', 422);
        $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
        \Nfc\Accounts\rateLimit($db, 'admin-email-retry', 5, 300, $admin . '|' . $id);
        $notification = \Nfc\OrderNotifications\attempt($db, $id);
        if (!$notification) throw new AccountError('There is no customer email to resend.', 404);
        adminReply(200, ['ok' => true, 'notification' => $notification]);
    }
    if (($body['action'] ?? '') !== 'login') throw new AccountError('Please use the sign-in form.', 400);
    $db = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
    adminReply(200, $state(\Nfc\Admin\signIn($db, $body)));
} catch (AccountError $error) {
    if ($error->status === 429) header('Retry-After: 900');
    adminReply($error->status, ['ok' => false, 'message' => $error->getMessage()]);
} catch (Throwable $error) {
    adminReply(503, ['ok' => false, 'message' => 'Administration is temporarily unavailable.']);
}
