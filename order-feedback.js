(() => {
  'use strict';
  const cart = window.NfcOrderCart;
  const link = document.querySelector('.header-nav .order-link');
  if (!cart || !link) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 1000px)');
  const menuButton = document.querySelector('.nav-toggle');
  const flights = new Set();
  let pulse = null;
  const badge = document.createElement('span');
  badge.className = 'order-count'; badge.setAttribute('aria-hidden', 'true');
  link.append(badge);

  function update(items = cart.getItems()) {
    const count = items.length;
    badge.hidden = count === 0;
    badge.textContent = count ? String(count) : '';
    link.setAttribute('aria-label', count ? 'Order, ' + count + ' different card ' + (count === 1 ? 'design' : 'designs') : 'Order, empty');
  }
  function stop() {
    for (const flight of [...flights]) flight.cancel();
    pulse?.cancel(); pulse = null;
  }
  function destination() {
    return compact.matches && menuButton && menuButton.getAttribute('aria-expanded') !== 'true' ? menuButton : badge;
  }
  function arrive() {
    if (motion.matches || document.visibilityState === 'hidden' || badge.hidden) return;
    pulse?.cancel();
    const target = destination();
    if (typeof target.animate !== 'function') return;
    pulse = target.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.25)', offset: .45 },
      { transform: 'scale(1)' }
    ], { duration: 300, easing: 'ease-out' });
  }
  function added(source) {
    // Visual feedback must never interrupt a successfully saved order.
    try {
      update();
      if (motion.matches || document.visibilityState === 'hidden' || !source) return;
      const from = source.getBoundingClientRect(), to = destination().getBoundingClientRect();
      if (!from.width || !from.height || !to.width || !to.height || from.bottom < 0 || from.top > window.innerHeight) { arrive(); return; }
      const dot = document.createElement('span'); dot.className = 'order-flying-dot'; dot.setAttribute('aria-hidden', 'true');
      document.body.append(dot);
      if (typeof dot.animate !== 'function') { dot.remove(); arrive(); return; }
      const dotBounds = dot.getBoundingClientRect();
      const start = { x: from.left + from.width / 2 - dotBounds.width / 2, y: from.top + from.height / 2 - dotBounds.height / 2 };
      const end = { x: to.left + to.width / 2 - dotBounds.width / 2, y: to.top + to.height / 2 - dotBounds.height / 2 };
      const shoulder = Math.min(window.innerWidth - dotBounds.width - 4, Math.max(start.x, end.x) + 75);
      const control1 = { x: shoulder, y: start.y - 18 };
      const control2 = { x: shoulder, y: end.y + Math.max(80, Math.min(160, Math.abs(start.y - end.y) * .25)) };
      const frames = [];
      for (let step = 0; step <= 24; step++) {
        const t = step / 24, s = 1 - t;
        const x = s ** 3 * start.x + 3 * s * s * t * control1.x + 3 * s * t * t * control2.x + t ** 3 * end.x + Math.sin(t * Math.PI * 4) * 6 * Math.sin(t * Math.PI);
        const y = s ** 3 * start.y + 3 * s * s * t * control1.y + 3 * s * t * t * control2.y + t ** 3 * end.y + Math.sin(t * Math.PI * 3) * 3 * Math.sin(t * Math.PI);
        const scale = t < .2 ? .7 + t * 2 : 1.1 - (t - .2) * .85;
        const squash = 1 + Math.sin(t * Math.PI * 4) * .16 * Math.sin(t * Math.PI);
        frames.push({ offset: t, transform: `translate3d(${x}px, ${y}px, 0) rotate(${Math.sin(t * Math.PI * 3) * 16}deg) scale(${scale * squash}, ${scale / squash})`, opacity: t < .08 ? t / .08 : t > .9 ? (1 - t) / .1 : 1 });
      }
      if (flights.size >= 4) flights.values().next().value.cancel();
      const animation = dot.animate(frames, { duration: 1050, easing: 'cubic-bezier(.3, .05, .25, 1)', fill: 'both' });
      const flight = { cancel() { animation.cancel(); dot.remove(); flights.delete(flight); } };
      flights.add(flight);
      animation.onfinish = () => { dot.remove(); flights.delete(flight); arrive(); };
      animation.oncancel = () => { dot.remove(); flights.delete(flight); };
    } catch (_) { /* The card remains in the order if animation is unavailable. */ }
  }
  cart.subscribe(update);
  window.addEventListener('pageshow', () => update());
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') stop(); });
  motion.addEventListener('change', stop);
  window.NfcOrderFeedback = { added };
  update();
})();
