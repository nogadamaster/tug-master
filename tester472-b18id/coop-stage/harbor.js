(() => {
  'use strict';

  const asphalt = '#505759';
  const concrete = '#91928a';
  const steel = '#66777b';
  const ink = '#242f33';
  const yellow = '#e4b750';
  const white = '#d9ded9';
  const red = '#ab4839';
  const green = '#447c65';
  const blue = '#36718a';
  const gravel = ['#76766e', '#89877d', '#64665f'];
  const freight = [red, blue, green, '#a48553'];

  function containerYard(use, side) {
    return use === 'containers' ? { x: side * 5, z: 14, rows: 8 } : { x: side * 9, z: 19, rows: 4 };
  }

  function decorate(level, { site, box, cylinder, beam }) {
    level.quayUses.forEach((use, index) => {
      const quay = level.obstacles[index];
      const halfWidth = quay.w / 2;
      const halfLength = quay.l / 2;
      const side = Math.sign(quay.x) || 1;
      site(quay.x, quay.y);

      function lane(x, width, length, z = 0) {
        box(width, .07, length, x, .04, z, asphalt);
        for (const edge of [-1, 1]) box(.18, .025, length - 1, x + edge * (width * .5 - .45), .09, z, yellow);
        for (let offset = -length / 2 + 4; offset < length / 2 - 3; offset += Math.max(8, length / 42)) {
          box(.12, .025, 3, x, .09, z + offset, white);
        }
      }

      function beacon(x, z, color, height) {
        cylinder(1.45, .42, x, .21, z, concrete);
        cylinder(.73, height, x, height / 2, z, white);
        cylinder(.77, 1.15, x, height - 1.2, z, color);
        cylinder(.98, .28, x, height, z, ink);
        cylinder(.45, .52, x, height + .38, z, color);
        cylinder(.71, .18, x, height + .73, z, ink);
      }

      function crane(z, span, height, color) {
        const a = -span / 2;
        const b = span / 2;
        for (const x of [a, b]) {
          box(.17, .09, 26, x, .08, z, steel);
          for (const offset of [-6, 6]) {
            box(2.7, .72, 3, x, .36, z + offset, ink);
            beam([x, .6, z + offset], [x * .73, height, z + offset], .88, color);
          }
          beam([x, 4.8, z - 6], [x * .73, height - 1, z + 6], .33, steel);
        }
        for (const offset of [-6, 6]) box(span + 7, 1.45, .95, 0, height, z + offset, color);
        box(3.1, .8, 12.8, -side * span * .26, height - 1.1, z, ink);
        box(2.5, 2.3, 2.2, side * span * .48, height - 2.2, z + 4, blue);
      }

      if (use === 'breakwater') {
        if (quay.w > quay.l) {
          // Cross-harbor arms with a light at each inner head.
          lane(0, quay.w - 12, 21);
          for (let x = -halfWidth + 5; x < halfWidth - 3; x += Math.max(5.4, quay.w / 48)) {
            const stone = box(5.2, 2.1, 5.1, x, .8, halfLength - 4 + Math.sin(x), gravel[Math.floor(Math.abs(x)) % 3]);
            stone.rotation.y = x;
          }
          beacon(-side * (halfWidth - 7), 0, side < 0 ? green : red, 12);
          return;
        }
        const color = level.stageNo === 7 ? (side < 0 ? green : red) : yellow;
        const ridge = side * (halfWidth - 8);
        for (let z = -halfLength + 5; z < halfLength - 4; z += 5.6) {
          const row = Math.round((z + halfLength) / 5.6);
          const x = ridge + Math.sin(row * 2.4) * 1.8;
          const rock = box(4.3, 2.1, 4.6, x, .78, z, gravel[row % gravel.length]);
          rock.rotation.set(Math.sin(row) * .21, row * .81, Math.cos(row) * .18);
          const lower = box(3.5, 1.55, 3.9, x - side * 4.3, .6, z + .7, gravel[(row + 1) % gravel.length]);
          lower.rotation.y = row * -.69;
        }
        lane(-side * (halfWidth - 7), 5, quay.l - 18);
        beacon(0, halfLength - 7, color, 8.8);
        if (level.stageNo === 7) beacon(0, -halfLength + 7, color, 6.4);
        return;
      }

      if (use === 'dock-mouth' || use === 'dock-head' || use === 'service-pier') {
        lane(0, quay.w - 14, quay.l - 6);
        if (use === 'dock-mouth') {
          const x = -side * (halfWidth - 5);
          box(7.5, 1.05, 13, x + side * 3.5, .53, 0, concrete);
          box(4.2, 2.9, 6.5, x + side * 4, 2.5, 0, steel);
          beacon(x, halfLength - 4, yellow, 4.8);
        } else {
          for (const x of [-quay.w * .31, 0, quay.w * .31]) {
            box(5.2, 2.9, 4.2, x, 1.51, 0, blue);
            box(5.3, .55, 4.3, x, 2.96, 0, white);
          }
        }
        return;
      }

      // Keep the service lane between the waterfront edge and the work area.
      lane(-side * (halfWidth - 7.5), 5.4, quay.l - 14);
      beacon(-side * (halfWidth - 7.5), halfLength - 5, yellow, 5.6);
      if (quay.w >= 230) {
        // Freight roads separate the warehouse rows from the yard cranes.
        for (const bank of [-1, 1]) lane(bank * 27, 8, quay.l - 8);
        for (const bank of [-1, 1]) {
          const x = bank * 33;
          for (const z of [-halfLength + 18, halfLength - 18]) {
            cylinder(.44, 24, x, 12, z, steel);
            box(5.8, .8, 1.5, x, 24, z, ink);
            for (const dx of [-2, 0, 2]) box(1.6, .8, 1.8, x + dx, 23.6, z, white);
          }
        }
        if (use === 'bulk' || use === 'oil') {
          for (const z of [-12, 0, 12]) {
            const x = side * (halfWidth - 58);
            cylinder(4.2, 22, x, 11, z, concrete);
            cylinder(4.5, 1, x, 22, z, steel);
            cylinder(2.1, 31, x, 37, z, white);
            for (const y of [39, 46, 52]) cylinder(2.14, 3, x, y, z, red);
          }
        }
      }
      switch (use) {
        case 'containers':
        case 'terminal': {
          const { x, z: yardZ, rows } = containerYard(use, side);
          box(19, .09, rows * 14 + 6, x, .065, yardZ, asphalt);
          for (let row = 0; row < rows; row++) {
            const z = yardZ + (row - (rows - 1) / 2) * 14;
            for (const column of [-1, 0, 1]) {
              const columnX = x + column * 4.6;
              const layers = 1 + (row + column + 1) % 3;
              for (let layer = 0; layer < layers; layer++) {
                const y = 1.42 + layer * 2.59;
                box(2.44, 2.59, 12.19, columnX, y, z, freight[(row + column + layer + 1) % freight.length]);
                box(2.2, 2.37, .07, columnX, y, z + 6.1, steel);
                box(.08, 2.24, .1, columnX, y, z + 6.15, ink);
              }
            }
          }
          if (quay.w >= 230 && (use === 'terminal' || quay.l >= 400)) {
            for (const z of [-quay.l * .27, -26, quay.l * .26]) crane(z, 22, 28, blue);
          }
          break;
        }
        case 'bulk':
          box(23, .14, 48, side * 5, .09, 19, asphalt);
          for (const z of [6, 31]) {
            cylinder(7.4, 9.5, side * 5, 4.8, z, concrete);
            cylinder(7.65, .58, side * 5, 9.7, z, steel);
            box(3.2, .67, 3.2, side * 5, 10.32, z, ink);
          }
          beam([side * 5, 10.66, 6], [side * 5, 10.66, 31], 1, steel);
          break;
        case 'oil': {
          const x = side * (halfWidth - 5);
          box(.54, .58, 155, x, 1.24, -22, steel);
          box(.28, .3, 155, x - side * 1.1, 1.23, -22, red);
          for (let z = -95; z < 54; z += 9) box(2, 1.42, .32, x - side * .57, .71, z, steel);
          break;
        }
        case 'rescue':
        case 'general':
          box(14, .09, 34, 0, .066, 4, asphalt);
          for (const z of [-8, 3, 14]) {
            box(10, .025, .16, 0, .13, z + 3.5, yellow);
            box(7, 1.86, 2.45, 0, 1.1, z, use === 'rescue' ? red : blue);
            box(2.2, 2.75, 2.43, side * 4.52, 1.5, z, white);
            box(1.85, .81, 2.46, side * 4.64, 2.53, z, blue);
          }
          break;
        case 'repair':
          crane(-29, 24, 23, yellow);
          crane(21, 24, 23, yellow);
          for (const z of [-48, -21, 7, 36]) box(13, .105, .22, -side * (halfWidth - 19), .085, z, yellow);
          break;
      }
    });
  }

  function drawChart(g, level, X, Y, scale) {
    if (!level.quayUses) return;
    function fill(x, y, w, l, color) {
      g.fillStyle = color;
      g.fillRect(X(x - w / 2), Y(y - l / 2), w * scale, l * scale);
    }
    function dot(x, y, radius, color) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(X(x), Y(y), Math.max(.9, radius * scale), 0, 2 * Math.PI);
      g.fill();
    }
    const basin = level.turningBasin;
    if (basin) {
      g.save();
      g.beginPath();
      g.strokeStyle = 'rgba(155,220,222,.65)';
      g.setLineDash([5, 5]);
      g.arc(X(basin.x), Y(basin.y), basin.radius * scale, 0, 2 * Math.PI);
      g.stroke();
      g.restore();
    }
    for (const f of level.facilities) {
      if (f.type === 'tanks') {
        for (const side of [-1, 1]) dot(f.x + side * f.w * .23, f.y, f.w * .18, '#91a29f');
      }
    }
    for (const b of level.portBuildings) fill(b.x, b.y, b.w, b.d, '#869a9c');
    level.quayUses.forEach((use, index) => {
      const { x, y, w, l } = level.obstacles[index];
      const side = Math.sign(x) || 1;
      const edge = x - side * (w / 2 - 7.5);
      if (use === 'breakwater' && w > l) {
        fill(x, y, w - 10, l - 12, '#647579');
        for (let u = -w / 2 + 5; u < w / 2; u += 6) dot(x + u, y + l / 2 - 4, 2.5, gravel[0]);
        dot(edge, y, 4, side < 0 ? '#79cfad' : '#ed846f');
        return;
      }
      if (use === 'dock-head' || use === 'dock-mouth' || use === 'service-pier') {
        fill(x, y, w - 14, l - 6, '#52696b');
        if (use === 'dock-mouth') dot(edge, y + l / 2 - 4, 2.1, yellow);
        return;
      }
      fill(edge, y, 5.4, l - 14, '#677c79');
      if (use === 'breakwater') {
        const ridge = x + side * (w / 2 - 8);
        for (let offset = -l / 2 + 6; offset < l / 2 - 4; offset += 8) {
          dot(ridge + Math.sin(offset) * 1.2, y + offset, 2.5, gravel[0]);
        }
        const color = level.stageNo === 7 ? (side < 0 ? '#79cfad' : '#ed846f') : yellow;
        dot(x, y + l / 2 - 7, 2.2, color);
        if (level.stageNo === 7) dot(x, y - l / 2 + 7, 2.2, color);
      } else if (use === 'containers' || use === 'terminal') {
        const yard = containerYard(use, side);
        fill(x + yard.x, y + yard.z, 19, yard.rows * 14 + 6, '#334b56');
        for (let row = 0; row < yard.rows; row++) {
          for (const column of [-1, 0, 1]) {
            fill(x + yard.x + column * 4.6, y + yard.z + (row - (yard.rows - 1) / 2) * 14,
              2.44, 12.19, freight[(row + column + 1) % freight.length]);
          }
        }
        if (use === 'terminal') fill(x, y - 26, 21, 2, '#79a5b0');
      } else if (use === 'bulk') {
        for (const z of [6, 31]) dot(x + side * 5, y + z, 7.4, '#91a29f');
      } else if (use === 'repair') {
        for (const z of [-29, 21]) fill(x, y + z, 27, 2.1, '#c6aa66');
      }
    });
  }

  // Render only. Keep the selected campaign level, its spawn and saves intact.
  let previewLevel;
  function preview() {
    return previewLevel ||= { ...Stages.levels.find(level => (level.originalStageNo ?? level.stageNo) === 10),
      spawn: { x: -300, y: 175, h: 0 }, traffic: [] };
  }

  window.CoopHarbor = { decorate, drawChart, preview };
})();
