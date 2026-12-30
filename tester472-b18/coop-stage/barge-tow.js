(() => {
  'use strict';

  const physics = CoopScenarioData.physics;
  const min = 5, max = 65, hookupReach = 10, freeRope = 100000;
  const hullMass = 650, inertia = hullMass * (14 ** 2 + 36 ** 2) / 12;
  const strands = [];
  let bollards;
  const index = role => role === 'guest' ? 1 : 0;
  const lines = barge => barge.coopRig ??= [null, null, null, null];
  const slot = (role, end) => physics.lineSlot(index(role), end);
  const lineFor = (barge, role, end) => barge ? lines(barge)[slot(role, end)] : null;
  const fittings = barge => barge.coopFittings ??= physics.fittings(barge);
  const target = barge => ({ ...barge, lines: lines(barge), fittings: fittings(barge) });
  const findLine = (barge, ship, ends) => physics.findLine(target(barge), ship, ends, hookupReach);

  function control(barge, role, ship, end, pending) {
    const line = lineFor(barge, role, end);
    if (line?.attached) return { key: 'release', line, min, max, disabled: pending };
    return { key: 'barge', load: line, disabled: pending || !findLine(barge, ship, [end]) };
  }

  function refresh(barge) {
    const rig = lines(barge);
    barge.connected = rig.some(line => line?.attached);
    barge.tension = Math.max(0, ...rig.map(line => line?.tension || 0));
    return rig.some(line => line?.broken);
  }

  function command(barge, action, role, ship, end) {
    const i = slot(role, end), rig = lines(barge), line = rig[i];
    if (action === 'connect' && !line?.attached) {
      const next = findLine(barge, ship, [end]);
      if (!next) return false;
      rig[i] = next;
      barge.coopFree = true;
    } else if (!line?.attached) {
      return false;
    } else if (action === 'release') {
      rig[i] = null;
    } else {
      line.length = physics.winch(action, line.length, min, max);
    }
    refresh(barge);
    return true;
  }

  function tick(barge, ship, peer, role, advancePilot) {
    const guest = role === 'guest';
    const rig = lines(barge);
    const boats = guest ? [null, ship] : [ship, peer];
    const reactions = boats.map((boat, i) => {
      if (!boat) return null;
      const { load, reaction } = physics.towForces(barge, boat, [rig[i], rig[i + 2]], guest ? 0 : physics.stepSeconds);
      if (!guest) {
        barge.vx += load.x / hullMass * physics.stepSeconds;
        barge.vy += load.y / hullMass * physics.stepSeconds;
        barge.w += load.moment / inertia * physics.stepSeconds;
      }
      return reaction;
    });
    const { x, y, h, vx, vy, w, integrity, lastHit, contact, angular, reportedHit, rope } = barge;

    // Keep the stock Wasm hydrodynamics and obstacle/traffic collision for
    // the moving barge. The shared solver above supplies all winch forces.
    barge.connected = !guest && !!barge.coopFree;
    if (barge.connected) barge.rope = freeRope;
    advancePilot();
    if (guest) Object.assign(barge, { x, y, h, vx, vy, w, integrity, lastHit, contact, angular, reportedHit });
    barge.rope = rope;
    const reaction = reactions[index(role)];
    if (reaction) physics.applyReaction(ship, reaction);
    return refresh(barge);
  }

  function draw(barge, boats, model) {
    for (const strand of strands) if (strand) strand.visible = false;
    if (bollards) bollards.visible = false;
    if (!barge || !model?.children.length) return;
    const rig = lines(barge);
    const anchor = point => CoopTowView.anchor(model, point.side, point.aft, model.userData.fairlead422 ?? 1.4, 2.8);
    bollards ||= CoopTowView.createFittings('Campaign deck fittings', fittings(barge).length);
    CoopTowView.drawFittings(bollards, target(barge), anchor);
    for (let i = 0; i < rig.length; i++) {
      const line = rig[i], tug = boats[i % 2];
      if (!line?.attached || !tug?.children.length) continue;
      strands[i] ||= CoopTowView.create('Campaign towline ' + i);
      const b = CoopTowView.anchor(tug, 0, line.tugEnd);
      CoopTowView.draw(strands[i], anchor(line), b, line);
    }
  }

  function drawChart(barge, boats, ctx, X, Y, line, circle) {
    const hull = target(barge);
    hull.lines.forEach((rig, i) => {
      const tug = boats[i % 2];
      if (!rig?.attached || !tug) return;
      const [a, b] = physics.endPoints(hull, tug, rig);
      line(ctx, X(a.x), Y(a.y), X(b.x), Y(b.y), '#dfc28a', 1.4);
    });
    for (const fitting of hull.fittings) {
      const at = physics.point(hull, fitting.side, fitting.aft);
      circle(ctx, X(at.x), Y(at.y), 2, '#33281b', physics.occupied(hull, fitting) ? '#65ffba' : '#ff6860', .8);
    }
  }

  function checkpoint(barge) {
    return barge?.coopRig?.map((line, i) => i % 2 === 0 && line?.attached ?
      { ...line, tension: 0, overload: 0, taut: false } : null);
  }

  window.CoopBargeTow = { lines, findLine, lineFor, control, command, tick, resolve: refresh, draw, drawChart, checkpoint };
})();
