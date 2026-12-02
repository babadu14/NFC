(() => {
  'use strict';
  const assetBase = new URL('.', document.currentScript.src);
  window.createNfcBacking = function (peelArea, options = {}) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let peelPosition = .12;
    let peelFlapPolygon = [];
    let amount = 0;
    let target = 0;
    let frame = null;
    let version = 0;
    let pending = null;
    let paintedAmount = null, paintedAdhesion = null;
    const peelLiner = document.createElement('span');
    peelLiner.className = 'peel-liner';
    const image = document.createElement('img');
    image.src = new URL('assets/adhesive-back.png', assetBase).href;
    image.width = image.height = 1024;
    image.alt = '';
    image.draggable = false;
    peelLiner.append(image);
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

    peelArea.append(peelLiner, peelFold);
    function paint(next, adhesion = 0) {
      amount = Math.max(0, Math.min(1, next));
      if (amount === paintedAmount && adhesion === paintedAdhesion) return;
      paintedAmount = amount; paintedAdhesion = adhesion;
      peelPosition = .12 + 1.88 * amount;
      const leg = peelPosition * 100;
      peelArea.style.setProperty('--peel-leg', leg + '%');
      peelLiner.style.clipPath = peelPosition <= 1
        ? 'polygon(0 0, ' + (100 - leg) + '% 0, 100% ' + leg + '%, 100% 100%, 0 100%)'
        : 'polygon(0 ' + ((peelPosition - 1) * 100) + '%, ' + ((2 - peelPosition) * 100) + '% 100%, 0 100%)';
      renderPeelFold(amount, adhesion);
      peelFold.style.opacity = String(Math.max(0, Math.min(1, (1 - amount) / .1)));
      peelArea.hidden = amount >= 1;
    }
    function cancel() {
      ++version;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      options.onBusy?.(false);
      if (pending) { pending(false); pending = null; }
    }
    function setPresent(present, animate = true) {
      cancel();
      target = present ? 0 : 1;
      const start = amount;
      if (!animate || motion.matches || Math.abs(target - start) < .00001) {
        paint(target);
        return Promise.resolve(true);
      }
      const run = version;
      const duration = target > start ? 1100 : 850;
      options.onBusy?.(true);
      peelArea.hidden = false;
      return new Promise(resolve => {
        pending = resolve;
        let started;
        const tick = timestamp => {
          if (run !== version) return;
          if (started === undefined) started = timestamp;
          const time = Math.max(0, Math.min(1, (timestamp - started) / duration));
          const eased = (1 - (1 + 6 * time) * Math.exp(-6 * time)) / (1 - 7 * Math.exp(-6));
          paint(time === 1 ? target : start + (target - start) * eased,
            time === 1 ? 0 : Math.pow(Math.max(0, Math.sin(Math.PI * time)), .7));
          if (time < 1) frame = requestAnimationFrame(tick);
          else {
            frame = null;
            pending = null;
            options.onBusy?.(false);
            resolve(true);
          }
        };
        frame = requestAnimationFrame(tick);
      });
    }
    const finish = () => { cancel(); paint(target); };
    motion.addEventListener('change', finish);
    paint(0);
    return { setPresent, finish, destroy() { cancel(); motion.removeEventListener('change', finish); } };
  };
})();
