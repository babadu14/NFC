<?php
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$route = is_string($path) ? preg_replace('~/index\.html$~', '/', $path) : null;
$pages = ['/', '/contact/', '/customize-your-nfc/', '/digital-menus/', '/digital-menus/sample/', '/how-it-works/'];

if (!in_array($route, $pages, true)) {
    http_response_code(404);
    exit;
}

$page = file_get_contents(__DIR__ . $route . 'index.html');
$metadata = [];
if ($page !== false && preg_match('~<script type="application/json" id="nfc-search-metadata">(.*?)</script>~s', $page, $match)) {
    $metadata = json_decode($match[1], true);
}
if ($page === false || !isset($metadata['en']['title'], $metadata['en']['description'], $metadata['ka']['title'], $metadata['ka']['description'])) {
    // Leave the existing static page usable if its search metadata is incomplete.
    if ($page !== false) {
        header('Content-Type: text/html; charset=UTF-8');
        echo $page;
    } else {
        http_response_code(404);
    }
    exit;
}

$language = 'ka';
foreach (explode('&', $_SERVER['QUERY_STRING'] ?? '') as $parameter) {
    [$name, $value] = array_pad(explode('=', $parameter, 2), 2, '');
    if (urldecode($name) === 'lang') {
        $language = urldecode($value) === 'en' ? 'en' : 'ka';
        break;
    }
}
$escape = fn (string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$title = $escape($metadata[$language]['title']);
$description = $escape($metadata[$language]['description']);
$canonical = 'https://nfctbilisi.ge' . $route . '?lang=' . $language;

$page = preg_replace_callback('~<title>[^<]*</title>~i', fn (): string => '<title>' . $title . '</title>', $page, 1);
$page = preg_replace_callback('~<meta name="description" content="[^"]*">~i', fn (): string => '<meta name="description" content="' . $description . '">', $page, 1);
$seo = '<link rel="canonical" href="' . $canonical . '">' . "\n"
    . '  <meta property="og:url" content="' . $canonical . '">' . "\n"
    . '  <meta property="og:title" content="' . $title . '">' . "\n"
    . '  <meta property="og:description" content="' . $description . '">' . "\n";

header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: private, no-cache');
echo str_replace('<!-- localized-canonical -->', $seo, $page);
