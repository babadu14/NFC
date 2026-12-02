/* Shared editable-design validation and PNG rendering for the studio and saved library. */
(() => {
  'use strict';
  const fontFamilies = {
    Manrope: '"Manrope", "Segoe UI", Arial, sans-serif',
    Arial: 'Arial, Helvetica, sans-serif',
    'Trebuchet MS': '"Trebuchet MS", Arial, sans-serif',
    Verdana: 'Verdana, Geneva, sans-serif',
    'Arial Black': '"Arial Black", Arial, sans-serif',
    Impact: 'Impact, "Arial Narrow", sans-serif',
    'Comic Sans MS': '"Comic Sans MS", "Comic Sans", cursive',
    Constantia: 'Constantia, Palatino, "Times New Roman", serif',
    'Times New Roman': '"Times New Roman", Times, serif',
    'Courier New': '"Courier New", Courier, monospace'
  };
  const fontFamilyFor = name => fontFamilies[name] || fontFamilies.Manrope;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const geometry = window.NfcDesignGeometry;
  const shapeTypes = geometry.shapes;
  const positions = { title: ['titleX', 'titleY'], subtitle: ['subtitleX', 'subtitleY'], logo: ['logoX', 'logoY'], artwork: ['artworkX', 'artworkY'] };
  const sizeFields = { title: ['titleWidth', 'titleHeight'], subtitle: ['subtitleWidth', 'subtitleHeight'], logo: ['logoSize', 'logoHeight'], artwork: ['artworkWidth', 'artworkHeight'] };
  const blank = () => ({ background: '#ffffff', ink: '#000000', title: '', subtitle: '', font: 'Manrope', weight: '800', align: 'center', titleSize: 36, logo: '', logoSize: 26, artwork: '', artworkFit: 'cover', shapes: [], backing: true, titleX: 50, titleY: 48, subtitleX: 50, subtitleY: 65, logoX: 50, logoY: 27, artworkX: 50, artworkY: 50, titleScale: 100, subtitleScale: 100, logoScale: 100, artworkScale: 100, titleRotation: 0, subtitleRotation: 0, logoRotation: 0, artworkRotation: 0, titleWidth: 84, titleHeight: 0, subtitleWidth: 84, subtitleHeight: 0, logoHeight: 0, artworkWidth: 100, artworkHeight: 100, businessName: '', url: '', notes: '' });
  function clean(input) {
    const safe = blank();
    if (!input || typeof input !== 'object') return safe;
    for (const key of ['background', 'ink']) if (/^#[a-f\d]{6}$/i.test(input[key])) safe[key] = input[key].toLowerCase();
    for (const [key, max] of Object.entries({ title: 70, subtitle: 160, businessName: 80, url: 2048, notes: 400 })) if (typeof input[key] === 'string') safe[key] = input[key].slice(0, max);
    if (Object.hasOwn(fontFamilies, input.font)) safe.font = input.font;
    if (['800', '600', '400'].includes(input.weight)) safe.weight = input.weight;
    if (['left', 'center', 'right'].includes(input.align)) safe.align = input.align;
    if (['cover', 'contain'].includes(input.artworkFit)) safe.artworkFit = input.artworkFit;
    for (const [key, min, max] of [['titleSize', 16, 64], ...Object.values(positions).flat().map(key => [key, 0, 100]), ...Object.keys(positions).map(key => [key + 'Scale', 25, key === 'logo' ? 1600 : 250]), ...Object.values(sizeFields).flat().map(key => [key, key.endsWith('Height') && key !== 'artworkHeight' ? 0 : 5, 200])]) if (typeof input[key] === 'number' && Number.isFinite(input[key])) safe[key] = clamp(input[key], min, max);
    if (typeof input.backing === 'boolean') safe.backing = input.backing;
    for (const layer of Object.keys(positions)) if (Number.isFinite(input[layer + 'Rotation'])) safe[layer + 'Rotation'] = geometry.normalizeAngle(input[layer + 'Rotation']);
    if (Array.isArray(input.shapes)) {
      const used = new Set();
      let sequence = 1;
      for (const item of input.shapes.slice(0, 50)) {
        if (!item || typeof item !== 'object' || typeof item.type !== 'string' || !Object.hasOwn(shapeTypes, item.type)) continue;
        let id = typeof item.id === 'string' && /^shape-\d{1,8}$/.test(item.id) && !used.has(item.id) ? item.id : '';
        if (!id) { while (used.has('shape-' + sequence)) ++sequence; id = 'shape-' + sequence++; }
        used.add(id);
        const numeric = (key, fallback, min, max) => typeof item[key] === 'number' && Number.isFinite(item[key]) ? clamp(item[key], min, max) : fallback;
        const waveNodes = geometry.isWave(item.type) ? geometry.cleanWaveNodes(item.waveNodes) : null;
        const defaults = geometry.vertices(item.type, waveNodes);
        const points = Array.isArray(item.points) && item.points.length === defaults.length ? item.points.map((p, i) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? p.map(n => clamp(n, waveNodes ? -100 : 0, waveNodes ? 200 : 100)) : defaults[i]) : null;
        safe.shapes.push({ id, type: item.type, color: /^#[a-f\d]{6}$/i.test(item.color) ? item.color.toLowerCase() : '#000000', opacity: numeric('opacity', 100, 0, 100), x: numeric('x', 50, 0, 100), y: numeric('y', 50, 0, 100), scale: numeric('scale', 100, 25, 250), rotation: Number.isFinite(item.rotation) ? geometry.normalizeAngle(item.rotation) : 0, width: numeric('width', 30, 5, 200), height: numeric('height', 30, 5, 200), points, waveNodes });
      }
    }
    for (const [key, max] of [['logo', 1500000], ['artwork', 2400000]]) if (typeof input[key] === 'string' && input[key].length <= max && /^data:image\/(png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(input[key])) safe[key] = input[key];
    return safe;
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Image could not be read.'));
      image.src = src;
    });
  }
  function wrapText(context, text, width) {
    const lines = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? line + ' ' + word : word;
        if (context.measureText(candidate).width <= width) { line = candidate; continue; }
        if (line) { lines.push(line); line = ''; }
        for (const letter of word) {
          if (line && context.measureText(line + letter).width > width) { lines.push(line); line = ''; }
          line += letter;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  async function makePng(snapshot) {
    snapshot = clean(snapshot);
    await document.fonts?.ready;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1000;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image export is unavailable.');
    const radius = 72;
    context.beginPath();
    context.moveTo(radius, 0); context.lineTo(1000 - radius, 0); context.quadraticCurveTo(1000, 0, 1000, radius);
    context.lineTo(1000, 1000 - radius); context.quadraticCurveTo(1000, 1000, 1000 - radius, 1000);
    context.lineTo(radius, 1000); context.quadraticCurveTo(0, 1000, 0, 1000 - radius);
    context.lineTo(0, radius); context.quadraticCurveTo(0, 0, radius, 0); context.closePath(); context.clip();
    context.fillStyle = snapshot.background; context.fillRect(0, 0, 1000, 1000);
    if (snapshot.artwork) {
      const image = await loadImage(snapshot.artwork);
      const boxWidth = snapshot.artworkWidth * 10 * snapshot.artworkScale / 100, boxHeight = snapshot.artworkHeight * 10 * snapshot.artworkScale / 100;
      const ratio = (snapshot.artworkFit === 'contain' ? Math.min : Math.max)(boxWidth / image.naturalWidth, boxHeight / image.naturalHeight);
      const width = image.naturalWidth * ratio, height = image.naturalHeight * ratio;
      context.save(); context.translate(snapshot.artworkX * 10, snapshot.artworkY * 10); context.rotate(snapshot.artworkRotation * Math.PI / 180);
      context.beginPath(); context.rect(-boxWidth / 2, -boxHeight / 2, boxWidth, boxHeight); context.clip();
      context.drawImage(image, -width / 2, -height / 2, width, height);
      context.restore();
    }
    for (const shape of snapshot.shapes) {
      const width = shape.width * 10 * shape.scale / 100, height = shape.height * 10 * shape.scale / 100;
      context.save();
      context.globalAlpha = shape.opacity / 100;
      context.fillStyle = shape.color;
      context.translate(shape.x * 10, shape.y * 10);
      context.rotate(shape.rotation * Math.PI / 180);
      context.translate(-width / 2, -height / 2);
      context.scale(width / 100, height / 100);
      context.fill(new Path2D(geometry.pathFor(shape.type, shape.points, shape.waveNodes)), 'evenodd');
      context.restore();
    }
    if (snapshot.logo) {
      const image = await loadImage(snapshot.logo);
      const frameWidth = snapshot.logoSize * 10, frameHeight = snapshot.logoHeight > 0 ? snapshot.logoHeight * 10 : Math.min(800, frameWidth * image.naturalHeight / image.naturalWidth);
      const ratio = Math.min(frameWidth / image.naturalWidth, frameHeight / image.naturalHeight) * snapshot.logoScale / 100;
      const width = image.naturalWidth * ratio, height = image.naturalHeight * ratio;
      context.save(); context.translate(snapshot.logoX * 10, snapshot.logoY * 10); context.rotate(snapshot.logoRotation * Math.PI / 180);
      context.drawImage(image, -width / 2, -height / 2, width, height); context.restore();
    }
    const drawText = (text, x, y, size, weight, leading, tracking, scale, boxWidth, rotation) => {
      if (!text) return;
      size *= scale;
      context.save(); context.translate(x * 10, y * 10); context.rotate(rotation * Math.PI / 180);
      context.font = weight + ' ' + size + 'px ' + fontFamilyFor(snapshot.font);
      context.fillStyle = snapshot.ink;
      context.textAlign = snapshot.align;
      if ('letterSpacing' in context) context.letterSpacing = size * tracking + 'px';
      const width = boxWidth * 10 * scale;
      const lines = wrapText(context, text, width), lineHeight = size * leading;
      const startX = snapshot.align === 'left' ? -width / 2 : snapshot.align === 'right' ? width / 2 : 0;
      const startY = -lines.length * lineHeight / 2 + size * .83;
      lines.forEach((line, index) => context.fillText(line, startX, startY + index * lineHeight));
      context.restore();
    };
    drawText(snapshot.title, snapshot.titleX, snapshot.titleY, snapshot.titleSize * 2.5, snapshot.weight, 1.15, -.035, snapshot.titleScale / 100, snapshot.titleWidth, snapshot.titleRotation);
    drawText(snapshot.subtitle, snapshot.subtitleX, snapshot.subtitleY, Math.max(12, snapshot.titleSize * .45) * 2.5, '500', 1.45, -.015, snapshot.subtitleScale / 100, snapshot.subtitleWidth, snapshot.subtitleRotation);
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image export failed.')), 'image/png'));
  }
  window.NfcDesignExport = Object.freeze({ fontFamilies, fontFamilyFor, clamp, geometry, shapeTypes, positions, sizeFields, blank, clean, loadImage, png: makePng });
})();
