<?php
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/mail.php';
require_once __DIR__ . '/account-core.php';
require_once __DIR__ . '/reference-attachment.php';
ini_set('display_errors', '0');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const MAX_ORDER_REQUEST_BYTES = 20 * 1024 * 1024;

function respond(int $code, array $data): never
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function field(array $source, string $key, int $maximum, bool $required = false, bool $multiline = false, ?string $errorMessage = null): string
{
    $value = $source[$key] ?? '';
    $errorMessage ??= 'Please check your ' . $key . '.';
    if (!is_string($value) || !preg_match('//u', $value)) {
        throw new InvalidArgumentException($errorMessage);
    }
    $value = trim(str_replace(["\r\n", "\r"], "\n", $value));
    $length = preg_match_all('/./us', $value);
    $controls = $multiline ? '/[\x00-\x08\x0b-\x1f\x7f]/' : '/[\x00-\x1f\x7f]/';
    if ($length > $maximum || preg_match($controls, $value) || ($required && !preg_match('/\S/u', $value))) {
        throw new InvalidArgumentException($errorMessage);
    }
    return $value;
}

function prepareRequest(array $request): array
{
    if (!is_array($request['customer'] ?? null) || !is_array($request['items'] ?? null)) {
        throw new InvalidArgumentException('Please check your request details.');
    }
    $customer = [];
    foreach (['name' => 161, 'email' => 254, 'city' => 80, 'address' => 240] as $key => $limit) {
        $customer[$key] = field($request['customer'], $key, $limit, true);
    }
    if (!filter_var($customer['email'], FILTER_VALIDATE_EMAIL)) {
        throw new InvalidArgumentException('Enter a valid email address.');
    }
    $digitalMenuRequested = ($request['digitalMenuRequested'] ?? false) === true;
    $digitalMenuPlan = null;
    $planLabel = null;
    if ($digitalMenuRequested && array_key_exists('digitalMenuPlan', $request)) {
        $digitalMenuPlan = $request['digitalMenuPlan'];
        $planLabel = \Nfc\Orders\digitalMenuPlanLabel($digitalMenuPlan);
        if ($planLabel === null) throw new InvalidArgumentException('Choose a valid digital menu plan.');
    }
    $moreDetails = field($request, 'details', 2000, false, true, 'Enter up to 2,000 characters for more details.');
    $reference = array_key_exists('referenceAttachment', $request) ? \Nfc\Attachments\prepareReferenceAttachment($request['referenceAttachment']) : null;
    $destination = field($request, 'destination', 2048, !$digitalMenuRequested);
    if ($destination !== '') {
        if (str_starts_with($destination, '//')) $destination = 'https:' . $destination;
        elseif (!preg_match('#^[a-z][a-z0-9+.-]*://#i', $destination)) {
            if (preg_match('/^[a-z][a-z0-9+.-]*:/i', $destination) && !preg_match('#^[a-z0-9.-]+:[0-9]+(?:[/?\#]|$)#i', $destination)) throw new InvalidArgumentException('Enter a valid website link.');
            $destination = 'https://' . $destination;
        }
        if (!filter_var($destination, FILTER_VALIDATE_URL) || !in_array(strtolower((string) parse_url($destination, PHP_URL_SCHEME)), ['http', 'https'], true)) {
            throw new InvalidArgumentException('Enter a valid website link.');
        }
        if (parse_url($destination, PHP_URL_USER) !== null || parse_url($destination, PHP_URL_PASS) !== null) throw new InvalidArgumentException('Enter a valid website link.');
    }
    $designs = [
        'google-white' => 'Google · Classic White', 'google-black' => 'Google · Midnight', 'google-blue' => 'Google · Electric Blue',
        'instagram-white' => 'Instagram · Classic White', 'instagram-black' => 'Instagram · Midnight',
        'instagram-gradient' => 'Instagram · Sunset Gradient', 'menu-black' => 'Menu · The Table Edit',
    ];
    if (count($request['items']) < 1 || count($request['items']) > 50 || !array_is_list($request['items'])) {
        throw new InvalidArgumentException('Choose between 1 and 50 card designs.');
    }
    $lines = [];
    if ($digitalMenuRequested) {
        $lines[] = 'Digital menu requested: Please contact the client about creating a digital menu.';
        if ($planLabel !== null) $lines[] = 'Digital menu plan: ' . $planLabel;
        $lines[] = '';
    }
    $lines[] = 'Cards:';
    $attachments = []; $orderedItems = []; $seen = []; $total = 0; $price = 0; $bytes = 0;
    $money = static fn(int $amount): string => number_format($amount, 0, '.', ',') . ' ₾';
    foreach ($request['items'] as $index => $item) {
        if (!is_array($item)) throw new InvalidArgumentException('Please check your selected cards.');
        $id = field($item, 'id', 80, true);
        $quantity = $item['quantity'] ?? null;
        $backing = $item['backing'] ?? null;
        if (isset($seen[$id]) || !is_int($quantity) || $quantity < 1 || $quantity > 1000 || !in_array($backing, ['with', 'without'], true)) {
            throw new InvalidArgumentException('Choose a quantity from 1 to 1,000 and a backing for each card.');
        }
        $seen[$id] = true;
        if (($item['kind'] ?? '') === 'ready') {
            $design = $item['designId'] ?? '';
            if (!is_string($design) || !isset($designs[$design]) || $id !== 'ready-' . $design) {
                throw new InvalidArgumentException('Choose an available card design.');
            }
            $name = $designs[$design];
            $unit = $quantity >= 35 ? 18 : ($quantity >= 20 ? 20 : ($quantity >= 10 ? 22 : 25));
        } elseif (($item['kind'] ?? '') === 'custom' && preg_match('/^custom-[a-f0-9]{16}$/D', $id)) {
            $name = field($item, 'name', 80, true);
            $unit = $quantity >= 20 ? 30 : 35;
            $encoded = $item['png'] ?? null;
            if (!is_string($encoded) || strlen($encoded) > 5600000) {
                throw new InvalidArgumentException('A custom design is missing or too large. Please add it again.');
            }
            $png = base64_decode($encoded, true);
            $dimensions = $png === false ? false : @getimagesizefromstring($png);
            if ($png === false || strlen($png) > 4 * 1024 * 1024 || !str_starts_with($png, "\x89PNG\r\n\x1a\n") || !$dimensions || $dimensions[2] !== IMAGETYPE_PNG || $dimensions[0] > 4096 || $dimensions[1] > 4096) {
                throw new InvalidArgumentException('A custom design is not a valid PNG. Please add it again.');
            }
            $bytes += strlen($png);
            if ($bytes > 8 * 1024 * 1024) throw new InvalidArgumentException('The custom designs exceed 8 MB. Please send fewer designs in one request.');
            $attachments[] = ['name' => 'nfc-' . $id . '.png', 'data' => $png, 'type' => 'image/png'];
        } else {
            throw new InvalidArgumentException('Please check your selected cards.');
        }
        $total += $quantity; $price += $unit * $quantity;
        $orderedItems[] = ['id' => $id, 'kind' => $item['kind'], 'name' => $name, 'quantity' => $quantity, 'backing' => $backing, 'unitPrice' => $unit, 'subtotal' => $unit * $quantity];
        $lines[] = ($index + 1) . '. ' . $name;
        $lines[] = '   Quantity: ' . $quantity;
        $lines[] = '   Backing: ' . ($backing === 'without' ? 'Without adhesive backing' : 'With 3M adhesive backing');
        $lines[] = '   Price per card: ' . $money($unit);
        $lines[] = '';
    }
    array_push($lines, 'Total quantity: ' . $total, 'Total card price: ' . $money($price));
    if ($destination !== '') $lines[] = 'Tap destination: ' . $destination;
    if ($moreDetails !== '') array_push($lines, '', 'More details:', $moreDetails);
    if ($reference !== null) $attachments[] = $reference;
    array_push($lines, '', 'Name: ' . $customer['name'], 'Email: ' . $customer['email'], 'City: ' . $customer['city'], 'Address: ' . $customer['address']);
    return [
        'body' => implode("\n", $lines),
        'subject' => 'NFC card request — ' . $total . ($total === 1 ? ' card, ' : ' cards, ') . count($request['items']) . (count($request['items']) === 1 ? ' design' : ' designs'),
        'customer' => $customer, 'attachments' => $attachments, 'items' => $orderedItems, 'destination' => $destination, 'quantity' => $total, 'total' => $price,
        'digitalMenuRequested' => $digitalMenuRequested,
        'digitalMenuPlan' => $digitalMenuPlan,
        'moreDetails' => $moreDetails,
    ];
}

function configuration(): array
{
    return \Nfc\Mail\configuration();
}

function configured(array $config): bool
{
    return \Nfc\Mail\configured($config);
}

function reserveSend(): void
{
    $directory = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . '/nfc-orders-' . substr(hash('sha256', __DIR__), 0, 16);
    if (!is_dir($directory) && !@mkdir($directory, 0700, true) && !is_dir($directory)) {
        throw new RuntimeException('Rate limit storage unavailable.');
    }
    $file = @fopen($directory . '/' . hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown') . '.json', 'c+');
    if (!$file || !flock($file, LOCK_EX)) throw new RuntimeException('Rate limit storage unavailable.');
    try {
        $times = json_decode(stream_get_contents($file), true);
        $times = is_array($times) ? array_values(array_filter($times, static fn($time): bool => is_int($time) && $time > time() - 600)) : [];
        if (count($times) >= 5) {
            header('Retry-After: 600');
            respond(429, ['ok' => false, 'message' => 'Please wait a few minutes before sending another request.']);
        }
        $times[] = time(); rewind($file); ftruncate($file, 0);
        if (fwrite($file, json_encode($times)) === false) throw new RuntimeException('Rate limit storage unavailable.');
        fflush($file);
    } finally {
        flock($file, LOCK_UN); fclose($file);
    }
}

$secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
$local = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
if (!$secure && !$local) respond(426, ['ok' => false, 'message' => 'Please open this website using https:// to send a request.']);
session_name('nfc_account_session');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_set_cookie_params(['httponly' => true, 'secure' => $secure, 'samesite' => 'Lax', 'path' => '/']);
if (!session_start()) respond(503, ['ok' => false, 'message' => 'Online sending is temporarily unavailable. Please contact our team.']);
try {
    $accountDb = \Nfc\Accounts\database(\Nfc\Accounts\configuration());
    $accountUser = \Nfc\Accounts\currentUser($accountDb);
    if (!$accountUser) respond(401, ['ok' => false, 'message' => 'Please sign in to place your order.']);
    if (!\Nfc\Accounts\completeProfile($accountUser)) respond(403, ['ok' => false, 'message' => 'Complete your profile before ordering.']);
} catch (Throwable $error) {
    respond(503, ['ok' => false, 'message' => 'The account service is temporarily unavailable.']);
}
$_SESSION['order_token'] ??= bin2hex(random_bytes(32));
$config = configuration();
$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') respond(200, ['ok' => true, 'token' => $_SESSION['order_token'], 'configured' => configured($config)]);
if ($method !== 'POST') {
    header('Allow: GET, POST');
    respond(405, ['ok' => false, 'message' => 'Use the order form to send a request.']);
}
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$expectedOrigin = ($secure ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
if (($origin !== '' && strcasecmp($origin, $expectedOrigin) !== 0) || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site' || !hash_equals($_SESSION['order_token'], $_SERVER['HTTP_X_NFC_TOKEN'] ?? '')) {
    respond(403, ['ok' => false, 'message' => 'Please reload the page and try again.']);
}
if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) respond(415, ['ok' => false, 'message' => 'Please use the order form.']);
$confirmed = $_SESSION['order_confirmation'] ?? null;
$accountName = $accountUser['first_name'] . ' ' . $accountUser['last_name'];
if (!is_array($confirmed) || ($confirmed['id'] ?? null) !== (int) $accountUser['id'] || ($confirmed['expires'] ?? 0) < time() || ($confirmed['name'] ?? '') !== $accountName || ($confirmed['email'] ?? '') !== $accountUser['email'] || ($confirmed['city'] ?? '') !== $accountUser['city'] || ($confirmed['address'] ?? '') !== $accountUser['address']) {
    respond(409, ['ok' => false, 'message' => 'Please confirm your account details before sending your order.']);
}
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > MAX_ORDER_REQUEST_BYTES) respond(413, ['ok' => false, 'message' => 'The request is too large. Please send fewer custom designs.']);
try {
    $raw = file_get_contents('php://input', false, null, 0, MAX_ORDER_REQUEST_BYTES + 1);
    if ($raw === false || strlen($raw) > MAX_ORDER_REQUEST_BYTES) respond(413, ['ok' => false, 'message' => 'The request is too large.']);
    $request = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
    if (!is_array($request)) throw new InvalidArgumentException('Please check your request.');
    if (($request['customer']['name'] ?? null) !== $accountName || ($request['customer']['email'] ?? null) !== $accountUser['email']) {
        throw new InvalidArgumentException('Order details must match your signed-in account.');
    }
    $request['customer'] = ['name' => $accountName, 'email' => $accountUser['email'], 'city' => $accountUser['city'], 'address' => $accountUser['address']];
    $id = field($request, 'requestId', 64, true);
    if (!preg_match('/^[a-f0-9-]{32,64}$/D', $id)) throw new InvalidArgumentException('Please reload the page and try again.');
    $fingerprint = hash('sha256', $raw);
    $resendOf = $request['resendOf'] ?? '';
    unset($raw);
    $prepared = prepareRequest($request);
    unset($request);
} catch (JsonException | InvalidArgumentException $error) {
    respond(422, ['ok' => false, 'message' => $error instanceof JsonException ? 'Please check your request.' : $error->getMessage()]);
}
$previous = $_SESSION['sent'][$id] ?? null;
if ($previous) {
    if (!hash_equals($previous['fingerprint'], $fingerprint)) respond(409, ['ok' => false, 'message' => 'Your request details changed. Please submit a new request.']);
    respond(200, $previous['result']);
}
if (!configured($config)) respond(503, ['ok' => false, 'message' => 'Online sending is not available yet. Please contact our team.']);
try {
    if (!is_string($resendOf) || ($resendOf !== '' && !preg_match('/^[a-f0-9-]{32,64}$/D', $resendOf))) throw new \Nfc\Accounts\AccountError('Please check your order request.', 422);
    if ($resendOf !== '') {
        $storedOrder = \Nfc\Orders\find($accountDb, (int) $accountUser['id'], $resendOf);
        if (!$storedOrder || !in_array($storedOrder['status'], ['confirmed', 'processing', 'completed', 'cancelled'], true) || !hash_equals($storedOrder['content_hash'], \Nfc\Orders\contentHash($prepared))) throw new \Nfc\Accounts\AccountError('The original order could not be found. Please check your details.', 409);
        reserveSend();
    } else {
        $existingOrder = \Nfc\Orders\find($accountDb, (int) $accountUser['id'], $id);
        if ($existingOrder && in_array($existingOrder['status'], ['confirmed', 'processing', 'completed', 'cancelled'], true)) {
            if (!hash_equals($existingOrder['fingerprint'], $fingerprint)) throw new \Nfc\Accounts\AccountError('Your request details changed. Please submit a new request.', 409);
            respond(200, \Nfc\Orders\receipt($existingOrder, $id));
        }
        reserveSend();
        $storedOrder = \Nfc\Orders\reserve($accountDb, (int) $accountUser['id'], $id, $fingerprint, $prepared);
        if (in_array($storedOrder['status'], ['confirmed', 'processing', 'completed', 'cancelled'], true)) respond(200, \Nfc\Orders\receipt($storedOrder, $id));
    }
} catch (\Nfc\Accounts\AccountError $error) {
    respond($error->status, ['ok' => false, 'message' => $error->getMessage()]);
} catch (Throwable $error) {
    respond(503, ['ok' => false, 'message' => 'Your order could not be saved. Please try again.']);
}
try {
    $mail = \Nfc\Mail\mailer($config);
    $mail->addAddress('nikolozkajaia@gmail.com', 'Nikoloz Kajaia');
    $mail->addAddress('andriamanagadze7@gmail.com', 'Andria Managadze');
    $mail->addReplyTo($prepared['customer']['email'], $prepared['customer']['name']);
    $mail->Subject = $prepared['subject'] . ' — Order ID: HRF' . (int) $storedOrder['id'] . 'C';
    $mail->Body = $prepared['body'];
    foreach ($prepared['attachments'] as $attachment) $mail->addStringAttachment($attachment['data'], $attachment['name'], 'base64', $attachment['type']);
    \Nfc\Mail\withoutSessionLock(static fn() => $mail->send());
} catch (Throwable $error) {
    if ($resendOf === '') {
        try { \Nfc\Orders\setStatus($accountDb, (int) $accountUser['id'], $id, 'failed'); } catch (Throwable $ignored) { /* Preserve the reserved order for support. */ }
    }
    error_log('NFC Tbilisi order email could not be sent. Check the sending account configuration.');
    respond(502, ['ok' => false, 'message' => 'Your request could not be sent. Please try again, or contact our team.']);
}
if ($resendOf === '') {
    try { $storedOrder = \Nfc\Orders\setStatus($accountDb, (int) $accountUser['id'], $id, 'confirmed'); }
    catch (Throwable $error) { error_log('NFC Tbilisi order was sent; its saved status needs to be checked.'); }
}
$result = \Nfc\Orders\receipt($storedOrder, $id);
$_SESSION['sent'][$id] = ['fingerprint' => $fingerprint, 'result' => $result];
if (count($_SESSION['sent']) > 20) array_shift($_SESSION['sent']);
respond(200, $result);
