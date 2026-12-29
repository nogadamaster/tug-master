(function (root) {
  'use strict';

  const wasm = typeof module === 'undefined' ? root.CoopScenarioData.physics : require('../scenarios/shared.cjs');
  const reach = 14, minLength = 3, maxLength = 32;
  const shape = tug => ({ ...tug, width: 10.5, length: 26 });
  const zero = () => ({ x: 0, y: 0, moment: 0 });

  function load(ship, point, x, y) {
    return { x, y, moment: (point.x - ship.x) * y - (point.y - ship.y) * x };
  }

  function findTow(host, guest, hostEnds = wasm.ends, guestEnds = wasm.ends) {
    if (!wasm.touching(wasm.alongside(host), wasm.alongside(guest))) return null;
    let best = null, span = reach;
    for (const a of hostEnds) {
      for (const b of guestEnds) {
        const first = wasm.point(host, 0, a), second = wasm.point(guest, 0, b);
        const d = Math.hypot(second.x - first.x, second.y - first.y);
        if (d < span) {
          span = d;
          best = { a, b, length: Math.max(minLength, Math.round((d + .9) * 1000) / 1000), tension: 0, overload: 0 };
        }
      }
    }
    return best;
  }

  function endpoints(host, guest, rig) {
    return [wasm.point(host, 0, rig.a), wasm.point(guest, 0, rig.b)];
  }

  function tow(host, guest, rig, advance = false) {
    const [a, b] = endpoints(host, guest, rig);
    const distance = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (b.x - a.x) / distance, ny = (b.y - a.y) / distance;
    const opening = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    const pull = wasm.linePull(rig, distance - rig.length, opening, advance ? wasm.stepSeconds : 0);
    if (pull === null) return null;
    return [load(host, a, nx * pull, ny * pull), load(guest, b, -nx * pull, -ny * pull)];
  }

  function push(host, guest, touching = false) {
    const hit = wasm.contact(shape(host), shape(guest), .35);
    const reactions = [zero(), zero()];
    if (!hit) return { reactions, touching: false, damage: 0 };
    if (hit.depth <= -.1) return { reactions, touching, damage: 0 };
    const { x: nx, y: ny, depth, point } = hit;
    const vx = guest.vx - guest.w * (point.y - guest.y);
    const vy = guest.vy + guest.w * (point.x - guest.x);
    const closing = (vx - point.vx) * nx + (vy - point.vy) * ny;
    const pressure = Math.max(0, Math.min(520, 430 * (depth + .1) + 155 * closing));
    const speed = closing * 1.943844;
    const damage = !touching && pressure > 5 ? Math.max(0, Math.min(45, (speed - 5.000001) * 9)) : 0;
    reactions[0] = load(host, point, nx * pressure, ny * pressure);
    reactions[1] = load(guest, point, -nx * pressure, -ny * pressure);
    return { reactions, touching: touching || pressure > 5, damage };
  }

  const api = { findTow, endpoints, tow, push, minLength, maxLength };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CoopPlayerPhysics = api;
})(globalThis);
