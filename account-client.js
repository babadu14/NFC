/* The account session lives on the server. No passwords or login tokens are persisted in the browser. */
(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const endpoint = new URL('api/account.php', base);
  const localMessage = 'Open the published website to use your account. Accounts are not available in this local preview.';
  let state = { user: null, csrf: null, googleClientId: null, googleNonce: null, businessLookup: false, emailVerification: null, error: null };
  class AccountError extends Error {
    constructor(message, field = '', status = 0) { super(message); this.field = field; this.status = status; }
  }
  function formatAddress(value = '') {
    return value.trim().replace(/\p{L}/u, letter => /[a-z]/.test(letter) ? letter.toUpperCase() : letter);
  }
  function update(result) {
    state = { ...state, ...result, error: null };
    if (state.user) state.user = { ...state.user, address: formatAddress(state.user.address || '') };
    if (state.user?.profileComplete) {
      const values = { 'order-name': state.user.firstName + ' ' + state.user.lastName, 'order-email': state.user.email };
      for (const [id, value] of Object.entries(values)) {
        const field = document.getElementById(id); if (field && !field.value.trim() && value) field.value = value;
      }
    }
    window.dispatchEvent(new CustomEvent('nfc-account-change', { detail: { user: state.user } }));
  }
  async function connect(options = {}, target = endpoint) {
    if (!['https:', 'http:'].includes(location.protocol)) throw new AccountError(localMessage);
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(target, { credentials: 'same-origin', cache: 'no-store', ...options, signal: controller.signal });
      let result;
      try { result = await response.json(); } catch (_) { throw new AccountError('The account service is temporarily unavailable.'); }
      if (!response.ok || !result.ok) throw new AccountError(result.message || 'The account service is temporarily unavailable.', result.field, response.status);
      return result;
    } catch (error) {
      if (error instanceof AccountError) throw error;
      throw new AccountError('The account service is temporarily unavailable.');
    } finally { clearTimeout(timeout); }
  }
  async function refresh() {
    try { const result = await connect(); update(result); return state; }
    catch (error) { state = { ...state, error: error.message }; return state; }
  }
  async function request(action, data = {}) {
    await ready;
    if (!state.csrf) await refresh();
    if (!state.csrf) throw new AccountError(state.error || 'The account service is temporarily unavailable.');
    try {
      const result = await connect({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NFC-Account-Token': state.csrf }, body: JSON.stringify({ ...data, action }) });
      if (Object.hasOwn(result, 'user')) update(result);
      return result;
    } catch (error) {
      if (error.status === 403 || error.status === 401) await refresh();
      throw error;
    }
  }
  const header = document.querySelector('.header'), nav = header?.querySelector('.header-nav');
  const actions = document.createElement('div'); actions.className = 'header-actions';
  const accountLinks = document.createElement('div'); accountLinks.className = 'header-account-links';
  function placeAccountLinks() {
    if (!header || !nav) return;
    if (header.classList.contains('is-compact')) nav.append(accountLinks);
    else if (state.user) actions.append(accountLinks);
    else actions.prepend(accountLinks);
  }
  function guestLink(label, mode, className) {
    const link = document.createElement('a'); link.className = className; link.textContent = label;
    const url = new URL('account/index.html', base), current = new URL(location.href);
    url.searchParams.set('mode', mode);
    url.searchParams.set('returnTo', current.pathname.replace(/index\.html$/, '').endsWith('/order/') || current.searchParams.get('returnTo') === 'order' ? 'order' : 'profile');
    link.href = url.href; link.setAttribute('data-page-link', '');
    if (current.pathname.replace(/index\.html$/, '').endsWith('/account/') && (current.searchParams.get('mode') || 'signin') === mode) link.setAttribute('aria-current', 'page');
    return link;
  }
  function renderHeader() {
    accountLinks.replaceChildren();
    accountLinks.classList.toggle('is-signed-in', !!state.user);
    if (state.user) {
      const link = document.createElement('a');
      link.className = 'account-link account-icon'; link.setAttribute('aria-label', 'Profile'); link.setAttribute('data-page-link', '');
      link.href = new URL('profile/index.html', base).href;
      if (location.pathname.replace(/index\.html$/, '').endsWith('/profile/')) link.setAttribute('aria-current', 'page');
      const icon = document.createElement('span'); icon.className = 'account-icon-symbol'; icon.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span'); label.className = 'account-icon-label'; label.textContent = 'Profile';
      link.append(icon, label); accountLinks.append(link);
    } else accountLinks.append(guestLink('Sign in', 'signin', 'account-link'), guestLink('Register', 'register', 'account-link account-register-link'));
    placeAccountLinks();
  }
  if (header && nav) {
    header.classList.add('has-account-actions');
    const chooser = header.querySelector('.language-switcher'); if (chooser) actions.prepend(chooser);
    header.append(actions); renderHeader();
    window.addEventListener('nfc-header-mode-change', placeAccountLinks);
    window.addEventListener('nfc-account-change', renderHeader);
  }
  const ready = refresh();
  async function orders(after = null, view = 'current') {
    await ready;
    const target = new URL(endpoint); target.searchParams.set('action', 'orders');
    target.searchParams.set('view', view);
    if (after !== null) target.searchParams.set('after', after);
    try {
      const result = await connect({}, target);
      for (const order of result.orders) order.customer.address = formatAddress(order.customer.address || '');
      return result;
    }
    catch (error) { if (error.status === 401) await refresh(); throw error; }
  }
  async function designs(id = null) {
    await ready;
    const target = new URL(endpoint); target.searchParams.set('action', 'designs');
    if (id !== null) target.searchParams.set('id', id);
    try { return await connect({}, target); }
    catch (error) { if (error.status === 401) await refresh(); throw error; }
  }
  window.NfcAccount = Object.freeze({ get state() { return state; }, ready, request, refresh, orders, designs, formatAddress });
})();
