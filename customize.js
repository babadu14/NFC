(() => {
  'use strict';
  const form = document.getElementById('customize-form');
  const card = document.getElementById('custom-card');
  if (!form || !card) return;
  const byId = id => document.getElementById(id);
  const studio = byId('studio');
  const design = byId('card-design');
  const idle = byId('custom-idle');
  const status = byId('setup-status');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'tap-custom-card-v2';
  const { fontFamilies, fontFamilyFor, clamp, geometry, shapeTypes, positions, sizeFields, blank, clean, loadImage, png: makePng } = window.NfcDesignExport;
  const elements = { title: byId('preview-title'), subtitle: byId('preview-subtitle'), logo: byId('preview-logo'), artwork: byId('preview-artwork') };
  const textNodes = { title: byId('title-content'), subtitle: byId('subtitle-content') };
  const fieldMap = { background: 'card-color', ink: 'text-color', title: 'card-title', subtitle: 'card-subtitle', font: 'card-font', weight: 'text-weight', logoSize: 'logo-size', artworkFit: 'artwork-fit' };
  let state = blank();
  try { state = clean(JSON.parse(localStorage.getItem(storageKey))); } catch (_) { /* The editor also works without storage. */ }
  let flipped = false;
  let activeLayer = 'title';
  let selectedLayer = null;
  let pointEditingLayer = null;
  let selectionVisible = false;
  let drag = null;
  let pointerClick = null;
  const colorPickers = {
    background: window.createNfcColorPicker(byId('card-color'), byId('card-color-picker'), 'Card color'),
    ink: window.createNfcColorPicker(byId('text-color'), byId('text-color-picker'), 'Text color'),
    shape: window.createNfcColorPicker(byId('shape-color'), byId('shape-color-picker'), 'Shape color')
  };
  const uploadVersions = { logo: 0, artwork: 0 };
  const shapeNodes = new Map();
  const shapeOptions = new Map();
  const selectionFrame = document.createElement('span');
  selectionFrame.className = 'selection-box';
  selectionFrame.hidden = true;
  byId('selection-layer').append(selectionFrame);
  const connectionPoint = document.createElement('span');
  connectionPoint.className = 'shape-connection';
  connectionPoint.hidden = true;
  byId('selection-layer').append(connectionPoint);
  for (const direction of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
    const handle = document.createElement('span');
    handle.className = 'selection-handle handle-' + direction;
    handle.setAttribute('data-resize', direction);
    handle.title = 'Resize element';
    selectionFrame.append(handle);
  }
  const rotationHandle = document.createElement('span');
  const cropHandles = [];
  for (const direction of ['n', 'e', 's', 'w']) {
    const handle = document.createElement('span');
    handle.className = 'selection-crop';
    handle.dataset.crop = direction;
    handle.title = 'Crop image edge';
    handle.hidden = true;
    cropHandles.push(handle);
    selectionFrame.append(handle);
  }
  rotationHandle.className = 'selection-rotate';
  rotationHandle.setAttribute('data-rotate', 'true');
  rotationHandle.title = 'Rotate element. Hold Shift for 15° steps.';
  rotationHandle.textContent = '↻';
  selectionFrame.append(rotationHandle);
  const pointHandles = [];
  const probes = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => {
    const probe = document.createElement('span');
    probe.className = 'editor-probe';
    probe.style.left = x + '%'; probe.style.top = y + '%';
    design.append(probe);
    return probe;
  });
  const cardMotion = window.createDesignerMotion(idle, byId('custom-flip'), {
    motion,
    onHold: held => studio.classList.toggle('is-editing', held),
    onTurn: busy => studio.classList.toggle('is-turning', busy)
  });
  const backing = window.createNfcBacking(byId('adhesive-preview'), { onBusy: busy => {
    studio.classList.toggle('is-peeling', busy);
    cardMotion.hold('peel', busy);
  } });
  function resetTilt() {
    studio.classList.remove('is-exploring');
    studio.style.setProperty('--card-rotation-x', '0deg');
    studio.style.setProperty('--card-rotation-y', '0deg');
  }
  function holdCardFlat() {
    cardMotion.hold('hover', true);
  }
  function resumeCardTilt() {
    cardMotion.hold('hover', false);
  }
  function updateView() {
    card.classList.toggle('is-flipped', flipped);
    card.setAttribute('aria-pressed', String(flipped));
    card.setAttribute('aria-label', !flipped ? 'Your custom NFC card. Select an element to edit, or click the empty card to show the back.' : state.backing ? '3M backing. Tap to show the front.' : 'No Adhesive Backing. Tap to show the front.');
    byId('view-label').textContent = flipped ? 'Back' : 'Front';
    byId('flip-card').textContent = flipped ? 'Show front' : 'Show back';
    byId('restore-backing').hidden = !flipped || state.backing;
    byId('remove-backing').hidden = !flipped || !state.backing;
  }
  function finishTurning() {
    cardMotion.finish();
  }
  function setFlipped(next) {
    if (flipped === next) { updateView(); return; }
    hideSelection(true);
    backing.finish();
    resetTilt();
    flipped = next;
    updateView();
    cardMotion.flip(next);
  }
  function shapeFor(layer) { return state.shapes.find(shape => shape.id === layer); }
  function layerFor(layer) {
    const keys = positions[layer];
    return keys ? { x: state[keys[0]], y: state[keys[1]], scale: state[layer + 'Scale'], rotation: state[layer + 'Rotation'], width: state[sizeFields[layer][0]], height: state[sizeFields[layer][1]] } : shapeFor(layer);
  }
  function maximumLayerScale(layer) {
    if (layer !== 'logo') return 250;
    const image = elements.logo, width = image.naturalWidth || 1, height = image.naturalHeight || 1;
    const frameWidth = state.logoSize;
    const frameHeight = state.logoHeight > 0 ? state.logoHeight : Math.min(80, frameWidth * height / width);
    const fit = Math.min(frameWidth / width, frameHeight / height);
    return clamp(80 / (Math.max(width, height) * fit) * 100, 25, 1600);
  }
  function updateLayer(layer, changes) {
    const keys = positions[layer];
    if (keys) {
      if ('x' in changes) state[keys[0]] = changes.x;
      if ('y' in changes) state[keys[1]] = changes.y;
      if ('scale' in changes) state[layer + 'Scale'] = changes.scale;
      if ('rotation' in changes) state[layer + 'Rotation'] = geometry.normalizeAngle(changes.rotation);
      if ('width' in changes) state[sizeFields[layer][0]] = clamp(changes.width, 5, 200);
      if ('height' in changes) state[sizeFields[layer][1]] = clamp(changes.height, 0, 200);
    } else {
      const shape = shapeFor(layer);
      if (shape) Object.assign(shape, changes);
    }
  }
  function shapeSvg(type) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('preserveAspectRatio', 'none');
    const hitArea = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    hitArea.setAttribute('class', 'shape-hit-area');
    hitArea.setAttribute('x', '0'); hitArea.setAttribute('y', '0');
    hitArea.setAttribute('width', '100'); hitArea.setAttribute('height', '100');
    hitArea.setAttribute('fill', 'transparent');
    hitArea.setAttribute('pointer-events', 'all');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', 'shape-art');
    path.setAttribute('d', shapeTypes[type].path);
    path.setAttribute('fill-rule', 'evenodd');
    svg.append(hitArea, path);
    return { svg, path };
  }
  function renderShapes() {
    const ids = new Set(state.shapes.map(shape => shape.id));
    for (const [id, node] of shapeNodes) if (!ids.has(id)) {
      node.svg.remove(); shapeNodes.delete(id);
      shapeOptions.get(id)?.remove(); shapeOptions.delete(id);
    }
    state.shapes.forEach((shape, index) => {
      if (geometry.isWave(shape.type)) {
        const pixels = Math.max(shape.width, shape.height) * shape.scale / 10000 * (design.clientWidth || 400);
        const initialCount = shapeTypes[shape.type].contours[0].length;
        const count = Math.min(38, initialCount + 4 * Math.max(0, Math.ceil((pixels - 150) / 100)));
        if (count > (shape.waveNodes?.length || initialCount)) {
          const refined = geometry.refineWave(shape.points, shape.waveNodes, count, shape.type);
          shape.waveNodes = refined.nodes;
          shape.points = refined.points;
        }
      }
      let node = shapeNodes.get(shape.id);
      if (!node) {
        node = shapeSvg(shape.type);
        node.svg.setAttribute('class', 'design-layer design-shape');
        node.svg.dataset.layer = shape.id;
        design.append(node.svg);
        shapeNodes.set(shape.id, node);
        const option = document.createElement('option');
        option.value = shape.id;
        byId('active-layer').append(option);
        shapeOptions.set(shape.id, option);
      }
      shapeOptions.get(shape.id).textContent = shapeTypes[shape.type].name + ' ' + (index + 1);
      node.path.setAttribute('d', geometry.pathFor(shape.type, shape.points, shape.waveNodes));
      node.path.setAttribute('fill', shape.color);
      node.path.setAttribute('fill-opacity', shape.opacity / 100);
      node.svg.style.left = shape.x + '%';
      node.svg.style.top = shape.y + '%';
      node.svg.style.width = shape.width + '%';
      node.svg.style.height = shape.height + '%';
      node.svg.style.transform = 'translate(-50%, -50%) rotate(' + shape.rotation + 'deg) scale(' + shape.scale / 100 + ')';
    });
  }
  function syncPositionControls() {
    if (!layerFor(activeLayer)) activeLayer = 'title';
    const layer = layerFor(activeLayer);
    byId('active-layer').value = activeLayer;
    byId('position-x').value = layer.x;
    byId('position-y').value = layer.y;
    byId('position-x-output').textContent = Math.round(layer.x) + '%';
    byId('position-y-output').textContent = Math.round(layer.y) + '%';
    byId('layer-scale').max = maximumLayerScale(activeLayer);
    byId('layer-scale').step = activeLayer === 'logo' ? '1' : '5';
    byId('layer-scale').value = layer.scale;
    byId('layer-scale-output').textContent = Math.round(layer.scale) + '%';
    const shape = shapeFor(activeLayer);
    const canEditPoints = geometry.isWave(shapeFor(selectedLayer)?.type);
    const editingPoints = pointEditingLayer === selectedLayer && canEditPoints;
    const editPoints = byId('edit-shape-points');
    editPoints.hidden = !canEditPoints;
    editPoints.setAttribute('aria-pressed', String(editingPoints));
    const pointsLabel = editingPoints ? 'Done editing points' : 'Edit points';
    editPoints.textContent = window.NfcI18n?.t(pointsLabel) || pointsLabel;
    byId('remove-shape').hidden = !shapeFor(selectedLayer);
    byId('shape-selection').textContent = shape ? shapeTypes[shape.type].name + ' selected. Move it on the card or use Position and Scale below.' : 'Add a shape, then move and resize it on your card.';
    if (shape) {
      byId('shape-color').value = shape.color;
      byId('shape-opacity').value = shape.opacity;
    }
    byId('shape-opacity-output').textContent = Math.round(Number(byId('shape-opacity').value)) + '%';
    colorPickers.shape.sync(byId('shape-color').value);
  }
  function elementFor(layer) { return elements[layer] || shapeNodes.get(layer)?.svg; }
  function imageMetrics(layer) {
    if (!['artwork', 'logo'].includes(layer)) return null;
    const image = elements[layer], model = layerFor(layer), unit = design.clientWidth || 1;
    if (!image.naturalWidth || !image.naturalHeight || !image.offsetWidth || !image.offsetHeight) return null;
    const frameWidth = image.offsetWidth / unit * model.scale;
    const frameHeight = image.offsetHeight / unit * model.scale;
    const fit = layer === 'artwork' && state.artworkFit === 'cover' ? Math.max : Math.min;
    const ratio = fit(frameWidth / image.naturalWidth, frameHeight / image.naturalHeight);
    return { image, frameWidth, frameHeight, ratio, width: Math.min(frameWidth, image.naturalWidth * ratio), height: Math.min(frameHeight, image.naturalHeight * ratio) };
  }
  function layerBox(layer) {
    const model = layerFor(layer), element = elementFor(layer);
    if (!model || !element || element.hidden) return null;
    const unit = design.clientWidth || design.getBoundingClientRect().width || 1;
    const width = element.offsetWidth ? element.offsetWidth / unit * 100 : model.width;
    const height = element.offsetHeight ? element.offsetHeight / unit * 100 : model.height || (layer === 'title' ? state.titleSize / 4 * 1.15 : layer === 'subtitle' ? Math.max(12, state.titleSize * .45) / 4 * 1.45 : width);
    const fitted = imageMetrics(layer);
    return { x: model.x, y: model.y, width: fitted?.width || width * model.scale / 100, height: fitted?.height || height * model.scale / 100, rotation: model.rotation || 0 };
  }
  function cropBox(active) {
    const rect = active.cropRect;
    const center = geometry.rotatePoint({ x: active.box.x + (rect.left + rect.right) / 2, y: active.box.y + (rect.top + rect.bottom) / 2 }, active.box, active.box.rotation);
    return { ...center, width: rect.right - rect.left, height: rect.bottom - rect.top, rotation: active.box.rotation };
  }
  function localPoint(event) {
    const quad = probes.map(probe => { const r = probe.getBoundingClientRect(); return { x: r.left, y: r.top }; });
    const local = geometry.pointInQuad(quad, event.clientX, event.clientY);
    if (local) return local;
    const r = design.getBoundingClientRect();
    return { x: (event.clientX - r.left) / (r.width || 1) * 100, y: (event.clientY - r.top) / (r.height || 1) * 100 };
  }
  function renderSelection() {
    const box = !flipped && selectedLayer && selectionVisible ? (drag?.mode === 'crop' && drag.cropRect ? cropBox(drag) : layerBox(selectedLayer)) : null;
    selectionFrame.hidden = !box;
    if (!box) return;
    selectionFrame.setAttribute('data-layer', selectedLayer);
    selectionFrame.style.left = box.x + '%'; selectionFrame.style.top = box.y + '%';
    selectionFrame.style.width = box.width + '%'; selectionFrame.style.height = box.height + '%';
    selectionFrame.style.transform = 'translate(-50%, -50%) rotate(' + box.rotation + 'deg)';
    for (const handle of selectionFrame.children) if (handle.dataset.resize) {
      handle.hidden = handle.dataset.resize.length === 1 && !geometry.isWave(shapeFor(selectedLayer)?.type);
      const diagonal = handle.dataset.resize.length === 1 ? (/[ew]/.test(handle.dataset.resize) ? 0 : 90) : ['nw', 'se'].includes(handle.dataset.resize) ? 45 : 135;
      const direction = ((Math.round((diagonal + box.rotation) / 45) % 4) + 4) % 4;
      handle.style.cursor = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][direction];
    }
    for (const handle of cropHandles) {
      handle.hidden = !['artwork', 'logo'].includes(selectedLayer);
      handle.style.left = (handle.dataset.crop === 'w' ? 0 : handle.dataset.crop === 'e' ? 100 : 50) + '%';
      handle.style.top = (handle.dataset.crop === 'n' ? 0 : handle.dataset.crop === 's' ? 100 : 50) + '%';
    }
    const shape = shapeFor(selectedLayer), points = shape && geometry.isWave(shape.type) && pointEditingLayer === selectedLayer ? shape.points || geometry.vertices(shape.type, shape.waveNodes) : [];
    while (pointHandles.length > points.length) pointHandles.pop().remove();
    points.forEach((point, index) => {
      let handle = pointHandles[index];
      if (!handle) {
        handle = document.createElement('span');
        handle.className = 'selection-point';
        handle.setAttribute('data-point', index);
        handle.title = 'Move shape point';
        pointHandles.push(handle); selectionFrame.append(handle);
      }
      handle.style.left = point[0] + '%'; handle.style.top = point[1] + '%';
    });
  }
  function selectLayer(layer, visible = true) {
    if (!layerFor(layer)) return;
    if (selectedLayer !== layer) pointEditingLayer = null;
    selectedLayer = activeLayer = layer;
    selectionVisible = visible;
    syncPositionControls(); renderSelection();
  }
  function hideSelection(clear = false) {
    selectionVisible = false;
    if (clear) { selectedLayer = null; pointEditingLayer = null; }
    selectionFrame.hidden = true;
    connectionPoint.hidden = true;
    byId('remove-shape').hidden = !shapeFor(selectedLayer);
    byId('edit-shape-points').hidden = !geometry.isWave(shapeFor(selectedLayer)?.type);
  }
  function renderDesign() {
    design.style.background = state.background;
    design.style.color = state.ink;
    design.style.fontFamily = fontFamilyFor(state.font);
    for (const [name, element] of Object.entries(elements)) {
      const [xKey, yKey] = positions[name];
      element.style.left = state[xKey] + '%';
      element.style.top = state[yKey] + '%';
      element.style.transform = 'translate(-50%, -50%) rotate(' + state[name + 'Rotation'] + 'deg) scale(' + state[name + 'Scale'] / 100 + ')';
      element.style.width = state[sizeFields[name][0]] + '%';
      element.style.height = state[sizeFields[name][1]] > 0 ? state[sizeFields[name][1]] + '%' : 'auto';
    }
    textNodes.title.textContent = state.title;
    elements.title.hidden = !state.title;
    elements.title.style.fontSize = state.titleSize / 4 + 'cqi';
    elements.title.style.fontWeight = state.weight;
    textNodes.subtitle.textContent = state.subtitle;
    elements.subtitle.hidden = !state.subtitle;
    elements.subtitle.style.fontSize = Math.max(12, state.titleSize * .45) / 4 + 'cqi';
    for (const element of [elements.title, elements.subtitle]) element.style.textAlign = state.align;
    elements.logo.hidden = !state.logo;
    if (state.logo && elements.logo.getAttribute('src') !== state.logo) elements.logo.src = state.logo;
    if (!state.logo) elements.logo.removeAttribute('src');
    elements.logo.style.width = state.logoSize + '%';
    elements.logo.style.maxHeight = state.logoHeight > 0 ? 'none' : '80%';
    const artwork = byId('preview-artwork');
    artwork.hidden = !state.artwork;
    if (state.artwork && artwork.getAttribute('src') !== state.artwork) artwork.src = state.artwork;
    if (!state.artwork) artwork.removeAttribute('src');
    artwork.style.objectFit = state.artworkFit;
    byId('artwork-controls').hidden = !state.artwork;
    byId('logo-controls').hidden = !state.logo;
    byId('logo-size').value = state.logoSize;
    byId('logo-size-output').textContent = Math.round(state.logoSize) + '%';
    colorPickers.background.sync(state.background);
    colorPickers.ink.sync(state.ink);
    renderShapes();
    syncPositionControls();
    renderSelection();
  }
  function syncControls() {
    for (const [key, id] of Object.entries(fieldMap)) byId(id).value = state[key];
    document.querySelectorAll('input[name="backing"]').forEach(input => { input.checked = (input.value === 'with') === state.backing; });
    renderDesign();
    updateView();
  }
  function changeBacking(present, animate = true) {
    state.backing = present;
    status.textContent = '';
    setFlipped(true);
    document.querySelectorAll('input[name="backing"]').forEach(input => { input.checked = (input.value === 'with') === present; });
    updateView();
    backing.setPresent(present, animate);
  }
  for (const [key, id] of Object.entries(fieldMap)) {
    byId(id).addEventListener('input', event => {
      state[key] = key === 'logoSize' ? clamp(Number(event.target.value), 5, 80) : event.target.value;
      if (key === 'logoSize') { state.logoScale = 100; state.logoHeight = 0; }
      status.textContent = '';
      setFlipped(false);
      renderDesign();
    });
  }
  function addShape(type) {
    if (state.shapes.length >= 50) { status.textContent = 'You can add up to 50 shapes to one card.'; return false; }
    const number = Math.max(0, ...state.shapes.map(shape => Number(shape.id.slice(6)))) + 1;
    const [width, height] = shapeTypes[type].size || (geometry.isWave(type) ? [46, 30] : [30, 30]);
    const shape = { id: 'shape-' + number, type, color: byId('shape-color').value, opacity: Number(byId('shape-opacity').value), x: 50, y: 50, scale: 100, rotation: 0, width, height, points: null, waveNodes: null };
    state.shapes.push(shape);
    setFlipped(false);
    selectedLayer = activeLayer = shape.id;
    selectionVisible = false;
    renderDesign();
    status.textContent = '';
    return true;
  }
  window.createNfcShapeLibrary({ onAdd: addShape, renderIcon: type => shapeSvg(type).svg });
  byId('shape-color').addEventListener('input', event => {
    const shape = shapeFor(activeLayer);
    if (shape) { shape.color = event.target.value; setFlipped(false); renderDesign(); }
    status.textContent = '';
  });
  byId('shape-opacity').addEventListener('input', event => {
    byId('shape-opacity-output').textContent = Math.round(Number(event.target.value)) + '%';
    const shape = shapeFor(activeLayer);
    if (shape) { shape.opacity = Number(event.target.value); setFlipped(false); renderDesign(); }
    status.textContent = '';
  });
  function deleteSelectedShape() {
    const shape = shapeFor(selectedLayer);
    if (!shape || flipped) return;
    finishDrag(true);
    state.shapes = state.shapes.filter(item => item.id !== shape.id);
    selectedLayer = null;
    activeLayer = 'title';
    pointerClick = null;
    selectionVisible = false;
    renderDesign();
    status.textContent = '';
    card.focus({ preventScroll: true });
  }
  byId('remove-shape').addEventListener('click', event => {
    event.preventDefault();
    deleteSelectedShape();
  });
  byId('edit-shape-points').addEventListener('click', () => {
    if (!geometry.isWave(shapeFor(selectedLayer)?.type)) return;
    pointEditingLayer = pointEditingLayer === selectedLayer ? null : selectedLayer;
    selectionVisible = true;
    syncPositionControls(); renderSelection();
    card.focus({ preventScroll: true });
  });
  card.addEventListener('dblclick', event => {
    const layer = event.target.closest?.('.design-shape')?.dataset.layer;
    if (flipped || !geometry.isWave(shapeFor(layer)?.type)) return;
    event.preventDefault();
    selectLayer(layer); pointEditingLayer = layer;
    syncPositionControls(); renderSelection();
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.target?.closest?.('.color-picker')) return;
    if (!form.contains(event.target)) return;
    const tag = event.target?.tagName?.toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag) || event.target?.isContentEditable || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!['Backspace', 'Delete'].includes(event.key) || flipped) return;
    if (selectedLayer === 'artwork' && state.artwork) {
      event.preventDefault();
      removeArtwork();
      card.focus({ preventScroll: true });
    } else if (selectedLayer === 'logo' && state.logo) {
      event.preventDefault();
      removeLogo();
      card.focus({ preventScroll: true });
    } else if (shapeFor(selectedLayer)) {
      event.preventDefault();
      deleteSelectedShape();
    }
  });
  document.addEventListener('pointerdown', event => {
    if (card.contains(event.target)) return;
    hideSelection(!document.querySelector('.designer-tools')?.contains(event.target));
  }, true);
  byId('active-layer').addEventListener('change', event => {
    setFlipped(false);
    selectLayer(event.target.value, false);
  });
  for (const [id, axis] of [['position-x', 0], ['position-y', 1]]) byId(id).addEventListener('input', event => {
    updateLayer(activeLayer, { [axis === 0 ? 'x' : 'y']: Number(event.target.value) });
    status.textContent = '';
    setFlipped(false);
    renderDesign();
  });
  byId('layer-scale').addEventListener('input', event => {
    updateLayer(activeLayer, { scale: clamp(Number(event.target.value), 25, maximumLayerScale(activeLayer)) });
    status.textContent = '';
    setFlipped(false);
    renderDesign();
  });
  byId('center-layer').addEventListener('click', () => {
    updateLayer(activeLayer, { x: 50, y: 50 });
    setFlipped(false);
    renderDesign();
    status.textContent = '';
  });
  document.querySelectorAll('input[name="backing"]').forEach(input => input.addEventListener('change', () => { if (input.checked) changeBacking(input.value === 'with'); }));
  byId('flip-card').addEventListener('click', () => setFlipped(!flipped));
  byId('restore-backing').addEventListener('click', () => changeBacking(true));
  byId('remove-backing').addEventListener('click', () => changeBacking(false));
  card.addEventListener('click', event => {
    // Native keyboard and assistive activation do not have a pointer type.
    const keyboard = event.detail === 0 && !event.pointerType;
    const completed = pointerClick;
    pointerClick = null;
    if (drag || (!keyboard && (!completed?.allowed || (event.pointerId !== undefined && event.pointerId !== completed.id)))) {
      event.preventDefault();
      return;
    }
    if (keyboard || completed.action === 'flip') setFlipped(!flipped);
  });
  card.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); finishDrag(true); hideSelection(true); setFlipped(false); }
  });
  function insideCard(event) {
    const bounds = card.getBoundingClientRect();
    return event && event.clientX >= bounds.left && event.clientX <= bounds.left + bounds.width && event.clientY >= bounds.top && event.clientY <= bounds.top + bounds.height;
  }
  function shapeConnection(source, event) {
    if (event.altKey || !drag.targets.length) { drag.snapTarget = null; return null; }
    const tolerance = 7 / (design.clientWidth || 400) * 100;
    const hit = geometry.snapContact(source, drag.targets, tolerance, drag.snapTarget);
    drag.snapTarget = hit?.id || null;
    return hit ? geometry.closeContact(hit, drag.targets.find(target => target.id === hit.id), .7 / (design.clientWidth || 400) * 100) : null;
  }
  function showConnection(hit) {
    connectionPoint.hidden = !hit;
    if (hit) {
      connectionPoint.style.left = (hit.surface || hit.to).x + '%';
      connectionPoint.style.top = (hit.surface || hit.to).y + '%';
    }
  }
  function moveDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const samples = event.getCoalescedEvents?.() || [];
    for (const point of [...samples, event]) {
      drag.travel += Math.hypot(point.clientX - drag.lastX, point.clientY - drag.lastY);
      drag.lastX = point.clientX;
      drag.lastY = point.clientY;
      const distance = Math.hypot(point.clientX - drag.x, point.clientY - drag.y);
      if (distance > drag.threshold || drag.travel > drag.threshold * 2) drag.moved = true;
    }
    if (!drag.moved || !drag.layer) return;
    if (event.cancelable) event.preventDefault();
    studio.classList.add('is-dragging');
    const point = localPoint(event), dx = point.x - drag.startPlane.x, dy = point.y - drag.startPlane.y;
    let connection = null;
    if (drag.mode === 'crop') {
      const delta = geometry.rotatePoint({ x: dx, y: dy }, { x: 0, y: 0 }, -drag.box.rotation);
      const rect = { left: -drag.box.width / 2, right: drag.box.width / 2, top: -drag.box.height / 2, bottom: drag.box.height / 2 };
      const minWidth = Math.min(drag.box.width, 5 * drag.startScale / 100), minHeight = Math.min(drag.box.height, 5 * drag.startScale / 100);
      if (drag.direction === 'w') rect.left = clamp(rect.left + delta.x, rect.left, rect.right - minWidth);
      if (drag.direction === 'e') rect.right = clamp(rect.right + delta.x, rect.left + minWidth, rect.right);
      if (drag.direction === 'n') rect.top = clamp(rect.top + delta.y, rect.top, rect.bottom - minHeight);
      if (drag.direction === 's') rect.bottom = clamp(rect.bottom + delta.y, rect.top + minHeight, rect.bottom);
      drag.cropRect = rect;
      const metrics = imageMetrics(drag.layer);
      const inset = [(metrics.frameHeight / 2 + rect.top) / metrics.frameHeight, (metrics.frameWidth / 2 - rect.right) / metrics.frameWidth, (metrics.frameHeight / 2 - rect.bottom) / metrics.frameHeight, (metrics.frameWidth / 2 + rect.left) / metrics.frameWidth];
      elements[drag.layer].style.clipPath = 'inset(' + inset.map(value => value * 100 + '%').join(' ') + ')';
    } else if (drag.mode === 'rotate') {
      const bearing = Math.atan2(point.y - drag.box.y, point.x - drag.box.x) * 180 / Math.PI;
      drag.rotationTravel += geometry.normalizeAngle(bearing - drag.lastBearing);
      drag.lastBearing = bearing;
      const rotation = drag.startRotation + drag.rotationTravel;
      updateLayer(drag.layer, { rotation: geometry.normalizeAngle(event.shiftKey ? Math.round(rotation / 15) * 15 : rotation) });
    } else if (drag.mode === 'point') {
      const shape = shapeFor(drag.layer);
      if (!shape) return;
      shape.points = drag.points.map(p => [...p]);
      const min = shape.waveNodes ? -100 : 0, max = shape.waveNodes ? 200 : 100;
      const local = geometry.rotatePoint(point, drag.box, -drag.box.rotation);
      shape.points[drag.pointIndex] = [clamp((local.x - drag.box.x) / drag.box.width * 100 + 50, min, max), clamp((local.y - drag.box.y) / drag.box.height * 100 + 50, min, max)];
      const vertex = shape.points[drag.pointIndex];
      const world = geometry.rotatePoint({ x: drag.box.x + (vertex[0] - 50) * drag.box.width / 100, y: drag.box.y + (vertex[1] - 50) * drag.box.height / 100 }, drag.box, drag.box.rotation);
      const hit = shapeConnection({ anchors: [world], contours: [], bounds: { left: world.x, right: world.x, top: world.y, bottom: world.y } }, event);
      if (hit) {
        const contact = geometry.rotatePoint(hit.to, drag.box, -drag.box.rotation);
        const x = (contact.x - drag.box.x) / drag.box.width * 100 + 50, y = (contact.y - drag.box.y) / drag.box.height * 100 + 50;
        if (x >= min && x <= max && y >= min && y <= max) {
          shape.points[drag.pointIndex] = [x, y];
          connection = hit;
        }
      }
    } else if (drag.mode === 'resize') {
      const corner = drag.direction.length === 2;
      const proportional = corner && !shapeFor(drag.layer);
      const delta = geometry.rotatePoint({ x: dx, y: dy }, { x: 0, y: 0 }, -drag.box.rotation);
      const maximumScale = maximumLayerScale(drag.layer);
      const box = geometry.resizeBox(drag.box, drag.direction, delta.x, delta.y, proportional, 25 / drag.startScale, maximumScale / drag.startScale);
      const changes = { x: clamp(box.x, 0, 100), y: clamp(box.y, 0, 100) };
      if (proportional) changes.scale = clamp(drag.startScale * box.width / drag.box.width, 25, maximumScale);
      else {
        if (/[ew]/.test(drag.direction)) {
          const maximumWidth = drag.layer === 'logo' ? 80 / (drag.startScale / 100) : 200;
          changes.width = clamp(box.width / (drag.startScale / 100), Math.min(5, maximumWidth), maximumWidth);
          const side = drag.direction.includes('e') ? 1 : -1;
          changes.x = clamp(drag.box.x + side * (changes.width * drag.startScale / 100 - drag.box.width) / 2, 0, 100);
        }
        if (/[ns]/.test(drag.direction)) {
          const unit = design.clientWidth || design.getBoundingClientRect().width || 1;
          const maximumHeight = drag.layer === 'logo' ? 80 / (drag.startScale / 100) : 200;
          const minimum = Math.min(maximumHeight, Math.max(5, (textNodes[drag.layer]?.scrollHeight || 0) / unit * 100));
          changes.height = clamp(box.height / (drag.startScale / 100), minimum, maximumHeight);
          const side = drag.direction.includes('s') ? 1 : -1;
          changes.y = clamp(drag.box.y + side * (changes.height * drag.startScale / 100 - drag.box.height) / 2, 0, 100);
        }
      }
      const center = geometry.rotatePoint(changes, drag.box, drag.box.rotation);
      changes.x = clamp(center.x, 0, 100); changes.y = clamp(center.y, 0, 100);
      updateLayer(drag.layer, changes);
    } else {
      const changes = { x: clamp(drag.startX + dx, 0, 100), y: clamp(drag.startY + dy, 0, 100) };
      const shape = shapeFor(drag.layer);
      if (shape) {
        const hit = shapeConnection(geometry.outlineFor({ ...shape, ...changes }), event);
        if (hit) {
          const x = changes.x + hit.to.x - hit.from.x, y = changes.y + hit.to.y - hit.from.y;
          if (x >= 0 && x <= 100 && y >= 0 && y <= 100) { changes.x = x; changes.y = y; connection = hit; }
        }
      }
      updateLayer(drag.layer, changes);
    }
    selectionVisible = true;
    renderDesign();
    showConnection(connection);
    status.textContent = '';
  }
  function finishDrag(cancelled = false, event = null) {
    if (!drag) return;
    if (event) moveDrag(event);
    const active = drag;
    drag = null;
    if (active.mode === 'crop') {
      elements[active.layer].style.clipPath = '';
      if (!cancelled && active.moved && active.cropRect) commitCrop(active);
      else renderSelection();
    }
    connectionPoint.hidden = true;
    pointerClick = { id: active.id, action: active.layer ? 'select' : active.clearOnly ? 'clear' : 'flip', allowed: !cancelled && !active.moved && insideCard(event) };
    studio.classList.remove('is-dragging');
    if (!cancelled && active.type === 'mouse' && insideCard(event)) holdCardFlat();
    else resumeCardTilt();
    try { if (card.hasPointerCapture?.(active.id)) card.releasePointerCapture(active.id); } catch (_) { /* Capture may already have ended. */ }
  }
  card.addEventListener('pointerdown', event => {
    if (event.isPrimary === false || event.button > 0 || drag) return;
    pointerClick = null;
    resetTilt();
    holdCardFlat();
    const handle = event.target.closest?.('[data-resize]');
    const pointHandle = event.target.closest?.('[data-point]');
    const rotateHandle = event.target.closest?.('[data-rotate]');
    const cropHandle = event.target.closest?.('[data-crop]');
    const candidate = !flipped && event.target.closest?.('[data-layer]')?.dataset.layer;
    const layer = !studio.classList.contains('is-turning') && layerFor(candidate) ? candidate : null;
    const bounds = design.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const clearOnly = !layer && !flipped && Boolean(selectedLayer);
    if (layer) selectLayer(layer);
    else if (clearOnly) hideSelection(true);
    const source = layerFor(layer);
    const shape = shapeFor(layer);
    drag = { id: event.pointerId, type: event.pointerType, layer, clearOnly, mode: cropHandle ? 'crop' : rotateHandle ? 'rotate' : pointHandle ? 'point' : handle ? 'resize' : 'move', direction: cropHandle?.dataset.crop || handle?.dataset.resize, pointIndex: pointHandle ? Number(pointHandle.dataset.point) : null, points: shape ? shape.points || geometry.vertices(shape.type, shape.waveNodes) : null, box: layer ? layerBox(layer) : null, startPlane: localPoint(event), x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, travel: 0, threshold: event.pointerType === 'touch' ? 8 : 2, startX: source?.x, startY: source?.y, startScale: source?.scale, startRotation: source?.rotation || 0, rotationTravel: 0, moved: false };
    if (drag.box) drag.lastBearing = Math.atan2(drag.startPlane.y - drag.box.y, drag.startPlane.x - drag.box.x) * 180 / Math.PI;
    drag.targets = shape ? state.shapes.filter(other => other.id !== shape.id && other.opacity > 0).map(other => ({ id: other.id, ...geometry.outlineFor(other) })) : [];
    drag.snapTarget = null;
    card.focus({ preventScroll: true });
    try { card.setPointerCapture(event.pointerId); } catch (_) { /* Touch may have ended already. */ }
  });
  card.addEventListener('pointermove', event => {
    if (drag) { moveDrag(event); return; }
    if (!selectedLayer || flipped) return;
    const box = layerBox(selectedLayer), plane = localPoint(event);
    const point = box ? geometry.rotatePoint(plane, box, -box.rotation) : plane;
    const margin = 46 / (design.clientWidth || 400) * 100;
    selectionVisible = Boolean(box && Math.abs(point.x - box.x) <= box.width / 2 + margin && Math.abs(point.y - box.y) <= box.height / 2 + margin);
    renderSelection();
  });
  card.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { resetTilt(); holdCardFlat(); } });
  card.addEventListener('pointerup', event => { if (drag?.id === event.pointerId) finishDrag(false, event); });
  card.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) finishDrag(true); });
  card.addEventListener('lostpointercapture', event => { if (drag?.id === event.pointerId) finishDrag(true); });
  function leaveCard() { if (!drag) { resumeCardTilt(); hideSelection(); } resetTilt(); }
  card.addEventListener('pointerleave', leaveCard);
  document.querySelector('.designer-tools')?.addEventListener('pointerenter', leaveCard);
  document.querySelector('.designer-tools')?.addEventListener('focusin', leaveCard);
  card.addEventListener('dragstart', event => event.preventDefault());
  elements.logo.addEventListener('load', () => { syncPositionControls(); renderSelection(); });
  elements.artwork.addEventListener('load', renderSelection);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => { renderShapes(); renderSelection(); });
    observer.observe(design);
    for (const element of Object.values(elements)) observer.observe(element);
  }
  function imageData(canvas, kind) {
    let data = canvas.toDataURL('image/png');
    const limit = kind === 'artwork' ? 2400000 : 1500000;
    if (data.length > limit) data = canvas.toDataURL('image/webp', .9);
    if (data.length > limit) throw new Error('Image too large.');
    return data;
  }
  function commitCrop(active) {
    try {
      const metrics = imageMetrics(active.layer), box = cropBox(active), rect = active.cropRect;
      const sourceX = (metrics.image.naturalWidth - active.box.width / metrics.ratio) / 2 + (rect.left + active.box.width / 2) / metrics.ratio;
      const sourceY = (metrics.image.naturalHeight - active.box.height / metrics.ratio) / 2 + (rect.top + active.box.height / 2) / metrics.ratio;
      const sourceWidth = box.width / metrics.ratio, sourceHeight = box.height / metrics.ratio;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sourceWidth)); canvas.height = Math.max(1, Math.round(sourceHeight));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing unavailable.');
      context.drawImage(metrics.image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
      state[active.layer] = imageData(canvas, active.layer);
      updateLayer(active.layer, { x: box.x, y: box.y, width: box.width / active.startScale * 100, height: box.height / active.startScale * 100 });
      if (active.layer === 'artwork') { state.artworkFit = 'contain'; byId('artwork-fit').value = 'contain'; }
      renderDesign(); status.textContent = 'Image cropped.';
    } catch (_) { renderDesign(); status.textContent = 'This image could not be cropped. Try again.'; }
  }
  async function uploadImage(event, kind) {
    const file = event.target.files?.[0];
    if (!file) return;
    const run = ++uploadVersions[kind];
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      status.textContent = 'Choose a PNG, JPG or WebP image up to 5 MB.';
      event.target.value = '';
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = await loadImage(objectUrl);
      if (run !== uploadVersions[kind]) return;
      const width = image.naturalWidth, height = image.naturalHeight;
      if (!width || !height) throw new Error('Empty image.');
      const scale = Math.min(1, (kind === 'artwork' ? 1280 : 512) / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing unavailable.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      state[kind] = imageData(canvas, kind);
      if (kind === 'artwork') {
        Object.assign(state, { artworkFit: 'contain', artworkX: 50, artworkY: 50, artworkWidth: 100, artworkHeight: 100, artworkScale: 100, artworkRotation: 0 });
        byId('artwork-fit').value = state.artworkFit;
      }
      setFlipped(false);
      selectedLayer = activeLayer = kind;
      selectionVisible = false;
      renderDesign();
      status.textContent = kind === 'artwork' ? 'Your image fits the card without distortion. Drag a corner to resize it.' : 'Image added. Position it with the controls or move it on the card.';
      card.focus({ preventScroll: true });
    } catch (_) {
      if (run === uploadVersions[kind]) status.textContent = 'This image could not be added. Try another PNG, JPG or WebP.';
    } finally {
      URL.revokeObjectURL(objectUrl);
      event.target.value = '';
    }
  }
  byId('logo-file').addEventListener('change', event => { void uploadImage(event, 'logo'); });
  byId('design-file').addEventListener('change', event => { void uploadImage(event, 'artwork'); });
  function removeArtwork() {
    ++uploadVersions.artwork;
    finishDrag(true);
    pointerClick = null;
    state.artwork = '';
    if (selectedLayer === 'artwork') hideSelection(true);
    if (activeLayer === 'artwork') activeLayer = 'title';
    byId('design-file').value = '';
    setFlipped(false);
    renderDesign();
    status.textContent = '';
  }
  byId('remove-artwork').addEventListener('click', removeArtwork);
  function removeLogo() {
    ++uploadVersions.logo;
    finishDrag(true);
    pointerClick = null;
    state.logo = '';
    if (selectedLayer === 'logo') hideSelection(true);
    if (activeLayer === 'logo') activeLayer = 'title';
    byId('logo-file').value = '';
    setFlipped(false);
    renderDesign();
    status.textContent = '';
  }
  byId('remove-logo').addEventListener('click', removeLogo);
  byId('reset-canvas').addEventListener('click', () => {
    ++uploadVersions.logo;
    ++uploadVersions.artwork;
    finishDrag(true);
    state = blank();
    window.dispatchEvent(new Event('nfc-design-reset'));
    byId('shape-color').value = '#000000';
    byId('shape-opacity').value = '100';
    activeLayer = 'title';
    selectedLayer = null;
    selectionVisible = false;
    pointerClick = null;
    byId('logo-file').value = '';
    byId('design-file').value = '';
    setFlipped(false);
    backing.setPresent(true, false);
    syncControls();
    try { localStorage.removeItem(storageKey); } catch (_) { /* Reset still works in memory. */ }
    status.textContent = 'A blank canvas, ready for your next idea.';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = byId('add-custom-order');
    if (button.disabled) return;
    button.disabled = true;
    const snapshot = clean(state);
    const orderStatus = byId('custom-order-status');
    status.textContent = '';
    orderStatus.textContent = 'Adding your design…';
    try {
      if (!window.NfcOrderCart) throw new Error('Refresh the page and try again.');
      const png = await makePng(snapshot);
      const url = URL.createObjectURL(png);
      let preview;
      try {
        const image = await loadImage(url), canvas = document.createElement('canvas');
        canvas.width = canvas.height = 320;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('The preview could not be created.');
        context.fillStyle = snapshot.background; context.fillRect(0, 0, 320, 320);
        context.drawImage(image, 0, 0, 320, 320);
        preview = canvas.toDataURL('image/jpeg', .9);
      } finally { URL.revokeObjectURL(url); }
      const item = await window.NfcOrderCart.addCustom(snapshot, png, preview);
      window.NfcOrderFeedback?.added(button);
      try { localStorage.setItem(storageKey, JSON.stringify({ version: 1, ...snapshot, savedAt: new Date().toISOString() })); } catch (_) { /* The order snapshot is already saved separately. */ }
      orderStatus.textContent = 'Your design was added. ' + item.quantity + (item.quantity === 1 ? ' card' : ' cards') + ' in your order.';
    } catch (error) { orderStatus.textContent = ''; status.textContent = 'Your design could not be added. ' + (error.message || 'Please try again.'); }
    finally { button.disabled = false; }
  });
  window.NfcDesigner = Object.freeze({
    snapshot: () => clean(state),
    persistDraft: () => localStorage.setItem(storageKey, JSON.stringify(clean(state))),
    async preview(snapshot = clean(state)) {
      const png = await makePng(snapshot), url = URL.createObjectURL(png);
      try {
        const image = await loadImage(url), canvas = document.createElement('canvas');
        canvas.width = canvas.height = 320;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('The preview could not be created.');
        context.drawImage(image, 0, 0, 320, 320);
        let preview = canvas.toDataURL('image/webp', .85);
        // Older browsers may return a larger PNG when WebP encoding is unavailable.
        if (preview.length > 200000) {
          context.globalCompositeOperation = 'destination-over';
          context.fillStyle = '#f5f6f2'; context.fillRect(0, 0, 320, 320);
          preview = canvas.toDataURL('image/jpeg', .85);
        }
        return preview;
      } finally { URL.revokeObjectURL(url); }
    },
    load(snapshot) {
      ++uploadVersions.logo; ++uploadVersions.artwork;
      finishDrag(true); hideSelection(true); backing.finish();
      state = clean(snapshot); activeLayer = 'title'; pointerClick = null;
      byId('logo-file').value = ''; byId('design-file').value = '';
      setFlipped(false); backing.setPresent(state.backing, false); syncControls();
    }
  });
  byId('download-design').addEventListener('click', async () => {
    const button = byId('download-design');
    button.disabled = true;
    try {
      const blob = await makePng(clean(state));
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url;
      link.download = (state.businessName.trim().toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '') || 'my-nfc-card') + '.png';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'Your card design has been downloaded.';
    } catch (_) { status.textContent = 'The image could not be downloaded. Your design is still here; please try again.'; }
    finally { button.disabled = false; }
  });
  window.addEventListener('blur', () => { finishDrag(true); backing.finish(); leaveCard(); });
  window.addEventListener('pagehide', () => { finishDrag(true); backing.finish(); finishTurning(); leaveCard(); });
  motion.addEventListener('change', () => { finishDrag(true); backing.finish(); finishTurning(); leaveCard(); });
  backing.setPresent(state.backing, false);
  syncControls();
})();
