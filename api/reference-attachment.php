<?php
declare(strict_types=1);

namespace Nfc\Attachments;

use InvalidArgumentException;

const MAX_REFERENCE_BYTES = 5 * 1024 * 1024;

function maximumEncodedBytes(): int
{
    return 4 * intdiv(MAX_REFERENCE_BYTES + 2, 3);
}

function prepareReferenceAttachment(mixed $reference): array
{
    $typeError = 'Choose a PDF, JPG, PNG, or WebP reference file.';
    $sizeError = 'The reference file must be 5 MB or smaller.';
    if (!is_array($reference) || !is_string($reference['name'] ?? null) || !is_string($reference['data'] ?? null)) {
        throw new InvalidArgumentException($typeError);
    }
    $name = $reference['name'];
    if (strlen($name) > 1024 || !preg_match('//u', $name)) throw new InvalidArgumentException($typeError);
    $name = basename(str_replace('\\', '/', $name));
    $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    $type = match ($extension) {
        'jpg', 'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'webp' => 'image/webp',
        'pdf' => 'application/pdf',
        default => throw new InvalidArgumentException($typeError),
    };

    $encoded = $reference['data'];
    $length = strlen($encoded);
    if ($length > maximumEncodedBytes()) throw new InvalidArgumentException($sizeError);
    if ($length === 0 || $length % 4 !== 0 || strspn($encoded, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=') !== $length) {
        throw new InvalidArgumentException($typeError);
    }
    $data = base64_decode($encoded, true);
    if ($data === false || $data === '') throw new InvalidArgumentException($typeError);
    if (strlen($data) > MAX_REFERENCE_BYTES) throw new InvalidArgumentException($sizeError);

    if ($type === 'application/pdf') {
        $valid = preg_match('/\A%PDF-(?:1\.[0-7]|2\.0)[\r\n]/', $data) && preg_match('/%%EOF[ \t\r\n\f]*\z/', substr($data, -1024));
    } else {
        $image = @getimagesizefromstring($data);
        $valid = $image !== false && $image['mime'] === $type;
    }
    if (!$valid || (class_exists(\finfo::class) && (new \finfo(FILEINFO_MIME_TYPE))->buffer($data) !== $type)) {
        throw new InvalidArgumentException($typeError);
    }

    $stem = preg_replace('/[^\p{L}\p{M}\p{N} _-]+/u', '-', pathinfo($name, PATHINFO_FILENAME));
    preg_match('/\A.{0,80}/us', $stem, $prefix);
    $stem = trim($prefix[0], ' _-');
    return ['name' => 'reference' . ($stem !== '' ? '-' . $stem : '') . '.' . $extension, 'data' => $data, 'type' => $type];
}
