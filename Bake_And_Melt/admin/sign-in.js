(() => {
  'use strict';

  const password = document.querySelector('#admin-password');
  const toggle = document.querySelector('#toggle-password');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const reveal = password.type === 'password';
    password.type = reveal ? 'text' : 'password';
    toggle.textContent = reveal ? 'Hide password' : 'Show password';
  });
})();
