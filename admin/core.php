<?php
declare(strict_types=1);

namespace Nfc\Admin;

use Nfc\Accounts\AccountError;
use PDO;

require_once dirname(__DIR__) . '/api/account-core.php';
require_once dirname(__DIR__) . '/api/names.php';

function credentials(): array
{
    $records = require __DIR__ . '/credentials.php';
    if (!is_array($records) || array_keys($records) !== ['Kajaia', 'Managadze']) {
        throw new AccountError('Administration is temporarily unavailable.', 503);
    }
    foreach ($records as $hash) {
        if (!is_string($hash) || (password_get_info($hash)['algoName'] ?? 'unknown') === 'unknown') {
            throw new AccountError('Administration is temporarily unavailable.', 503);
        }
    }
    return $records;
}

function startSession(): bool
{
    $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    $local = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
    if (!$secure && !$local) throw new AccountError('Use the secure website to sign in.', 426);
    session_name('nfc_admin_session');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_set_cookie_params(['httponly' => true, 'secure' => $secure, 'samesite' => 'Strict', 'path' => '/admin']);
    if (!session_start()) throw new AccountError('Administration is temporarily unavailable.', 503);
    if (!isset($_SESSION['admin_csrf'])) $_SESSION['admin_csrf'] = bin2hex(random_bytes(32));
    return $secure;
}

function signOut(): void
{
    $_SESSION = [];
    if (!session_regenerate_id(true)) throw new AccountError('Please refresh the page and try again.', 503);
    $_SESSION['admin_csrf'] = bin2hex(random_bytes(32));
}

function currentAdmin(): ?string
{
    $name = $_SESSION['admin_name'] ?? null;
    if (!is_string($name)) return null;
    $records = credentials();
    if (!isset($records[$name]) || time() - ($_SESSION['admin_login_at'] ?? 0) > 14400 || time() - ($_SESSION['admin_seen_at'] ?? 0) > 1800 || !hash_equals(hash('sha256', $records[$name]), $_SESSION['admin_credential'] ?? '')) {
        signOut();
        return null;
    }
    $_SESSION['admin_seen_at'] = time();
    return $name;
}

function signIn(PDO $db, array $body): string
{
    \Nfc\Accounts\rateLimit($db, 'admin-login-ip', 20, 900);
    $name = is_string($body['username'] ?? null) ? trim($body['username']) : '';
    $password = $body['password'] ?? null;
    if (strlen($name) > 80 || !is_string($password) || strlen($password) > 1024) {
        throw new AccountError('The username or password is incorrect.', 401);
    }
    \Nfc\Accounts\rateLimit($db, 'admin-login-name', 8, 900, strtolower($name));
    $records = credentials();
    // Unknown names still perform a full password check.
    $valid = password_verify($password, $records[$name] ?? $records['Kajaia']);
    if (!isset($records[$name]) || !$valid) throw new AccountError('The username or password is incorrect.', 401);
    if (!session_regenerate_id(true)) throw new AccountError('Please refresh the page and try again.', 503);
    $_SESSION = ['admin_name' => $name, 'admin_login_at' => time(), 'admin_seen_at' => time(), 'admin_credential' => hash('sha256', $records[$name]), 'admin_csrf' => bin2hex(random_bytes(32))];
    return $name;
}

function viewFilter(string $view): string
{
    return $view === 'deleted' ? 'admin_deleted_at IS NOT NULL' : 'admin_deleted_at IS NULL AND ' . \Nfc\Orders\historyFilter($view);
}

function counts(PDO $db): array
{
    $counts = [];
    foreach (['current', 'past', 'deleted'] as $view) $counts[$view] = (int) $db->query('SELECT COUNT(*) FROM orders WHERE ' . viewFilter($view))->fetchColumn();
    return $counts;
}

function orders(PDO $db, int $after, string $view = 'current', string $search = '', string $searchBy = 'customer', string $sort = 'oldest', string $minimum = '', string $maximum = ''): array
{
    $filter = viewFilter($view);
    $search = trim($search);
    $parameters = [];
    $sorting = ['oldest' => ['created_at', 'ASC'], 'newest' => ['created_at', 'DESC'], 'price_asc' => ['total', 'ASC'], 'price_desc' => ['total', 'DESC']];
    if (!in_array($searchBy, ['customer', 'id', 'date'], true) || !isset($sorting[$sort])) throw new AccountError('Choose valid search filters.', 422);
    if (preg_match('/^.{0,120}$/usD', $search) !== 1 || preg_match('/[\x00-\x1F\x7F]/', $search)) throw new AccountError('Enter a customer name of up to 120 characters.', 422);
    if ($search !== '' && $searchBy === 'customer') {
        $db->sqliteCreateFunction('nfc_customer_matches', static function (string $details, string $needle): int {
            $customer = json_decode($details, true, 16)['customer'] ?? [];
            return is_string($customer['name'] ?? null) && \Nfc\Names\matches($customer['name'], $needle) ? 1 : 0;
        }, 2, PDO::SQLITE_DETERMINISTIC);
        $filter .= ' AND nfc_customer_matches(details, :search) = 1';
        $parameters[':search'] = $search;
    } elseif ($search !== '' && $searchBy === 'id') {
        if (!preg_match('/^(?:HRF)?([1-9][0-9]*)(?:C)?$/iD', $search, $match) || filter_var($match[1], FILTER_VALIDATE_INT) === false) throw new AccountError('Enter a valid order ID, such as HRF1C.', 422);
        $filter .= ' AND id = :order_id'; $parameters[':order_id'] = (int) $match[1];
    } elseif ($search !== '') {
        $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $search, new \DateTimeZone('Asia/Tbilisi'));
        if (!$date || $date->format('Y-m-d') !== $search) throw new AccountError('Choose a valid order date.', 422);
        $filter .= ' AND created_at >= :day_start AND created_at < :day_end';
        $parameters[':day_start'] = $date->getTimestamp(); $parameters[':day_end'] = $date->modify('+1 day')->getTimestamp();
    }
    foreach (['minimum' => $minimum, 'maximum' => $maximum] as $bound => $value) {
        if ($value === '') continue;
        if (!preg_match('/^(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,2})?$/D', $value)) throw new AccountError('Enter a valid price range.', 422);
        $filter .= ' AND total ' . ($bound === 'minimum' ? '>=' : '<=') . ' CAST(:' . $bound . ' AS REAL)';
        $parameters[':' . $bound] = $value;
    }
    if ($minimum !== '' && $maximum !== '' && (float) $minimum > (float) $maximum) throw new AccountError('Enter a valid price range.', 422);
    [$column, $direction] = $sorting[$sort];
    $cursorFilter = ''; $cursorParameters = [];
    if ($after > 0) {
        $anchor = $db->prepare('SELECT ' . $column . ' FROM orders WHERE id = ?'); $anchor->execute([$after]); $value = $anchor->fetchColumn();
        if ($value === false) throw new AccountError('Please refresh the page and try again.', 422);
        $comparison = $direction === 'ASC' ? '>' : '<';
        $cursorFilter = ' AND (' . $column . ' ' . $comparison . ' :cursor_value OR (' . $column . ' = :cursor_value AND id ' . $comparison . ' :after))';
        $cursorParameters = [':cursor_value' => (int) $value, ':after' => $after];
    }
    $query = $db->prepare('SELECT id, number, status, fulfillment_status, admin_deleted_at, created_at, delivery_at, total, quantity, details FROM orders WHERE ' . $filter . $cursorFilter . ' ORDER BY ' . $column . ' ' . $direction . ', id ' . $direction . ' LIMIT 51');
    foreach ($parameters + $cursorParameters as $key => $value) $query->bindValue($key, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
    $query->execute();
    $rows = $query->fetchAll();
    $more = count($rows) > 50;
    $rows = array_slice($rows, 0, 50);
    $orders = [];
    foreach ($rows as $row) {
        $details = json_decode($row['details'], true, 16, JSON_THROW_ON_ERROR);
        $customer = $details['customer'];
        $customer['address'] = \Nfc\Accounts\formatAddress($customer['address'] ?? '');
        $status = \Nfc\Orders\customerStatus($row); $deleted = $row['admin_deleted_at'] !== null;
        $accepted = in_array($row['status'], ['confirmed', 'processing', 'completed'], true);
        $past = in_array($status, ['delivered', 'cancelled'], true);
        $digitalMenuRequested = ($details['digitalMenuRequested'] ?? false) === true;
        $orders[] = ['id' => (int) $row['id'], 'number' => (int) $row['number'], 'status' => $status, 'notification' => \Nfc\OrderNotifications\latest($db, (int) $row['id']), 'canUpdate' => !$deleted && $accepted && $status !== 'cancelled', 'canCancel' => !$deleted && $accepted && !$past, 'canDelete' => !$deleted && $past, 'deleted' => $deleted, 'orderedAt' => gmdate('c', (int) $row['created_at']), 'deliveryAt' => $row['delivery_at'] ? gmdate('c', (int) $row['delivery_at']) : null, 'total' => (int) $row['total'], 'quantity' => (int) $row['quantity'], 'items' => $details['items'], 'destination' => $details['destination'], 'customer' => $customer,
            'digitalMenuRequested' => $digitalMenuRequested,
            'digitalMenuPlanLabel' => $digitalMenuRequested ? \Nfc\Orders\digitalMenuPlanLabel($details['digitalMenuPlan'] ?? null) : null,
            'moreDetails' => $details['moreDetails'] ?? ''];
    }
    $count = $db->prepare('SELECT COUNT(*) FROM orders WHERE ' . $filter);
    foreach ($parameters as $key => $value) $count->bindValue($key, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
    $count->execute();
    return ['ok' => true, 'orders' => $orders, 'total' => (int) $count->fetchColumn(), 'nextCursor' => $more ? (int) end($rows)['id'] : null, 'stock' => \Nfc\Inventory\current($db)];
}

function updateStatus(PDO $db, array $body, string $admin): array
{
    $id = $body['id'] ?? null; $status = $body['status'] ?? null; $expected = $body['expectedStatus'] ?? null;
    $allowed = ['reviewing', 'confirmed', 'gathering', 'ready_to_ship', 'delivered'];
    if (!is_int($id) || $id < 1 || !is_string($status) || !in_array($status, $allowed, true) || !is_string($expected) || !in_array($expected, $allowed, true)) throw new AccountError('Choose a valid order status.', 422);
    $db->exec('BEGIN IMMEDIATE');
    try {
        $query = $db->prepare('SELECT id, status, fulfillment_status, delivery_at, admin_deleted_at, quantity FROM orders WHERE id = ?');
        $query->execute([$id]); $row = $query->fetch();
        if (!$row) throw new AccountError('This order could not be found.', 404);
        if (!in_array($row['status'], ['confirmed', 'processing', 'completed'], true)) throw new AccountError('This order has not been sent successfully yet.', 409);
        $previous = \Nfc\Orders\customerStatus($row);
        if ($row['admin_deleted_at'] !== null || $previous === 'cancelled') throw new AccountError('This order is no longer editable.', 409);
        if ($previous !== $expected) throw new AccountError('This order changed. Refresh the orders and try again.', 409);
        $delivery = $row['delivery_at'];
        if ($status !== $previous) {
            if ($previous === 'reviewing') {
                if ($status !== 'confirmed') throw new AccountError('Confirm this order before changing its fulfillment status.', 409);
                \Nfc\Inventory\deductOnConfirmation($db, $id, (int) $row['quantity']);
            }
            $now = time(); $delivery = $status === 'delivered' ? $now : null;
            $update = $db->prepare('UPDATE orders SET fulfillment_status = ?, delivery_at = ?, updated_at = ? WHERE id = ?');
            $update->execute([$status, $delivery, $now, $id]);
            $audit = $db->prepare('INSERT INTO order_status_changes(order_id,admin_name,from_status,to_status,changed_at) VALUES(?,?,?,?,?)');
            $audit->execute([$id, $admin, $previous, $status, $now]);
            \Nfc\OrderNotifications\queue($db, $id, (int) $db->lastInsertId(), $status);
        }
        $counts = counts($db);
        $notification = \Nfc\OrderNotifications\latest($db, $id);
        $stock = \Nfc\Inventory\current($db);
        $db->exec('COMMIT');
        return ['ok' => true, 'order' => ['id' => $id, 'status' => $status, 'deliveryAt' => $delivery ? gmdate('c', (int) $delivery) : null], 'notification' => $notification, 'counts' => $counts, 'stock' => $stock];
    } catch (\Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
}

function orderAction(PDO $db, array $body, string $action, string $admin): array
{
    $id = $body['id'] ?? null; $expected = $body['expectedStatus'] ?? null;
    if (!is_int($id) || $id < 1 || !is_string($expected) || !in_array($expected, ['reviewing', 'confirmed', 'gathering', 'ready_to_ship', 'delivered', 'cancelled'], true) || !in_array($action, ['cancel', 'delete', 'restore'], true)) throw new AccountError('Please check the order page.', 422);
    $db->exec('BEGIN IMMEDIATE');
    try {
        $query = $db->prepare('SELECT id, status, fulfillment_status, delivery_at, admin_deleted_at FROM orders WHERE id = ?');
        $query->execute([$id]); $row = $query->fetch();
        if (!$row) throw new AccountError('This order could not be found.', 404);
        $status = \Nfc\Orders\customerStatus($row);
        if ($status !== $expected) throw new AccountError('This order changed. Refresh the orders and try again.', 409);
        $deleted = $row['admin_deleted_at'] !== null; $delivery = $row['delivery_at']; $now = time();
        $past = in_array($status, ['delivered', 'cancelled'], true);
        if ($action === 'cancel') {
            if ($deleted || $past || !in_array($row['status'], ['confirmed', 'processing', 'completed'], true)) throw new AccountError('Only pending orders can be cancelled.', 409);
            \Nfc\Inventory\restoreOnCancellation($db, $id);
            $update = $db->prepare('UPDATE orders SET fulfillment_status = "cancelled", delivery_at = NULL, updated_at = ? WHERE id = ?');
            $update->execute([$now, $id]);
            $audit = $db->prepare('INSERT INTO order_status_changes(order_id,admin_name,from_status,to_status,changed_at) VALUES(?,?,?,?,?)');
            $audit->execute([$id, $admin, $status, 'cancelled', $now]); $status = 'cancelled'; $delivery = null;
            \Nfc\OrderNotifications\queue($db, $id, (int) $db->lastInsertId(), 'cancelled');
        } elseif ($action === 'delete') {
            if ($deleted || !$past) throw new AccountError('Only past orders can be deleted.', 409);
            $update = $db->prepare('UPDATE orders SET admin_deleted_at = ?, admin_deleted_by = ? WHERE id = ?');
            $update->execute([$now, $admin, $id]); $deleted = true;
        } else {
            if (!$deleted) throw new AccountError('This order is not deleted.', 409);
            $update = $db->prepare('UPDATE orders SET admin_deleted_at = NULL, admin_deleted_by = NULL WHERE id = ?');
            $update->execute([$id]); $deleted = false;
        }
        $audit = $db->prepare('INSERT INTO order_admin_actions(order_id,admin_name,action,happened_at) VALUES(?,?,?,?)');
        $audit->execute([$id, $admin, $action, $now]);
        $counts = counts($db); $notification = $action === 'cancel' ? \Nfc\OrderNotifications\latest($db, $id) : null;
        $stock = \Nfc\Inventory\current($db);
        $db->exec('COMMIT');
        return ['ok' => true, 'order' => ['id' => $id, 'status' => $status, 'deliveryAt' => $delivery ? gmdate('c', (int) $delivery) : null, 'deleted' => $deleted], 'notification' => $notification, 'counts' => $counts, 'stock' => $stock];
    } catch (\Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
}
