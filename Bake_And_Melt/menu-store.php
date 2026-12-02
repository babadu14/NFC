<?php
declare(strict_types=1);

namespace BakeMelt;

use Nfc\Accounts;
use PDO;
use RuntimeException;

require_once dirname(__DIR__) . '/api/account-core.php';
require_once __DIR__ . '/menu-settings.php';

function database(): PDO
{
    $path = Accounts\privateDirectory(Accounts\configuration()) . '/bake-melt-menu.sqlite';
    $db = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    @chmod($path, 0600);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('CREATE TABLE IF NOT EXISTS menu_updates (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS menu_photos (id TEXT PRIMARY KEY, hash TEXT NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT NOT NULL, happened_at INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS rate_bucket ON rate_limits (bucket, happened_at)');
    return $db;
}

function menuUpdates(PDO $db, bool $editor = false): array
{
    $updates = [];
    foreach ($db->query('SELECT u.id, u.revision, u.data, p.hash FROM menu_updates u LEFT JOIN menu_photos p ON p.id = u.id') as $row) {
        $data = json_decode($row['data'], true, 512, JSON_THROW_ON_ERROR);
        if (!$editor && !empty($data['deleted'])) {
            $updates[$row['id']] = ['deleted' => true, 'visible' => false];
            continue;
        }
        $updates[$row['id']] = ['revision' => (int) $row['revision'], 'photo' => $row['hash']] + $data;
    }
    return $updates;
}

function menuEntry(PDO $db, string $id): array
{
    if (str_starts_with($id, 'new-') || str_starts_with($id, 'extra-new-')) {
        $find = $db->prepare('SELECT data FROM menu_updates WHERE id = ?');
        $find->execute([$id]);
        $row = $find->fetchColumn();
        if ($row !== false) {
            $entry = json_decode($row, true, 512, JSON_THROW_ON_ERROR);
            if (($entry['added'] ?? false) === true) return $entry;
        }
        throw new Accounts\AccountError('This menu item could not be found.', 404);
    }
    $html = file_get_contents(__DIR__ . '/index.html');
    if ($html === false || !preg_match('~<script type="application/json" id="menu-data">(.*?)</script>~s', $html, $script)) {
        throw new RuntimeException('Menu data could not be read.');
    }
    $menu = json_decode($script[1], true, 512, JSON_THROW_ON_ERROR);
    foreach ($menu['items'] as $item) {
        if ($item['id'] === $id) return ['kind' => 'item'] + $item;
    }
    foreach ($menu['extras'] as $extra) {
        if ('extra-' . $extra['id'] === $id) return ['kind' => 'extra'] + $extra;
    }
    foreach ($menu['extraGroupPrices'] as $group => $price) {
        if ('extra-group-' . $group === $id) return ['kind' => 'group', 'price' => $price];
    }
    throw new Accounts\AccountError('This menu item could not be found.', 404);
}

function localized(array $input, string $key, int $limit, bool $required, bool $multiline = false): array
{
    $values = $input[$key] ?? null;
    if (!is_array($values)) throw new Accounts\AccountError('Check the English and Georgian text.', 422);
    $result = [];
    foreach (['en', 'ka'] as $language) {
        $value = $values[$language] ?? null;
        if (!is_string($value) || !preg_match('//u', $value)) {
            throw new Accounts\AccountError('Check the English and Georgian text.', 422);
        }
        $value = trim(str_replace(["\r\n", "\r"], "\n", $value));
        if (($required && $value === '') || preg_match_all('/./us', $value) > $limit
            || preg_match($multiline ? '/[\x00-\x09\x0b-\x1f\x7f]/' : '/[\x00-\x1f\x7f]/', $value)) {
            throw new Accounts\AccountError('Check the length and formatting of the menu text.', 422);
        }
        $result[$language] = $value;
    }
    return $result;
}

function validatePhoto(mixed $file): ?array
{
    if ($file === null || ($file['error'] ?? null) === UPLOAD_ERR_NO_FILE) return null;
    $error = $file['error'] ?? null;
    if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
        throw new Accounts\AccountError('The photo must be under 2 MB after resizing.', 413);
    }
    $path = $file['tmp_name'] ?? null;
    if ($error !== UPLOAD_ERR_OK || !is_string($path) || !is_uploaded_file($path)) {
        throw new Accounts\AccountError('The photo could not upload. Choose it again and retry.', 422);
    }
    $limit = 1900000;
    $data = file_get_contents($path, false, null, 0, $limit + 1);
    if ($data === false || strlen($data) > $limit) {
        throw new Accounts\AccountError('The photo must be under 2 MB after resizing.', 413);
    }
    $size = $data === '' ? false : @getimagesizefromstring($data);
    $mime = $size['mime'] ?? '';
    if (!in_array($mime, ['image/webp', 'image/jpeg', 'image/png'], true)
        || min($size[0], $size[1]) < 1 || max($size[0], $size[1]) > 1600) {
        throw new Accounts\AccountError('Choose a valid JPG, PNG or WebP photo.', 422);
    }
    return ['data' => $data, 'mime' => $mime, 'hash' => hash('sha256', $data)];
}

function menuRevision(PDO $db, string $id): array
{
    $query = $db->prepare('SELECT revision, data FROM menu_updates WHERE id = ?');
    $query->execute([$id]);
    $row = $query->fetch();
    return $row === false
        ? ['revision' => 0, 'data' => []]
        : ['revision' => (int) $row['revision'], 'data' => json_decode($row['data'], true, 512, JSON_THROW_ON_ERROR)];
}

function saveMenuUpdate(PDO $db, string $id, int $revision, array $update): void
{
    $data = json_encode((object) $update, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    if ($revision === 0) {
        $save = $db->prepare('INSERT INTO menu_updates (id, revision, data) VALUES (?, 1, ?) ON CONFLICT(id) DO NOTHING');
        $save->execute([$id, $data]);
    } else {
        $save = $db->prepare('UPDATE menu_updates SET revision = revision + 1, data = ? WHERE id = ? AND revision = ?');
        $save->execute([$data, $id, $revision]);
    }
    if ($save->rowCount() !== 1) {
        throw new Accounts\AccountError('This entry changed in another editor. Reload the page and try again.', 409);
    }
}

function saveMenuPhoto(PDO $db, string $id, array $photo): void
{
    $query = $db->prepare('INSERT INTO menu_photos (id, hash, mime, data) VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET hash = excluded.hash, mime = excluded.mime, data = excluded.data');
    $query->bindValue(1, $id);
    $query->bindValue(2, $photo['hash']);
    $query->bindValue(3, $photo['mime']);
    $query->bindValue(4, $photo['data'], PDO::PARAM_LOB);
    $query->execute();
}

function setEntryDeleted(PDO $db, array $input, bool $deleted): array
{
    $id = Accounts\text($input, 'id', 80);
    $entry = menuEntry($db, $id);
    if ($entry['kind'] === 'group') throw new Accounts\AccountError('Only items and extras can be deleted.', 422);
    $revision = $input['revision'] ?? null;
    $current = menuRevision($db, $id);
    if ($revision !== $current['revision']) {
        throw new Accounts\AccountError('This entry changed in another editor. Reload the page and try again.', 409);
    }
    $update = $current['data'];
    if ($deleted) $update['deleted'] = true;
    else unset($update['deleted']);
    saveMenuUpdate($db, $id, $revision, $update);
    return ['revision' => $revision + 1, 'deleted' => $deleted];
}

function publishItem(PDO $db, array $input, ?array $photo = null): array
{
    $id = Accounts\text($input, 'id', 80);
    $create = $input['create'] ?? false;
    if (!is_bool($create)) throw new Accounts\AccountError('Check this menu update.', 422);
    if ($create) {
        $category = $input['category'] ?? null;
        $isExtra = $category === 'extras';
        $prefix = $isExtra ? 'extra-new-' : 'new-';
        if (!is_string($category) || !isPublishedMenuSection($db, $category)
            || !preg_match('/^' . $prefix . '[a-f0-9-]{36}$/D', $id)) {
            throw new Accounts\AccountError('Choose a menu category and try again.', 422);
        }
        $item = ['kind' => $isExtra ? 'extra' : 'item', 'category' => $category, 'added' => true];
    } else {
        $item = menuEntry($db, $id);
    }
    $kind = $item['kind'];
    $category = $item['category'] ?? null;
    $added = ($item['added'] ?? false) === true;
    $revision = $input['revision'] ?? null;
    $price = $input['price'] ?? null;
    $visible = $input['visible'] ?? null;
    $removePhoto = $input['removePhoto'] ?? false;
    if (!is_int($revision) || $revision < 0 || ($create && $revision !== 0) || !is_bool($removePhoto)
        || ($kind !== 'group' && !is_bool($visible))) {
        throw new Accounts\AccountError('Check this menu update.', 422);
    }
    $current = menuRevision($db, $id);
    if ($revision !== $current['revision']) {
        throw new Accounts\AccountError('This entry changed in another editor. Reload the page and try again.', 409);
    }
    if (!empty($current['data']['deleted'])) {
        throw new Accounts\AccountError('Restore this entry from Trash before editing it.', 409);
    }
    if ($kind !== 'extra' && (!is_int($price) || $price < 0 || $price > 99999)) {
        throw new Accounts\AccountError('Enter a price from 0 to 999.99 GEL.', 422);
    }
    $supportsPhotos = $kind === 'item';
    if (($photo || $removePhoto) && (!$supportsPhotos || ($photo && $removePhoto))) {
        throw new Accounts\AccountError('This photo change does not apply to the selected item.', 422);
    }

    $update = [];
    if ($added) {
        $update = ['added' => true, 'kind' => $kind, 'category' => $category];
    }
    if ($kind === 'extra') {
        $group = $input['group'] ?? $current['data']['group'] ?? $item['group'] ?? null;
        if (!in_array($group, ['drizzles', 'fruits'], true)) {
            throw new Accounts\AccountError('Choose a group for this extra.', 422);
        }
        $update['group'] = $group;
    }
    if ($kind !== 'extra') $update['price'] = $price;
    if ($kind !== 'group') {
        $update['name'] = localized($input, 'name', 100, true);
        $update['visible'] = $visible;
    }
    if ($kind === 'item') {
        if (isset($input['description'])) $update['description'] = localized($input, 'description', 700, false, true);
        if (isset($input['ingredients'])) $update['ingredients'] = localized($input, 'ingredients', 200, false, true);
        if (isset($input['extras'])) {
            if (!is_bool($input['extras'])) throw new Accounts\AccountError('Check the extras setting.', 422);
            $update['extras'] = $input['extras'];
        } elseif (!empty($item['extras'])) {
            $update['extras'] = true;
        }
        $freeToppings = $input['freeToppings'] ?? $current['data']['freeToppings'] ?? $item['freeToppings'] ?? false;
        if (!is_bool($freeToppings)) throw new Accounts\AccountError('Check the topping price setting.', 422);
        $update['freeToppings'] = $freeToppings;
    }
    $db->beginTransaction();
    try {
        saveMenuUpdate($db, $id, $revision, $update);
        if ($photo !== null) {
            saveMenuPhoto($db, $id, $photo);
        } elseif ($removePhoto) {
            $remove = $db->prepare('DELETE FROM menu_photos WHERE id = ?');
            $remove->execute([$id]);
        }
        $query = $db->prepare('SELECT hash FROM menu_photos WHERE id = ?');
        $query->execute([$id]);
        $photoHash = $query->fetchColumn();
        $db->commit();
    } catch (\Throwable $error) {
        $db->rollBack();
        throw $error;
    }
    return ['revision' => $revision + 1, 'photo' => $photoHash === false ? null : $photoHash] + $update;
}

function jsonResponse(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=UTF-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}
