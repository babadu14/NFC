<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';

use BakeMelt as Menu;
use Nfc\Accounts\AccountError;

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Content-Security-Policy: default-src \'self\'; frame-src \'self\'; frame-ancestors \'none\'; form-action \'self\'; base-uri \'none\'');
Menu\startAdminSession();
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        if (!Menu\validToken($_POST['csrf'] ?? null)) {
            throw new AccountError('Refresh the page and try again.', 403);
        }
        if (($_POST['action'] ?? '') === 'logout') {
            $_SESSION = [];
            session_destroy();
        } else {
            Menu\signIn($_POST['username'] ?? null, $_POST['password'] ?? null);
        }
        header('Location: ./', true, 303);
        exit;
    } catch (AccountError $failure) {
        http_response_code($failure->status);
        $error = $failure->getMessage();
    } catch (Throwable $failure) {
        error_log('Bake & Melt sign-in: ' . $failure->getMessage());
        http_response_code(503);
        $error = 'Sign-in is temporarily unavailable. Please try again.';
    }
}
$signedIn = Menu\signedIn();
$csrf = htmlspecialchars($_SESSION['csrf'], ENT_QUOTES, 'UTF-8');
session_write_close();
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Bake &amp; Melt · Menu editor</title>
  <link rel="icon" href="../assets/logo.jpg">
  <meta name="theme-color" content="#e37880">
    <link rel="stylesheet" href="editor.css?v=20261123-menu-settings">
  <?php if ($signedIn): ?>
    <script src="layout-editor.js?v=20261123-menu-settings" defer></script>
    <script src="editor.js?v=20261123-menu-settings" defer></script>
  <?php else: ?>
    <script src="sign-in.js?v=20261123" defer></script>
  <?php endif; ?>
</head>
<body<?= $signedIn ? '' : ' class="signin-page"' ?>>
  <header class="top">
    <a class="brand" href="../" aria-label="Bake and Melt public menu">
      <img src="../assets/logo.jpg" alt="" width="42" height="42">
      <strong>Bake &amp; Melt</strong>
    </a>
    <div class="top-actions">
      <?php if ($signedIn): ?>
        <a class="button" href="../" target="_blank" rel="noopener">View live menu <span aria-hidden="true">↗</span></a>
        <form method="post">
          <input type="hidden" name="csrf" value="<?= $csrf ?>">
          <button class="button" name="action" value="logout">Sign out</button>
        </form>
      <?php else: ?>
        <a class="button" href="../">View menu <span aria-hidden="true">↗</span></a>
      <?php endif; ?>
    </div>
  </header>
  <?php if (!$signedIn): ?>
    <main class="signin">
      <form class="login-panel" method="post">
        <h1>Menu editor</h1>
        <p>Sign in to edit the Bake &amp; Melt menu.</p>
        <?php if ($error !== ''): ?><p class="error" role="alert"><?= htmlspecialchars($error, ENT_QUOTES, 'UTF-8') ?></p><?php endif; ?>
        <input type="hidden" name="csrf" value="<?= $csrf ?>">
        <label>Username<input name="username" maxlength="80" autocomplete="username" required></label>
        <label for="admin-password">Password</label>
        <div class="password-control">
          <input id="admin-password" type="password" name="password" maxlength="256" autocomplete="current-password" required>
          <button class="button" id="toggle-password" type="button" aria-controls="admin-password" hidden>Show password</button>
        </div>
        <button class="button primary" type="submit">Sign in</button>
      </form>
    </main>
  <?php else: ?>
    <main class="editor" data-csrf="<?= $csrf ?>">
      <div class="editor-heading">
        <h1>Menu editor</h1>
        <p>Select an item on the preview to edit it, or open Menu settings to change the layout and branding.</p>
      </div>
      <div class="workspace">
        <section class="canvas" aria-label="Menu canvas">
          <iframe id="menu-preview" title="Bake and Melt menu canvas" src="../?editor=1"></iframe>
        </section>
        <aside class="inspector">
          <div class="editor-modes" role="group" aria-label="Editing tools">
            <button id="edit-items" class="button" type="button" aria-pressed="true">Items &amp; extras</button>
            <button id="edit-layout" class="button" type="button" aria-pressed="false" disabled>Menu settings</button>
          </div>
          <section id="layout-panel" hidden aria-label="Menu settings"></section>
          <div id="item-panel">
            <label>Menu item<select id="item-picker" disabled><option value="">Select an item</option></select></label>
            <p id="empty-selection">Select an item to edit it, or use + Add in a menu category.</p>
            <form id="item-form" hidden>
              <h2 id="new-item-heading" hidden></h2>
              <div class="field-group" id="extra-group-field" hidden>
                <label>Extras group
                  <select name="extra-group">
                    <option value="drizzles">Warm drizzles</option>
                    <option value="fruits">Fruits</option>
                  </select>
                </label>
              </div>
              <div class="field-group" id="photo-fields" role="group" aria-labelledby="photo-title" hidden>
                <h2 id="photo-title">Item photo</h2>
                <input name="photo-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
                <div class="photo-actions">
                  <button id="change-photo" class="button" type="button" aria-describedby="photo-help">Change photo</button>
                  <button id="restore-photo" class="button" type="button" hidden>Return to original</button>
                </div>
                <p id="photo-help">JPG, PNG or WebP, up to 20 MB.</p>
                <p id="photo-notice" role="status"></p>
              </div>
              <div class="field-group" id="name-fields">
                <label>English name<input name="name-en" maxlength="100" required></label>
                <label>Georgian name<input name="name-ka" maxlength="100" lang="ka" required></label>
              </div>
              <div class="field-group" id="description-fields">
                <label>English description<textarea name="description-en" rows="3" maxlength="700"></textarea></label>
                <label>Georgian description<textarea name="description-ka" rows="3" maxlength="700" lang="ka"></textarea></label>
              </div>
              <div class="field-group" id="ingredients-fields" hidden>
                <label>English ingredients on card<textarea name="ingredients-en" rows="3" maxlength="200"></textarea></label>
                <label>Georgian ingredients on card<textarea name="ingredients-ka" rows="3" maxlength="200" lang="ka"></textarea></label>
              </div>
              <div class="field-group">
                <label id="price-field"><span id="price-label">Price (GEL)</span><input name="price" type="number" inputmode="decimal" min="0" max="999.99" step="0.01" required></label>
                <label class="availability" id="visibility-field"><input name="visible" type="checkbox"> Show on the public menu</label>
                <label class="availability" id="offer-extras-field" hidden><input name="offer-extras" type="checkbox"> Offer extras with this item</label>
                <label class="availability" id="free-toppings-field" hidden><input name="free-toppings" type="checkbox"> Include toppings at no charge</label>
              </div>
              <div class="publish-actions">
                <button id="reset-item" class="button" type="button" disabled>Discard edits</button>
                <button id="publish-item" class="button primary" type="submit" disabled>Publish item</button>
              </div>
              <button id="preview-item" class="button preview-button" type="button">Preview details</button>
              <button id="delete-item" class="button danger preview-button" type="button" hidden>Delete item</button>
            </form>
            <p id="editor-status" role="status"></p>
            <details id="menu-trash">
              <summary>Trash <span id="trash-count"></span></summary>
              <p id="trash-empty">No deleted entries.</p>
              <ul id="trash-list"></ul>
            </details>
          </div>
        </aside>
      </div>
      <dialog id="delete-confirmation" aria-labelledby="delete-title" aria-describedby="delete-message">
        <h2 id="delete-title">Delete this entry?</h2>
        <p id="delete-message"></p>
        <form method="dialog" class="publish-actions">
          <button class="button" type="submit" value="cancel" autofocus>Cancel</button>
          <button class="button danger-solid" type="submit" value="delete">Move to Trash</button>
        </form>
      </dialog>
    </main>
  <?php endif; ?>
</body>
</html>
