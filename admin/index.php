<?php
declare(strict_types=1);
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
?>
<!DOCTYPE html>
<html lang="ka">
<head>
  <link rel="icon" type="image/png" href="../assets/admin-favicon.png?v=20261029-admin1">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0f3d2e">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <title>ადმინისტრაცია — NFC Tbilisi</title>
  <link rel="stylesheet" href="../assets/fonts/manrope.css">
  <link rel="stylesheet" href="admin.css?v=20261125-order-details">
  <script src="../name-format.js?v=1" defer></script>
  <script src="admin.js?v=20261125-order-details" defer></script>

  <link rel="stylesheet" href="../scroll-reveal.css?v=20261122-site-fade">
  <script src="../scroll-reveal.js?v=20261122-site-fade" defer></script>
</head>
<body>
  <header class="admin-header">
    <div class="admin-brand"><img src="../assets/nfc-tbilisi-logo.png?v=forest1" width="48" height="48" alt=""><span>NFC Tbilisi</span></div>
    <div class="admin-actions">
      <div class="admin-languages" role="group" aria-label="Language"><button type="button" data-language="en" lang="en" aria-pressed="false">EN</button><button type="button" data-language="ka" lang="ka" aria-pressed="true">ქარ</button></div>
      <button id="admin-logout" class="quiet-button" type="button" data-copy="Sign out" hidden>გასვლა</button>
    </div>
  </header>
  <main>
    <section id="admin-login" class="admin-login" aria-labelledby="admin-login-title">
      <div class="login-card">
        <span class="login-eyebrow" data-copy="Administration">ადმინისტრაცია</span>
        <h1 id="admin-login-title" data-copy="Welcome back.">მოგესალმებით.</h1>
        <p class="login-copy" data-copy="Sign in to view website orders.">შედით საიტის შეკვეთების სანახავად.</p>
        <form id="admin-login-form" method="post" action="api.php">
          <label for="admin-username" data-copy="Username">მომხმარებლის სახელი</label>
          <input id="admin-username" name="username" autocomplete="username" maxlength="80" spellcheck="false" autocapitalize="none" required>
          <label for="admin-password" data-copy="Password">პაროლი</label>
          <div class="password-field"><input id="admin-password" name="password" type="password" autocomplete="current-password" maxlength="128" required><button id="admin-password-toggle" type="button" aria-label="პაროლის ჩვენება" aria-controls="admin-password" aria-pressed="false"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
          <button id="admin-submit" class="primary-button" type="submit" data-copy="Sign in">შესვლა</button>
        </form>
        <p id="admin-login-feedback" class="feedback" role="status" aria-live="polite"></p>
      </div>
    </section>
    <section id="admin-dashboard" class="admin-dashboard" aria-labelledby="admin-orders-title" hidden>
      <div class="dashboard-heading"><div><h1 id="admin-orders-title" translate="no">Kajaia</h1><p class="dashboard-copy" data-copy="Orders received through the website.">ვებსაიტიდან მიღებული შეკვეთები.</p></div><div class="dashboard-heading-actions"><button id="admin-tab-deleted" class="quiet-button" type="button" aria-pressed="false" aria-controls="admin-order-list" data-order-view="deleted" data-copy="Deleted orders">წაშლილი შეკვეთები</button><button id="admin-refresh" class="quiet-button" type="button" data-copy="Refresh">განახლება</button></div></div>
      <div class="admin-stock">
        <p><span data-copy="Stock:">მარაგი:</span> <strong data-stock-count aria-live="polite">—</strong></p>
        <button id="admin-stock-edit" class="quiet-button" type="button" aria-haspopup="dialog" aria-controls="admin-stock-dialog" data-copy="Change stock" disabled>მარაგის შეცვლა</button>
      </div>
      <form id="admin-search-form" class="admin-search" role="search" aria-labelledby="admin-search-label">
        <label id="admin-search-label" for="admin-search">მომხმარებლის სახელით ძიება</label>
        <div class="admin-search-controls"><input id="admin-search" name="q" type="search" maxlength="120" autocomplete="off"><button class="quiet-button" type="submit" data-copy="Search">ძიება</button><button id="admin-filter-toggle" class="quiet-button" type="button" aria-expanded="false" aria-controls="admin-filter-panel" data-copy="Filters">ფილტრები</button><button id="admin-search-clear" class="quiet-button" type="button" data-copy="Clear search" hidden>ძიების გასუფთავება</button></div>
        <div id="admin-filter-panel" class="admin-filter-panel" hidden>
          <div><label for="admin-search-by" data-copy="Search by">ძიების კრიტერიუმი</label><select id="admin-search-by"><option value="customer" data-copy="Customer name">მომხმარებლის სახელი</option><option value="id" data-copy="Order ID">შეკვეთის ID</option><option value="date" data-copy="Date of order">შეკვეთის თარიღი</option></select></div>
          <div><label for="admin-sort" data-copy="Sort by">დალაგება</label><select id="admin-sort"><option value="oldest" data-copy="Date: oldest first">თარიღი: ჯერ ძველი</option><option value="newest" data-copy="Date: newest first">თარიღი: ჯერ ახალი</option><option value="price_asc" data-copy="Price: low to high">ფასი: ზრდადობით</option><option value="price_desc" data-copy="Price: high to low">ფასი: კლებადობით</option></select></div>
          <div><label for="admin-price-min" data-copy="Minimum price (₾)">მინიმალური ფასი (₾)</label><input id="admin-price-min" type="number" min="0" max="999999999.99" step="0.01" inputmode="decimal"></div>
          <div><label for="admin-price-max" data-copy="Maximum price (₾)">მაქსიმალური ფასი (₾)</label><input id="admin-price-max" type="number" min="0" max="999999999.99" step="0.01" inputmode="decimal"></div>
          <button id="admin-filter-reset" class="quiet-button" type="button" data-copy="Reset filters">ფილტრების გასუფთავება</button>
        </div>
      </form>
      <div class="admin-order-tabs" role="tablist" aria-label="შეკვეთები" data-view="current"><span aria-hidden="true"></span><button id="admin-tab-current" type="button" role="tab" aria-selected="true" aria-controls="admin-order-list" data-order-view="current" data-copy="Current orders">მიმდინარე შეკვეთები</button><button id="admin-tab-past" type="button" role="tab" aria-selected="false" aria-controls="admin-order-list" tabindex="-1" data-order-view="past" data-copy="Past orders">წინა შეკვეთები</button></div>
      <p id="admin-order-count" class="order-count" aria-live="polite"></p>
      <div id="admin-order-list" class="admin-order-list" role="tabpanel" aria-labelledby="admin-tab-current"></div>
      <div id="admin-empty" class="admin-empty" hidden><h2 id="admin-empty-title">შეკვეთები ჯერ არ არის.</h2><p id="admin-empty-copy">ვებსაიტიდან მიღებული ახალი შეკვეთები აქ გამოჩნდება.</p></div>
      <p id="admin-orders-feedback" class="feedback" role="status" aria-live="polite"></p>
      <button id="admin-retry-email" class="quiet-button" type="button" data-copy="Retry email" hidden>ელფოსტის ხელახლა გაგზავნა</button>
      <button id="admin-more" class="quiet-button load-more" type="button" data-copy="Load more orders" hidden>მეტი შეკვეთის ჩვენება</button>
    </section>
    <dialog id="admin-stock-dialog" class="admin-dialog admin-stock-dialog" aria-labelledby="admin-stock-title">
      <button id="admin-stock-close" class="dialog-close" type="button" aria-label="დახურვა">×</button>
      <div class="admin-stock-heading">
        <h2 id="admin-stock-title" data-copy="Available stock">მარაგში დარჩა</h2>
        <strong data-stock-count>—</strong>
      </div>
      <form id="admin-stock-form">
        <label for="admin-stock-quantity" data-copy="New stock quantity">მარაგის ახალი რაოდენობა</label>
        <div class="admin-stock-controls">
          <input id="admin-stock-quantity" type="number" min="0" max="999999999" step="1" inputmode="numeric" autofocus required disabled>
          <button id="admin-stock-save" class="quiet-button" type="submit" data-copy="Save stock" disabled>მარაგის შენახვა</button>
        </div>
      </form>
      <p id="admin-stock-feedback" class="feedback" role="status"></p>
    </dialog>
    <dialog id="admin-action-dialog" class="admin-dialog" aria-labelledby="admin-action-title" aria-describedby="admin-action-copy">
      <button id="admin-action-close" class="dialog-close" type="button" aria-label="დახურვა">×</button>
      <p id="admin-action-order" class="dialog-order"></p>
      <h2 id="admin-action-title"></h2><p id="admin-action-copy"></p>
      <div class="dialog-actions"><button id="admin-action-back" class="quiet-button" type="button" data-copy="Go back">დაბრუნება</button><button id="admin-action-confirm" class="danger-button" type="button"></button></div>
    </dialog>
    <noscript><p class="feedback">შეკვეთების სანახავად ჩართეთ JavaScript. Enable JavaScript to view orders.</p></noscript>
  </main>
</body>
</html>
