(function (root) {
  'use strict';

  const interval = .16;
  const lifetime = 9;
  const stride = 12;
  const capacity = (Math.ceil(lifetime / interval) + 1) * 3;

  function create() {
    const groups = [];
    let previous = null, next = 0;

    function reset() {
      groups.length = 0;
      previous = null;
    }

    // Fill the same world-space wave-stamp buffer used by the existing WASM wake.
    function write(now, peer, tideX, tideY, data, offset) {
      if (!peer) { reset(); return 0; }
      if (previous && (now < previous.time || now - previous.time > .65 ||
          Math.hypot(peer.x - previous.x, peer.y - previous.y) > 16)) reset();
      if (!previous) {
        previous = { x: peer.x, y: peer.y, time: now };
        next = now;
      }
      while (groups.length && now - groups[0].time > lifetime) groups.shift();
      const vx = peer.vx - tideX, vy = peer.vy - tideY;
      const speed = Math.hypot(vx, vy);
      const power = Math.min(1, Math.max(0, (speed - .24) / 3.4));
      for (; next <= now + 1e-7; next += interval) {
        if (!power) continue;
        const mix = now === previous.time ? 1 : (next - previous.time) / (now - previous.time);
        const x = previous.x + (peer.x - previous.x) * mix;
        const y = previous.y + (peer.y - previous.y) * mix;
        groups.push({ x, y, dx: vx / speed, dy: vy / speed, power, tideX, tideY, time: next, width: peer.width, length: peer.length });
      }
      previous.x = peer.x;
      previous.y = peer.y;
      previous.time = now;

      let written = 0;
      for (const group of groups) {
        const { dx, dy, power: strength, width, length } = group;
        const age = Math.max(0, now - group.time);
        const strengthAtAge = strength * (1 - age / lifetime) ** 1.15;
        const x = group.x + group.tideX * age;
        const y = group.y + group.tideY * age;
        const move = .97 + 1.27 * strength;
        for (const side of [-1, 1]) {
          const nx = -.95 * dy * side + .31225 * dx;
          const ny = .95 * dx * side + .31225 * dy;
          const out = width * .42 + age * move;
          const amplitude = .032 + .18 * strength;
          const phase = Math.sin(group.time * 8.1 + side) * .18;
          const at = (offset + written++) * stride;
          data.set([x + dx * length * .31 + nx * out, y + dy * length * .31 + ny * out, nx, ny,
            amplitude * (1 - age / lifetime) * (.9 + phase * .4), .77 + .36 * strength + .06 * age,
            2.5 + .27 * age, -.18, .24, 0, age, 0], at);
        }
        const at = (offset + written++) * stride, back = length * .42 + move * age * .45;
        data.set([x - dx * back, y - dy * back, -dx, -dy, strengthAtAge * .068,
          1.15 + .08 * age, width * .38 + .31 * age, 0, 0, 1, age, 0], at);
      }
      return written;
    }

    return { write, reset };
  }

  const api = { create, capacity };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CoopPeerWake = api;
})(globalThis);
