(() => {
  'use strict';
  const canvas = document.querySelector('.adhesive-fluid');
  if (!canvas) return;
  const context = canvas.getContext('2d', { alpha: false });
  const card = canvas.closest('.card-slot');
  const back = canvas.closest('.card-back');
  if (!context || !card || !back) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const size = 128;
  const radius = .18;
  canvas.width = canvas.height = size;
  let current = new Float32Array(size * size);
  let previous = new Float32Array(size * size);
  const envelope = new Float32Array(size * size);
  const pixels = context.createImageData(size, size);
  const pointer = { x: .76, y: .2, inside: false };
  const center = { x: pointer.x, y: pointer.y };
  let lastPoint = null;
  let presence = 0;
  let energy = 0;
  let frame = null;
  let lastTime = 0;
  let accumulated = 0;
  let pageHidden = false;
  let wasFlipped = card.classList.contains('is-flipped');
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const visible = () => !pageHidden && card.classList.contains('is-flipped') && document.visibilityState !== 'hidden';

  function constrainCenter() {
    const dx = pointer.x - center.x, dy = pointer.y - center.y;
    const distance = Math.hypot(dx, dy);
    if (distance > .02) {
      center.x = pointer.x - dx / distance * .02;
      center.y = pointer.y - dy / distance * .02;
    }
  }

  function updateEnvelope() {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        const dx = x / (size - 1) - center.x, dy = y / (size - 1) - center.y;
        const distance = (dx * dx + dy * dy) / (radius * radius);
        if (distance >= 1) {
          envelope[index] = current[index] = previous[index] = 0;
          continue;
        }
        const edge = clamp((1 - distance) / .32, 0, 1);
        envelope[index] = Math.exp(-distance * 1.8) * edge * edge * (3 - 2 * edge);
      }
    }
  }

  function disturb(x, y, strength) {
    if (motion.matches || !visible()) return;
    const cx = x * (size - 1), cy = y * (size - 1), brush = 3.5;
    for (let row = Math.max(1, Math.floor(cy - brush)); row <= Math.min(size - 2, Math.ceil(cy + brush)); row++) {
      for (let col = Math.max(1, Math.floor(cx - brush)); col <= Math.min(size - 2, Math.ceil(cx + brush)); col++) {
        const distance = Math.hypot(col - cx, row - cy) / brush;
        if (distance >= 1) continue;
        const index = row * size + col;
        const pulse = (1 + Math.cos(distance * Math.PI)) * .5 * strength;
        current[index] = clamp(current[index] + pulse, -8, 8);
      }
    }
    presence = 1;
    energy = Math.max(energy, .1);
  }

  function simulate() {
    let peak = 0;
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const index = y * size + x;
        if (!envelope[index]) { previous[index] = 0; continue; }
        const neighbors = current[index - 1] + current[index + 1] + current[index - size] + current[index + size];
        // The local absorbing window damps the waves before they leave the cursor.
        const height = (neighbors * .5 - previous[index]) * (.93 + envelope[index] * .035);
        previous[index] = clamp(height, -8, 8) * Math.min(1, envelope[index] * 3.2);
        peak = Math.max(peak, Math.abs(previous[index]));
      }
    }
    [current, previous] = [previous, current];
    energy = peak;
  }

  function paint() {
    const lx = -.36, ly = -.48, lz = .8;
    const halfLength = Math.hypot(lx, ly, lz + 1);
    const hx = lx / halfLength, hy = ly / halfLength, hz = (lz + 1) / halfLength;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        const influence = envelope[index] * presence;
        const slopeX = (current[y * size + Math.max(0, x - 1)] - current[y * size + Math.min(size - 1, x + 1)]) * .38 * influence;
        const slopeY = (current[Math.max(0, y - 1) * size + x] - current[Math.min(size - 1, y + 1) * size + x]) * .38 * influence;
        const normalLength = Math.hypot(slopeX, slopeY, 1);
        const nx = slopeX / normalLength, ny = slopeY / normalLength, nz = 1 / normalLength;
        const diffuse = Math.max(0, nx * lx + ny * ly + nz * lz);
        const reflectedLight = Math.max(0, nx * hx + ny * hy + nz * hz);
        const specular = Math.pow(reflectedLight, 58);
        // Reflected studio bands bend through the water; no mouse-following lamp.
        const reflectedBand = Math.exp(-Math.pow((nx * .8 + ny * .6 + .23) / .065, 2));
        const refraction = current[index] * influence * .5;
        const sheen = Math.max(0, 1 - Math.hypot(x / size - .76 + nx * .11, y / size - .18 + ny * .11)) * 2;
        const value = clamp(4 + diffuse * 4 + specular * 144 + reflectedBand * 38 + refraction + sheen, 2, 196);
        const pixel = index * 4;
        pixels.data[pixel] = value;
        pixels.data[pixel + 1] = value + 1;
        pixels.data[pixel + 2] = value + .5;
        pixels.data[pixel + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
  }

  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastTime = accumulated = 0;
  }

  function clearSurface() {
    current.fill(0);
    previous.fill(0);
    envelope.fill(0);
    energy = presence = 0;
  }

  function reset() {
    clearSurface();
    pointer.inside = false;
    lastPoint = null;
    center.x = pointer.x; center.y = pointer.y;
  }

  function tick(timestamp) {
    frame = null;
    if (!visible() || motion.matches) { stop(); return; }
    const elapsed = lastTime ? clamp(timestamp - lastTime, 1, 40) : 16.67;
    lastTime = timestamp;
    const follow = 1 - Math.exp(-elapsed / 90);
    center.x += (pointer.x - center.x) * follow;
    center.y += (pointer.y - center.y) * follow;
    constrainCenter();
    updateEnvelope();
    accumulated += elapsed;
    while (accumulated >= 16.67) { simulate(); accumulated -= 16.67; }
    if (!pointer.inside) presence *= Math.exp(-elapsed / 180);
    const following = Math.abs(pointer.x - center.x) + Math.abs(pointer.y - center.y) > .0001;
    const alive = energy > .002 && presence > .002;
    if (!alive && !following) clearSurface();
    paint();
    if (alive || following) frame = requestAnimationFrame(tick);
    else lastTime = accumulated = 0;
  }

  function wake() {
    if (!visible() || motion.matches || frame !== null) return;
    if (energy > .002 || (presence > 0 && Math.abs(pointer.x - center.x) + Math.abs(pointer.y - center.y) > .0001)) {
      frame = requestAnimationFrame(tick);
    }
  }

  function leave() {
    pointer.inside = false;
    lastPoint = null;
    wake();
  }

  function follow(event) {
    if (!visible() || motion.matches || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    const bounds = back.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) { leave(); return; }
    const entered = !pointer.inside;
    pointer.x = x; pointer.y = y; pointer.inside = true;
    if (entered) { center.x = x; center.y = y; }
    else constrainCenter();
    if (lastPoint) {
      const distance = Math.hypot(x - lastPoint.x, y - lastPoint.y);
      if (distance > .001) disturb(x, y, Math.min(2.2, .42 + distance * 14));
    } else disturb(x, y, 1.25);
    lastPoint = { x, y };
    wake();
  }

  function faceChanged() {
    const flipped = card.classList.contains('is-flipped');
    if (flipped === wasFlipped) return;
    wasFlipped = flipped;
    if (!flipped) { stop(); reset(); paint(); }
  }

  card.addEventListener('pointerenter', follow);
  card.addEventListener('pointermove', follow);
  card.addEventListener('pointerdown', event => {
    if (event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
    follow(event);
    if (pointer.inside && visible()) { disturb(pointer.x, pointer.y, 1.7); wake(); }
  });
  card.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') leave(); });
  card.addEventListener('pointerleave', leave);
  card.addEventListener('pointercancel', leave);
  card.addEventListener('click', event => {
    faceChanged();
    if (visible() && event.detail > 0) follow(event);
  });
  if (typeof MutationObserver === 'function') {
    new MutationObserver(faceChanged).observe(card, { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('tap:peel-change', () => { if (pointer.inside && energy > .002) wake(); });
  document.addEventListener('tap:design-change', () => { stop(); reset(); paint(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { stop(); reset(); }
    else paint();
  });
  window.addEventListener('pagehide', () => { pageHidden = true; stop(); reset(); });
  window.addEventListener('pageshow', () => { pageHidden = false; paint(); });
  window.addEventListener('blur', () => { stop(); reset(); paint(); });
  motion.addEventListener('change', () => { stop(); reset(); paint(); });
  paint();
})();
