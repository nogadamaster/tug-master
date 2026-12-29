(() => {
  'use strict';
  const { towLimit } = CoopScenarioData.physics;
  // Same fractions of the line's working range as the single-stage HUD.
  const cautionLoad = towLimit * 130 / 275, dangerLoad = towLimit * 190 / 275;
  const segments = 28, sides = 6, radius = .065;
  const section = Array.from({ length: sides }, (_, i) => {
    const angle = i * 2 * Math.PI / sides;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const bargeRopes = [];
  const heights = new WeakMap();
  const ray = new THREE.Raycaster();

  function anchor(model, x, z, fallback = 2.2, ceiling = 7) {
    let points = heights.get(model);
    if (!points) { points = new Map(); heights.set(model, points); }
    const key = x + '/' + z;
    if (!points.has(key) && model.children.length) {
      model.updateWorldMatrix(true, true);
      ray.set(model.localToWorld(new THREE.Vector3(x, ceiling, z)),
        new THREE.Vector3(0, -1, 0).transformDirection(model.matrixWorld));
      const hit = ray.intersectObjects(model.children, true)[0];
      points.set(key, hit ? model.worldToLocal(hit.point).y : fallback);
    }
    return new THREE.Vector3(x, (points.get(key) ?? fallback) + .10, z)
      .multiply(model.scale).applyQuaternion(model.quaternion).add(model.position);
  }

  function create(name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((segments + 1) * sides * 3), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((segments + 1) * sides * 3), 3));
    const indices = [];
    for (let i = 0; i < segments; i++) for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
    geometry.setIndex(indices);
    const rope = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: 0xe8c482, roughness: .93
    }));
    rope.name = name;
    rope.frustumCulled = false;
    rope.visible = false;
    scene.add(rope);
    return rope;
  }

  // Invert sinh(q) / q for the hanging curve. The line solver measures
  // length on the water plane, so keep height difference in the render alone.
  function catenary(span, extra) {
    if (extra <= .0001) return 0;
    let low = 0, high = 20;
    const ratio = 1 + extra / span;
    for (let i = 0; i < 16; i++) {
      const mid = (low + high) / 2;
      if (Math.sinh(mid) / mid > ratio) high = mid;
      else low = mid;
    }
    return (low + high) / 2;
  }

  function draw(rope, a, b, line) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const span = Math.hypot(dx, dz), run = Math.max(.001, span);
    const fx = span ? dx / span : 1, fz = span ? dz / span : 0;
    const rest = Math.max(0, line.length - span);
    const extra = (rest + Math.min(.25, span * .025)) * Math.exp(-Math.max(0, line.tension || 0) / 32);
    const q = catenary(run, extra);
    const shift = Math.asinh(dy / (run + extra));
    const points = rope.geometry.getAttribute('position');
    const normals = rope.geometry.getAttribute('normal');
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = a.x + dx * t, z = a.z + dz * t;
      const y = i === segments ? b.y : !q ? a.y + dy * t :
        a.y + run / q * Math.sinh(q * t) * Math.sinh(shift + q * (t - 1));
      const slope = q ? Math.sinh(shift + q * (2 * t - 1)) : dy / run;
      const up = 1 / Math.hypot(1, slope);
      for (let j = 0; j < sides; j++) {
        const [side, vertical] = section[j];
        const nx = -fz * side - fx * slope * up * vertical;
        const ny = up * vertical;
        const nz = fx * side - fz * slope * up * vertical;
        points.setXYZ(i * sides + j, x + radius * nx, y + radius * ny, z + radius * nz);
        normals.setXYZ(i * sides + j, nx, ny, nz);
      }
    }
    points.needsUpdate = normals.needsUpdate = true;
    rope.material.color.setHex(color(line));
    rope.visible = true;
  }

  function drawBarge(tug, model, barge) {
    if (!barge?.connected || !tug?.children.length || !model?.children.length) {
      for (const rope of bargeRopes) rope.visible = false;
      return;
    }
    while (bargeRopes.length < 3) bargeRopes.push(create('Barge towline ' + bargeRopes.length));
    if (barge.mode === 'side') {
      [-9, 0, 9].forEach((aft, i) => {
        const a = anchor(tug, barge.side * 4.5, aft, 1.4, 3);
        const b = anchor(model, -barge.side * 6.2, aft + 3, 1.4, 2.8);
        const span = Math.hypot(a.x - b.x, a.z - b.z);
        draw(bargeRopes[i], a, b, { length: span + .45, tension: 0 });
      });
    } else {
      const a = anchor(tug, 0, 11.8);
      const left = anchor(model, -4.8, -16, 1.4, 2.8);
      const right = anchor(model, 4.8, -16, 1.4, 2.8);
      const join = left.clone().lerp(right, .5);
      const span = Math.hypot(a.x - join.x, a.z - join.z);
      const fraction = Math.min(.5, 5 / Math.max(.1, span));
      join.lerp(a, fraction);
      const tension = barge.tension || 0;
      draw(bargeRopes[0], a, join, { length: Math.max(0, barge.rope - span * fraction), tension });
      [left, right].forEach((end, i) => {
        const length = Math.hypot(end.x - join.x, end.z - join.z) + .35;
        draw(bargeRopes[i + 1], join, end, { length, tension: tension * .5 });
      });
    }
  }

  function color(line) {
    return line.tension >= dangerLoad ? 0xff5147 : line.tension >= cautionLoad ? 0xffb84d : 0xe8c482;
  }

  window.CoopTowView = { anchor, create, draw, drawBarge, color, cautionLoad, dangerLoad };
})();
