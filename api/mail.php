<?php
declare(strict_types=1);

namespace Nfc\Mail;

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;

require_once __DIR__ . '/vendor/PHPMailer/Exception.php';
require_once __DIR__ . '/vendor/PHPMailer/PHPMailer.php';
require_once __DIR__ . '/vendor/PHPMailer/SMTP.php';

class FastSMTP extends SMTP
{
    // Bound each SMTP reply; PHPMailer's default is five minutes.
    public $Timelimit = 20;
}

function withoutSessionLock(callable $operation): mixed
{
    $active = session_status() === PHP_SESSION_ACTIVE;
    if ($active) session_write_close();
    try { return $operation(); }
    finally {
        // Reload current session data rather than restoring a stale logged-in session.
        if ($active && !session_start()) error_log('NFC Tbilisi could not reopen the account session after sending mail.');
    }
}

function configuration(): array
{
    $root = $_SERVER['DOCUMENT_ROOT'] ?? dirname(__DIR__);
    $path = getenv('NFC_ORDER_CONFIG') ?: dirname($root) . '/nfc-order-config.php';
    $config = is_file($path) ? require $path : [];
    if (!is_array($config)) $config = [];
    foreach (['host', 'username', 'password', 'from_email', 'port', 'encryption'] as $key) {
        $value = getenv('NFC_SMTP_' . strtoupper($key));
        if ($value !== false) $config[$key] = $value;
    }
    $config += ['host' => 'smtp.gmail.com', 'username' => 'nfctbilisi@gmail.com', 'password' => '', 'from_email' => 'nfctbilisi@gmail.com', 'port' => 587, 'encryption' => 'tls'];
    if ($config['host'] === 'smtp.gmail.com' && is_string($config['password'])) $config['password'] = preg_replace('/\s+/', '', $config['password']);
    return $config;
}

function configured(array $config): bool
{
    return is_string($config['host']) && preg_match('/^[a-zA-Z0-9.-]+$/D', $config['host'])
        && is_string($config['username']) && $config['username'] !== ''
        && is_string($config['password']) && $config['password'] !== ''
        && filter_var($config['from_email'], FILTER_VALIDATE_EMAIL) !== false
        && filter_var($config['port'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 65535]]) !== false
        && in_array($config['encryption'], ['tls', 'ssl'], true);
}

function mailer(array $config): PHPMailer
{
    $mail = new PHPMailer(true);
    $mail->isSMTP(); $mail->Host = $config['host']; $mail->Port = (int) $config['port'];
    $mail->SMTPAuth = true; $mail->Username = $config['username']; $mail->Password = $config['password'];
    $mail->SMTPSecure = $config['encryption']; $mail->Timeout = 8; $mail->CharSet = 'UTF-8';
    $mail->setSMTPInstance(new FastSMTP());
    $mail->SMTPOptions = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false]];
    if (strtolower($config['host']) === 'smtp.gmail.com' && ($config['prefer_smtps'] ?? true)
        && (((int) $config['port'] === 587 && $config['encryption'] === 'tls') || ((int) $config['port'] === 465 && $config['encryption'] === 'ssl'))) {
        // Direct TLS avoids STARTTLS and a second EHLO. Fallback happens before sending.
        $mail->Host = 'ssl://smtp.gmail.com:465;tls://smtp.gmail.com:587';
        $mail->Port = 465; $mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
        $mail->AuthType = 'PLAIN';
        $mail->SMTPOptions['ssl']['peer_name'] = 'smtp.gmail.com';
        $mail->SMTPOptions['ssl']['SNI_enabled'] = true;
    }
    $mail->setFrom($config['from_email'], 'NFC Tbilisi');
    return $mail;
}
