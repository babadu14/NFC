(() => {
  'use strict';
  const designs = [
    { id: 'google-white', platform: 'google', platformName: 'Google Reviews', shortName: 'Google', name: 'Classic White', image: 'assets/google-white.png', swatch: '#f3f3f2', check: '#202024', accent: '66, 133, 244', description: 'Make it easy for happy customers to share their experience.' },
    { id: 'google-black', platform: 'google', platformName: 'Google Reviews', shortName: 'Google', name: 'Midnight', image: 'assets/google-black.png', swatch: '#151518', check: '#ffffff', accent: '66, 133, 244', description: 'A bold, dark design for your next great customer review.' },
    { id: 'google-blue', platform: 'google', platformName: 'Google Reviews', shortName: 'Google', name: 'Electric Blue', image: 'assets/google-blue.png', swatch: '#0878ff', check: '#ffffff', accent: '25, 117, 255', description: 'Bright, unmistakable, and ready for your customers to connect.' },
    { id: 'instagram-white', platform: 'instagram', platformName: 'Instagram', shortName: 'Instagram', name: 'Classic White', image: 'assets/instagram-white.png', swatch: '#f3f3f2', check: '#202024', accent: '218, 65, 147', description: 'Turn an in-person moment into a new Instagram connection.' },
    { id: 'instagram-black', platform: 'instagram', platformName: 'Instagram', shortName: 'Instagram', name: 'Midnight', image: 'assets/instagram-black.png', swatch: '#151518', check: '#ffffff', accent: '216, 44, 134', description: 'A little contrast. A lot of personality. Share your journey.' },
    { id: 'instagram-gradient', platform: 'instagram', platformName: 'Instagram', shortName: 'Instagram', name: 'Sunset Gradient', image: 'assets/instagram-gradient.png', swatch: 'linear-gradient(135deg, #6231ff, #f20d93 50%, #ffa313)', check: '#ffffff', accent: '227, 67, 154', description: 'Let your colors do the talking, and your next followers find you.' },
    { id: 'menu-black', platform: 'menu', platformName: 'Digital Menu', shortName: 'Menu', name: 'The Table Edit', image: 'assets/menu.png', swatch: '#17191e', check: '#ffffff', accent: '166, 181, 210', description: 'An invitation to explore your food, drinks, and desserts.' }
  ];
  const assetBase = new URL('.', document.currentScript.src);
  const stockNote = document.getElementById('product-stock');
  let stockQuantity = null;

  function renderStock() {
    if (stockQuantity === null) {
      stockNote.hidden = true;
      return;
    }
    stockNote.textContent = document.documentElement.lang === 'ka'
      ? `მარაგში დარჩა ${stockQuantity} ცალი`
      : `${stockQuantity} ${stockQuantity === 1 ? 'card' : 'cards'} left in stock`;
    stockNote.hidden = false;
  }

  async function loadStock() {
    try {
      const response = await fetch(new URL('api/stock.php', assetBase), { cache: 'no-store', credentials: 'omit' });
      const quantity = response.ok ? (await response.json()).quantity : null;
      stockQuantity = Number.isInteger(quantity) && quantity >= 0 && quantity < 10 ? quantity : null;
    } catch (_) {
      stockQuantity = null;
    }
    renderStock();
  }

  if (stockNote) {
    void loadStock();
    window.addEventListener('nfc-language-change', renderStock);
    window.addEventListener('pageshow', event => { if (event.persisted) void loadStock(); });
  }
  designs.forEach(design => { design.image = new URL(design.image, assetBase).href; });
  const studio = document.getElementById('studio');
  const deck = document.getElementById('deck');
  const finishes = document.getElementById('finishes');
  const peelToggle = document.getElementById('peel-backing');
  const viewToggle = document.getElementById('card-view-toggle');
  const viewSide = document.getElementById('card-view-side');
  const viewHint = document.getElementById('card-view-hint');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const platformButtons = [...document.querySelectorAll('#card-picker [data-platform]')];
  // Only the homepage chooser is restricted; the full catalog stays available elsewhere.
  const pickerPlatforms = new Set(platformButtons.map(button => button.dataset.platform));
  const pickerDesigns = designs.map((design, index) => pickerPlatforms.has(design.platform) ? index : -1).filter(index => index !== -1);
  const rememberedStyles = new Map();
  let selected = 0;
  let movementFrame = null;
  let transitionVersion = 0;
  let transitionRun = 0;
  let transitionRunning = false;
  let cancelBlendWait = null;
  let wakeLatestRequest = null;
  let requested = 0;
  let displayed = -1;
  let flipped = false;
  let flipTimer = null;
  const peelClosed = .12;
  const peelOpen = 2 - Math.sqrt(.4);
  let peelPosition = peelClosed;
  let peelTarget = peelClosed;
  let peelFrame = null;
  let peelVersion = 0;
  let peelFlapPolygon = [];
  const imageReady = new Map();
  try {
    const stored = localStorage.getItem('tap-selected-design-v2');
    const index = designs.findIndex(design => design.id === stored);
    if (index !== -1) selected = index;
  } catch (_) { /* Optional browser storage. */ }
  const parameters = new URLSearchParams(window.location.search);
  const requestedDesign = designs.findIndex(design => design.id === parameters.get('design'));
  const requestedPlatform = designs.findIndex(design => design.platform === parameters.get('platform'));
  if (requestedDesign !== -1) selected = requestedDesign;
  else if (requestedPlatform !== -1) selected = requestedPlatform;
  if (!pickerDesigns.includes(selected)) selected = pickerDesigns[0];

  function icon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#icon-' + id);
    svg.append(use);
    return svg;
  }
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'card-slot is-active';
  card.setAttribute('aria-pressed', 'false');
  card.setAttribute('aria-describedby', 'preview-help');
  card.setAttribute('aria-keyshortcuts', 'P Escape');
  const body = document.createElement('span');
  body.className = 'card-body';
  const movement = document.createElement('span');
  movement.className = 'card-motion';
  const idle = document.createElement('span');
  idle.className = 'card-idle';
  const flipper = document.createElement('span');
  flipper.className = 'card-flip';
  for (let layer = 4; layer >= 0; layer--) {
    const edge = document.createElement('span');
    edge.className = 'card-edge';
    edge.style.setProperty('--layer', layer);
    flipper.append(edge);
  }
  const face = document.createElement('span');
  face.className = 'card-face';
  face.setAttribute('aria-hidden', 'true');
  flipper.append(face);
  const back = document.createElement('span');
  back.className = 'card-back';
  back.setAttribute('aria-hidden', 'true');
  const peelArea = document.createElement('span');
  peelArea.className = 'peel-area';
  const adhesiveFluid = document.createElement('canvas');
  adhesiveFluid.className = 'adhesive-fluid';
  adhesiveFluid.width = 128;
  adhesiveFluid.height = 128;
  adhesiveFluid.setAttribute('aria-hidden', 'true');
  const peelMessage = document.createElement('span');
  peelMessage.className = 'peel-message';
  const peelMessageTitle = document.createElement('strong');
  peelMessageTitle.className = 'peel-message-title';
  peelMessageTitle.textContent = 'Made to\nstay put.';
  const peelMessageCopy = document.createElement('span');
  peelMessageCopy.className = 'peel-message-copy';
  peelMessageCopy.textContent = 'Strong adhesion.\nSlim, neat fit.\nClean surfaces.';
  peelMessage.append(peelMessageTitle, peelMessageCopy);
  const peelLiner = document.createElement('span');
  peelLiner.className = 'peel-liner';
  const backingImage = document.createElement('img');
  backingImage.src = new URL('assets/adhesive-back.png', assetBase).href;
  backingImage.width = 1024;
  backingImage.height = 1024;
  backingImage.alt = '';
  backingImage.draggable = false;
  peelLiner.append(backingImage);
  const peelFold = document.createElement('span');
  peelFold.className = 'peel-fold';
  const peelFoldPaper = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  peelFoldPaper.setAttribute('class', 'peel-fold-paper');
  peelFoldPaper.setAttribute('viewBox', '0 0 1000 1000');
  peelFoldPaper.setAttribute('aria-hidden', 'true');
  const svgPart = (tag, attributes, parent = peelFoldPaper) => {
    const part = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([name, value]) => part.setAttribute(name, value));
    parent.append(part);
    return part;
  };
  const foldDefs = svgPart('defs', {});
  const foldShadowFilter = svgPart('filter', { id: 'peel-paper-shadow', x: '-30%', y: '-30%', width: '160%', height: '160%', 'color-interpolation-filters': 'sRGB' }, foldDefs);
  const foldShadowBlur = svgPart('feGaussianBlur', { stdDeviation: '8' }, foldShadowFilter);
  const foldFiber = svgPart('pattern', { id: 'peel-paper-fiber', width: '12', height: '12', patternUnits: 'userSpaceOnUse' }, foldDefs);
  svgPart('path', { d: 'M 1 2 l 3 .4 M 8 8 l 2 -.3 M 3 11 l 1 .2', stroke: '#9f9278', 'stroke-width': '.6', opacity: '.18' }, foldFiber);
  const foldShadow = svgPart('path', { fill: '#050805', opacity: '.3', filter: 'url(#peel-paper-shadow)' });
  const foldContact = svgPart('path', { fill: 'none', stroke: '#211e18', 'stroke-width': '4', opacity: '.34' });
  const adhesiveBridges = Array.from({ length: 12 }, (_, index) => .24 + index * .52 / 11).map((fraction, index) => {
    const gradient = svgPart('linearGradient', { id: `peel-adhesive-${index}`, gradientUnits: 'userSpaceOnUse' }, foldDefs);
    [['0', '#020503'], ['.3', '#142019'], ['.43', '#66746b'], ['.55', '#111b15'], ['1', '#020403']]
      .forEach(([offset, color]) => svgPart('stop', { offset, 'stop-color': color }, gradient));
    const group = svgPart('g', { opacity: '0' });
    const shadow = svgPart('path', { fill: '#000', opacity: '.22', transform: 'translate(2 4)' }, group);
    const skin = svgPart('path', { fill: `url(#peel-adhesive-${index})`, stroke: '#030604', 'stroke-width': '.8' }, group);
    const reflection = svgPart('path', { fill: 'none', stroke: '#d4e0d7', 'stroke-width': '1.1', opacity: '.5' }, group);
    return { fraction, gradient, group, shadow, skin, reflection };
  });
  const foldSlices = Array.from({ length: 48 }, (_, index) => {
    const gradient = svgPart('linearGradient', { id: `peel-shade-${index}`, gradientUnits: 'userSpaceOnUse' }, foldDefs);
    const near = svgPart('stop', { offset: '0' }, gradient);
    const far = svgPart('stop', { offset: '1' }, gradient);
    const surface = svgPart('path', { fill: `url(#peel-shade-${index})`, 'stroke-width': '.7', 'stroke-linejoin': 'round' });
    return { gradient, near, far, surface };
  });
  const foldTexture = svgPart('path', { fill: 'url(#peel-paper-fiber)', stroke: 'none' });
  const foldEdge = svgPart('path', { fill: 'none', stroke: '#fff9ea', 'stroke-width': '1.7', 'stroke-linejoin': 'round', opacity: '.85' });
  peelFold.append(peelFoldPaper);
  peelArea.append(adhesiveFluid, peelMessage, peelLiner, peelFold);
  back.append(peelArea);
  const peelHint = document.createElement('span');
  peelHint.className = 'peel-corner-hint';
  peelHint.setAttribute('aria-hidden', 'true');
  const hintIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  hintIcon.setAttribute('viewBox', '0 0 24 24');
  const hintHand = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  hintHand.setAttribute('d', 'M11 11V5a2 2 0 0 0-4 0v8l-2-2a1.7 1.7 0 0 0-2.5 2.3L7 20h9l2-8-3-2-4 1M4 4 2 2m13 2 2-2M9 1V0');
  hintIcon.append(hintHand);
  peelHint.append(hintIcon);
  back.append(peelHint);
  flipper.append(back);
  body.append(flipper);
  movement.append(body);
  idle.append(movement);
  card.append(idle);
  deck.replaceChildren(card);
  let currentMaterial;

  function createMaterial(index, incoming = false) {
    const design = designs[index];
    const material = document.createElement('span');
    material.className = 'card-material' + (incoming ? ' is-incoming' : '');
    material.dataset.design = design.id;
    const image = document.createElement('img');
    image.alt = '';
    image.width = 1254;
    image.height = 1254;
    image.draggable = false;
    image.src = design.image;
    material.append(image);
    return { material, image };
  }

  function preloadImage(design) {
    if (!imageReady.has(design.image)) {
      imageReady.set(design.image, new Promise(resolve => {
        const image = new Image();
        image.onload = async () => {
          try { await image.decode?.(); } catch (_) { /* The loaded image can still render. */ }
          resolve(true);
        };
        image.onerror = () => resolve(false);
        image.src = design.image;
      }));
    }
    return imageReady.get(design.image);
  }
  function renderCard(index) {
    const { material } = createMaterial(index);
    face.replaceChildren(material);
    currentMaterial = material;
    card.dataset.design = designs[index].id;
    displayed = index;
  }
  function revealMaterial(material) {
    return new Promise(resolve => {
      let timer, finished = false;
      const finish = (completed = true) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        material.removeEventListener('transitionend', onEnd);
        if (cancelBlendWait === cancel) cancelBlendWait = null;
        resolve(completed);
      };
      const cancel = () => finish(false);
      const onEnd = event => {
        if (event.target === material && event.propertyName === 'opacity') finish();
      };
      cancelBlendWait = cancel;
      material.addEventListener('transitionend', onEnd);
      // Commit the new texture at zero opacity before starting its reveal.
      void material.offsetWidth;
      card.classList.add('is-morphing');
      material.classList.add('is-revealed');
      timer = setTimeout(finish, 740);
    });
  }
  function waitForSelection(promise) {
    let wake;
    const changed = new Promise(resolve => { wake = resolve; wakeLatestRequest = wake; });
    return Promise.race([promise, changed]).finally(() => {
      if (wakeLatestRequest === wake) wakeLatestRequest = null;
    });
  }
  async function transitionToRequested(run) {
    const active = () => run === transitionRun;
    while (active()) {
      const index = requested;
      if (index === displayed) return;
      const version = transitionVersion;
      const loaded = await waitForSelection(preloadImage(designs[index]));
      if (!active()) return;
      if (version !== transitionVersion) continue;
      if (!loaded) {
        select(displayed);
        return;
      }
      const { material, image } = createMaterial(index, true);
      face.append(material);
      try {
        await waitForSelection(image.decode?.());
      } catch (_) {
        if (!image.complete || !image.naturalWidth) {
          material.remove();
          if (active() && version === transitionVersion) select(displayed);
          continue;
        }
      }
      if (!active() || version !== transitionVersion) {
        material.remove();
        if (!active()) return;
        continue;
      }
      resetMovement();
      studio.classList.add('is-switching');
      card.dataset.design = designs[index].id;
      // The outgoing surface stays opaque underneath the incoming texture.
      // The single physical card and its shadow never disappear or blink.
      const completed = await revealMaterial(material);
      if (!active()) { material.remove(); return; }
      if (!completed) { material.remove(); continue; }
      currentMaterial.remove();
      material.classList.remove('is-incoming', 'is-revealed');
      currentMaterial = material;
      displayed = index;
      card.classList.remove('is-morphing');
    }
  }
  function changeCard(index) {
    requested = index;
    ++transitionVersion;
    wakeLatestRequest?.();
    preloadImage(designs[index]);
    if (displayed === -1 || motion.matches) {
      ++transitionRun;
      cancelBlendWait?.();
      transitionRunning = false;
      renderCard(index);
      card.classList.remove('is-morphing');
      studio.classList.remove('is-switching');
      return;
    }
    // Finish an in-flight blend, then move directly to the latest choice.
    if (transitionRunning) return;
    if (displayed === index) return;
    transitionRunning = true;
    const run = ++transitionRun;
    resetMovement();
    transitionToRequested(run).finally(() => {
      if (run !== transitionRun) return;
      transitionRunning = false;
      card.classList.remove('is-morphing');
      studio.classList.remove('is-switching');
    });
  }
  function renderFinishes() {
    finishes.replaceChildren();
    designs.forEach((design, index) => {
      if (design.platform !== designs[selected].platform) return;
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'finish';
      button.style.setProperty('--swatch', design.swatch);
      button.style.setProperty('--check-color', design.check);
      button.setAttribute('aria-label', design.name);
      button.setAttribute('title', design.name);
      button.setAttribute('aria-pressed', String(index === selected));
      button.dataset.design = design.id;
      if (index === selected) button.append(icon('check'));
      button.addEventListener('click', () => select(index));
      finishes.append(button);
    });
  }
  function resetMovement() {
    if (movementFrame !== null) cancelAnimationFrame(movementFrame);
    movementFrame = null;
    studio.classList.remove('is-exploring');
    studio.style.setProperty('--card-rotation-x', '0deg');
    studio.style.setProperty('--card-rotation-y', '0deg');
  }
  function updateCardLabel() {
    const design = designs[selected];
    const open = peelProgress() >= .98;
    card.classList.toggle('is-backing-open', peelTarget > peelClosed + .00001);
    let action = 'Show adhesive backing.';
    if (flipped) {
      action = 'Show the card front. Click the top-right corner or use Peel off to peel to 80%. Click the lifted liner to reseal it. Press P to peel or reseal. Escape shows the front.';
      if (open) action += ' Made to stay put. Strong adhesion. Slim, neat fit. Clean surfaces.';
    }
    card.setAttribute('aria-pressed', String(flipped));
    card.setAttribute('aria-label', `${design.platformName}, ${design.name}. ${action}`);
    if (viewToggle) {
      viewToggle.setAttribute('aria-pressed', String(flipped));
      viewSide.textContent = flipped ? 'Back' : 'Front';
      viewHint.textContent = flipped ? 'Click to view front' : 'Click to view back';
    }
    if (peelToggle) {
      const peeled = peelTarget > peelClosed + .00001;
      peelToggle.hidden = !flipped;
      peelToggle.textContent = peeled ? 'Reseal backing' : 'Peel off';
      peelToggle.setAttribute('aria-pressed', String(peeled));
    }
  }
  function peelProgress() {
    return (peelPosition - peelClosed) / (peelOpen - peelClosed);
  }
  function renderPeelFold(progress, adhesion = 0) {
    // Material coordinates preserve the clipped sheet; only the detached paper bends.
    const side = 1000;
    const rootX = side * (1 - peelPosition);
    const crease = side * peelPosition * Math.SQRT2;
    const reach = crease / 2;
    const squareDiagonal = side * Math.SQRT2;
    const clippedCorner = Math.max(0, (peelPosition - 1) * side / Math.SQRT2);
    const rowStart = distance => Math.max(distance, squareDiagonal * (peelPosition - 1) - distance);
    const rowEnd = distance => Math.min(distance + squareDiagonal, crease - distance);
    const radius = Math.min(reach * .16, side * (.022 + progress * .004));
    const returnAngle = Math.PI * (.86 + progress * .08);
    const arcLength = radius * returnAngle;
    const focal = side * 3.2;
    const round = value => value.toFixed(3);
    const crossSection = distance => {
      if (distance <= arcLength) {
        const angle = distance / radius;
        return { q: radius * Math.sin(angle), z: radius * (1 - Math.cos(angle)), angle };
      }
      const tail = distance - arcLength;
      return {
        q: radius * Math.sin(returnAngle) + tail * Math.cos(returnAngle),
        z: radius * (1 - Math.cos(returnAngle)) + tail * Math.sin(returnAngle),
        angle: returnAngle
      };
    };
    const project = (along, distance) => {
      const section = crossSection(distance);
      const materialProgress = distance / reach;
      const tension = materialProgress ** 3 * (10 - 15 * materialProgress + 6 * materialProgress ** 2);
      const focus = Math.sin(Math.PI * along / crease) ** 4;
      // The free corner carries the pull; the attached crease stays completely still.
      section.q -= side * .012 * progress * tension * focus;
      section.z += side * .04 * progress * tension * focus;
      const x = rootX + (along + section.q) / Math.SQRT2;
      const y = (along - section.q) / Math.SQRT2;
      const scale = focal / (focal - section.z);
      return {
        x: side / 2 + (x - side / 2) * scale - section.z * .06,
        y: side / 2 + (y - side / 2) * scale - section.z * .18
      };
    };
    const coordinate = point => `${round(point.x)} ${round(point.y)}`;
    adhesiveBridges.forEach(({ fraction, gradient, group, shadow, skin, reflection }, index) => {
      group.setAttribute('opacity', String(adhesion));
      if (adhesion < .001) return;
      const distance = Math.min(reach * .55, arcLength + reach * (.045 + adhesion * .065));
      const low = rowStart(distance), high = rowEnd(distance);
      const along = low + (high - low) * fraction;
      const base = { x: rootX + (along + distance) / Math.SQRT2, y: (along - distance) / Math.SQRT2 };
      const tip = project(along, distance);
      const dx = tip.x - base.x, dy = tip.y - base.y;
      const length = Math.max(.001, Math.hypot(dx, dy));
      const normal = { x: -dy / length, y: dx / length };
      const sag = Math.min(15, length * .08) * (index % 2 ? -.65 : 1);
      const rootWidth = 5 + index % 3 * .9;
      const tipWidth = 3.7;
      const neckWidth = .75 + (1 - adhesion) * 1.5;
      const at = (t, offset) => ({ x: base.x + dx * t + normal.x * offset, y: base.y + dy * t + normal.y * offset });
      const a = at(0, rootWidth), b = at(.52, sag + neckWidth), c = at(1, tipWidth);
      const d = at(1, -tipWidth), e = at(.52, sag - neckWidth), f = at(0, -rootWidth);
      const outline = `M ${coordinate(a)} Q ${coordinate(at(.25, sag * .5 + rootWidth * .75))} ${coordinate(b)} Q ${coordinate(at(.8, sag * .5 + tipWidth * .75))} ${coordinate(c)} Q ${coordinate(at(1 + tipWidth / length, 0))} ${coordinate(d)} Q ${coordinate(at(.8, sag * .5 - tipWidth * .75))} ${coordinate(e)} Q ${coordinate(at(.25, sag * .5 - rootWidth * .75))} ${coordinate(f)} Q ${coordinate(at(-rootWidth / length, 0))} ${coordinate(a)} Z`;
      skin.setAttribute('d', outline);
      shadow.setAttribute('d', outline);
      reflection.setAttribute('d', `M ${coordinate(at(.06, -rootWidth * .45))} Q ${coordinate(at(.28, sag * .5 - rootWidth * .35))} ${coordinate(at(.52, sag - neckWidth * .6))} Q ${coordinate(at(.8, sag * .5 - tipWidth * .35))} ${coordinate(at(.94, -tipWidth * .45))}`);
      gradient.setAttribute('x1', round(base.x - normal.x * rootWidth));
      gradient.setAttribute('y1', round(base.y - normal.y * rootWidth));
      gradient.setAttribute('x2', round(base.x + normal.x * rootWidth));
      gradient.setAttribute('y2', round(base.y + normal.y * rootWidth));
    });
    const shade = distance => {
      const section = crossSection(distance);
      const t = distance / reach;
      const tensionSlope = 30 * t * t * (1 - t) * (1 - t) / reach;
      const angle = Math.atan2(Math.sin(section.angle) + side * .04 * progress * tensionSlope,
        Math.cos(section.angle) - side * .012 * progress * tensionSlope);
      const facing = Math.abs(Math.cos(angle));
      const rollHighlight = Math.pow(Math.max(0, Math.sin(angle - .22)), 6);
      const light = .7 + facing * .27 + rollHighlight * .16;
      const printedSide = Math.max(0, 1 - angle / (Math.PI / 2));
      return `rgb(${Math.round(249 * light - printedSide * 13)}, ${Math.round(242 * light - printedSide * 9)}, ${Math.round(225 * light - printedSide * 3)})`;
    };
    // More samples through the roll keep its silhouette round even on small cards.
    const rollCount = 28;
    const sampleSection = (from, to, count) => {
      const hasCorner = clippedCorner > from + .00001 && clippedCorner < to - .00001;
      const before = hasCorner ? Math.max(1, Math.min(count - 1, Math.round(count * (clippedCorner - from) / (to - from)))) : count;
      return Array.from({ length: count + 1 }, (_, index) => {
        if (!hasCorner) return from + (to - from) * index / count;
        return index <= before ? from + (clippedCorner - from) * index / before
          : clippedCorner + (to - clippedCorner) * (index - before) / (count - before);
      });
    };
    // Past halfway the sheet is a clipped square, not an oversized triangle.
    const rows = [...sampleSection(0, arcLength, rollCount).slice(0, -1),
      ...sampleSection(arcLength, reach, foldSlices.length - rollCount)];
    const leftEdge = [], rightEdge = [];
    foldSlices.forEach(({ gradient, near, far, surface }, index) => {
      const start = rows[index];
      const end = rows[index + 1];
      const a = project(rowStart(start), start);
      const b = project(rowEnd(start), start);
      const c = project(rowEnd(end), end);
      const d = project(rowStart(end), end);
      const middleStart = project(crease / 2, start);
      const middleEnd = project(crease / 2, end);
      const startBend = { x: middleStart.x * 2 - (a.x + b.x) / 2, y: middleStart.y * 2 - (a.y + b.y) / 2 };
      const endBend = { x: middleEnd.x * 2 - (c.x + d.x) / 2, y: middleEnd.y * 2 - (c.y + d.y) / 2 };
      surface.setAttribute('d', `M ${coordinate(a)} Q ${coordinate(startBend)} ${coordinate(b)} L ${coordinate(c)} Q ${coordinate(endBend)} ${coordinate(d)} Z`);
      surface.setAttribute('stroke', shade((start + end) / 2));
      gradient.setAttribute('x1', round(middleStart.x));
      gradient.setAttribute('y1', round(middleStart.y));
      gradient.setAttribute('x2', round(middleEnd.x));
      gradient.setAttribute('y2', round(middleEnd.y));
      near.setAttribute('stop-color', shade(start));
      far.setAttribute('stop-color', shade(end));
      leftEdge.push(a);
      rightEdge.push(b);
      if (index === foldSlices.length - 1) { leftEdge.push(d); rightEdge.push(c); }
    });
    peelFlapPolygon = [...leftEdge, ...rightEdge.reverse()];
    const outline = `M ${peelFlapPolygon.map(coordinate).join(' L ')} Z`;
    foldTexture.setAttribute('d', outline);
    foldEdge.setAttribute('d', outline);
    foldShadow.setAttribute('d', outline);
    foldShadow.setAttribute('transform', `translate(${-3 - progress * 2} ${4 + progress * 12})`);
    foldShadowBlur.setAttribute('stdDeviation', String(3 + progress * 7));
    foldContact.setAttribute('d', `M ${coordinate(project(rowStart(0), 0))} L ${coordinate(project(rowEnd(0), 0))}`);
  }
  function setPeel(position, adhesion = 0) {
    peelPosition = Math.max(peelClosed, Math.min(peelOpen, position));
    const leg = peelPosition * 100;
    const left = (1 - peelPosition) * 100;
    const area = peelPosition <= 1 ? peelPosition * peelPosition / 2 : 1 - (2 - peelPosition) ** 2 / 2;
    const reveal = Math.max(0, Math.min(1, (area - .18) / .22));
    const progress = peelProgress();
    peelArea.style.setProperty('--peel-leg', `${leg}%`);
    peelArea.style.setProperty('--peel-x', `${left}%`);
    peelArea.style.setProperty('--peel-y', `${leg}%`);
    peelArea.style.setProperty('--peel-reveal', String(reveal));
    peelLiner.style.clipPath = peelPosition <= 1
      ? `polygon(0 0, ${left}% 0, 100% ${leg}%, 100% 100%, 0 100%)`
      : `polygon(0 ${(peelPosition - 1) * 100}%, ${(2 - peelPosition) * 100}% 100%, 0 100%)`;
    renderPeelFold(progress, adhesion);
    const open = progress >= .98;
    peelArea.classList.toggle('is-peeled', open);
    updateCardLabel();
    document.dispatchEvent(new CustomEvent('tap:peel-change', {
      detail: { position: peelPosition, area, reveal, progress, anchor: { x: 1 - peelPosition * .4, y: peelPosition * .6 } }
    }));
  }
  function stopPeelAnimation() {
    ++peelVersion;
    if (peelFrame !== null) cancelAnimationFrame(peelFrame);
    peelFrame = null;
  }
  function stopPeel() {
    stopPeelAnimation();
    peelTarget = peelPosition;
    setPeel(peelTarget);
    studio.classList.remove('is-peeling');
  }
  function settlePeel(target) {
    stopPeelAnimation();
    resetMovement();
    peelTarget = Math.max(peelClosed, Math.min(peelOpen, target));
    const start = peelPosition;
    const opening = peelTarget > start;
    const run = peelVersion;
    if (motion.matches || Math.abs(peelTarget - start) < .00001) {
      setPeel(peelTarget);
      studio.classList.remove('is-peeling');
      return;
    }
    studio.classList.add('is-peeling');
    let started;
    const step = timestamp => {
      if (run !== peelVersion) return;
      if (started === undefined) started = timestamp;
      const progress = Math.max(0, Math.min(1, (timestamp - started) / (opening ? 960 : 720)));
      // A damped pull slows into tension instead of snapping the paper flat.
      const eased = 1 - (1 + 7 * progress) * Math.exp(-7 * progress);
      const adhesion = Math.pow(Math.max(0, Math.sin(Math.PI * progress)), .7);
      setPeel(progress === 1 ? peelTarget : start + (peelTarget - start) * eased / (1 - 8 * Math.exp(-7)), progress === 1 ? 0 : adhesion);
      if (progress < 1) {
        peelFrame = requestAnimationFrame(step);
      } else {
        peelFrame = null;
        studio.classList.remove('is-peeling');
      }
    };
    peelFrame = requestAnimationFrame(step);
  }
  function togglePeel() {
    const target = peelTarget > peelClosed + .00001 ? peelClosed : peelOpen;
    stopPeel();
    settlePeel(target);
  }
  function isPeelCorner(event) {
    if (event.detail === 0 || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return false;
    const bounds = back.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    const targetSize = Math.min(82, Math.max(48, Math.min(bounds.width, bounds.height) * .22));
    return x >= bounds.width - targetSize && x <= bounds.width && y >= 0 && y <= targetSize;
  }
  function isPeelFlap(event) {
    if (event.detail === 0 || peelPosition <= peelClosed + .00001 ||
      !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return false;
    const bounds = back.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    if (x < 0 || x > bounds.width || y < 0 || y > bounds.height) return false;
    let point = { x: x / bounds.width * 1000, y: y / bounds.height * 1000 };
    // Use the SVG's own coordinates when the card is tilted.
    try {
      const matrix = peelFoldPaper.getScreenCTM?.();
      const cursor = peelFoldPaper.createSVGPoint?.();
      if (matrix && cursor) {
        cursor.x = event.clientX; cursor.y = event.clientY;
        point = cursor.matrixTransform(matrix.inverse());
      }
    } catch (_) { /* The visible card bounds remain a usable fallback. */ }
    const padding = 10 / bounds.width * 1000;
    let inside = false;
    for (let index = 0, previous = peelFlapPolygon.length - 1; index < peelFlapPolygon.length; previous = index++) {
      const a = peelFlapPolygon[previous], b = peelFlapPolygon[index];
      const dx = b.x - a.x, dy = b.y - a.y;
      const lengthSquared = dx * dx + dy * dy;
      const along = lengthSquared ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared)) : 0;
      if (Math.hypot(point.x - a.x - dx * along, point.y - a.y - dy * along) <= padding) return true;
      if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  function finishTurning() {
    clearTimeout(flipTimer);
    flipTimer = null;
    studio.classList.remove('is-turning');
  }
  function setFlipped(next) {
    if (flipped === next) {
      updateCardLabel();
      return;
    }
    stopPeel();
    resetMovement();
    finishTurning();
    flipped = next;
    card.classList.toggle('is-flipped', flipped);
    updateCardLabel();
    if (!motion.matches) {
      studio.classList.add('is-turning');
      flipTimer = setTimeout(finishTurning, 1000);
    }
  }
  function select(index, initial = false) {
    const next = ((index % designs.length) + designs.length) % designs.length;
    if (!initial && next === selected) {
      setFlipped(false);
      return;
    }
    const focusedFinish = finishes.contains(document.activeElement) ? document.activeElement.dataset.design : null;
    selected = next;
    const design = designs[selected];
    rememberedStyles.set(design.platform, selected);
    resetMovement();
    setFlipped(false);
    settlePeel(peelClosed);
    changeCard(selected);
    studio.setAttribute('aria-label', `${design.platformName}, ${design.name}. Interactive 3D card preview`);
    platformButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.platform === design.platform)));
    document.getElementById('product-platform').textContent = design.platformName;
    document.getElementById('product-name').textContent = design.name;
    const pickerPosition = pickerDesigns.indexOf(selected);
    document.getElementById('current-number').textContent = String(pickerPosition === -1 ? selected + 1 : pickerPosition + 1);
    const collectionSize = document.getElementById('collection-size');
    if (collectionSize) collectionSize.textContent = String(pickerPosition === -1 ? designs.length : pickerDesigns.length);
    renderFinishes();
    if (focusedFinish) {
      const target = [...finishes.children].find(button => button.dataset.design === design.id);
      target?.focus({ preventScroll: true });
    }
    try { localStorage.setItem('tap-selected-design-v2', design.id); } catch (_) { /* Optional preference. */ }
    document.dispatchEvent(new CustomEvent('tap:design-change', { detail: { ...design } }));
  }
  card.addEventListener('click', event => {
    if (studio.classList.contains('is-switching')) return;
    if (flipped && isPeelCorner(event)) {
      event.preventDefault();
      togglePeel();
      return;
    }
    if (flipped && isPeelFlap(event)) {
      event.preventDefault();
      if (peelTarget > peelClosed + .00001) settlePeel(peelClosed);
      return;
    }
    setFlipped(!flipped);
  });
  viewToggle?.addEventListener('click', () => {
    if (!studio.classList.contains('is-switching')) setFlipped(!flipped);
  });
  peelToggle?.addEventListener('click', () => {
    if (flipped && !studio.classList.contains('is-switching')) togglePeel();
  });
  flipper.addEventListener('transitionend', event => {
    if (event.target === flipper && event.propertyName === 'transform') finishTurning();
  });
  platformButtons.forEach(button => button.addEventListener('click', () => {
    const platform = button.dataset.platform;
    select(rememberedStyles.get(platform) ?? designs.findIndex(design => design.platform === platform));
  }));
  document.querySelectorAll('[data-explore-platform]').forEach(button => button.addEventListener('click', () => {
    const platform = button.dataset.explorePlatform;
    const index = rememberedStyles.get(platform) ?? designs.findIndex(design => design.platform === platform);
    if (index === -1) return;
    select(index);
    document.getElementById('page-title')?.scrollIntoView({ block: 'start', behavior: motion.matches ? 'auto' : 'smooth' });
  }));
  function cyclePicker(step) {
    const position = pickerDesigns.indexOf(selected);
    const next = ((position + step) % pickerDesigns.length + pickerDesigns.length) % pickerDesigns.length;
    select(pickerDesigns[next]);
  }
  document.getElementById('previous').addEventListener('click', () => cyclePicker(-1));
  document.getElementById('next').addEventListener('click', () => cyclePicker(1));
  document.getElementById('add-card-order')?.addEventListener('click', () => {
    const status = document.getElementById('card-order-status');
    const design = designs[selected];
    try {
      if (!window.NfcOrderCart) throw new Error('Refresh the page and try again.');
      const item = window.NfcOrderCart.addReady(design.id);
      window.NfcOrderFeedback?.added(document.getElementById('add-card-order'));
      status.textContent = design.shortName + ' · ' + design.name + ' added. ' + item.quantity + (item.quantity === 1 ? ' card' : ' cards') + ' in your order.';
    } catch (error) { status.textContent = error.message || 'Your card could not be added. Please try again.'; }
  });
  studio.addEventListener('keydown', event => {
    if (flipped && event.target === card && event.key.toLowerCase() === 'p') {
      event.preventDefault();
      if (!event.repeat) togglePeel();
    }
    if (event.key === 'Escape' && flipped) {
      event.preventDefault();
      setFlipped(false);
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); cyclePicker(event.key === 'ArrowRight' ? 1 : -1); }
    if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); select(event.key === 'Home' ? pickerDesigns[0] : pickerDesigns[pickerDesigns.length - 1]); }
  });
  studio.addEventListener('pointermove', event => {
    if (flipped) {
      resetMovement();
      return;
    }
    if (motion.matches || event.pointerType !== 'mouse') return;
    if (studio.classList.contains('is-peeling') || studio.classList.contains('is-switching') || !card.contains(event.target)) {
      resetMovement();
      return;
    }
    const bounds = card.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
    const y = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
    if (movementFrame !== null) cancelAnimationFrame(movementFrame);
    movementFrame = requestAnimationFrame(() => {
      movementFrame = null;
      studio.classList.add('is-exploring');
      studio.style.setProperty('--card-rotation-x', `${-y * 8}deg`);
      studio.style.setProperty('--card-rotation-y', `${x * 10}deg`);
    });
  });
  studio.addEventListener('pointerleave', resetMovement);
  studio.addEventListener('pointercancel', resetMovement);
  motion.addEventListener('change', () => {
    stopPeel();
    resetMovement();
    if (motion.matches) {
      finishTurning();
      changeCard(selected);
    }
  });
  window.addEventListener('blur', () => {
    stopPeel();
    resetMovement();
  });
  window.addEventListener('resize', () => setPeel(peelPosition));
  setPeel(peelClosed);
  select(selected, true);
  pickerDesigns.forEach(index => preloadImage(designs[index]));
})();
