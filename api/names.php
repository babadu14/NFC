<?php
declare(strict_types=1);

namespace Nfc\Names;

function data(): array
{
    static $data;
    return $data ??= json_decode(file_get_contents(dirname(__DIR__) . '/assets/georgian-names.json'), true, 8, JSON_THROW_ON_ERROR);
}

function display(string $name, string $language = 'ka'): string
{
    if ($language !== 'ka') return $name;
    $data = data();
    return preg_replace_callback("/[A-Za-z]+(?:['’][A-Za-z]+)*'?/u", static function (array $match) use ($data): string {
        $latin = strtolower(str_replace('’', "'", $match[0]));
        return $data['words'][$latin] ?? strtr($latin, $data['letters']);
    }, $name);
}

function matches(string $name, string $search): bool
{
    $name = preg_replace('/\s+/u', ' ', $name);
    $search = preg_replace('/\s+/u', ' ', trim($search));
    $pattern = '~(?:' . preg_quote($search, '~') . '|' . preg_quote(display($search), '~') . ')~iu';
    return preg_match($pattern, $name . ' ' . display($name)) === 1;
}
