(() => {
  'use strict';
  const point = (x, y, incoming, outgoing) => ({ x, y, incoming, outgoing });
  const polygon = coordinates => coordinates.map(([x, y]) => point(x, y));
  function circle(radius) {
    const k = radius * .5522847498;
    return [point(50, 50 - radius, [-k, 0], [k, 0]), point(50 + radius, 50, [0, -k], [0, k]), point(50, 50 + radius, [k, 0], [-k, 0]), point(50 - radius, 50, [0, k], [0, -k])];
  }
  const k = 40 * .5522847498;
  const shapes = {
    square: { name: 'Square', contours: [polygon([[8, 8], [92, 8], [92, 92], [8, 92]])] },
    circle: { name: 'Circle', contours: [circle(42)] },
    triangle: { name: 'Triangle', contours: [polygon([[50, 6], [96, 90], [4, 90]])] },
    diamond: { name: 'Diamond', contours: [polygon([[50, 4], [96, 50], [50, 96], [4, 50]])] },
    hexagon: { name: 'Hexagon', contours: [polygon([[27, 8], [73, 8], [97, 50], [73, 92], [27, 92], [3, 50]])] },
    star: { name: 'Star', contours: [polygon([[50, 3], [61, 35], [96, 35], [68, 56], [79, 92], [50, 70], [21, 92], [32, 56], [4, 35], [39, 35]])] },
    heart: { name: 'Heart', contours: [[point(50, 88, [38, -24], [-38, -24]), point(9, 23, [-8, 21], [7, -19]), point(50, 23, [-11, -17], [11, -17]), point(91, 23, [-7, -19], [8, 21])]] },
    arch: { name: 'Arch', contours: [[point(10, 92), point(10, 46, null, [0, -k]), point(50, 6, [-k, 0], [k, 0]), point(90, 46, [0, -k]), point(90, 92)]] },
    wave: { name: 'Wave', contours: [[point(2, 32, null, [18, -23]), point(50, 32, [-20, -23], [20, 23]), point(98, 32, [-18, 23]), point(98, 65, null, [-18, 23]), point(50, 65, [20, 23], [-20, -23]), point(2, 65, [18, -23])]] },
    ring: { name: 'Ring', contours: [circle(44), circle(25)] }
  };
  const regular = (sides, radius = 44) => polygon(Array.from({ length: sides }, (_, i) => {
    const angle = -Math.PI / 2 + i * Math.PI * 2 / sides;
    return [50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius];
  }));
  const radial = (tips, outer = 46, inner = 22) => polygon(Array.from({ length: tips * 2 }, (_, i) => {
    const angle = -Math.PI / 2 + i * Math.PI / tips, radius = i % 2 ? inner : outer;
    return [50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius];
  }));
  function ellipse(rx, ry, cx = 50, cy = 50) {
    const kx = rx * .5522847498, ky = ry * .5522847498;
    return [point(cx, cy - ry, [-kx, 0], [kx, 0]), point(cx + rx, cy, [0, -ky], [0, ky]), point(cx, cy + ry, [kx, 0], [-kx, 0]), point(cx - rx, cy, [0, ky], [0, -ky])];
  }
  function roundedBox(x, y, width, height, radius) {
    const r = radius, c = r * .5522847498;
    return [point(x + r, y, [-c, 0]), point(x + width - r, y, null, [c, 0]), point(x + width, y + r, [0, -c]), point(x + width, y + height - r, null, [0, c]), point(x + width - r, y + height, [c, 0]), point(x + r, y + height, null, [-c, 0]), point(x, y + height - r, [0, c]), point(x, y + r, null, [0, -c])];
  }
  function smoothLoop(coordinates) {
    return coordinates.map(([x, y], i) => {
      const before = coordinates[(i + coordinates.length - 1) % coordinates.length], after = coordinates[(i + 1) % coordinates.length];
      const tangent = [(after[0] - before[0]) / 6, (after[1] - before[1]) / 6];
      return point(x, y, tangent.map(n => -n), tangent);
    });
  }
  function flower(petals, inner) {
    return smoothLoop(radial(petals, 44, inner).map(p => [p.x, p.y]));
  }
  function ribbon(cycles, amplitude, thickness, slope = 0) {
    const steps = cycles * 4, dx = 96 / steps;
    const edge = offset => Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, angle = Math.PI * 2 * cycles * t;
      const y = 50 + slope * (.5 - t) + Math.sin(angle) * amplitude + offset;
      const dy = (-slope + Math.cos(angle) * amplitude * Math.PI * 2 * cycles) / steps;
      return point(2 + 96 * t, y, [-dx / 3, -dy / 3], [dx / 3, dy / 3]);
    });
    const top = edge(-thickness / 2), bottom = edge(thickness / 2).reverse().map(p => point(p.x, p.y, p.outgoing, p.incoming));
    top[0].incoming = top.at(-1).outgoing = bottom[0].incoming = bottom.at(-1).outgoing = null;
    return [...top, ...bottom];
  }
  const entry = (name, category, contours, tags = '', size) => ({ name, category, contours, tags, size });
  Object.assign(shapes, {
    rectangle: entry('Rectangle', 'Basics', [polygon([[5, 22], [95, 22], [95, 78], [5, 78]])], 'box wide'),
    'rounded-square': entry('Rounded square', 'Basics', [roundedBox(7, 7, 86, 86, 20)], 'soft box'),
    'rounded-rectangle': entry('Rounded rectangle', 'Basics', [roundedBox(4, 20, 92, 60, 14)], 'soft box wide'),
    oval: entry('Oval', 'Basics', [ellipse(46, 30)], 'ellipse'),
    pill: entry('Pill', 'Basics', [roundedBox(3, 27, 94, 46, 23)], 'capsule stadium'),
    semicircle: entry('Semicircle', 'Basics', [[point(6, 72, null, [0, -24.3]), point(50, 28, [-24.3, 0], [24.3, 0]), point(94, 72, [0, -24.3])]], 'half circle dome'),
    'quarter-circle': entry('Quarter circle', 'Basics', [[point(8, 8), point(92, 8, null, [0, 46.4]), point(8, 92, [46.4, 0])]], 'corner sector'),
    pentagon: entry('Pentagon', 'Polygons', [regular(5)], 'five sides'),
    heptagon: entry('Heptagon', 'Polygons', [regular(7)], 'seven sides'),
    octagon: entry('Octagon', 'Polygons', [regular(8)], 'eight sides stop'),
    nonagon: entry('Nonagon', 'Polygons', [regular(9)], 'nine sides'),
    decagon: entry('Decagon', 'Polygons', [regular(10)], 'ten sides'),
    trapezoid: entry('Trapezoid', 'Polygons', [polygon([[27, 12], [73, 12], [96, 88], [4, 88]])], 'trapezium'),
    parallelogram: entry('Parallelogram', 'Polygons', [polygon([[26, 14], [96, 14], [74, 86], [4, 86]])], 'slanted box'),
    'right-triangle': entry('Right triangle', 'Polygons', [polygon([[10, 8], [92, 90], [10, 90]])], 'corner wedge'),
    chevron: entry('Chevron', 'Symbols', [polygon([[8, 8], [48, 8], [92, 50], [48, 92], [8, 92], [52, 50]])], 'arrow angle right'),
    arrow: entry('Arrow', 'Symbols', [polygon([[5, 35], [58, 35], [58, 8], [96, 50], [58, 92], [58, 65], [5, 65]])], 'right direction'),
    'double-arrow': entry('Double arrow', 'Symbols', [polygon([[3, 50], [30, 15], [30, 36], [70, 36], [70, 15], [97, 50], [70, 85], [70, 64], [30, 64], [30, 85]])], 'left right direction'),
    'bent-arrow': entry('Bent arrow', 'Symbols', [polygon([[9, 90], [9, 35], [59, 35], [59, 8], [96, 48], [59, 86], [59, 61], [34, 61], [34, 90]])], 'turn corner direction'),
    cross: entry('Cross', 'Symbols', [polygon([[35, 5], [65, 5], [65, 35], [95, 35], [95, 65], [65, 65], [65, 95], [35, 95], [35, 65], [5, 65], [5, 35], [35, 35]])], 'plus add'),
    'diagonal-cross': entry('Diagonal cross', 'Symbols', [polygon([[20, 4], [50, 34], [80, 4], [96, 20], [66, 50], [96, 80], [80, 96], [50, 66], [20, 96], [4, 80], [34, 50], [4, 20]])], 'x multiply close'),
    lightning: entry('Lightning', 'Symbols', [polygon([[54, 3], [15, 56], [43, 56], [35, 97], [87, 36], [57, 36], [68, 3]])], 'bolt flash electric'),
    shield: entry('Shield', 'Symbols', [[point(50, 4), point(91, 20), point(88, 58, null, [-6, 21]), point(50, 96, [24, -12], [-24, -12]), point(12, 58, [6, 21]), point(9, 20)]], 'crest protection'),
    badge: entry('Badge', 'Symbols', [radial(12, 46, 39)], 'seal stamp award burst'),
    tag: entry('Tag', 'Symbols', [polygon([[5, 28], [65, 28], [95, 50], [65, 72], [5, 72]]), ellipse(5, 5, 76, 50)], 'label price'),
    ticket: entry('Ticket', 'Symbols', [[point(5, 18), point(95, 18), point(95, 36, null, [-22, 0]), point(95, 64, [-22, 0]), point(95, 82), point(5, 82), point(5, 64, null, [22, 0]), point(5, 36, [22, 0])]], 'coupon admission'),
    'speech-bubble': entry('Speech bubble', 'Symbols', [[point(20, 10, [-9, 0]), point(80, 10, null, [9, 0]), point(94, 24, [0, -9]), point(94, 61, null, [0, 9]), point(80, 75, [9, 0]), point(42, 75), point(18, 94), point(23, 75), point(20, 75, null, [-9, 0]), point(6, 61, [0, 9]), point(6, 24, null, [0, -9])]], 'chat message comment'),
    cloud: entry('Cloud', 'Organic', [[point(23, 78, [-24, 0]), point(77, 78, null, [27, 0]), point(82, 36, [23, 0], [-2, -28]), point(35, 30, [7, -28], [-19, -16]), point(16, 48, [-14, -8], [-23, 1])]], 'sky weather'),
    teardrop: entry('Teardrop', 'Organic', [[point(50, 3), point(90, 62, [0, -20], [0, 46]), point(10, 62, [0, 46], [0, -20])]], 'drop water rain'),
    leaf: entry('Leaf', 'Organic', [[point(8, 92, [0, -65], [65, 0]), point(92, 8, [0, 65], [-65, 0])]], 'plant nature botanical'),
    petal: entry('Petal', 'Organic', [[point(50, 4, [-48, 30], [48, 30]), point(50, 96, [48, -30], [-48, -30])]], 'flower botanical'),
    crescent: entry('Crescent', 'Organic', [[point(69, 8, [-64, 0], [-36, 18]), point(69, 92, [-36, -18], [-64, 0])]], 'moon night'),
    eye: entry('Eye', 'Organic', [[point(4, 50, [25, 50], [25, -50]), point(96, 50, [-25, -50], [-25, 50])], circle(17)], 'vision look'),
    lens: entry('Lens', 'Organic', [[point(4, 50, [28, 43], [28, -43]), point(96, 50, [-28, -43], [-28, 43])]], 'almond pointed oval'),
    'diamond-frame': entry('Diamond frame', 'Frames', [polygon([[50, 3], [97, 50], [50, 97], [3, 50]]), polygon([[50, 22], [78, 50], [50, 78], [22, 50]])], 'outline border hollow'),
    'square-frame': entry('Square frame', 'Frames', [polygon([[5, 5], [95, 5], [95, 95], [5, 95]]), polygon([[22, 22], [78, 22], [78, 78], [22, 78]])], 'outline border hollow'),
    'triangle-frame': entry('Triangle frame', 'Frames', [polygon([[50, 3], [98, 92], [2, 92]]), polygon([[50, 32], [74, 77], [26, 77]])], 'outline border hollow'),
    'star-four': entry('Four-point star', 'Stars', [radial(4, 47, 18)], '4 compass'),
    'star-six': entry('Six-point star', 'Stars', [radial(6, 46, 25)], '6'),
    'star-eight': entry('Eight-point star', 'Stars', [radial(8, 46, 25)], '8 burst'),
    sparkle: entry('Sparkle', 'Stars', [[point(50, 2, [-8, 39], [8, 39]), point(98, 50, [-39, -8], [-39, 8]), point(50, 98, [8, -39], [-8, -39]), point(2, 50, [39, 8], [39, -8])]], 'shine twinkle glint'),
    sun: entry('Sun', 'Stars', [radial(16, 47, 35)], 'sunburst rays'),
    flower: entry('Flower', 'Organic', [flower(6, 27)], 'blossom six petals floral'),
    clover: entry('Clover', 'Organic', [flower(4, 23)], 'four leaf lucky floral'),
    blob: entry('Blob', 'Organic', [smoothLoop([[50, 7], [80, 14], [94, 43], [78, 64], [62, 92], [27, 85], [7, 55], [20, 25]])], 'abstract pebble organic'),
    bookmark: entry('Bookmark', 'Symbols', [polygon([[20, 5], [80, 5], [80, 95], [50, 73], [20, 95]])], 'ribbon save flag'),
    'wave-soft': entry('Soft wave', 'Waves', [ribbon(1, 8, 20)], 'gentle curve flowing', [46, 28]),
    'wave-double': entry('Double wave', 'Waves', [ribbon(2, 12, 18)], 'two rolling curve flowing', [46, 28]),
    'wave-rise': entry('Rising wave', 'Waves', [ribbon(1, 13, 19, 38)], 'swoosh diagonal flowing', [46, 30]),
    'wave-ripple': entry('Ripple wave', 'Waves', [ribbon(3, 8, 15)], 'three ripple flowing', [46, 24])
  });
  const initialCategories = { square: 'Basics', circle: 'Basics', triangle: 'Polygons', diamond: 'Polygons', hexagon: 'Polygons', star: 'Stars', heart: 'Organic', arch: 'Basics', wave: 'Waves', ring: 'Frames' };
  for (const [type, category] of Object.entries(initialCategories)) shapes[type].category = category;
  const isWave = type => shapes[type]?.category === 'Waves';
  const contoursFor = (type, waveNodes) => isWave(type) && waveNodes?.length ? [waveNodes] : shapes[type].contours;
  const vertices = (type, waveNodes) => contoursFor(type, waveNodes).flat().map(p => [p.x, p.y]);
  function pathFor(type, custom, waveNodes) {
    let offset = 0;
    const number = n => String(Math.round(n * 10000) / 10000);
    const xy = p => number(p[0]) + ' ' + number(p[1]);
    return contoursFor(type, waveNodes).map(contour => {
      const points = contour.map((p, index) => custom?.[offset + index] || [p.x, p.y]);
      offset += contour.length;
      let path = 'M' + xy(points[0]);
      contour.forEach((a, index) => {
        const next = (index + 1) % contour.length, b = contour[next];
        const start = points[index], end = points[next];
        if (a.outgoing || b.incoming) {
          const out = a.outgoing || [0, 0], incoming = b.incoming || [0, 0];
          path += 'C' + xy([start[0] + out[0], start[1] + out[1]]) + ' ' + xy([end[0] + incoming[0], end[1] + incoming[1]]) + ' ' + xy(end);
        } else path += 'L' + xy(end);
      });
      return path + 'Z';
    }).join('');
  }
  for (const type of Object.keys(shapes)) shapes[type].path = pathFor(type);
  function cleanWaveNodes(input) {
    if (!Array.isArray(input) || input.length < 6 || input.length > 64) return null;
    const bounded = (n, min, max) => Math.max(min, Math.min(max, n));
    const vector = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) ? value.map(n => bounded(n, -300, 300)) : null;
    if (input.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
    return input.map(p => point(bounded(p.x, -100, 200), bounded(p.y, -100, 200), vector(p.incoming), vector(p.outgoing)));
  }
  // Split existing Bezier segments exactly, so adding handles never changes the curve.
  function refineWave(custom, previous, target, type = 'wave') {
    const nodes = (previous || shapes[type].contours[0]).map((p, i) => point(custom?.[i]?.[0] ?? p.x, custom?.[i]?.[1] ?? p.y, p.incoming ? [...p.incoming] : null, p.outgoing ? [...p.outgoing] : null));
    const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
    while (nodes.length < Math.min(38, target)) {
      let index = -1, longest = -1;
      nodes.forEach((a, i) => {
        const b = nodes[(i + 1) % nodes.length];
        if (!a.outgoing && !b.incoming) return;
        const out = a.outgoing || [0, 0], incoming = b.incoming || [0, 0];
        const length = Math.hypot(...out) + Math.hypot(b.x + incoming[0] - a.x - out[0], b.y + incoming[1] - a.y - out[1]) + Math.hypot(...incoming);
        if (length > longest) { longest = length; index = i; }
      });
      if (index < 0) break;
      const a = nodes[index], b = nodes[(index + 1) % nodes.length];
      const p0 = [a.x, a.y], p3 = [b.x, b.y], out = a.outgoing || [0, 0], incoming = b.incoming || [0, 0];
      const p1 = [a.x + out[0], a.y + out[1]], p2 = [b.x + incoming[0], b.y + incoming[1]];
      const q0 = midpoint(p0, p1), q1 = midpoint(p1, p2), q2 = midpoint(p2, p3);
      const r0 = midpoint(q0, q1), r1 = midpoint(q1, q2), center = midpoint(r0, r1);
      a.outgoing = subtract(q0, p0); b.incoming = subtract(q2, p3);
      nodes.splice(index + 1, 0, point(center[0], center[1], subtract(r0, center), subtract(r1, center)));
    }
    return { nodes, points: nodes.map(p => [p.x, p.y]) };
  }
  const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const normalizeAngle = angle => ((angle + 180) % 360 + 360) % 360 - 180;
  function rotatePoint(p, center, degrees) {
    const angle = degrees * Math.PI / 180, cosine = Math.cos(angle), sine = Math.sin(angle);
    const x = p.x - center.x, y = p.y - center.y;
    return { x: center.x + x * cosine - y * sine, y: center.y + x * sine + y * cosine };
  }
  function nearestOnSegment(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
    return { x: a.x + dx * t, y: a.y + dy * t };
  }
  const boundsOf = points => ({ left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)), top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) });
  const boundsNear = (a, b, margin) => a.left <= b.right + margin && a.right >= b.left - margin && a.top <= b.bottom + margin && a.bottom >= b.top - margin;
  const segmentsFor = contours => contours.flatMap(contour => contour.slice(1).map((p, i) => ({ a: contour[i], b: p, bounds: boundsOf([contour[i], p]) })));
  // Trace the actual edited outlines in card coordinates, including curves and holes.
  function outlineFor(shape) {
    const sx = shape.width * shape.scale / 10000, sy = shape.height * shape.scale / 10000;
    const world = (x, y) => rotatePoint({ x: shape.x + (x - 50) * sx, y: shape.y + (y - 50) * sy }, shape, shape.rotation || 0);
    const vector = p => rotatePoint({ x: p[0] * sx, y: p[1] * sy }, { x: 0, y: 0 }, shape.rotation || 0);
    const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    function trace(a, b, c, d, output, depth = 0) {
      if (depth >= 10 || Math.max(distanceSquared(b, nearestOnSegment(b, a, d)), distanceSquared(c, nearestOnSegment(c, a, d))) <= .0001) { output.push(d); return; }
      const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d), abc = midpoint(ab, bc), bcd = midpoint(bc, cd), center = midpoint(abc, bcd);
      trace(a, ab, abc, center, output, depth + 1);
      trace(center, bcd, cd, d, output, depth + 1);
    }
    let offset = 0;
    const anchors = [], contours = contoursFor(shape.type, shape.waveNodes).map(contour => {
      const points = contour.map((p, i) => {
        const custom = shape.points?.[offset + i];
        return world(custom?.[0] ?? p.x, custom?.[1] ?? p.y);
      });
      anchors.push(...points); offset += contour.length;
      const output = [points[0]];
      contour.forEach((a, i) => {
        const next = (i + 1) % contour.length, b = contour[next], start = points[i], end = points[next];
        if (a.outgoing || b.incoming) {
          const out = vector(a.outgoing || [0, 0]), incoming = vector(b.incoming || [0, 0]);
          trace(start, { x: start.x + out.x, y: start.y + out.y }, { x: end.x + incoming.x, y: end.y + incoming.y }, end, output);
        } else output.push(end);
      });
      return output;
    });
    return { anchors, contours, bounds: boundsOf(contours.flat()), segments: segmentsFor(contours) };
  }
  function intersection(a, b, c, d) {
    const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
    const cross = rx * sy - ry * sx;
    if (Math.abs(cross) < 1e-10) return null;
    const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / cross, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / cross;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * rx, y: a.y + t * ry } : null;
  }
  function snapContact(source, targets, tolerance, previousId = null) {
    let best = null;
    const movingSegments = source.segments || segmentsFor(source.contours);
    const nearby = targets.map(target => ({ target, limit: tolerance * (target.id === previousId ? 1.45 : 1) }))
      .filter(({ target, limit }) => boundsNear(source.bounds, target.bounds, limit))
      .sort((a, b) => Number(b.target.id === previousId) - Number(a.target.id === previousId));
    const edgeMinimum = nearby.some(({ target }) => target.id === previousId) ? -tolerance * .05 : 0;
    const considerFor = (target, limit) => (from, to, vertex = false) => {
        const distance = Math.sqrt(distanceSquared(from, to));
        if (distance > limit) return;
        const score = distance - (vertex ? tolerance * .5 : 0) - (target.id === previousId ? tolerance * .05 : 0);
        if (!best || score < best.score) best = { id: target.id, from, to, distance, score, vertex };
    };
    // Check all corners first; a close vertex can beat every possible edge match.
    for (const { target, limit } of nearby) {
      const consider = considerFor(target, limit);
      for (const from of source.anchors) for (const to of target.anchors) {
        if (Math.abs(from.x - to.x) <= limit && Math.abs(from.y - to.y) <= limit) consider(from, to, true);
      }
    }
    if (best && best.score <= edgeMinimum) return best;
    for (const { target, limit } of nearby) {
      const consider = considerFor(target, limit);
      const fixedSegments = target.segments || segmentsFor(target.contours);
      for (const from of source.anchors) for (const segment of fixedSegments) {
        if (from.x >= segment.bounds.left - limit && from.x <= segment.bounds.right + limit && from.y >= segment.bounds.top - limit && from.y <= segment.bounds.bottom + limit) consider(from, nearestOnSegment(from, segment.a, segment.b));
      }
      for (const moving of movingSegments) for (const fixed of fixedSegments) {
        if (!boundsNear(moving.bounds, fixed.bounds, limit)) continue;
        const contact = intersection(moving.a, moving.b, fixed.a, fixed.b);
        if (contact) { consider(contact, contact); if (best.score <= edgeMinimum) return best; continue; }
        consider(moving.a, nearestOnSegment(moving.a, fixed.a, fixed.b));
        consider(moving.b, nearestOnSegment(moving.b, fixed.a, fixed.b));
        consider(nearestOnSegment(fixed.a, moving.a, moving.b), fixed.a);
        consider(nearestOnSegment(fixed.b, moving.a, moving.b), fixed.b);
      }
      if (best && best.score <= edgeMinimum) return best;
    }
    return best;
  }
  function containsPoint(outline, p) {
    let inside = false;
    for (const contour of outline.contours) for (let i = 1; i < contour.length; i++) {
      const a = contour[i - 1], b = contour[i];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  function closeContact(hit, target, overlap) {
    // A fraction of a pixel of shared fill prevents an anti-aliasing seam.
    let inset = null, clearance = -1;
    const directions = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
    const rays = [];
    for (const segment of target.segments) if (distanceSquared(hit.to, nearestOnSegment(hit.to, segment.a, segment.b)) < .0004) {
      for (const endpoint of [segment.a, segment.b]) {
        const dx = endpoint.x - hit.to.x, dy = endpoint.y - hit.to.y, length = Math.hypot(dx, dy);
        if (length > .001) rays.push([dx / length, dy / length]);
      }
    }
    // Follow the interior bisector at sharp tips as well as smooth edges.
    for (let i = 0; i < rays.length; i++) for (let j = i + 1; j < rays.length; j++) {
      const x = rays[i][0] + rays[j][0], y = rays[i][1] + rays[j][1], length = Math.hypot(x, y);
      if (length > .001) directions.push([x / length, y / length]);
    }
    for (const [x, y] of directions) {
      const p = { x: hit.to.x + x * overlap, y: hit.to.y + y * overlap };
      if (!containsPoint(target, p)) continue;
      let nearest = Infinity;
      for (const segment of target.segments) nearest = Math.min(nearest, distanceSquared(p, nearestOnSegment(p, segment.a, segment.b)));
      if (nearest > clearance) { clearance = nearest; inset = p; }
    }
    return inset ? { ...hit, surface: hit.to, to: inset } : hit;
  }
  // Invert the card's projected corner quadrilateral, including its perspective.
  function pointInQuad(quad, x, y) {
    const [p0, p1, p2, p3] = quad;
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
    const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
    const determinant = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(determinant) < 1e-8) return null;
    const g = (dx3 * dy2 - dx2 * dy3) / determinant, h = (dx1 * dy3 - dx3 * dy1) / determinant;
    const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x;
    const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y;
    const aa = a - x * g, bb = b - x * h, dd = d - y * g, ee = e - y * h;
    const det = aa * ee - bb * dd;
    if (Math.abs(det) < 1e-8) return null;
    return { x: ((x - p0.x) * ee - bb * (y - p0.y)) / det * 100, y: (aa * (y - p0.y) - (x - p0.x) * dd) / det * 100 };
  }
  function resizeBox(box, direction, dx, dy, proportional = false, minFactor = .1, maxFactor = 10) {
    const sx = direction.includes('e') ? 1 : direction.includes('w') ? -1 : 0;
    const sy = direction.includes('s') ? 1 : direction.includes('n') ? -1 : 0;
    let width = sx ? Math.max(2, Math.min(400, box.width + sx * dx)) : box.width;
    let height = sy ? Math.max(2, Math.min(400, box.height + sy * dy)) : box.height;
    if (proportional && sx && sy) {
      const desired = ((box.width + sx * dx) * box.width + (box.height + sy * dy) * box.height) / (box.width ** 2 + box.height ** 2);
      const factor = Math.max(minFactor, Math.min(maxFactor, desired));
      width = box.width * factor; height = box.height * factor;
    }
    return { x: box.x + sx * (width - box.width) / 2, y: box.y + sy * (height - box.height) / 2, width, height };
  }
  window.NfcDesignGeometry = { shapes, isWave, vertices, pathFor, cleanWaveNodes, refineWave, outlineFor, snapContact, closeContact, containsPoint, rotatePoint, normalizeAngle, pointInQuad, resizeBox };
})();
