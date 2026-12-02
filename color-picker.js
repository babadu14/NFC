(() => {
  'use strict';
  let opened = null;
  const customKey = 'tap-custom-colors-v2';
  const subscribers = new Set();
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const normalize = value => {
    let hex = String(value).trim().replace(/^#/, '');
    if (/^[a-f\d]{3}$/i.test(hex)) hex = [...hex].map(c => c + c).join('');
    return /^[a-f\d]{6}$/i.test(hex) ? '#' + hex.toLowerCase() : null;
  };
  const palette = [
    ['Black', '#000000'], ['White', '#ffffff'], ['Green', '#16a34a'],
    ['Blue', '#2563eb'], ['Red', '#ef4444']
  ];
  const basics = new Set(palette.map(([, color]) => color));
  let customColors = [];
  try {
    const stored = JSON.parse(localStorage.getItem(customKey));
    if (Array.isArray(stored)) customColors = [...new Set(stored.filter(value => typeof value === 'string').map(normalize).filter(color => color && !basics.has(color)))];
  } catch (_) { /* Custom colors also work when storage is unavailable. */ }
  function saveCustomColors() {
    try { localStorage.setItem(customKey, JSON.stringify(customColors)); } catch (_) { /* The current palette still works in memory. */ }
    for (const refresh of subscribers) refresh();
  }
  function toHsv(hex, lastHue = 0) {
    const [r, g, b] = hex.slice(1).match(/../g).map(n => parseInt(n, 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const h = !d ? lastHue : max === r ? 60 * (((g - b) / d + 6) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    return { h, s: max ? d / max * 100 : 0, v: max * 100 };
  }
  function toHex({ h, s, v }) {
    s /= 100; v /= 100;
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    const rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + rgb.map(n => Math.round((n + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  document.addEventListener('pointerdown', event => { if (opened && !opened.root.contains(event.target)) opened.close(); });
  window.createNfcColorPicker = (input, root, name) => {
    let current = normalize(input.value) || '#000000', hsv = toHsv(current), pointer = null;
    const prefix = input.id;
    root.className = 'color-picker';
    const trigger = make('button', 'color-trigger'); trigger.type = 'button';
    trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', prefix + '-panel');
    const chip = make('span', 'color-chip'), description = make('span', 'color-description');
    const title = make('span', '', name), value = make('small'), icon = make('span', 'color-trigger-icon', 'Custom');
    description.append(title, value); trigger.append(chip, description, icon);
    const swatches = make('div', 'color-presets');
    swatches.setAttribute('role', 'group'); swatches.setAttribute('aria-label', name + ' basic colors');
    const presets = [];
    const makeSwatch = (color, label, parent, removable = false) => {
      const button = make('button', 'color-preset'); button.type = 'button'; button.title = label;
      button.dataset.colorValue = color; button.style.backgroundColor = color;
      button.setAttribute('aria-label', label + ' ' + color);
      if (removable) {
        button.dataset.customColor = 'true';
        button.title = label + '. Backspace to remove.';
        button.setAttribute('aria-keyshortcuts', 'Backspace Delete');
        button.addEventListener('keydown', event => {
          if (!['Backspace', 'Delete'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
          event.preventDefault(); event.stopPropagation();
          if (event.repeat || !customColors.includes(color)) return;
          customColors = customColors.filter(value => value !== color);
          saveCustomColors();
          trigger.focus({ preventScroll: true });
        });
      }
      button.addEventListener('click', () => { commit(color); close(); });
      parent.append(button); presets.push({ button, color });
    };
    for (const [label, color] of palette) makeSwatch(color, label, swatches);
    const customSection = make('div', 'color-custom-section'), customTitle = make('span', 'color-custom-title', 'Your colors');
    const customSwatches = make('div', 'color-presets color-custom-presets');
    customSwatches.setAttribute('role', 'group'); customSwatches.setAttribute('aria-label', name + ' custom colors');
    customSection.append(customTitle, customSwatches); customSection.hidden = true;

    const panel = make('div', 'color-panel'); panel.id = prefix + '-panel'; panel.hidden = true;
    panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', name + ' custom palette');
    const heading = make('div', 'color-panel-heading'), headingText = make('div');
    headingText.append(make('strong', '', 'Mix your color'), make('small', '', 'Choose a hue and shade.'));
    const dismiss = make('button', 'color-dismiss', '×'); dismiss.type = 'button'; dismiss.setAttribute('aria-label', 'Close custom palette');
    heading.append(headingText, dismiss);
    const wheel = make('div', 'color-wheel'); wheel.id = prefix + '-wheel';
    wheel.setAttribute('role', 'slider'); wheel.setAttribute('tabindex', '0');
    wheel.setAttribute('aria-label', name + ' hue. Use arrow keys to change hue.');
    wheel.setAttribute('aria-valuemin', '0'); wheel.setAttribute('aria-valuemax', '359');
    const preview = make('span', 'color-wheel-preview'), thumb = make('span', 'color-wheel-thumb');
    preview.setAttribute('aria-hidden', 'true'); thumb.setAttribute('aria-hidden', 'true'); wheel.append(preview, thumb);
    panel.append(heading, wheel);
    const sliders = {};
    for (const [axis, label] of [['s', 'Color strength'], ['v', 'Light & dark']]) {
      const row = make('div', 'color-slider-label'), caption = make('label', '', label), output = make('output');
      const slider = make('input', 'color-slider color-slider-' + axis);
      slider.type = 'range'; slider.id = prefix + '-' + axis; slider.min = 0; slider.max = 100; slider.step = 1;
      caption.setAttribute('for', slider.id); output.setAttribute('for', slider.id);
      slider.setAttribute('aria-label', name + ' ' + label.toLowerCase());
      row.append(caption, output); panel.append(row, slider); sliders[axis] = { slider, output };
      slider.addEventListener('input', () => { hsv[axis] = clamp(Number(slider.value), 0, 100); clearError(); renderDraft(); });
    }
    const feedback = make('small', 'color-error'); feedback.hidden = true; feedback.setAttribute('role', 'status');
    const footer = make('div', 'color-panel-footer'), hexField = make('div', 'color-hex-field');
    const hexLabel = make('label', '', 'HEX'), hex = make('input', 'color-hex');
    hex.type = 'text'; hex.id = prefix + '-hex'; hex.maxLength = 7; hex.autocomplete = 'off'; hex.spellcheck = false;
    hex.setAttribute('aria-label', name + ' hex value'); hexLabel.setAttribute('for', hex.id); hexField.append(hexLabel, hex);
    const add = make('button', 'color-add', 'Add Color'); add.type = 'button'; add.id = prefix + '-add';
    footer.append(hexField, add); panel.append(feedback, footer);
    root.append(trigger, swatches, customSection, panel);

    function renderSummary() {
      chip.style.backgroundColor = current; value.textContent = current.toUpperCase();
      trigger.setAttribute('aria-label', name + ', ' + current + '. Open custom palette.');
      for (const { button, color } of presets) button.setAttribute('aria-pressed', String(color === current));
    }
    function renderDraft(updateHex = true) {
      const draft = toHex(hsv), radians = hsv.h * Math.PI / 180;
      preview.style.backgroundColor = draft;
      thumb.style.left = 50 + Math.cos(radians) * 43.5 + '%';
      thumb.style.top = 50 + Math.sin(radians) * 43.5 + '%';
      wheel.setAttribute('aria-valuenow', String(Math.round(hsv.h) % 360));
      wheel.setAttribute('aria-valuetext', Math.round(hsv.h) + ' degrees');
      for (const [axis, field] of Object.entries(sliders)) {
        field.slider.value = Math.round(hsv[axis]); field.output.textContent = Math.round(hsv[axis]) + '%';
      }
      root.style.setProperty('--strength-color', toHex({ h: hsv.h, s: 100, v: hsv.v }));
      root.style.setProperty('--strength-low', toHex({ h: hsv.h, s: 0, v: hsv.v }));
      root.style.setProperty('--shade-color', toHex({ h: hsv.h, s: hsv.s, v: 100 }));
      if (updateHex) hex.value = draft.toUpperCase();
    }
    function clearError() { feedback.hidden = true; hex.setAttribute('aria-invalid', 'false'); }
    function commit(color) {
      current = color; hsv = toHsv(color, hsv.h); input.value = color;
      clearError(); renderSummary(); renderDraft();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function sync(value = input.value) {
      const color = normalize(value); if (!color) return;
      if (color !== current) { current = color; hsv = toHsv(color, hsv.h); clearError(); renderDraft(); }
      input.value = current; renderSummary();
    }
    function close() {
      panel.hidden = true; trigger.setAttribute('aria-expanded', 'false'); icon.textContent = 'Custom';
      if (pointer !== null) { try { wheel.releasePointerCapture(pointer); } catch (_) { /* Pointer may have ended. */ } pointer = null; }
      hsv = toHsv(current, hsv.h); clearError(); renderDraft();
      if (opened?.root === root) opened = null;
    }
    trigger.addEventListener('click', () => {
      if (!panel.hidden) { close(); return; }
      opened?.close(); panel.hidden = false; trigger.setAttribute('aria-expanded', 'true'); icon.textContent = 'Close';
      hsv = toHsv(current, hsv.h); clearError(); renderDraft(); opened = { root, close };
    });
    dismiss.addEventListener('click', () => { close(); trigger.focus({ preventScroll: true }); });
    function readHex(updateHex = true) {
      const color = normalize(hex.value);
      if (!color) { hex.setAttribute('aria-invalid', 'true'); feedback.textContent = 'Use 3 or 6 hex digits.'; feedback.hidden = false; return null; }
      hsv = toHsv(color, hsv.h); clearError(); renderDraft(updateHex); return color;
    }
    hex.addEventListener('input', () => { if (/^#?[a-f\d]{6}$/i.test(hex.value.trim())) readHex(false); });
    hex.addEventListener('change', () => readHex());
    hex.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); readHex(); } });
    root.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); close(); trigger.focus({ preventScroll: true }); } });
    const updateCustom = () => {
      while (presets.length > palette.length) presets.pop().button.remove();
      customSection.hidden = customColors.length === 0;
      for (const color of customColors) makeSwatch(color, 'Custom ' + color.toUpperCase(), customSwatches, true);
      renderSummary();
    };
    subscribers.add(updateCustom);
    add.addEventListener('click', () => {
      const color = readHex(); if (!color) return;
      if (!basics.has(color) && !customColors.includes(color)) {
        customColors.push(color);
        saveCustomColors();
      }
      commit(color); close(); trigger.focus({ preventScroll: true });
    });
    const pick = event => {
      const bounds = wheel.getBoundingClientRect(), x = event.clientX - bounds.left - bounds.width / 2, y = event.clientY - bounds.top - bounds.height / 2;
      if (Math.hypot(x, y) < 3) return;
      hsv.h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
      if (!hsv.s) hsv.s = 100;
      if (!hsv.v) hsv.v = 100;
      if (event.cancelable) event.preventDefault();
      clearError(); renderDraft();
    };
    wheel.addEventListener('pointerdown', event => {
      if (event.isPrimary === false || event.button > 0) return;
      pointer = event.pointerId;
      try { wheel.setPointerCapture(pointer); } catch (_) { /* Capture is optional. */ }
      pick(event);
    });
    wheel.addEventListener('pointermove', event => { if (pointer === event.pointerId) pick(event); });
    wheel.addEventListener('pointerup', event => {
      if (pointer !== event.pointerId) return;
      pick(event); pointer = null;
      try { wheel.releasePointerCapture(event.pointerId); } catch (_) { /* Already released. */ }
    });
    for (const type of ['pointercancel', 'lostpointercapture']) wheel.addEventListener(type, () => { pointer = null; });
    wheel.addEventListener('keydown', event => {
      const deltas = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
      if (event.key in deltas) {
        event.preventDefault(); hsv.h = (hsv.h + deltas[event.key] * (event.shiftKey ? 15 : 1) + 360) % 360;
        if (!hsv.s) hsv.s = 100;
        if (!hsv.v) hsv.v = 100;
        clearError(); renderDraft();
      }
    });
    input.addEventListener('input', () => sync());
    updateCustom(); sync(); renderDraft();
    return { sync, close };
  };
})();

