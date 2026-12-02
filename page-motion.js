(() => {
  'use strict';

  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let lifecycle = 0;
  let cleanupTimer = null;
  let safetyTimer = null;
  let frame = null;
  let releaseFrame = null;
  let releaseAssets = null;
  let releaseVisibility = null;

  function cancel(reveal = true) {
    ++lifecycle;
    clearTimeout(cleanupTimer);
    clearTimeout(safetyTimer);
    cleanupTimer = safetyTimer = null;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    releaseFrame?.();
    releaseFrame = null;
    releaseAssets?.();
    releaseAssets = null;
    releaseVisibility?.();
    releaseVisibility = null;
    root.classList.remove('page-entering');
    if (reveal) root.classList.remove('page-enter-pending');
  }

  function markContent() {
    const groups = [
      ['.header', 0],
      ['.showcase .eyebrow, .how-copy .section-kicker', 120],
      ['.showcase h1, .how-copy h1, .contact-message-intro h1', 220],
      ['.showcase .intro-copy, .how-copy .section-intro, .menu-hero-copy .menu-copy, .contact-message-intro p', 340],
      ['.showcase .configuration, .how-copy .steps, .menu-actions, .contact-message-form', 460],
      ['.showcase .product, .how-menu-demo, .menu-preview, .contact-email-link', 320],
      ['.page-intro .eyebrow', 120],
      ['.page-intro h1', 220],
      ['.page-intro .intro-copy', 340],
      ['.home-section-intro', 120],
      ['.contact-card-showcase, .order-workspace', 360],
      ['.contact-people', 500],
      ['.about-story, .pricing-options', 360],
      ['.about-team, .nfc-explainer', 500],
      ['.purpose-section, .detail-next, .footer', 500]
    ];
    const marked = new Set();
    groups.forEach(([selector, delay]) => {
      document.querySelectorAll(selector).forEach(element => {
        if (marked.has(element)) return;
        const bounds = element.getBoundingClientRect();
        if (!bounds.width || !bounds.height || bounds.top >= (window.innerHeight || root.clientHeight) || bounds.bottom <= 0) return;
        marked.add(element);
        element.setAttribute('data-page-reveal', '');
        element.style.setProperty('--entry-delay', `${delay}ms`);
      });
    });
  }

  function waitForAssets() {
    return new Promise(resolve => {
      let finished = false;
      let removeImageListeners = () => {};
      let timer;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        removeImageListeners();
        if (releaseAssets === finish) releaseAssets = null;
        resolve();
      };
      releaseAssets = finish;
      timer = setTimeout(finish, 350);

      const image = document.querySelector('.card-face img, .how-menu-demo img, #contact-card-image, .menu-preview-photo');
      let imageReady = Promise.resolve();
      if (image) {
        if (typeof image.decode === 'function') {
          imageReady = Promise.resolve().then(() => image.decode()).catch(() => {});
        } else if (!image.complete) {
          imageReady = new Promise(resolveImage => {
            const done = () => {
              image.removeEventListener('load', done);
              image.removeEventListener('error', done);
              resolveImage();
            };
            removeImageListeners = done;
            image.addEventListener('load', done);
            image.addEventListener('error', done);
          });
        }
      }
      const fontsReady = document.fonts?.ready ?? Promise.resolve();
      Promise.allSettled([fontsReady, imageReady]).then(finish);
    });
  }

  function waitUntilVisible() {
    if (document.visibilityState !== 'hidden') return Promise.resolve();
    return new Promise(resolve => {
      const finish = () => {
        document.removeEventListener('visibilitychange', onVisibility);
        if (releaseVisibility === finish) releaseVisibility = null;
        resolve();
      };
      const onVisibility = () => {
        if (document.visibilityState !== 'hidden') finish();
      };
      releaseVisibility = finish;
      document.addEventListener('visibilitychange', onVisibility);
    });
  }

  function nextFrame() {
    return new Promise(resolve => {
      releaseFrame = resolve;
      frame = requestAnimationFrame(() => {
        frame = null;
        releaseFrame = null;
        resolve();
      });
    });
  }

  async function enter(replay = false) {
    const allowed = !motion.matches && (replay || root.classList.contains('page-enter-pending'));
    cancel(!allowed);
    if (!allowed) return;
    const run = lifecycle;
    if (replay) root.classList.add('page-enter-pending');
    markContent();
    safetyTimer = setTimeout(() => {
      if (run === lifecycle && root.classList.contains('page-enter-pending')) cancel();
    }, 1800);

    const pending = () => run === lifecycle && !motion.matches && root.classList.contains('page-enter-pending');
    await waitForAssets();
    while (pending()) {
      await waitUntilVisible();
      if (!pending()) break;
      await nextFrame();
      if (!pending()) break;
      await nextFrame();
      if (!pending()) break;
      if (document.visibilityState === 'hidden') continue;

      clearTimeout(safetyTimer);
      safetyTimer = null;
      root.classList.add('page-entering');
      root.classList.remove('page-enter-pending');
      cleanupTimer = setTimeout(() => {
        if (run !== lifecycle) return;
        root.classList.remove('page-entering');
        cleanupTimer = null;
      }, 1850);
      return;
    }
    if (run === lifecycle) cancel();
  }

  // This defer script precedes app.js; wait until it has built the hero card.
  document.addEventListener('DOMContentLoaded', () => { void enter(); }, { once: true });
  window.addEventListener('pageshow', event => {
    if (event.persisted) void enter(true);
  });
  window.addEventListener('pagehide', () => cancel());
  motion.addEventListener('change', () => cancel());
})();
