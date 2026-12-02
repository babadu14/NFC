(() => {
  'use strict';
  const opener = document.getElementById('open-card-preview');
  const dialog = document.getElementById('card-inspection');
  const source = document.querySelector('#custom-card .designer-face');
  if (!opener || !dialog || !source) return;
  const frame = document.getElementById('inspection-frame');
  const front = document.getElementById('inspection-front');
  const flipper = document.getElementById('flip-card-preview');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  let pending = null;
  let x = 0, y = 0;

  function paint() {
    pending = null;
    frame.style.setProperty('--inspect-x', x + 'deg');
    frame.style.setProperty('--inspect-y', y + 'deg');
  }
  function tilt(nextX = 0, nextY = 0) {
    x = motion.matches ? 0 : clamp(nextX, -8, 8);
    y = motion.matches ? 0 : clamp(nextY, -10, 10);
    if (pending !== null) cancelAnimationFrame(pending);
    pending = requestAnimationFrame(paint);
  }
  function showSide(back) {
    frame.classList.toggle('is-back', back);
    frame.setAttribute('aria-label', 'Enlarged ' + (back ? 'back' : 'front') + ' of your custom NFC card');
    flipper.textContent = back ? 'Show front' : 'Show back';
    tilt();
  }
  opener.addEventListener('click', () => {
    if (dialog.open) return;
    const copy = source.cloneNode(true);
    copy.querySelectorAll('.designer-selection-layer, .editor-probe').forEach(node => node.remove());
    for (const node of [copy, ...copy.querySelectorAll('[id], [data-layer]')]) {
      node.removeAttribute('id');
      node.removeAttribute('data-layer');
    }
    front.replaceChildren(copy);
    const withBacking = document.querySelector('input[name="backing"]:checked')?.value !== 'without';
    document.getElementById('inspection-backing').hidden = !withBacking;
    document.getElementById('inspection-bare').hidden = withBacking;
    showSide(document.getElementById('custom-card').classList.contains('is-flipped'));
    dialog.showModal();
    document.documentElement.classList.add('custom-preview-open');
  });
  document.getElementById('close-card-preview').addEventListener('click', () => dialog.close());
  flipper.addEventListener('click', () => showSide(!frame.classList.contains('is-back')));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (pending !== null) cancelAnimationFrame(pending);
    pending = null;
    x = y = 0;
    paint();
    document.documentElement.classList.remove('custom-preview-open');
    front.replaceChildren();
    opener.focus({ preventScroll: true });
  });
  frame.addEventListener('pointermove', event => {
    if (!dialog.open || event.pointerType !== 'mouse' || motion.matches) return;
    const box = frame.getBoundingClientRect();
    if (!box.width || !box.height) return;
    tilt(-((event.clientY - box.top) / box.height * 2 - 1) * 8, ((event.clientX - box.left) / box.width * 2 - 1) * 10);
  });
  frame.addEventListener('pointerleave', () => tilt());
  frame.addEventListener('pointercancel', () => tilt());
  frame.addEventListener('keydown', event => {
    const directions = { ArrowUp: [x + 2, y], ArrowDown: [x - 2, y], ArrowLeft: [x, y - 2], ArrowRight: [x, y + 2], Home: [0, 0] };
    if (!directions[event.key]) return;
    event.preventDefault();
    tilt(...directions[event.key]);
  });
  window.addEventListener('blur', () => tilt());
  window.addEventListener('pagehide', () => { if (dialog.open) dialog.close(); });
  motion.addEventListener('change', () => tilt());
})();
