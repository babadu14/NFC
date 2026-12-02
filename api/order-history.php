<?php
declare(strict_types=1);

namespace Nfc\Orders;

use Nfc\Accounts\AccountError;
use PDO;
use Throwable;

require_once __DIR__ . '/order-notifications.php';

function digitalMenuPlanLabel(mixed $plan): ?string
{
    return match ($plan) {
        'image' => 'Single image menu',
        'classic' => 'Classic Multilingual Menu',
        'website' => 'Website + Multilingual Menu',
        default => null,
    };
}

function initialize(PDO $db): void
{
    $db->exec('CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        number INTEGER NOT NULL,
        request_id TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT "sending",
        fulfillment_status TEXT NOT NULL DEFAULT "reviewing",
        admin_deleted_at INTEGER,
        admin_deleted_by TEXT,
        customer_deleted_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        delivery_at INTEGER,
        total INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        details TEXT NOT NULL,
        message TEXT NOT NULL,
        subject TEXT NOT NULL,
        UNIQUE(user_id, request_id),
        UNIQUE(user_id, number)
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS orders_owner ON orders(user_id, id DESC)');
    if (!in_array('delivery_at', array_column($db->query('PRAGMA table_info(orders)')->fetchAll(), 'name'), true)) {
        try { $db->exec('ALTER TABLE orders ADD COLUMN delivery_at INTEGER'); }
        catch (\PDOException $error) {
            if (!in_array('delivery_at', array_column($db->query('PRAGMA table_info(orders)')->fetchAll(), 'name'), true)) throw $error;
        }
    }
    if (!in_array('fulfillment_status', array_column($db->query('PRAGMA table_info(orders)')->fetchAll(), 'name'), true)) {
        $db->exec('BEGIN IMMEDIATE');
        try {
            if (!in_array('fulfillment_status', array_column($db->query('PRAGMA table_info(orders)')->fetchAll(), 'name'), true)) {
                $db->exec('ALTER TABLE orders ADD COLUMN fulfillment_status TEXT NOT NULL DEFAULT "reviewing"');
                $db->exec('UPDATE orders SET fulfillment_status = CASE status WHEN "completed" THEN "delivered" WHEN "processing" THEN "gathering" ELSE "reviewing" END');
            }
            $db->exec('COMMIT');
        } catch (Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
    }
    $db->exec('CREATE TABLE IF NOT EXISTS order_status_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, admin_name TEXT NOT NULL, from_status TEXT NOT NULL, to_status TEXT NOT NULL, changed_at INTEGER NOT NULL)');
    foreach (['admin_deleted_at' => 'INTEGER', 'admin_deleted_by' => 'TEXT', 'customer_deleted_at' => 'INTEGER'] as $column => $type) {
        if (in_array($column, array_column($db->query('PRAGMA table_info(orders)')->fetchAll(), 'name'), true)) continue;
        try { $db->exec('ALTER TABLE orders ADD COLUMN ' . $column . ' ' . $type); }
        catch (\PDOException $error) {
            if (!in_array($column, array_column($db->query('PRAGMA table_info(orders)')->fetchAll(), 'name'), true)) throw $error;
        }
    }
    $db->exec('CREATE TABLE IF NOT EXISTS order_admin_actions (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, admin_name TEXT NOT NULL, action TEXT NOT NULL, happened_at INTEGER NOT NULL)');
    \Nfc\OrderNotifications\initialize($db);
}

function customerStatus(array $row): string
{
    // Email delivery and order fulfilment are separate: retrying email never resets progress.
    if (in_array($row['status'], ['sending', 'failed', 'cancelled'], true)) return $row['status'];
    $status = $row['fulfillment_status'] ?? 'reviewing';
    return in_array($status, ['reviewing', 'confirmed', 'gathering', 'ready_to_ship', 'delivered', 'cancelled'], true) ? $status : 'reviewing';
}

function historyFilter(string $view): string
{
    if (!in_array($view, ['current', 'past'], true)) throw new AccountError('Please check the order page.', 422);
    $past = '(status = "cancelled" OR (status IN ("confirmed", "processing", "completed") AND fulfillment_status IN ("delivered", "cancelled")))';
    return $view === 'past' ? $past : 'NOT ' . $past;
}

function find(PDO $db, int $userId, string $requestId): ?array
{
    $query = $db->prepare('SELECT * FROM orders WHERE user_id = ? AND request_id = ?');
    $query->execute([$userId, $requestId]);
    return $query->fetch() ?: null;
}

function contentHash(array $prepared): string
{
    $attachments = array_map(static fn(array $item): array => [$item['name'], hash('sha256', $item['data'])], $prepared['attachments']);
    $body = $prepared['body'];
    if (($prepared['digitalMenuPlan'] ?? null) === 'image') {
        // Preserve the resend hash for orders placed before this plan's label changed.
        $body = preg_replace('/\nDigital menu plan: Single image menu\n/', "\nDigital menu plan: Image Menu\n", $body, 1);
    }
    return hash('sha256', $body . "\0" . json_encode($attachments, JSON_THROW_ON_ERROR));
}

function receipt(array $row, string $requestId): array
{
    return ['ok' => true, 'body' => $row['message'], 'subject' => $row['subject'], 'requestId' => $requestId, 'originalRequestId' => $row['request_id'], 'orderNumber' => (int) $row['number'], 'orderId' => (int) $row['id']];
}

function reserve(PDO $db, int $userId, string $requestId, string $fingerprint, array $prepared): array
{
    $db->exec('BEGIN IMMEDIATE');
    try {
        $row = find($db, $userId, $requestId);
        if ($row) {
            if (!hash_equals($row['fingerprint'], $fingerprint)) throw new AccountError('Your request details changed. Please submit a new request.', 409);
            if (in_array($row['status'], ['confirmed', 'processing', 'completed', 'cancelled'], true)) { $db->exec('COMMIT'); return $row; }
            if ($row['status'] !== 'failed') throw new AccountError('This request is being checked. Please contact our team before sending it again.', 409);
            $update = $db->prepare('UPDATE orders SET status = "sending", updated_at = ? WHERE id = ? AND user_id = ?');
            $update->execute([time(), $row['id'], $userId]);
        } else {
            $query = $db->prepare('SELECT COALESCE(MAX(number), 0) + 1 FROM orders WHERE user_id = ?');
            $query->execute([$userId]); $number = (int) $query->fetchColumn();
            $details = json_encode([
                'items' => $prepared['items'], 'destination' => $prepared['destination'], 'customer' => $prepared['customer'],
                'digitalMenuRequested' => ($prepared['digitalMenuRequested'] ?? false) === true,
                'digitalMenuPlan' => $prepared['digitalMenuPlan'] ?? null,
                'moreDetails' => $prepared['moreDetails'] ?? '',
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            $insert = $db->prepare('INSERT INTO orders(user_id, number, request_id, fingerprint, content_hash, status, created_at, updated_at, total, quantity, details, message, subject) VALUES (?, ?, ?, ?, ?, "sending", ?, ?, ?, ?, ?, ?, ?)');
            $insert->execute([$userId, $number, $requestId, $fingerprint, contentHash($prepared), time(), time(), $prepared['total'], $prepared['quantity'], $details, $prepared['body'], $prepared['subject']]);
        }
        $row = find($db, $userId, $requestId);
        $db->exec('COMMIT');
        return $row;
    } catch (Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
}

function setStatus(PDO $db, int $userId, string $requestId, string $status): array
{
    if (!in_array($status, ['confirmed', 'failed'], true)) throw new \InvalidArgumentException('Invalid order status.');
    $query = $db->prepare('UPDATE orders SET status = ?, updated_at = ? WHERE user_id = ? AND request_id = ?');
    $query->execute([$status, time(), $userId, $requestId]);
    return find($db, $userId, $requestId);
}

function history(PDO $db, int $userId, int $after = 0, string $view = 'current'): array
{
    $statusFilter = historyFilter($view);
    $query = $db->prepare('SELECT id, number, status, fulfillment_status, created_at, delivery_at, total, quantity, details FROM orders WHERE user_id = ? AND customer_deleted_at IS NULL AND (? = 0 OR id > ?) AND ' . $statusFilter . ' ORDER BY id ASC LIMIT 21');
    $query->bindValue(1, $userId, PDO::PARAM_INT);
    $query->bindValue(2, $after, PDO::PARAM_INT);
    $query->bindValue(3, $after, PDO::PARAM_INT);
    $query->execute();
    $rows = $query->fetchAll(); $more = count($rows) > 20;
    $rows = array_slice($rows, 0, 20); $orders = [];
    foreach ($rows as $row) {
        $details = json_decode($row['details'], true, 16, JSON_THROW_ON_ERROR);
        $status = customerStatus($row);
        $orders[] = ['id' => (int) $row['id'], 'number' => (int) $row['number'], 'status' => $status, 'canDelete' => in_array($status, ['delivered', 'cancelled'], true), 'orderedAt' => gmdate('c', (int) $row['created_at']), 'deliveryAt' => $row['delivery_at'] ? gmdate('c', (int) $row['delivery_at']) : null, 'total' => (int) $row['total'], 'quantity' => (int) $row['quantity'], 'items' => $details['items'], 'destination' => $details['destination'], 'customer' => $details['customer']];
    }
    return ['ok' => true, 'orders' => $orders, 'nextCursor' => $more ? (int) end($rows)['id'] : null];
}

function deleteFromHistory(PDO $db, int $userId, mixed $id): array
{
    if (!is_int($id) || $id < 1) throw new AccountError('Please check the order page.', 422);
    $db->exec('BEGIN IMMEDIATE');
    try {
        $query = $db->prepare('SELECT status, fulfillment_status, customer_deleted_at FROM orders WHERE id = ? AND user_id = ?');
        $query->execute([$id, $userId]); $row = $query->fetch();
        if (!$row) throw new AccountError('This order could not be found.', 404);
        if (!in_array(customerStatus($row), ['delivered', 'cancelled'], true)) throw new AccountError('Only past orders can be deleted.', 409);
        // Only the customer's history changes. Admin records, numbering and notifications are retained.
        $update = $db->prepare('UPDATE orders SET customer_deleted_at = ? WHERE id = ? AND user_id = ? AND customer_deleted_at IS NULL');
        $update->execute([time(), $id, $userId]);
        $db->exec('COMMIT');
        return ['ok' => true, 'deletedOrderId' => $id];
    } catch (Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
}
