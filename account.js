(() => {
  'use strict';
  const api = window.NfcAccount, byId = id => document.getElementById(id);
  if (!api || !byId('account-register-form')) return;
  const t = message => window.NfcI18n?.t(message) || message;
  const recoveryLink = byId('account-forgot-password');
  const recoveryPrompt = byId('account-recovery-prompt');
  function updateRecoveryLink() {
    if (!recoveryLink) return;
    const target = new URL('recovery.html', location.href);
    target.searchParams.set('lang', document.documentElement.lang);
    target.searchParams.set('returnTo', new URL(location.href).searchParams.get('returnTo') === 'order' ? 'order' : 'profile');
    recoveryLink.href = target.href;
  }
  updateRecoveryLink(); window.addEventListener('nfc-language-change', updateRecoveryLink);
  const status = byId('account-status'), register = byId('account-register-form'), login = byId('account-signin-form');
  const business = byId('account-business'), code = byId('account-business-code'), name = byId('account-business-name');
  const lookupStatus = byId('account-business-status'), lookupButton = byId('account-lookup');
  const fields = { firstName: byId('account-first-name'), lastName: byId('account-last-name'), email: byId('account-email'), password: byId('account-password'), passwordRepeat: byId('account-password-repeat'), city: byId('account-city'), address: byId('account-address'), code: byId('account-email-code'), businessCode: code, businessName: name };
  fields.address.addEventListener('blur', () => { fields.address.value = api.formatAddress(fields.address.value); });
  const businessNameField = byId('account-business-name-field'), emailStatus = byId('account-email-status');
  let emailFeedback = null;
  const errorSources = new Map();
  const passwordToggles = [...document.querySelectorAll('[data-password-toggle]')];
  let mode = new URL(location.href).searchParams.get('mode') === 'register' ? 'register' : 'signin';
  let busy = false, lookupVersion = 0, lookupTimer = null, googleInitialized = false, googleLoading = null, lastLookup = '', displayedUser = null, editing = false, loginRejected = false;
  function message(value = '', error = false) { status.textContent = value; status.classList.toggle('is-error', error); }
  function validity(field, source = '') {
    field.setCustomValidity(t(source));
    if (source) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid');
    if (source) errorSources.set(field, source); else errorSources.delete(field);
  }
  function setBusy(value) {
    busy = value;
    byId('account-panel').setAttribute('aria-busy', String(value));
    for (const control of document.querySelectorAll('.account-form button, .account-form input, .account-tabs button, .account-signout, #account-edit')) control.disabled = value;
    renderEmailVerification();
  }
  function setPasswordVisibility(button, visible) {
    byId(button.getAttribute('aria-controls')).type = visible ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(visible));
    const label = t(visible ? 'Hide password' : 'Show password');
    button.setAttribute('aria-label', label); button.title = label;
  }
  for (const button of passwordToggles) button.addEventListener('click', () => {
    if (busy) return;
    const input = byId(button.getAttribute('aria-controls'));
    const start = input.selectionStart, end = input.selectionEnd, direction = input.selectionDirection;
    setPasswordVisibility(button, input.type === 'password');
    if (start !== null && end !== null) input.setSelectionRange(start, end, direction || 'none');
  });
  function clearPasswords() {
    for (const button of passwordToggles) {
      byId(button.getAttribute('aria-controls')).value = '';
      setPasswordVisibility(button, false);
    }
  }
  function emailIsVerified() {
    const state = api.state.emailVerification;
    return !!state && state.verifiedEmail === fields.email.value.trim().toLowerCase() && state.verifiedUntil * 1000 > Date.now();
  }
  function renderEmailVerification() {
    const address = fields.email.value.trim().toLowerCase(), state = api.state.emailVerification || {};
    const verified = emailIsVerified(), pending = state.challengeEmail === address && state.expiresAt * 1000 > Date.now();
    const send = byId('account-send-code'), verify = byId('account-verify-email');
    send.hidden = !!api.state.user;
    send.textContent = verified ? 'Verified' : pending ? 'Resend code' : 'Send code';
    send.disabled = busy || verified || (pending && state.resendAt * 1000 > Date.now());
    byId('account-email-verification').hidden = !!api.state.user || verified || !pending;
    fields.code.disabled = busy || !!api.state.user || verified || !pending;
    verify.disabled = busy;
    const feedback = emailFeedback?.email === address ? emailFeedback : null;
    emailStatus.textContent = api.state.user ? '' : feedback?.error ? feedback.message : verified ? 'Email verified.' : pending ? 'Enter the 6-digit code sent to your email. The code expires in 10 minutes.' : '';
    emailStatus.classList.toggle('is-error', !!feedback?.error && !api.state.user);
    emailStatus.classList.toggle('is-success', verified);
  }
  function updateCity() {
    const value = fields.city.value.trim();
    const invalid = value !== '' && value.toLowerCase() !== 'tbilisi' && value !== 'თბილისი';
    byId('account-city-error').hidden = !invalid;
    validity(fields.city, invalid ? 'Sorry, we only operate in Tbilisi.' : '');
  }
  async function sendEmailCode() {
    if (busy || api.state.user || emailIsVerified()) return;
    validity(fields.email); if (!fields.email.reportValidity()) return;
    setBusy(true); emailFeedback = null; message('Sending verification code…');
    let sent = false;
    try {
      await api.request('email-code', { email: fields.email.value.trim() });
      fields.code.value = ''; validity(fields.code); sent = true; message();
    } catch (error) {
      emailFeedback = { email: fields.email.value.trim().toLowerCase(), message: error.message, error: true };
      showError(error);
    } finally { setBusy(false); if (sent) fields.code.focus(); }
  }
  async function verifySignupEmail() {
    if (busy || api.state.user) return;
    validity(fields.code);
    if (!/^[0-9]{6}$/.test(fields.code.value.trim())) { validity(fields.code, 'Enter the 6-digit verification code.'); fields.code.reportValidity(); return; }
    setBusy(true); emailFeedback = null; message('Verifying your email…');
    try {
      await api.request('verify-email', { email: fields.email.value.trim(), code: fields.code.value.trim() });
      fields.code.value = ''; validity(fields.code); validity(fields.email); message();
    } catch (error) {
      emailFeedback = { email: fields.email.value.trim().toLowerCase(), message: error.message, error: true };
      showError(error);
    } finally { setBusy(false); }
  }
  function changeMode(next, updateUrl = true) {
    if (busy) return;
    mode = next === 'register' ? 'register' : 'signin';
    loginRejected = false; clearPasswords(); message();
    for (const field of errorSources.keys()) validity(field);
    if (updateUrl) {
      try { const url = new URL(location.href); url.searchParams.set('mode', mode); history.replaceState(history.state, '', url); } catch (_) { /* Local previews still work. */ }
    }
    render();
  }
  function updateBusiness() {
    const legal = register.querySelector('[name="account-type"]:checked')?.value === 'legal';
    business.hidden = !legal; code.required = legal;
    name.required = editing && legal;
    if (!legal) { clearTimeout(lookupTimer); lookupVersion++; code.value = ''; name.value = ''; lastLookup = ''; lookupStatus.textContent = ''; validity(code); }
    businessNameField.hidden = !legal || !name.value || lastLookup !== code.value.trim();
  }
  function render() {
    const user = api.state.user, complete = !!user?.profileComplete, completing = !!user && !complete;
    const parameters = new URL(location.href).searchParams;
    if (complete && ['signin', 'register'].includes(parameters.get('mode')) && ['order', 'profile', 'customize'].includes(parameters.get('returnTo'))) {
      const destination = new URL(parameters.get('returnTo') === 'order' ? '../order/' : parameters.get('returnTo') === 'customize' ? '../customize-your-nfc/' : '../profile/', location.href);
      destination.searchParams.set('lang', document.documentElement.lang === 'ka' ? 'ka' : 'en');
      location.replace(destination.href); return;
    }
    const userId = user?.id ?? null;
    if (displayedUser !== userId) {
      editing = false;
      displayedUser = userId; lookupVersion++; clearTimeout(lookupTimer);
      name.value = ''; code.value = ''; lastLookup = ''; lookupStatus.textContent = ''; lookupButton.disabled = busy; validity(code);
      if (user) {
        fields.firstName.value = user.firstName; fields.lastName.value = user.lastName; fields.email.value = user.email;
        fields.city.value = user.city || ''; fields.address.value = user.address || '';
        register.querySelectorAll('[name="account-type"]').forEach(input => { input.checked = input.value === user.accountType; });
        code.value = user.businessCode || ''; name.value = user.businessName || ''; lastLookup = code.value;
      }
    }
    byId('account-tabs').hidden = !!user;
    login.hidden = !!user || mode !== 'signin'; register.hidden = complete ? !editing : (!completing && mode !== 'register');
    if (recoveryPrompt) recoveryPrompt.hidden = !!user || mode !== 'signin' || !loginRejected;
    byId('account-profile').hidden = !complete || editing;
    byId('account-google-section').hidden = !!user;
    byId('account-register-title').textContent = editing ? 'Edit your profile' : completing ? 'Complete your profile' : 'Create your account';
    byId('account-register-copy').textContent = editing ? 'Update your details. Your email stays the same.' : completing ? 'Add your details to finish signing up.' : 'Your details, all in one place.';
    byId('account-register-submit').textContent = editing ? 'Save changes' : completing ? 'Save and continue' : 'Create account';
    byId('account-password-fields').hidden = !!user;
    fields.password.required = fields.passwordRepeat.required = !user;
    fields.email.readOnly = !!user;
    if (user) {
      fields.email.tabIndex = -1;
      if (document.activeElement === fields.email) fields.email.blur();
    } else fields.email.removeAttribute('tabindex');
    byId('account-email-lock').hidden = !user;
    byId('account-edit-cancel').hidden = !editing;
    byId('account-type-legend').textContent = editing ? 'Account type' : 'Register as';
    name.readOnly = true; name.setAttribute('aria-readonly', 'true');
    name.removeAttribute('placeholder');
    lookupButton.hidden = false;
    byId('account-register-switch').hidden = !!user;
    register.setAttribute('role', user ? 'form' : 'tabpanel');
    register.setAttribute('aria-labelledby', user ? 'account-register-title' : 'account-register-tab');
    for (const tab of document.querySelectorAll('[data-account-tab]')) { const selected = tab.dataset.accountTab === mode; tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1; }
    if (user) {
      if (!completing) {
        byId('profile-name').textContent = window.NfcNames?.display(user.firstName + ' ' + user.lastName) || user.firstName + ' ' + user.lastName;
        byId('profile-email').textContent = user.email;
        byId('profile-city').textContent = user.city || '';
        byId('profile-address').textContent = user.address || '';
        byId('profile-type').textContent = user.accountType === 'legal' ? 'Legal entity' : 'Individual';
        byId('profile-business-row').hidden = user.accountType !== 'legal';
        byId('profile-code-row').hidden = user.accountType !== 'legal';
        byId('profile-business').textContent = user.businessName || '';
        byId('profile-code').textContent = user.businessCode || '';
      }
    }
    updateBusiness();
    updateCity(); renderEmailVerification();
  }
  function showError(error, signin = false) {
    message(error.message || 'Please check your account details.', true);
    let field = fields[error.field];
    if (signin && error.field === 'email') field = byId('account-login-email');
    if (field && !field.closest('[hidden]')) {
      validity(field, error.message);
      if (!field.readOnly) { field.reportValidity(); field.focus(); }
    }
  }
  async function lookup(force = false) {
    clearTimeout(lookupTimer);
    if (busy || business.hidden) return;
    const value = code.value.trim();
    if (!/^[0-9]{9}$/.test(value)) { validity(code, 'Enter the 9-digit business identification code.'); code.reportValidity(); return; }
    if (!force && value === lastLookup && name.value) return;
    const version = ++lookupVersion;
    name.value = ''; lastLookup = ''; businessNameField.hidden = true; validity(code); lookupButton.disabled = true; lookupStatus.textContent = 'Looking up your business…';
    try {
      const result = await api.request('business', { businessCode: value });
      if (version !== lookupVersion || code.value.trim() !== value || business.hidden) return;
      name.value = result.business.name; lastLookup = value; validity(code); lookupStatus.textContent = 'Business name found.';
      businessNameField.hidden = false;
    } catch (error) {
      if (version !== lookupVersion) return;
      name.value = ''; businessNameField.hidden = true; lookupStatus.textContent = error.message; validity(code, error.message);
    } finally { if (version === lookupVersion) lookupButton.disabled = false; }
  }
  code.addEventListener('input', () => {
    clearTimeout(lookupTimer); lookupVersion++; name.value = ''; businessNameField.hidden = true; lastLookup = ''; validity(code); lookupStatus.textContent = ''; lookupButton.disabled = false;
    if (/^[0-9]{9}$/.test(code.value.trim())) lookupTimer = setTimeout(() => void lookup(), 550);
  });
  lookupButton.addEventListener('click', () => void lookup(true));
  register.querySelectorAll('[name="account-type"]').forEach(input => input.addEventListener('change', updateBusiness));
  document.querySelectorAll('input').forEach(input => input.addEventListener('input', () => { validity(input); message(); }));
  fields.city.addEventListener('input', updateCity);
  byId('account-login-email').addEventListener('input', () => { loginRejected = false; if (recoveryPrompt) recoveryPrompt.hidden = true; });
  fields.city.addEventListener('blur', updateCity);
  fields.email.addEventListener('input', () => { emailFeedback = null; fields.code.value = ''; validity(fields.code); renderEmailVerification(); });
  fields.code.addEventListener('input', () => { emailFeedback = null; renderEmailVerification(); });
  fields.code.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); void verifySignupEmail(); } });
  byId('account-send-code').addEventListener('click', () => void sendEmailCode());
  byId('account-verify-email').addEventListener('click', () => void verifySignupEmail());
  document.querySelectorAll('[data-account-tab]').forEach(button => {
    button.addEventListener('click', () => changeMode(button.dataset.accountTab));
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || busy) return;
      event.preventDefault(); changeMode(event.key === 'Home' ? 'signin' : event.key === 'End' ? 'register' : mode === 'signin' ? 'register' : 'signin');
      document.querySelector(`[data-account-tab="${mode}"]`).focus();
    });
  });
  document.querySelectorAll('[data-account-switch]').forEach(button => button.addEventListener('click', () => changeMode(button.dataset.accountSwitch)));
  byId('account-edit').addEventListener('click', () => {
    const user = api.state.user;
    if (busy || !user?.profileComplete) return;
    editing = true; message(); clearPasswords();
    for (const field of [...errorSources.keys()]) validity(field);
    fields.firstName.value = user.firstName; fields.lastName.value = user.lastName; fields.email.value = user.email;
    fields.city.value = user.city || ''; fields.address.value = user.address || '';
    register.querySelectorAll('[name="account-type"]').forEach(input => { input.checked = input.value === user.accountType; });
    code.value = user.businessCode || ''; name.value = user.businessName || ''; lastLookup = code.value;
    lookupStatus.textContent = ''; lookupVersion++; clearTimeout(lookupTimer);
    render(); fields.firstName.focus();
  });
  byId('account-edit-cancel').addEventListener('click', () => {
    if (busy) return;
    editing = false; lookupVersion++; clearTimeout(lookupTimer); message();
    for (const field of [...errorSources.keys()]) validity(field);
    render(); byId('account-edit').focus();
  });
  register.addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    if (!api.state.user && fields.password.value !== fields.passwordRepeat.value) validity(fields.passwordRepeat, 'The passwords do not match.');
    const accountType = register.querySelector('[name="account-type"]:checked').value;
    if (accountType === 'legal' && (!name.value || lastLookup !== code.value.trim())) validity(code, 'Look up the business code before continuing.');
    updateCity();
    fields.address.value = api.formatAddress(fields.address.value);
    if (!register.reportValidity()) return;
    if (!api.state.user && !emailIsVerified()) {
      if (!byId('account-email-verification').hidden) { message('Enter the verification code from your email.', true); fields.code.focus(); }
      else await sendEmailCode();
      return;
    }
    const payload = { firstName: fields.firstName.value.trim(), lastName: fields.lastName.value.trim(), email: fields.email.value.trim(), city: fields.city.value.trim(), address: fields.address.value.trim(), accountType, businessCode: accountType === 'legal' ? code.value.trim() : '' };
    const savingProfile = !!api.state.user;
    if (editing || api.state.user) payload.businessName = name.value.trim();
    if (!savingProfile) { payload.password = fields.password.value; payload.passwordRepeat = fields.passwordRepeat.value; }
    setBusy(true); message(savingProfile ? 'Saving your profile…' : 'Creating your account…');
    try { await api.request(savingProfile ? 'profile' : 'register', payload); editing = false; clearPasswords(); message(savingProfile ? 'Your profile has been updated.' : 'You are signed in.'); render(); }
    catch (error) { setBusy(false); showError(error); }
    finally { delete payload.password; delete payload.passwordRepeat; setBusy(false); }
  });
  login.addEventListener('submit', async event => {
    event.preventDefault(); if (busy || !login.reportValidity()) return;
    const payload = { email: byId('account-login-email').value.trim(), password: byId('account-login-password').value };
    loginRejected = false; if (recoveryPrompt) recoveryPrompt.hidden = true;
    setBusy(true); message('Signing in…');
    try { await api.request('login', payload); clearPasswords(); message('You are signed in.'); render(); }
    catch (error) {
      loginRejected = error.status === 401 && error.message === 'The email or password is incorrect.';
      if (recoveryPrompt) recoveryPrompt.hidden = !loginRejected;
      setBusy(false); showError(error, true);
    }
    finally { delete payload.password; setBusy(false); }
  });
  byId('account-signout').addEventListener('click', async () => {
    if (busy) return; setBusy(true);
    try { await api.request('logout'); clearPasswords(); register.reset(); login.reset(); name.value = ''; lastLookup = ''; mode = 'signin'; render(); message('You have signed out.'); }
    catch (error) { showError(error); }
    finally { setBusy(false); }
  });
  async function googleResponse(response) {
    if (busy || !response.credential) return;
    setBusy(true); message('Signing in…');
    try { await api.request('google', { credential: response.credential }); clearPasswords(); render(); message(api.state.user?.profileComplete ? 'You are signed in.' : 'Add your details to finish signing up.'); }
    catch (error) { showError(error); googleInitialized = false; void setupGoogle(); }
    finally { setBusy(false); }
  }
  function loadGoogle() {
    if (window.google?.accounts?.id) return Promise.resolve();
    if (googleLoading) return googleLoading;
    googleLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
      const timer = setTimeout(() => reject(new Error('Google sign-in could not load. Please try again.')), 15000);
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => { clearTimeout(timer); reject(new Error('Google sign-in could not load. Please try again.')); };
      document.head.append(script);
    });
    return googleLoading;
  }
  async function setupGoogle() {
    const fallback = byId('account-google-fallback'), target = byId('account-google-button');
    if (!api.state.googleClientId || api.state.user) return;
    try {
      await loadGoogle();
      if (!googleInitialized) { window.google.accounts.id.initialize({ client_id: api.state.googleClientId, callback: googleResponse, nonce: api.state.googleNonce, auto_select: false, ux_mode: 'popup' }); googleInitialized = true; }
      target.hidden = false;
      target.replaceChildren();
      window.google.accounts.id.renderButton(target, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', width: Math.max(200, Math.min(360, Math.floor(target.clientWidth || 280))), locale: window.NfcI18n?.language === 'ka' ? 'ka' : 'en' });
      fallback.hidden = true;
    } catch (error) { target.hidden = true; fallback.hidden = false; googleLoading = null; }
  }
  byId('account-google-fallback').addEventListener('click', () => {
    if (api.state.googleClientId) void setupGoogle();
    else message(api.state.error || 'Google sign-in is not connected yet. Please use email and password.', true);
  });
  window.addEventListener('nfc-language-change', () => {
    for (const [field, source] of errorSources) field.setCustomValidity(t(source));
    for (const button of passwordToggles) setPasswordVisibility(button, button.getAttribute('aria-pressed') === 'true');
    renderEmailVerification(); updateCity();
    render();
    void setupGoogle();
  });
  window.addEventListener('nfc-account-change', render);
  void window.NfcNames?.ready.then(render);
  render();
  window.setInterval(renderEmailVerification, 1000);
  void api.ready.then(() => { render(); if (api.state.error) message(api.state.error, true); void setupGoogle(); });
})();
