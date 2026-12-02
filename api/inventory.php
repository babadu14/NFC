<?php
declare(strict_types=1);

namespace Nfc\Inventory;

use Nfc\Accounts\AccountError;
use PDO;

function initialize(PDO $db): void
{
    $db->exec('CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        quantity INTEGER NOT NULL CHECK (quantity >= 0),
        revision INTEGER NOT NULL
    )');
    if (!$db->query('SELECT 1 FROM inventory WHERE id = 1')->fetchColumn()) {
        $db->exec('INSERT INTO inventory (id, quantity, revision) VALUES (1, 98, 1)
            ON CONFLICT (id) DO NOTHING');
    }
    $db->exec('CREATE TABLE IF NOT EXISTS inventory_order_deductions (
        order_id INTEGER PRIMARY KEY,
        quantity INTEGER NOT NULL CHECK (quantity > 0)
    )');
}

function current(PDO $db): array
{
    $row = $db->query('SELECT quantity, revision FROM inventory WHERE id = 1')->fetch();
    return $row ? ['quantity' => (int) $row['quantity'], 'revision' => (int) $row['revision']]
        : ['quantity' => null, 'revision' => 0];
}

function setQuantity(PDO $db, mixed $quantity, mixed $expectedRevision): array
{
    if (!is_int($quantity) || $quantity < 0 || $quantity > 999999999 || !is_int($expectedRevision) || $expectedRevision < 0) {
        throw new AccountError('Enter a whole stock quantity from 0 to 999,999,999.', 422);
    }

    $db->exec('BEGIN IMMEDIATE');
    try {
        $stock = current($db);
        if ($stock['revision'] !== $expectedRevision) {
            throw new AccountError('Stock changed. Check the current amount and enter it again.', 409);
        }
        if ($stock['quantity'] !== $quantity) {
            $save = $db->prepare('INSERT INTO inventory (id, quantity, revision) VALUES (1, ?, 1)
                ON CONFLICT (id) DO UPDATE SET quantity = excluded.quantity, revision = inventory.revision + 1');
            $save->execute([$quantity]);
            $stock = current($db);
        }
        $db->exec('COMMIT');
        return $stock;
    } catch (\Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }
}

// Called inside the transaction that saves the order status and its audit entry.
function deductOnConfirmation(PDO $db, int $orderId, int $quantity): void
{
    $confirmed = $db->prepare('SELECT 1 FROM order_status_changes WHERE order_id = ? AND to_status = ? LIMIT 1');
    $confirmed->execute([$orderId, 'confirmed']);
    if ($confirmed->fetchColumn()) return;

    $stock = current($db);
    if ($stock['quantity'] === null) throw new AccountError('Set the stock quantity before confirming an order.', 409);
    if ($quantity < 1 || $stock['quantity'] < $quantity) {
        throw new AccountError('There is not enough stock to confirm this order.', 409);
    }

    $deduct = $db->prepare('UPDATE inventory SET quantity = quantity - ?, revision = revision + 1 WHERE id = 1');
    $deduct->execute([$quantity]);
    $record = $db->prepare('INSERT INTO inventory_order_deductions (order_id, quantity) VALUES (?, ?)');
    $record->execute([$orderId, $quantity]);
}

// Called inside the same transaction that cancels the order.
function restoreOnCancellation(PDO $db, int $orderId): void
{
    $deduction = $db->prepare('SELECT quantity FROM inventory_order_deductions WHERE order_id = ?');
    $deduction->execute([$orderId]);
    $quantity = $deduction->fetchColumn();
    if ($quantity === false) return;

    $restore = $db->prepare('UPDATE inventory SET quantity = quantity + ?, revision = revision + 1 WHERE id = 1');
    $restore->execute([(int) $quantity]);
    $clear = $db->prepare('DELETE FROM inventory_order_deductions WHERE order_id = ?');
    $clear->execute([$orderId]);
}
