<?php
declare(strict_types=1);

namespace Nfc\Contact;

use InvalidArgumentException;
use JsonException;
use Nfc\Accounts;
use Nfc\Accounts\AccountError;
use Nfc\Attachments;
use Nfc\Mail;
use Throwable;

require_once __DIR__ . '/account-core.php';
require_once __DIR__ . '/mail.php';
require_once __DIR__ . '/reference-attachment.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const MAX_MESSAGE_BYTES = 20000;

function respond(int $status, string $message = ''): never
{
    http_response_code($status);
    echo json_encode(['ok' => $status === 200, 'message' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, 'Use the contact form to send a message.');
}

$secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
$local = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
if (!$secure && !$local) respond(426, 'Use the secure contact page to send a message.');

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$expectedOrigin = ($secure ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site' || ($origin !== '' && strcasecmp($origin, $expectedOrigin) !== 0)) {
    respond(403, 'Please reload the page and try again.');
}

$contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0]));
if ($contentType !== 'application/json') respond(415, 'Use the contact form to send a message.');

$maximumBytes = MAX_MESSAGE_BYTES + Attachments\maximumEncodedBytes();
$sizeError = 'Your message or attachment is too large.';
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $maximumBytes) respond(413, $sizeError);

try {
    $raw = file_get_contents('php://input', false, null, 0, $maximumBytes + 1);
    if ($raw === false || strlen($raw) > $maximumBytes) respond(413, $sizeError);
    $bodyBytes = strlen($raw);
    $data = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
    unset($raw);
    if (!is_array($data)) respond(422, 'Check your email and message.');
    $hasAttachment = array_key_exists('referenceAttachment', $data);
    if (!$hasAttachment && $bodyBytes > MAX_MESSAGE_BYTES) respond(413, 'Your message is too long.');
    if (($data['website'] ?? '') !== '') respond(200);

    $name = Accounts\text($data, 'name', 100, false);
    $email = Accounts\email($data);
    $topic = match ($data['topic'] ?? '') {
        'cards' => 'NFC cards',
        'menus' => 'Digital menus',
        'orders' => 'Existing order',
        '', 'other' => 'General inquiry',
        default => null,
    };
    $message = $data['message'] ?? '';
    if ($topic === null) respond(422, 'Choose a topic from the list.');
    if (!is_string($message) || preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/', $message)) respond(422, 'Check your message.');
    $message = trim(str_replace(["\r\n", "\r"], "\n", $message));
    if (!preg_match('/\S/u', $message)) respond(422, 'Write a message before sending.');
    if (preg_match_all('/./us', $message) > 3000) respond(422, 'Your message is too long.');
} catch (AccountError $error) {
    respond(422, $error->field === 'email' ? 'Enter a valid email address.' : 'Check the name you entered.');
} catch (JsonException) {
    respond(422, 'Check your email and message.');
}

$failure = 'We couldn’t send your message. Please try again.';
try {
    $config = Mail\configuration();
    if (!Mail\configured($config)) respond(503, $failure);

    $db = Accounts\database(Accounts\configuration());
    Accounts\rateLimit($db, 'contact-message-ip', 6, 900);
    Accounts\rateLimit($db, 'contact-message-total', 120, 3600, '', true);

    $attachment = $hasAttachment ? Attachments\prepareReferenceAttachment($data['referenceAttachment']) : null;
    unset($data);
    $mail = Mail\mailer($config);
    $mail->addAddress('nikolozkajaia@gmail.com', 'Nikoloz Kajaia');
    $mail->addAddress('andriamanagadze7@gmail.com', 'Andria Managadze');
    $mail->addReplyTo($email, $name);
    $mail->Subject = 'Website contact — ' . $topic;
    $nameLine = $name === '' ? '' : "Name: {$name}\n";
    $mail->Body = "{$nameLine}Email: {$email}\nTopic: {$topic}\n\n{$message}";
    if ($attachment !== null) {
        $mail->addStringAttachment($attachment['data'], $attachment['name'], 'base64', $attachment['type']);
    }
    $mail->send();
} catch (InvalidArgumentException $error) {
    respond(422, $error->getMessage());
} catch (AccountError $error) {
    if ($error->status === 429) respond(429, 'Too many attempts. Please wait a few minutes and try again.');
    respond(503, $failure);
} catch (Throwable) {
    error_log('NFC Tbilisi contact email could not be sent.');
    respond(502, $failure);
}

respond(200);
