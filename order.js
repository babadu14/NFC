(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('order-form'), cart = window.NfcOrderCart;
  if (!form || !cart) return;
  const list = byId('order-items'), urlField = byId('order-url');
  const urlRequired = byId('order-url-required'), urlHelp = byId('order-url-help'), urlMenuHelp = byId('order-url-menu-help');
  const status = byId('order-status');
  const submit = byId('order-send'), submitLabel = byId('order-send-label');
  const detailsField = byId('order-details'), referenceField = byId('order-reference-file');
  const referenceStatus = byId('order-reference-status'), referenceClear = byId('order-reference-clear');
  const menuExtraFields = [detailsField, referenceField].filter(Boolean);
  const menuChoice = byId('order-digital-menu'), menuChoiceDraft = byId('order-menu-draft');
  const menuPlanGroup = byId('order-digital-menu-plans'), menuPlanDraftGroup = byId('order-menu-draft-plans');
  const menuPlanOptions = Array.from(menuPlanGroup?.querySelectorAll('input[name="order-digital-menu-plan"]') ?? []);
  const menuPlanDraftOptions = Array.from(menuPlanDraftGroup?.querySelectorAll('input[name="order-menu-draft-plan"]') ?? []);
  const menuPlans = new Set(['image', 'classic', 'website']);
  const menuDraftKey = 'nfc-order-digital-menu-v1';
  const menuPlanDraftKey = 'nfc-order-digital-menu-plan-v1';
  let menuPlan = '';
  function syncMenuChoice(checked, plan) {
    menuPlan = menuPlans.has(plan) ? plan : '';
    if (menuChoice) menuChoice.checked = checked;
    if (menuChoiceDraft) menuChoiceDraft.checked = checked;
    const showMenuExtras = Boolean(menuChoice?.checked);
    for (const field of menuExtraFields) {
      field.disabled = !showMenuExtras;
      const wrapper = field.closest('.order-field');
      if (wrapper) wrapper.hidden = !showMenuExtras;
    }
    if (referenceClear) referenceClear.disabled = !showMenuExtras;
    if (menuPlanGroup) menuPlanGroup.hidden = !menuChoice?.checked;
    if (menuPlanDraftGroup) menuPlanDraftGroup.hidden = !menuChoiceDraft?.checked;
    for (const option of menuPlanOptions) {
      option.checked = option.value === menuPlan;
      option.required = Boolean(menuChoice?.checked);
    }
    for (const option of menuPlanDraftOptions) option.checked = option.value === menuPlan;
    if (!menuChoice || !urlRequired || !urlHelp || !urlMenuHelp) return;
    urlField.required = !checked;
    urlRequired.hidden = urlHelp.hidden = checked;
    urlMenuHelp.hidden = !checked;
    urlField.setAttribute('aria-describedby', checked ? urlMenuHelp.id : urlHelp.id);
  }
  function restoreMenuChoice() {
    try { syncMenuChoice(sessionStorage.getItem(menuDraftKey) === '1', sessionStorage.getItem(menuPlanDraftKey)); }
    catch (_) { /* Keep the current choice when browser storage is unavailable. */ }
  }
  function saveMenuChoice(checked, plan = menuPlan) {
    syncMenuChoice(checked, plan);
    try {
      if (checked) sessionStorage.setItem(menuDraftKey, '1');
      else sessionStorage.removeItem(menuDraftKey);
      if (menuPlan) sessionStorage.setItem(menuPlanDraftKey, menuPlan);
      else sessionStorage.removeItem(menuPlanDraftKey);
    } catch (_) { /* The current page can still send the selection. */ }
  }
  restoreMenuChoice();
  let editingQuantity = false, sending = false, sentRequest = null, pendingAttempt = null, changedDuringSend = false, completingOrder = false;
  const successDialog = byId('order-success-dialog');
  byId('order-success-close').addEventListener('click', () => successDialog.close());
  successDialog.addEventListener('click', event => {
    const box = successDialog.getBoundingClientRect();
    if (event.target === successDialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) successDialog.close();
  });
  const account = window.NfcAccount;
  const gate = byId('order-account-gate'), confirm = byId('order-confirm'), confirmStatus = byId('order-confirm-status');
  let accountIdentity = '', confirmedUntil = 0, confirming = false, confirmationTimer;
  const identityOf = user => user?.profileComplete ? JSON.stringify([user.id, user.firstName, user.lastName, user.email, user.city, user.address]) : '';
  const isConfirmed = () => !!accountIdentity && identityOf(account?.state.user) === accountIdentity && !account?.state.error && confirmedUntil > Date.now();
  function resetConfirmation() {
    clearTimeout(confirmationTimer); confirmedUntil = 0;
    confirm.textContent = 'Confirm details';
    confirmStatus.textContent = 'Confirm your details before sending your order.';
  }
  function syncAccount() {
    const user = account?.state.user, identity = account?.state.error ? '' : identityOf(user);
    if (identity !== accountIdentity) { accountIdentity = identity; resetConfirmation(); invalidate(); }
    form.hidden = !identity; gate.hidden = !!identity;
    byId('order-account-retry').hidden = !account?.state.error;
    byId('order-gate-status').textContent = account?.state.error
      ? 'We could not check your account. Please try again.'
      : user && !user.profileComplete ? 'Complete your profile before ordering.' : 'Create an account or sign in to continue with your order.';
    byId('order-name').value = identity ? user.firstName + ' ' + user.lastName : '';
    byId('order-email').value = identity ? user.email : '';
    byId('order-city').value = identity ? user.city || '' : '';
    byId('order-address').value = identity ? user.address || '' : '';
    busy(sending);
  }
  confirm.addEventListener('click', async () => {
    if (confirming || sending || !accountIdentity) return;
    confirming = true; confirm.disabled = true; confirm.textContent = 'Checking…';
    const identity = accountIdentity;
    try {
      const result = await account.request('confirm-order', { name: byId('order-name').value, email: byId('order-email').value });
      if (identity !== accountIdentity || identity !== identityOf(result.user)) throw new Error('Your account details changed. Please reload and confirm them again.');
      confirmedUntil = result.confirmedUntil * 1000;
      confirm.textContent = 'Details confirmed';
      confirmStatus.textContent = 'Your account details are confirmed. You can send your order.';
      clearTimeout(confirmationTimer);
      confirmationTimer = setTimeout(() => { resetConfirmation(); busy(sending); }, Math.max(0, confirmedUntil - Date.now()));
    } catch (error) { resetConfirmation(); confirmStatus.textContent = error.message; }
    finally { confirming = false; busy(sending); }
  });
  byId('order-account-retry').addEventListener('click', async () => {
    byId('order-account-retry').disabled = true;
    try { await account?.refresh(); syncAccount(); }
    finally { byId('order-account-retry').disabled = false; }
  });
  window.addEventListener('nfc-account-change', syncAccount);
  account?.ready.then(syncAccount);
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const nameOf = item => item.kind === 'ready' ? cart.designs[item.designId].name : item.name;
  const money = value => value.toLocaleString('en-US') + ' ₾';
  const validationSources = new Map();
  function setValidity(field, message) {
    if (message) validationSources.set(field, message);
    else validationSources.delete(field);
    field.setCustomValidity(window.NfcI18n?.t(message) || message);
  }
  function syncReferenceSelection() {
    if (!referenceField) return;
    const file = referenceField.files?.[0];
    const error = window.NfcReferenceFile?.error(file) || '';
    setValidity(referenceField, error);
    if (referenceStatus) {
      referenceStatus.setAttribute('translate', file && !error ? 'no' : 'yes');
      referenceStatus.textContent = error || file?.name || '';
    }
    if (referenceClear) referenceClear.hidden = !file;
  }
  function clearReferenceSelection() {
    if (!referenceField) return;
    referenceField.value = '';
    syncReferenceSelection();
  }
  window.addEventListener('nfc-language-change', () => {
    for (const [field, message] of validationSources) {
      if (field.isConnected && field.validity.customError) setValidity(field, message);
      else validationSources.delete(field);
    }
  });
  function invalidate() {
    if (sending) { changedDuringSend = true; return; }
    sentRequest = pendingAttempt = null;
    status.textContent = '';
    busy(false);
  }
  function busy(value) {
    const detailsConfirmed = isConfirmed();
    sending = value;
    form.setAttribute('aria-busy', String(value));
    form.classList.toggle('order-details-confirmed', detailsConfirmed);
    for (const fieldset of form.querySelectorAll('fieldset')) fieldset.disabled = value;
    for (const control of list.querySelectorAll('input, button')) control.disabled = value;
    if (menuChoiceDraft) menuChoiceDraft.disabled = value;
    for (const option of menuPlanOptions) option.disabled = value || !menuChoice?.checked;
    for (const option of menuPlanDraftOptions) option.disabled = value || !menuChoiceDraft?.checked;
    submit.disabled = value || !!sentRequest || confirming || !accountIdentity;
    confirm.disabled = value || confirming || !accountIdentity || detailsConfirmed;
    submitLabel.textContent = value ? 'Sending…' : sentRequest ? 'Request sent' : 'Send request';
  }
  function updateOverview(items) {
    const total = items.reduce((sum, item) => sum + item.quantity, 0);
    const backing = new Set(items.map(item => item.backing));
    byId('summary-quantity').textContent = total + (total === 1 ? ' card' : ' cards');
    byId('summary-price').textContent = money(items.reduce((sum, item) => sum + cart.unitPrice(item) * item.quantity, 0));
    for (const item of items) {
      const rate = byId('rate-' + item.id), amount = byId('amount-' + item.id);
      if (rate) rate.textContent = money(cart.unitPrice(item)) + ' × ' + item.quantity;
      if (amount) amount.textContent = money(cart.unitPrice(item) * item.quantity);
    }
    byId('summary-backing').textContent = !items.length ? '—' : backing.size > 1 ? 'As chosen per card' : backing.has('without') ? 'Without backing' : 'With 3M backing';
    byId('custom-design-note').hidden = !items.some(item => item.kind === 'custom');
  }
  async function downloadCustom(item, button) {
    button.disabled = true;
    try {
      const { png } = await cart.getCustomAsset(item.id);
      const url = URL.createObjectURL(png), link = make('a');
      link.href = url; link.download = 'nfc-' + item.id + '.png';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'Your custom card PNG is downloaded. It will also be attached automatically when you send your request.';
    } catch (_) { status.textContent = 'The saved image could not be downloaded. Please add your design again from Customize your NFC.'; }
    finally { button.disabled = false; }
  }
  function render(items = cart.getItems()) {
    if (!completingOrder) invalidate();
    updateOverview(items);
    if (editingQuantity) return;
    list.replaceChildren();
    list.classList.toggle('is-compact', items.length > 1);
    list.dataset.size = !items.length ? 'empty' : items.length === 1 ? 'single' : items.length === 2 ? 'pair' : items.length <= 4 ? 'few' : 'many';
    byId('order-empty').hidden = items.length > 0;
    for (const item of items) {
      const article = make('article', 'order-item'); article.dataset.itemId = item.id;
      const remove = make('button', 'order-item-remove', '×'); remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + nameOf(item) + ' from your order');
      remove.addEventListener('click', () => {
        try { cart.remove(item.id); } catch (_) { status.textContent = 'This card could not be removed. Please try again.'; }
      });
      const image = make('img', 'order-item-image');
      image.src = item.kind === 'ready' ? '../assets/' + cart.designs[item.designId].image : item.preview;
      image.alt = nameOf(item) + ' NFC card'; image.width = image.height = 320;
      const title = make('h3', '', nameOf(item));
      if (item.kind === 'custom') title.setAttribute('translate', 'no');
      const backing = make('p', 'order-item-backing', item.backing === 'without' ? 'Without backing' : 'With 3M backing');
      const row = make('div', 'order-item-quantity'), label = make('label', '', 'Quantity'), quantity = make('input');
      quantity.type = 'number'; quantity.id = 'quantity-' + item.id;
      quantity.min = 1; quantity.max = 1000; quantity.step = 1; quantity.required = true; quantity.value = item.quantity;
      quantity.dataset.quantityId = item.id; label.setAttribute('for', quantity.id);
      quantity.setAttribute('aria-label', 'Quantity for ' + nameOf(item));
      quantity.addEventListener('input', () => {
        invalidate(); setValidity(quantity, '');
        const value = Number(quantity.value);
        if (quantity.value.trim() === '' || !Number.isInteger(value) || value < 1 || value > 1000) {
          setValidity(quantity, 'Choose a whole number from 1 to 1,000.'); return;
        }
        try { editingQuantity = true; cart.setQuantity(item.id, value); }
        catch (_) { setValidity(quantity, 'The quantity could not be saved. Try again.'); }
        finally { editingQuantity = false; }
      });
      const cost = make('p', 'order-item-cost'), rate = make('span', '', money(cart.unitPrice(item)) + ' × ' + item.quantity), amount = make('strong', '', money(cart.unitPrice(item) * item.quantity));
      rate.id = 'rate-' + item.id; amount.id = 'amount-' + item.id;
      cost.append(rate, amount);
      row.append(label, quantity); article.append(remove, image, title, backing, row, cost);
      if (item.kind === 'custom') {
        const download = make('button', 'order-item-download', 'Download design'); download.type = 'button';
        download.addEventListener('click', () => { void downloadCustom(item, download); });
        article.append(download);
      }
      list.append(article);
    }
    busy(sending);
  }
  form.addEventListener('input', event => {
    if (event.target !== referenceField && typeof event.target.setCustomValidity === 'function') setValidity(event.target, '');
    invalidate();
  });
  form.addEventListener('change', event => {
    if (event.target === menuChoice) saveMenuChoice(menuChoice.checked);
    else if (menuPlanOptions.includes(event.target) && event.target.checked) saveMenuChoice(Boolean(menuChoice?.checked), event.target.value);
    if (event.target === referenceField) syncReferenceSelection();
    else if (typeof event.target.setCustomValidity === 'function') setValidity(event.target, '');
    invalidate();
  });
  referenceClear?.addEventListener('click', () => {
    clearReferenceSelection();
    referenceField?.focus();
    invalidate();
  });
  menuChoiceDraft?.addEventListener('change', () => {
    saveMenuChoice(menuChoiceDraft.checked);
    invalidate();
  });
  for (const option of menuPlanDraftOptions) {
    option.addEventListener('change', () => {
      if (!option.checked) return;
      saveMenuChoice(Boolean(menuChoiceDraft?.checked), option.value);
      invalidate();
    });
  }
  form.addEventListener('invalid', event => {
    if (event.target === urlField) status.textContent = 'Enter a valid website link.';
  }, true);
  function normalizeDestination() {
    let value = urlField.value.trim();
    setValidity(urlField, '');
    if (!value) {
      urlField.value = '';
      return '';
    }
    try {
      if (value.startsWith('//')) value = 'https:' + value;
      else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[a-z0-9.-]+:\d+(?:[/?#]|$)/i.test(value)) throw new Error('Unsupported scheme');
        value = 'https://' + value;
      }
      const url = new URL(value);
      if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error('Invalid link');
      urlField.value = url.href;
      return url.href;
    } catch (_) { setValidity(urlField, 'Enter a valid website link.'); return ''; }
  }
  urlField.addEventListener('blur', normalizeDestination);
  const emptyDialog = byId('order-empty-dialog');
  byId('order-empty-close').addEventListener('click', () => emptyDialog.close());
  function requireCards() {
    if (cart.getItems().length) return true;
    status.textContent = 'Add at least one card before sending your request.';
    if (!emptyDialog.open) emptyDialog.showModal();
    return false;
  }
  submit.addEventListener('click', event => {
    if (!requireCards()) { event.preventDefault(); return; }
    normalizeDestination();
    if (urlField.required && !urlField.value) status.textContent = 'Enter a valid website link.';
  });
  function collectRequest() {
    if (!requireCards()) return null;
    if (!isConfirmed()) {
      resetConfirmation(); busy(false);
      confirmStatus.textContent = 'Confirm your details before sending your order.';
      status.textContent = 'Confirm your details before sending your order.';
      confirm.focus();
      return null;
    }
    setValidity(urlField, '');
    const items = cart.getItems();
    if (items.length > 50) { status.textContent = 'Please send no more than 50 designs in one request.'; return null; }
    // Quantity controls live alongside each preview, outside the contact form.
    for (const input of list.querySelectorAll('input[data-quantity-id]')) if (!input.reportValidity()) return;
    const destination = normalizeDestination();
    if (!form.reportValidity()) return null;
    const digitalMenuRequested = Boolean(menuChoice?.checked);
    const selectedPlan = menuPlanOptions.find(option => option.checked)?.value;
    const details = digitalMenuRequested ? detailsField?.value.trim().slice(0, 2000) : '';
    const text = (id, max) => byId(id).value.trim().slice(0, max);
    return {
      destination,
      digitalMenuRequested,
      ...(digitalMenuRequested && menuPlans.has(selectedPlan) ? { digitalMenuPlan: selectedPlan } : {}),
      ...(details ? { details } : {}),
      customer: { name: text('order-name', 161), email: text('order-email', 254), city: text('order-city', 80), address: text('order-address', 240) },
      items: items.map(item => ({ id: item.id, kind: item.kind, quantity: item.quantity, backing: item.backing, ...(item.kind === 'ready' ? { designId: item.designId } : { name: item.name }) }))
    };
  }
  async function attachmentTools() {
    if (!window.NfcReferenceFile) {
      // Older checkout pages may still load this script without its new dependency.
      try { await import('./reference-file.js?v=20261125-reference-file'); }
      catch (_) { throw new Error('Your request could not be sent. Please try again, or contact our team.'); }
    }
    return window.NfcReferenceFile;
  }
  async function sendRequest(request, reference) {
    if (sending) return;
    if (!isConfirmed()) { resetConfirmation(); busy(false); return; }
    changedDuringSend = false;
    busy(true);
    status.textContent = 'Sending your request…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      if (!['http:', 'https:'].includes(window.location.protocol)) throw new Error('To send your request, open the published website. Sending is not available in this local preview.');
      const endpoint = new URL('../api/order-request.php', window.location.href);
      const settings = { credentials: 'same-origin', cache: 'no-store', signal: controller.signal };
      const sessionResponse = await fetch(endpoint, settings);
      let session;
      try { session = await sessionResponse.json(); }
      catch (_) { throw new Error('Online sending is not available yet. Please contact our team.'); }
      if (sessionResponse.status === 401 || sessionResponse.status === 403) { await account.refresh(); syncAccount(); }
      if (!sessionResponse.ok || !session.ok || !session.configured) throw new Error(session.message || 'Online sending is not available yet. Please contact our team.');
      const files = reference || request.items.some(item => item.kind === 'custom') ? await attachmentTools() : null;
      let bytes = 0;
      for (const item of request.items) {
        if (item.kind !== 'custom' || item.png) continue;
        let png;
        try { ({ png } = await cart.getCustomAsset(item.id)); }
        catch (_) { throw new Error('A saved custom design could not be attached. Please add it again from Customize your NFC.'); }
        if (!png || png.type !== 'image/png' || png.size > 4 * 1024 * 1024) throw new Error('A custom design is missing or too large. Please add it again.');
        bytes += png.size;
        item.png = await files.read(png, 'A custom design could not be attached. Please add it again from Customize your NFC.');
      }
      if (bytes > 8 * 1024 * 1024) throw new Error('The custom designs exceed 8 MB. Please send fewer designs in one request.');
      const referenceError = reference && files.error(reference);
      if (referenceError) throw new Error(referenceError);
      const referenceAttachment = reference ? {
        name: reference.name,
        data: await files.read(reference, 'The reference file could not be attached. Choose the file again.')
      } : null;
      const fingerprint = JSON.stringify([request, reference && [reference.name, reference.size, reference.lastModified]]);
      if (pendingAttempt?.fingerprint !== fingerprint) {
        const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
        pendingAttempt = { fingerprint, id };
      }
      const body = { requestId: pendingAttempt.id, ...request, ...(referenceAttachment ? { referenceAttachment } : {}) };
      const response = await fetch(endpoint, { ...settings, method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NFC-Token': session.token }, body: JSON.stringify(body) });
      let result;
      try { result = await response.json(); }
      catch (_) { throw new Error('The website could not confirm that your request was sent. Please try again.'); }
      if (response.status === 401 || response.status === 403) { await account.refresh(); syncAccount(); }
      if (response.status === 409) resetConfirmation();
      if (!response.ok || !result.ok || typeof result.body !== 'string') throw new Error(result.message || 'Your request could not be sent. Please try again, or contact our team.');
      sentRequest = true;
      pendingAttempt = null;
      saveMenuChoice(false, '');
      if (detailsField) detailsField.value = '';
      clearReferenceSelection();
      let selectionWarning = false;
      completingOrder = true;
      try { cart.completeOrder(request.items); }
      catch (_) { selectionWarning = true; }
      finally { completingOrder = false; }
      status.textContent = selectionWarning ? 'Your request was sent. Please check your saved selection before placing another order.' : 'Your request has been submitted';
      byId('order-success-reference').hidden = !Number.isSafeInteger(result.orderId) || result.orderId < 1;
      byId('order-success-id').textContent = Number.isSafeInteger(result.orderId) && result.orderId > 0 ? 'HRF' + result.orderId + 'C' : '';
      if (!successDialog.open) successDialog.showModal();
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? 'We could not confirm delivery in time. Please try again; retrying the same request will not send a duplicate.' : error.message || 'Your request could not be sent. Please try again, or contact our team.';
    } finally {
      clearTimeout(timeout);
      busy(false);
      if (changedDuringSend) {
        const wasSent = !!sentRequest;
        invalidate();
        status.textContent = wasSent ? 'Your previous request was sent. Your selection has changed; check it before sending a new request.' : 'Your selection changed while sending. Please check it and try again.';
      }
    }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (sending || sentRequest) return;
    if (menuChoice?.checked) syncReferenceSelection();
    const request = collectRequest();
    if (!request) return;
    const reference = request.digitalMenuRequested ? referenceField?.files?.[0] : undefined;
    void sendRequest(request, reference);
  });
  cart.subscribe(render);
  window.addEventListener('pageshow', event => {
    restoreMenuChoice();
    syncReferenceSelection();
    render();
    if (event.persisted) void account?.refresh().then(syncAccount);
  });
  render();
})();
