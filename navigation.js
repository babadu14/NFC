(() => {
  'use strict';

  const header = document.querySelector('.header');
  const menuButton = document.querySelector('.nav-toggle');
  const menu = document.querySelector('.header-nav');
  if (header && menuButton && menu) {
    const compact = matchMedia('(max-width: 1200px)');
    const translatedCompact = matchMedia('(max-width: 1440px)');
    const isCompact = () => compact.matches || (document.documentElement.lang === 'ka' && translatedCompact.matches);
    let opened = false;
    header.classList.add('has-mobile-nav');
    function setMenu(next, restoreFocus = false) {
      const compactNow = isCompact();
      const changed = header.classList.contains('is-compact') !== compactNow;
      header.classList.toggle('is-compact', compactNow);
      if (changed) window.dispatchEvent(new Event('nfc-header-mode-change'));
      opened = compactNow && next;
      if (!opened && restoreFocus) menuButton.focus({ preventScroll: true });
      menuButton.hidden = !compactNow;
      header.classList.toggle('is-nav-open', opened);
      menuButton.setAttribute('aria-expanded', String(opened));
      const label = opened ? 'Close navigation' : 'Open navigation';
      menuButton.setAttribute('aria-label', window.NfcI18n?.t(label) || label);
      menu.inert = compactNow && !opened;
      if (compactNow) menu.setAttribute('aria-hidden', String(!opened));
      else menu.removeAttribute('aria-hidden');
    }
    menuButton.addEventListener('click', () => setMenu(!opened));
    menu.addEventListener('click', event => {
      if (event.target.closest('a[href]')) setMenu(false, isCompact() && menu.contains(document.activeElement));
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && opened) { event.preventDefault(); setMenu(false, true); }
    });
    document.addEventListener('click', event => {
      if (opened && !header.contains(event.target)) setMenu(false);
    });
    compact.addEventListener('change', () => setMenu(false));
    translatedCompact.addEventListener('change', () => setMenu(false));
    window.addEventListener('nfc-language-change', () => setMenu(false));
    window.addEventListener('pageshow', () => setMenu(false));
    setMenu(false);
  }
  // Directory routes stay clean over HTTP; explicit files also work offline.
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    document.querySelectorAll('a[data-page-link]').forEach(link => {
      const url = new URL(link.href);
      if (url.origin !== window.location.origin) return;
      url.pathname = url.pathname.replace(/\/index\.html$/, '/');
      link.href = url.href;
    });
  }

  document.querySelectorAll('a[data-home-top]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const target = new URL(link.href), current = new URL(window.location.href);
      const pagePath = url => url.pathname.replace(/\/index\.html$/, '/');
      if (target.origin !== current.origin || pagePath(target) !== pagePath(current)) return;
      event.preventDefault();
      history.replaceState(null, '', target.href);
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      updateCurrentLink();
    });
  });

  function updateCurrentLink() {
    const current = new URL(window.location.href);
    const links = [...document.querySelectorAll('.header-nav a[data-page-link]')];
    const path = url => url.pathname.replace(/\/index\.html$/, '/');
    const samePage = links.filter(link => { const url = new URL(link.href); return url.origin === current.origin && path(url) === path(current); });
    const selected = samePage.find(link => new URL(link.href).hash === current.hash) || samePage.find(link => !new URL(link.href).hash);
    if (!selected) return;
    links.forEach(link => { if (link === selected) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
  }
  window.addEventListener('hashchange', updateCurrentLink);
  window.addEventListener('pageshow', updateCurrentLink);
  updateCurrentLink();

  const illustration = document.getElementById('how-card-image');
  if (!illustration) return;
  const images = {
    'google-white': 'google-white.png',
    'google-black': 'google-black.png',
    'google-blue': 'google-blue.png',
    'instagram-white': 'instagram-white.png',
    'instagram-black': 'instagram-black.png',
    'instagram-gradient': 'instagram-gradient.png',
    'menu-black': 'menu.png'
  };
  try {
    const design = localStorage.getItem('tap-selected-design-v2');
    if (!Object.hasOwn(images, design)) return;
    const assetBase = new URL('assets/', document.currentScript.src);
    illustration.src = new URL(images[design], assetBase).href;
    illustration.closest('.mini-card').dataset.design = design;
  } catch (_) { /* The default illustration works without browser storage. */ }
})();
