(() => {
  'use strict';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const seen = new WeakSet(), pending = new Set(), active = new Map();
  let observer = null;
  let contentObserver = null;
  let scanFrame = null;
  let targets = [];
  const selector = [
    '.header', '.showcase .eyebrow', '.showcase h1', '.showcase .intro-copy', '.showcase .how-link',
    '.showcase .configuration', '.showcase .product',
    '.purpose-intro', '.nfc-demo', '.purpose', '.about-story-content', '.about-brand-card',
    '.about-team > h2', '.person-contact', '.home-pricing .home-section-intro', '.pricing-option',
    '.detail-next', '.footer', '.page-intro', '.designer-intro',
    '.how-copy .section-kicker', '.how-copy h1', '.how-copy .section-intro', '.steps > li', '.how-menu-demo',
    '.contact-card-showcase', '.designer-tools > .tool-heading', '.designer-tools > .tool-section',
    '.designer-tools > .reset-canvas', '.designer-preview', '.order-form > fieldset',
    '.order-form > .primary-link', '.order-summary', '.nfc-flow > li', '.nfc-guide-grid > article',
    '.nfc-guide-sources', '.nfc-guide-next', '.order-account-gate',
    '.contact-message-intro', '.contact-message-form', '.contact-social > h2', '.contact-social li',
    '.menu-hero-copy .menu-copy', '.menu-actions', '.menu-preview', '.menu-process > h2',
    '.menu-process-list > li', '.menu-plan > h2', '.menu-subscription', '.sample-menu-masthead', '.sample-cafe-categories',
    '.sample-category-title', '.sample-cafe-dishes > ul > li', '.account-intro', '.account-panel',
    '.profile-intro', '.profile-information', '.profile-section-heading', '.profile-order-tabs',
    '.profile-order-list > *', '.profile-orders-empty', '.saved-design-heading', '.saved-designs > p',
    '.saved-design-save', '.saved-design-grid > *', '.admin-header', '.admin-login',
    '.dashboard-heading', '.admin-filter-panel', '.admin-order-list > *',
    'main > article[id^="policy-"] > h1', 'main > article[id^="policy-"] > .date',
    'main > article[id^="policy-"] > section'
  ].join(',');

  function reveal(element, animate = true, delay = 0) {
    if (!pending.has(element)) {
      if (!animate) active.get(element)?.();
      return;
    }
    pending.delete(element);
    observer?.unobserve(element);
    seen.add(element);
    element.classList.remove('scroll-reveal-pending');
    if (!animate || motion.matches || document.hidden) return;
    element.style.setProperty('--scroll-delay', delay + 'ms');
    element.classList.add('is-scroll-revealing');
    let timer;
    const finish = () => {
      clearTimeout(timer);
      element.removeEventListener('animationend', ended);
      element.classList.remove('is-scroll-revealing');
      element.style.removeProperty('--scroll-delay');
      active.delete(element);
    };
    const ended = event => {
      if (event.target === element && event.animationName === 'scroll-build-in') finish();
    };
    active.set(element, finish);
    element.addEventListener('animationend', ended);
    timer = setTimeout(finish, 800 + delay);
  }
  function stop() {
    observer?.disconnect();
    observer = null;
    contentObserver?.disconnect();
    contentObserver = null;
    if (scanFrame !== null) cancelAnimationFrame(scanFrame);
    scanFrame = null;
    for (const finish of [...active.values()]) finish();
    for (const element of pending) element.classList.remove('scroll-reveal-pending');
    pending.clear();
  }
  function revealBranch(target) {
    let element = target?.nodeType === 1 ? target : target?.parentElement;
    while (element) {
      reveal(element, false);
      element = element.parentElement;
    }
  }
  function revealHash() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (_) { return; }
    const target = id && document.getElementById(id);
    if (!target) return;
    revealBranch(target);
    const height = window.innerHeight || document.documentElement.clientHeight;
    for (const element of [...pending]) {
      if (target.contains(element) && element.getBoundingClientRect().top < height) reveal(element, false);
    }
  }
  function observeTargets(initial = false) {
    const root = document.documentElement;
    const height = window.innerHeight || root.clientHeight;
    const entryRunning = root.matches('.page-enter-pending, .page-entering');
    targets = [...document.querySelectorAll(selector)];
    for (const element of targets) {
      if (seen.has(element) || pending.has(element) || element.closest('dialog, [hidden]')) continue;
      const bounds = element.getBoundingClientRect();
      if (!bounds.width || !bounds.height) continue;
      if (initial && bounds.top < height
        && (bounds.bottom <= 0 || (entryRunning && element.closest('[data-page-reveal]')))) {
        seen.add(element);
        continue;
      }
      if (element.contains(document.activeElement)) {
        seen.add(element);
        continue;
      }
      pending.add(element);
      element.classList.add('scroll-reveal-pending');
      observer.observe(element);
    }
    revealHash();
  }

  function initialize() {
    stop();
    if (motion.matches || !('IntersectionObserver' in window)
      || /^\/Bake_And_Melt(?:\/|$)/i.test(location.pathname)) return;
    try {
      observer = new IntersectionObserver(entries => {
        const groups = new Map();
        for (const entry of entries) {
          if (!entry.isIntersecting || !pending.has(entry.target)) continue;
          const owner = entry.target.parentElement;
          const index = groups.get(owner) || 0;
          groups.set(owner, index + 1);
          reveal(entry.target, true, Math.min(index, 2) * 90);
        }
      }, { threshold: 0 });
      observeTargets(true);
      contentObserver = new MutationObserver(records => {
        if (scanFrame !== null || !records.some(record => record.type === 'attributes'
          || [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1))) return;
        scanFrame = requestAnimationFrame(() => {
          scanFrame = null;
          for (const element of pending) {
            if (!element.isConnected || element.closest('[hidden]')) {
              pending.delete(element);
              observer.unobserve(element);
              element.classList.remove('scroll-reveal-pending');
            }
          }
          observeTargets();
        });
      });
      contentObserver.observe(document.querySelector('main') || document.body, {
        subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'],
      });
    } catch (_) {
      // Content remains usable if an observer cannot be started.
      stop();
    }
  }
  if (document.readyState === 'complete') initialize();
  else document.addEventListener('DOMContentLoaded', initialize, { once: true });
  document.addEventListener('focusin', event => revealBranch(event.target));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) for (const finish of [...active.values()]) finish();
  });
  window.addEventListener('hashchange', revealHash);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', event => { if (event.persisted) initialize(); });
  window.addEventListener('beforeprint', () => { stop(); targets.forEach(element => seen.add(element)); });
  motion.addEventListener('change', () => { if (motion.matches) stop(); else initialize(); });
})();
