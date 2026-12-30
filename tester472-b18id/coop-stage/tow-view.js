(() => {
  'use strict';
  const { towLimit, occupied } = CoopScenarioData.physics;
  // Same fractions of the line's working range as the single-stage HUD.
  const cautionLoad = towLimit * 130 / 275, dangerLoad = towLimit * 190 / 275;
  const segments = 28, sides = 6, radius = .065;
  const section = Array.from({ length: sides }, (_, i) => {
    const angle = i * 2 * Math.PI / sides;
    return [Math.cos(angle), Math.sin(angle)];
  });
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

  function createFittings(name, count) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.arc(16, 16, 13, 0, 2 * Math.PI);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.strokeStyle = '#301e19'; ctx.lineWidth = 3; ctx.stroke();
    const geometry = new THREE.BufferGeometry();
    for (const key of ['position', 'color']) geometry.setAttribute(key,
      new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const marks = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(canvas), size: 9, sizeAttenuation: false, vertexColors: true,
      alphaTest: .4, toneMapped: false, fog: false
    }));
    marks.name = name;
    marks.frustumCulled = false;
    scene.add(marks);
    return marks;
  }

  function drawFittings(marks, hull, fairlead) {
    const { position, color } = marks.geometry.attributes;
    hull.fittings.forEach((point, i) => {
      const a = fairlead(point);
      position.setXYZ(i, a.x, a.y + .45, a.z);
      if (occupied(hull, point)) color.setXYZ(i, .12, 1, .68);
      else color.setXYZ(i, 1, .035, .015);
    });
    position.needsUpdate = color.needsUpdate = true;
    marks.visible = true;
  }

  function color(line) {
    return line.tension >= dangerLoad ? 0xff5147 : line.tension >= cautionLoad ? 0xffb84d : 0xe8c482;
  }

  window.CoopTowView = { anchor, create, draw, createFittings, drawFittings, color, cautionLoad, dangerLoad };
})();
