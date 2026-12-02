<?php
declare(strict_types=1);

namespace Nfc\OrderNotifications;

use PDO;
use Throwable;

require_once __DIR__ . '/mail.php';
require_once __DIR__ . '/names.php';

function initialize(PDO $db): void
{
    $db->exec('CREATE TABLE IF NOT EXISTS order_notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        change_id INTEGER NOT NULL UNIQUE,
        status TEXT NOT NULL,
        recipient TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        message_id TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT "pending",
        attempts INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        last_attempt_at INTEGER,
        sent_at INTEGER
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS order_notification_owner ON order_notifications(order_id,id DESC)');
}

function summary(array $row): array
{
    $state = $row['state'];
    // An interrupted SMTP operation is never blindly retried: the provider may have accepted it.
    if ($state === 'sending' && (int) $row['last_attempt_at'] < time() - 120) $state = 'uncertain';
    return ['id' => (int) $row['id'], 'state' => $state, 'canRetry' => in_array($state, ['pending', 'failed'], true)];
}

function latest(PDO $db, int $orderId): ?array
{
    $query = $db->prepare('SELECT id,state,last_attempt_at FROM order_notifications WHERE order_id = ? ORDER BY id DESC LIMIT 1');
    $query->execute([$orderId]); $row = $query->fetch();
    return $row ? summary($row) : null;
}

function message(PDO $db, int $orderId, string $status): array
{
    $labels = ['reviewing' => 'Being reviewed', 'confirmed' => 'Confirmed', 'gathering' => 'Gathering', 'ready_to_ship' => 'Ready to Ship', 'delivered' => 'Delivered', 'cancelled' => 'Cancelled'];
    if (!isset($labels[$status])) throw new \InvalidArgumentException('Invalid notification status.');
    $query = $db->prepare('SELECT id,delivery_at,details FROM orders WHERE id = ?');
    $query->execute([$orderId]); $order = $query->fetch();
    if (!$order) throw new \RuntimeException('Order not found.');
    $customer = json_decode($order['details'], true, 16, JSON_THROW_ON_ERROR)['customer'];
    $recipient = is_string($customer['email'] ?? null) ? $customer['email'] : '';
    $name = is_string($customer['name'] ?? null) ? $customer['name'] : '';
    $english = $labels[$status]; $id = 'HRF' . (int) $order['id'] . 'C';
    $sentences = [
        'reviewing' => ['is being confirmed.', 'მოწმდება.'],
        'confirmed' => ['has been confirmed.', 'დადასტურებულია.'],
        'gathering' => ['is being gathered.', 'კომპლექტდება.'],
        'ready_to_ship' => ['is ready to be shipped.', 'მზადაა გასაგზავნად.'],
        'delivered' => ['has been delivered.', 'მიწოდებულია.'],
        'cancelled' => ['has been cancelled.', 'გაუქმებულია.']
    ];
    $subject = 'NFC Tbilisi — Order ID: ' . $id . ' — ' . $english;
    $ge = ['გამარჯობა, ' . \Nfc\Names\display($name) . '.', '', 'თქვენი შეკვეთა ID: ' . $id . ' ' . $sentences[$status][1]];
    $en = ['Hello ' . $name . ',', '', 'Your order with ID: ' . $id . ' ' . $sentences[$status][0]];
    if ($status === 'delivered' && $order['delivery_at']) {
        $date = (new \DateTimeImmutable('@' . $order['delivery_at']))->setTimezone(new \DateTimeZone('Asia/Tbilisi'))->format('d.m.Y H:i');
        $ge[] = 'მიწოდების დრო: ' . $date . ' (თბილისის დრო)'; $en[] = 'Delivered at: ' . $date . ' (Tbilisi time)';
    }
    $ge[] = ''; $ge[] = 'შეკვეთის ნახვა: https://nfctbilisi.ge/profile/';
    $en[] = ''; $en[] = 'View your order: https://nfctbilisi.ge/profile/';
    $body = implode("\n", $ge) . "\n\n———\n\n" . implode("\n", $en) . "\n\nNFC Tbilisi";
    return ['recipient' => $recipient, 'subject' => $subject, 'body' => $body];
}

function queue(PDO $db, int $orderId, int $changeId, string $status): void
{
    $message = message($db, $orderId, $status);
    // A newer status replaces unsent notifications for older progress.
    $obsolete = $db->prepare('UPDATE order_notifications SET state = "superseded" WHERE order_id = ? AND state IN ("pending","failed")');
    $obsolete->execute([$orderId]);
    $insert = $db->prepare('INSERT INTO order_notifications(order_id,change_id,status,recipient,subject,body,message_id,state,created_at) VALUES(?,?,?,?,?,?,?,?,?)');
    $insert->execute([$orderId, $changeId, $status, $message['recipient'], $message['subject'], $message['body'], '<nfc-status-' . bin2hex(random_bytes(16)) . '@nfctbilisi.ge>', filter_var($message['recipient'], FILTER_VALIDATE_EMAIL) ? 'pending' : 'failed', time()]);
}

function sendLatest(PDO $db, int $orderId, bool &$claimed): ?array
{
    $claimed = false;
    $db->exec('BEGIN IMMEDIATE');
    try {
        $query = $db->prepare('SELECT * FROM order_notifications WHERE order_id = ? ORDER BY id DESC LIMIT 1');
        $query->execute([$orderId]); $row = $query->fetch();
        if (!$row || !in_array($row['state'], ['pending', 'failed'], true)) { $db->exec('COMMIT'); return $row ? summary($row) : null; }
        $active = $db->prepare('SELECT id FROM order_notifications WHERE order_id = ? AND state = "sending" AND id <> ? LIMIT 1');
        $active->execute([$orderId, $row['id']]);
        if ($active->fetch()) { $db->exec('COMMIT'); return summary($row); }
        // Refresh old unsent templates without changing their recipient or stable Message-ID.
        $message = message($db, $orderId, $row['status']);
        $row['subject'] = $message['subject']; $row['body'] = $message['body'];
        $claim = $db->prepare('UPDATE order_notifications SET state = "sending", attempts = attempts + 1, last_attempt_at = ?, subject = ?, body = ? WHERE id = ?');
        $claim->execute([time(), $row['subject'], $row['body'], $row['id']]); $db->exec('COMMIT');
        $claimed = true;
    } catch (Throwable $error) { $db->exec('ROLLBACK'); throw $error; }
    $sent = false;
    try {
        $config = \Nfc\Mail\configuration();
        if (!\Nfc\Mail\configured($config) || !filter_var($row['recipient'], FILTER_VALIDATE_EMAIL)) throw new \RuntimeException('Email is not configured.');
        $mail = \Nfc\Mail\mailer($config); $mail->addAddress($row['recipient']);
        $mail->Subject = $row['subject']; $mail->Body = $row['body']; $mail->MessageID = $row['message_id'];
        \Nfc\Mail\withoutSessionLock(static fn() => $mail->send()); $sent = true;
    } catch (Throwable $error) { /* SMTP details and private credentials are never exposed to admin or customer responses. */ }
    $finish = $db->prepare('UPDATE order_notifications SET state = ?, sent_at = ? WHERE id = ? AND state = "sending"');
    $finish->execute([$sent ? 'sent' : 'failed', $sent ? time() : null, $row['id']]);
    return latest($db, $orderId);
}

function attempt(PDO $db, int $orderId): ?array
{
    try {
        $claimed = false;
        do {
            $notification = sendLatest($db, $orderId, $claimed);
            // A newer notification may have queued while this request held the send claim.
        } while ($claimed && ($notification['state'] ?? null) === 'pending');
        return $notification;
    }
    catch (Throwable $error) { return ['id' => null, 'state' => 'uncertain', 'canRetry' => false]; }
}
