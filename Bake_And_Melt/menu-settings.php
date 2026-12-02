<?php
declare(strict_types=1);

namespace BakeMelt;

use Nfc\Accounts;
use PDO;
use Throwable;

const MENU_SETTINGS_ID = 'menu-settings';
const DEFAULT_SECTIONS = ['desserts', 'hot-drinks', 'iced-coffees', 'lemonades', 'extras'];

function settingsError(string $message): never
{
    throw new Accounts\AccountError($message, 422);
}

function readSectionSettings(mixed $sections): array
{
    if (!is_array($sections) || !array_is_list($sections) || count($sections) > 25) {
        settingsError('Choose up to 25 menu sections.');
    }
    $result = [];
    $sectionIds = [];
    $itemIds = [];
    foreach ($sections as $section) {
        if (!is_array($section)) settingsError('Check the menu sections.');
        $id = $section['id'] ?? null;
        $visible = $section['visible'] ?? null;
        $layout = $section['layout'] ?? null;
        $order = $section['items'] ?? null;
        if (!is_string($id) || isset($sectionIds[$id])
            || (!in_array($id, DEFAULT_SECTIONS, true) && !preg_match('/^section-[0-9a-f-]{36}$/D', $id))
            || !is_bool($visible) || !in_array($layout, ['original', 'cards', 'list'], true)
            || !is_array($order) || !array_is_list($order) || count($order) > 250) {
            settingsError('Check the section layout and item order.');
        }
        $sectionIds[$id] = true;
        if ($id === 'extras' && count($order)) settingsError('Extras are managed separately from menu items.');
        foreach ($order as $item) {
            if (!is_string($item) || !preg_match('/^[a-z0-9-]{1,80}$/D', $item) || isset($itemIds[$item])) {
                settingsError('Each menu item can appear in one section.');
            }
            $itemIds[$item] = true;
        }
        $result[] = [
            'id' => $id, 'visible' => $visible, 'layout' => $layout, 'items' => $order,
            'name' => localized($section, 'name', 100, true),
            'caption' => localized($section, 'caption', 240, false),
        ];
    }
    if (array_diff(DEFAULT_SECTIONS, array_keys($sectionIds))) settingsError('Default sections can be hidden in the editor.');
    return $result;
}

function settingsPhoto(PDO $db): ?string
{
    $query = $db->prepare('SELECT hash FROM menu_photos WHERE id = ?');
    $query->execute([MENU_SETTINGS_ID]);
    return $query->fetchColumn() ?: null;
}

function publishMenuSettings(PDO $db, array $input, ?array $photo): array
{
    $revision = $input['revision'] ?? null;
    $theme = $input['theme'] ?? null;
    $brand = $input['brand'] ?? null;
    $labels = $input['labels'] ?? null;
    if (!is_int($revision) || $revision < 0 || !is_array($theme) || !is_array($brand) || !is_array($labels)) {
        settingsError('Check the menu settings.');
    }
    $colors = [];
    foreach (['page', 'paper', 'accent', 'ink'] as $key) {
        $value = $theme[$key] ?? null;
        if (!is_string($value) || !preg_match('/^#[0-9a-fA-F]{6}$/D', $value)) settingsError('Choose valid menu colors.');
        $colors[$key] = strtolower($value);
    }
    $font = $theme['font'] ?? null;
    $georgianFont = $theme['georgianFont'] ?? null;
    $density = $theme['density'] ?? null;
    $custom = $theme['custom'] ?? null;
    $logoMode = $brand['logoMode'] ?? null;
    $showFooter = $brand['showFooter'] ?? null;
    $showCredit = $brand['showCredit'] ?? null;
    if (!in_array($font, ['original', 'modern', 'serif'], true)
        || !in_array($georgianFont, ['serif', 'sans'], true)
        || !in_array($density, ['original', 'compact', 'spacious'], true)
        || !in_array($logoMode, ['original', 'custom', 'text'], true)
        || !is_bool($custom) || !is_bool($showFooter) || !is_bool($showCredit)) {
        settingsError('Check the layout, typography, and logo settings.');
    }
    $phone = Accounts\text($brand, 'phone', 36, false);
    if ($phone !== '' && !preg_match('/^\+?[0-9 ().-]{5,36}$/D', $phone)) settingsError('Enter a valid phone number.');
    $email = Accounts\text($brand, 'email', 254, false);
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) settingsError('Enter a valid email address.');

    $update = [
        'theme' => $colors + ['font' => $font, 'georgianFont' => $georgianFont, 'density' => $density, 'custom' => $custom],
        'brand' => [
            'logoMode' => $logoMode, 'showFooter' => $showFooter, 'showCredit' => $showCredit,
            'phone' => $phone, 'email' => $email,
            'title' => localized($brand, 'title', 100, true),
            'intro' => localized($brand, 'intro', 350, false, true),
            'kicker' => localized($brand, 'kicker', 80, false),
            'tagline' => localized($brand, 'tagline', 160, false),
            'address' => localized($brand, 'address', 150, false),
        ],
        'labels' => [],
        'sections' => readSectionSettings($input['sections'] ?? null),
    ];
    foreach (['details', 'currency', 'drizzles', 'fruits', 'extraDrizzle', 'extraFruit', 'total', 'done'] as $key) {
        $update['labels'][$key] = localized($labels, $key, 100, true);
    }
    $db->beginTransaction();
    try {
        if ($logoMode === 'custom' && $photo === null && settingsPhoto($db) === null) {
            settingsError('Choose a logo image.');
        }
        saveMenuUpdate($db, MENU_SETTINGS_ID, $revision, $update);
        if ($photo !== null) saveMenuPhoto($db, MENU_SETTINGS_ID, $photo);
        $hash = settingsPhoto($db);
        $db->commit();
    } catch (Throwable $error) {
        $db->rollBack();
        throw $error;
    }
    return ['revision' => $revision + 1, 'photo' => $hash] + $update;
}

function isPublishedMenuSection(PDO $db, string $category): bool
{
    if (in_array($category, DEFAULT_SECTIONS, true)) return true;
    $config = menuRevision($db, MENU_SETTINGS_ID)['data'];
    return in_array($category, array_column($config['sections'] ?? [], 'id'), true);
}
