(function (root) {
  'use strict';

  const halfWidth = 5.5, halfLength = 14;

  function rectangle(x, y, h, width, length) {
    const c = Math.cos(h), s = Math.sin(h);
    return [[-width, -length], [width, -length], [width, length], [-width, length]].map(([u, v]) =>
      [x + c * u - s * v, y + s * u + c * v]);
  }

  // The release uses oriented boxes and triangulated terrain as collision shapes.
  function overlaps(a, b) {
    for (const polygon of [a, b]) {
      for (let i = 0; i < polygon.length; i++) {
        const [x, y] = polygon[i], [nx, ny] = polygon[(i + 1) % polygon.length];
        const axisX = ny - y, axisY = x - nx;
        const pa = a.map(p => p[0] * axisX + p[1] * axisY);
        const pb = b.map(p => p[0] * axisX + p[1] * axisY);
        if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
      }
    }
    return true;
  }

  function findPeerSpawn(level, host, fleet) {
    const obstacles = level.obstacles.map(o => o.polygon || rectangle(o.x, o.y, o.h || 0, o.w / 2, o.l / 2));
    for (const o of fleet) obstacles.push(rectangle(o.x, o.y, o.h, o.w / 2, o.l / 2));
    if (level.barge) {
      const b = host.barge || level.barge;
      obstacles.push(rectangle(b.x, b.y, b.h, b.width / 2, b.length / 2));
    }
    obstacles.push(rectangle(host.x, host.y, host.h, halfWidth, halfLength));
    if (level.legacyQuay !== false) obstacles.push(rectangle(214, 0, 0, 150, 300));
    const { x, y, h } = host;
    const c = Math.cos(h), s = Math.sin(h), bounds = level.bounds;
    const offsets = [[0, 36], [0, -36], [18, 0], [-18, 0]];
    for (const r of [36, 48, 64, 84, 110, 145, 185]) {
      for (let i = 0; i < 24; i++) {
        const angle = i * Math.PI / 12;
        offsets.push([Math.sin(angle) * r, Math.cos(angle) * r]);
      }
    }
    for (const [side, astern] of offsets) {
      const point = { x: x + c * side - s * astern, y: y + s * side + c * astern, h };
      const hull = rectangle(point.x, point.y, h, halfWidth + 1.4, halfLength + 1.4);
      if (bounds && hull.some(([px, py]) => px < bounds.minX || px > bounds.maxX || py < bounds.minY || py > bounds.maxY)) continue;
      if (!obstacles.some(v => overlaps(hull, v))) return point;
    }
    return null;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { findPeerSpawn };
  else root.findPeerSpawn471 = findPeerSpawn;
})(globalThis);
