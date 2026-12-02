(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const requestForm = byId('recovery-request'), resetForm = byId('recovery-reset');
  const status = byId('recovery-status'), api = window.NfcAccount;
  const parameters = new URLSearchParams(location.search);
  const returnTo = parameters.get('returnTo') === 'order' ? 'order' : 'profile';
  let token = new URLSearchParams(location.hash.slice(1)).get('token');
  // Keep the bearer token out of browser history and subsequent navigation.
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  let source = '', failed = false, busy = false, cooldownUntil = 0;
  let recoveryEmail = '';
  const resend = byId('recovery-resend'), code = byId('recovery-code');
  const t = value => window.NfcLanguage?.t(value) || value;
  function message(value, error = false) {
    source = value; failed = error;
    status.textContent = t(value); status.classList.toggle('is-error', error);
  }
  function links() {
    for (const [id, path] of [['recovery-signin', 'index.html'], ['recovery-new-link', 'recovery.html']]) {
      const target = new URL(path, location.href);
      target.searchParams.set('lang', document.documentElement.lang);
      target.searchParams.set('returnTo', returnTo);
      if (id === 'recovery-signin') target.searchParams.set('mode', 'signin');
      byId(id).href = target.href;
    }
  }
  function controls() {
    for (const input of document.querySelectorAll('.account-form input, .account-form button')) input.disabled = busy;
    requestForm.querySelector('button').disabled = busy || Date.now() < cooldownUntil;
    resend.disabled = busy || Date.now() < cooldownUntil;
    requestForm.setAttribute('aria-busy', String(busy)); resetForm.setAttribute('aria-busy', String(busy));
  }
  if (token) {
    requestForm.hidden = true;
    byId('recovery-code-fields').hidden = true; code.required = false;
    if (/^[a-f0-9]{64}$/.test(token)) resetForm.hidden = false;
    else {
      token = null;
      message('This reset link is invalid or has expired. Request a new link.', true);
      byId('recovery-new-link').hidden = false;
    }
  }
  async function sendCode() {
    if (busy || Date.now() < cooldownUntil || !requestForm.reportValidity()) return;
    busy = true; controls(); message('Sending reset code…');
    try {
      recoveryEmail = byId('recovery-email').value.trim().toLowerCase();
      await api.request('forgot-password', { email: recoveryEmail });
      cooldownUntil = Date.now() + 60000;
      token = null; code.value = ''; code.required = true;
      byId('recovery-code-fields').hidden = false;
      byId('recovery-reset-email').value = recoveryEmail;
      requestForm.hidden = true; resetForm.hidden = false; resend.hidden = false;
      byId('recovery-new-link').hidden = false;
      message('If this email has a password account, a six-digit reset code will be sent. Check your inbox and spam folder.');
    } catch (error) { message(error.message || 'Password recovery is temporarily unavailable. Please contact our team.', true); }
    finally { busy = false; controls(); status.focus(); }
  }
  requestForm.addEventListener('submit', event => {
    event.preventDefault(); void sendCode();
  });
  resend.addEventListener('click', () => { void sendCode(); });
  const password = byId('recovery-password'), repeat = byId('recovery-repeat');
  repeat.addEventListener('input', () => repeat.setCustomValidity(''));
  password.addEventListener('input', () => repeat.setCustomValidity(''));
  byId('recovery-show').addEventListener('change', event => {
    password.type = repeat.type = event.target.checked ? 'text' : 'password';
  });
  resetForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || (!token && !recoveryEmail)) return;
    repeat.setCustomValidity(password.value === repeat.value ? '' : t('The passwords do not match.'));
    if (!resetForm.reportValidity()) return;
    busy = true; controls(); message('Updating your password…');
    try {
      const identity = token ? { token } : { email: recoveryEmail, code: code.value.trim() };
      await api.request('reset-password', { ...identity, password: password.value, passwordRepeat: repeat.value });
      token = null; recoveryEmail = ''; resetForm.reset(); resetForm.hidden = true; resend.hidden = true;
      byId('recovery-new-link').hidden = true;
      message('Your password has been reset. Sign in with your new password.');
    } catch (error) {
      message(error.message || 'Password recovery is temporarily unavailable. Please contact our team.', true);
      if (token && !error.field && error.status === 422) {
        token = null; resetForm.reset(); resetForm.hidden = true; byId('recovery-new-link').hidden = false;
      }
    } finally { busy = false; controls(); status.focus(); }
  });
  window.addEventListener('nfc-language-change', () => {
    message(source, failed); repeat.setCustomValidity(''); links();
  });
  links(); setInterval(controls, 1000);
})();
