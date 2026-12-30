(() => { 'use strict';
const scenes=(()=>{const module={exports:{}};
'use strict';

const languages = ['ko', 'en', 'ja', 'zh', 'id'];
const vessels = ['asd', 'singleAsd', 'single', 'twin'];
const localize = (...values) => Object.fromEntries(languages.map((language, i) => [language, values[i]]));
const radians = degrees => degrees * Math.PI / 180;
const pose = (x, y, heading = 0) => ({ x, y, h: radians(heading) });
const goal = (x, y, width, length, heading, headingToleranceDeg, speedKn, holdSeconds) =>
  ({ x, y, width, length, angle: radians(heading), headingToleranceDeg, speedKn, holdSeconds });
const quay = (id, x, y, w, l) => ({ id, x, y, w, l, type: 'quay', terrain: true, h: 0 });
const gate = (y, width) => ({ x: 0, y, width });
const bounds = (minX, maxX, minY, maxY) => ({ minX, maxX, minY, maxY });
const weather = (windKn = 3, windFrom = 0) => ({ windKn, windFrom, tide: 'none', currentKn: 0 });
const rocks = (left, right, y, w, l) => [quay('west-breakwater', left, y, w, l), quay('east-breakwater', right, y, w, l)];
const barge = (start, model = 'barge_flat_deck') => ({ kind: 'barge', model, width: 14, length: 36, start });
const ship = (start, width, length, model = 'general_cargo_ship') =>
  ({ kind: 'ship', model, width, length, start, propulsion: false });
const roles = {
  tow: [
    localize('전방에서 예인하고 진로를 잡으세요.', 'Tow ahead and guide the course.', '前方で曳航し、針路を取ります。', '从前方拖带并引导航向。', 'Tarik dari depan dan pandu haluan.'),
    localize('후방에서 방향을 잡고 제동을 보조하세요.', 'Steer and check the tow from astern.', '後方から方向を保ち、制動を補助します。', '从后方稳住航向并协助制动。', 'Jaga haluan dan bantu pengereman dari buritan.')
  ],
  push: [
    localize('바지선 선수 쪽을 밀어 주세요.', 'Push near the barge’s bow.', '台船の船首側を押してください。', '在驳船艏侧推顶。', 'Dorong di dekat haluan tongkang.'),
    localize('바지선 선미 쪽을 밀어 주세요.', 'Push near the barge’s stern.', '台船の船尾側を押してください。', '在驳船艉侧推顶。', 'Dorong di dekat buritan tongkang.')
  ],
  turn: [
    localize('대형선 선수의 회전량을 조절하세요.', 'Control the swing of the ship’s bow.', '大型船の船首の振れを調整します。', '控制大船艏部的摆动。', 'Kendalikan ayunan haluan kapal.'),
    localize('선미에 힘을 가하고 목표 방위에서 회전을 멈추세요.', 'Work the stern and arrest the turn on the target heading.', '船尾に力をかけ、目標方位で回頭を止めます。', '控制船艉，在目标航向停止转动。', 'Kendalikan buritan dan hentikan putaran pada haluan sasaran.')
  ],
  berth: [
    localize('선수 쪽 간격과 접근 속력을 조절하세요.', 'Control bow clearance and approach speed.', '船首側の間隔と接近速力を調整します。', '控制艏部间距与接近速度。', 'Atur jarak haluan dan kecepatan saat merapat.'),
    localize('선미 쪽 간격과 접근 속력을 조절하세요.', 'Control stern clearance and approach speed.', '船尾側の間隔と接近速力を調整します。', '控制艉部间距与接近速度。', 'Atur jarak buritan dan kecepatan saat merapat.')
  ],
  unberth: [
    localize('선수를 부두에서 떼어 내세요.', 'Draw the bow clear of the quay.', '船首を岸壁から離します。', '将船艏拉离码头。', 'Tarik haluan menjauhi dermaga.'),
    localize('선미를 부두에서 떼어 내세요.', 'Draw the stern clear of the quay.', '船尾を岸壁から離します。', '将船艉拉离码头。', 'Tarik buritan menjauhi dermaga.')
  ]
};

// Work areas follow each maneuver's local quays, in the same order.
const quayUses = [
  ['general', 'breakwater'],
  ['containers', 'general'],
  ['containers', 'terminal'],
  ['bulk', 'general'],
  ['terminal', 'containers', 'breakwater', 'breakwater'],
  ['bulk', 'general', 'breakwater', 'breakwater'],
  ['breakwater', 'breakwater'],
  ['oil', 'service-pier', 'breakwater', 'breakwater'],
  ['rescue', 'bulk', 'breakwater', 'breakwater'],
  ['dock-mouth', 'dock-mouth', 'repair', 'repair', 'dock-head']
];

const harborLimits = bounds(-1160, 1160, -1620, 1050);
const harborEntrance = 240;
const deepWaterQuays = [
  { ...quay('cargo-terminal', -480, -1120, 300, 460), use: 'terminal' },
  { ...quay('bulk-terminal', 560, -565, 360, 440), use: 'bulk' },
  { ...quay('oil-terminal', -550, -465, 300, 425), use: 'oil' },
  { ...quay('rescue-terminal', 480, -1160, 280, 400), use: 'rescue' },
  ...rocks(-512, 512, 0, 784, 44).map(q => ({ ...q, use: 'breakwater' })),
  { ...quay('north-shore', 0, -1510, 1660, 220), use: 'containers' },
  { ...quay('west-yard', -894, -1010, 390, 524), use: 'containers' },
  { ...quay('east-yard', 916, -908, 354, 580), use: 'general' },
  { ...quay('pilot-pier', 761, -179, 42, 166), use: 'service-pier' },
  { ...quay('repair-wharf', -898, -232, 410, 380), use: 'repair' },
  { ...quay('west-roadstead', -698, 433, 324, 670), use: 'containers' },
  { ...quay('east-roadstead', 745, 552, 390, 562), use: 'bulk' }
];

const deepWaterBasin = { x: 0, y: -900, radius: 270 };

function localHarbor(limits, quays, id) {
  const north = limits.minY - 255;
  const west = limits.minX - 364, east = limits.maxX + 365;
  const extra = [
    { ...quay('west-outer-quay', west, north + 290, 264, 595), use: 'containers' },
    { ...quay('east-outer-quay', east, north + 130, 300, 610), use: 'bulk' },
    { ...quay('inner-harbor', id % 2 ? -125 : 125, north - 160, 440, 215), use: 'terminal' },
    { ...quay('pilot-station', east - 60, limits.maxY + 92, 180, 94), use: 'service-pier' },
    { ...quay('south-wharf', west + 116, limits.maxY + 170, 288, 230), use: 'general' }
  ];
  return {
    limits: bounds(west - 200, east + 200, north - 340, limits.maxY + 335),
    quays: [...quays.map((q, i) => ({ ...q, use: quayUses[id - 1][i] })), ...extra]
  };
}

// The first obstacles are always the fixed quays. Ships share the same berth
// coordinates with the collision model, chart and the three quality tiers.
function portDistrict(quays, stage) {
  const facilities = [], ships = [], buildings = [];
  const paint = [0x234960, 0x914132, 0x19615e, 0x283e50, 0x763731];
  const uses = {
    terminal: ['containers', 'warehouse', 'warehouse'],
    containers: ['warehouse', 'containers', 'containers'],
    bulk: ['factory', 'warehouse', 'tanks'],
    oil: ['tanks', 'tanks', 'factory'],
    rescue: ['warehouse', 'warehouse', 'factory'],
    general: ['warehouse', 'factory', 'warehouse'],
    repair: ['factory', 'warehouse', 'warehouse']
  };
  for (const [i, q] of quays.entries()) {
    const side = Math.sign(q.x) || 1;
    const face = q.x - side * q.w / 2;
    const seed = stage + i * 3;
    function moor(offset, w, l, kind, bank = side) {
      const n = ships.length;
      ships.push({ type: 'ship', moored: true, id: 'moored-' + n, berth: q.id,
        x: q.x - bank * (q.w / 2 + w / 2 + 1.8), y: q.y + offset, w, l, h: 0,
        side: bank, kind, color: paint[(n + stage) % paint.length] });
    }
    function gantry(offset) {
      facilities.push({type: 'crane', x: face + side * 15, y: q.y + offset,
        w: 23, d: 28, h: side > 0 ? 0 : Math.PI, variant: 0});
    }
    // Keep both sides of the entrance, turning circles and the working
    // berth clear. Small service boats stay alongside the outer dock walls.
    if (q.id === 'pilot-station' || q.id === 'pilot-pier') moor(0, 8, 27, 'fish');
    if (q.id === 'dock-west' || q.id === 'dock-east') moor(32, 16, 91, 'repair', -side);
    if (stage === 7 && q.use === 'breakwater') moor(42 * side, 14, 74, 'bulk', -side);
    if (q.w < 230 && uses[q.use]) {
      if (stage <= 4) {
        moor(-q.l * .29, 12, 64, 'cargo');
        if (side > 0 || stage !== 2) gantry(-q.l * .29);
      }
      continue;
    }
    if (!uses[q.use]) continue;
    const long = q.l >= 360;
    const rows = long ? 4 : 2;
    const cargo = q.use === 'bulk' ? 'bulk' : q.use === 'oil' ? 'oil' : 'cargo';
    if (q.id !== 'north-shore') {
      const working = q.id.endsWith('-terminal');
      if (!working) {
        if (q.use !== 'repair') moor(-q.l * .21, long ? 23 : 15, long ? 144 : 80, cargo);
        if (long && q.id !== 'east-yard') moor(q.l * .23, 17, 95, 'bulk');
      }
      if (q.use !== 'oil' && q.use !== 'rescue') {
        gantry(-q.l * .21);
        if (long) gantry(q.l * .23);
      }
    }
    // Keep a central aisle for the small yard gantries and cargo equipment.
    const types = uses[q.use];
    for (let row = 0; row < rows; row++) {
      const y = q.y + q.l * ((row + .5) / rows - .5);
      for (const bank of [-1, 1]) {
        const type = types[(seed + row + (bank > 0 ? 1 : 0)) % types.length];
        const w = type === 'containers' || type === 'tanks' ? 40 : Math.min(58, q.w - 220);
        const x = q.x + bank * Math.min(82, q.w * .225);
        facilities.push({type, x, y, w, d: w === 40 ? 42 : 70, h: 0, variant: 2 * ((row + seed) % 3)});
      }
    }
    // A skyline set back from the cranes, visible from deck height as
    // well as the free camera. One continuous row backs the north basin.
    const north = q.id === 'north-shore';
    const count = north ? 23 : long ? 7 : 3;
    for (let j = 0; j < count; j++) {
      const n = (j + .5) / count - .5;
      if (north && Math.abs(n) < .09) continue;
      const k = (seed * 13 + j * 17 + j * j) % 31;
      const x = north ? q.x + n * q.w : q.x + side * (q.w / 2 - 23 - k % 8);
      const y = north ? q.y - 62 + k : q.y + n * q.l;
      buildings.push({x, y, w: 18 + k % 10, d: 23 + k % 9, height: 19 + k * 2 + (north ? 18 : 0)});
    }
  }
  return { facilities, ships, buildings };
}

function buildMap(limits, quays, guidance, turningBasin, stage) {
  const landShapes = quays.map(({ x, y, w, l }) => ({
    outer: [[x - w / 2, y - l / 2], [x + w / 2, y - l / 2], [x + w / 2, y + l / 2], [x - w / 2, y + l / 2]],
    holes: []
  }));
  const shorelines = landShapes.flatMap(({ outer }) => outer.map((point, i) => [...point, ...outer[(i + 1) % outer.length]]));
  const uses = quays.map(q => q.use);
  const facilities = quays.flatMap((q, i) => {
    const use = uses[i];
    const lot = (type, offset, w, d) => ({ type, x: q.x, y: q.y + offset, h: 0, w, d, variant: 0 });
    const width = Math.min(q.w - 16, 28);
    if (stage <= 4 && q.w < 100 && use !== 'breakwater') {
      return [lot(use === 'bulk' ? 'factory' : 'warehouse', q.l * .33, width, 36)];
    }
    if (q.w >= 230 && (use === 'containers' || use === 'terminal')) return [];
    switch (use) {
      case 'general': return [lot('warehouse', -q.l * .24, width, 34), lot('warehouse', q.l * .24, width, 42)];
      case 'terminal': return [lot('warehouse', -q.l * .29, width, 34), lot('warehouse', q.l * .29, width, 40)];
      case 'containers': return [lot('warehouse', -q.l * .30, width, 42), lot('warehouse', q.l * .30, width, 36)];
      case 'bulk': return [lot('factory', -q.l * .27, width, 38)];
      case 'oil': return [lot('tanks', -q.l * .27, 38, 42), lot('tanks', 0, 38, 42), lot('warehouse', q.l * .29, 26, 34)];
      case 'rescue': return [lot('warehouse', -q.l * .24, width, 30), lot('warehouse', q.l * .26, width, 40)];
      case 'repair': return [lot('factory', q.l * .30, width, 34)];
      default: return [];
    }
  });
  const district = portDistrict(quays, stage);
  return {
    harbor: true, legacyQuay: false, bounds: limits, landShapes, shorelines,
    obstacles: [...quays, ...district.ships], facilities: [...facilities, ...district.facilities],
    portBuildings: district.buildings,
    traffic: [], course: [], route: guidance, guidance, quayUses: uses, turningBasin
  };
}

function scenario(definition) {
  const { limits, quays, route, role, turningBasin, ...data } = definition;
  const harbor = data.rules.passage ? { limits, quays } : localHarbor(limits, quays, data.id);
  return {
    ...data, role, players: 2, vessels, briefingRoles: roles[role],
    map: { ...buildMap(harbor.limits, harbor.quays, route, turningBasin, data.id), spawn: data.spawns[0], goal: data.goal },
    rules: { maxYawDegPerSecond: 1.2, failOnBrokenLine: true, ...data.rules }
  };
}

// The fairway runs north into port. Leave enough straight water between
// the full-length ship clearing the heads and the lateral move to the quay.
function passage(id, title, { model, length, width, terminal, outbound = false, drift = false }) {
  const quay = deepWaterQuays[terminal];
  const side = Math.sign(quay.x);
  const heading = outbound ? 180 : 0;
  const berth = quay.x - side * (quay.w / 2 + width / 2 + 4);
  const inner = quay.y, outer = 630;
  const offshore = drift ? -82 : 0;
  const start = outbound ? pose(berth, inner, heading) : pose(offshore, outer);
  const finish = outbound ? goal(0, outer, width + 50, length + 64, heading, 10, .7, 3)
    : goal(berth, inner, width + 8, length + 32, heading, 5, .4, 4);
  const target = ship(start, width, length, model);
  if (drift) target.initialVelocity = { vx: .12, vy: -.08 };
  const route = [[offshore, outer], [0, 180], [0, 0], [0, inner], [berth, inner]];
  const east = side > 0;
  const objective = outbound ? localize(
    (east ? '동쪽' : '서쪽') + ' 부두에서 이안해 방파제 사이로 출항한 뒤 외항 대기 구역에 정지하세요.',
    'Pull clear of the quay, tow the ship out between the breakwaters and stop in the offshore holding area.',
    '離岸して防波堤の間から出港し、港外の待機区域で停止してください。',
    '拖船离泊，经防波堤口出港，在港外待命区停稳。',
    'Tarik kapal menjauh dari dermaga, lewati celah pemecah gelombang, lalu berhenti di area tunggu luar pelabuhan.') : localize(
    '외항에서 방파제 사이로 입항한 뒤 ' + (east ? '동쪽' : '서쪽') + ' 부두에 평행하게 접안하세요.',
    'Enter between the breakwaters from sea and berth parallel to the ' + (east ? 'east' : 'west') + ' quay.',
    '港外から防波堤の間を通り、' + (east ? '東' : '西') + '岸壁に平行に着岸してください。',
    '从外海穿过防波堤口，平行靠泊' + (east ? '东' : '西') + '侧码头。',
    'Masuk dari laut melalui celah pemecah gelombang, lalu sandar sejajar di dermaga ' + (east ? 'timur.' : 'barat.'));
  return scenario({
    id, role: outbound ? 'unberth' : 'berth', title, objective, target, goal: finish,
    limits: harborLimits, quays: deepWaterQuays, turningBasin: deepWaterBasin,
    spawns: [-1, 1].map(end => pose(start.x - side * (width / 2 + 5.65),
      start.y + end * (outbound ? -1 : 1) * length * .22, heading)),
    route: outbound ? route.reverse() : route, climate: weather(id === 8 ? 3.5 : 3, id * 43 % 360),
    rules: { passage: outbound ? 'out' : 'in', gates: [{ ...gate(0, harborEntrance), depth: 44 }],
      towRequired: true, failOnFixedContact: true, hardImpactKn: 2.4 }
  });
}

const stages = [
  scenario({
    id: 1, role: 'tow',
    title: localize('바지선 공동 예인', 'Joint Barge Towing', '台船の共同曳航', '驳船联合拖带', 'Penundaan tongkang bersama'),
    objective: localize('바지선을 항내 목표 구역까지 옮기고 정지시키세요.', 'Tow the barge into the harbor destination and stop it.',
      '台船を港内の目標区域へ曳航し、停止させてください。', '将驳船拖至港内目标区并停稳。', 'Tarik tongkang ke zona tujuan di dalam pelabuhan, lalu hentikan.'),
    limits: bounds(-220, 220, -265, 280), quays: rocks(-190, 190, -40, 45, 335),
    spawns: [pose(0, 82.85), pose(0, 147.15)], target: barge(pose(0, 115)),
    route: [[0, 115], [0, 36], [0, -62], [0, -144]], climate: weather(),
    goal: goal(0, -144, 40, 65, 0, 12, .7, 3), rules: { towRequired: true, hardImpactKn: 3.2 }
  }),
  scenario({
    id: 2, role: 'push',
    title: localize('바지선 현측 이동', 'Barge Sideways Maneuver', '台船の横移動', '驳船横移', 'Geser tongkang ke samping'),
    objective: localize('바지선 방위를 유지하면서 동쪽 표시 구역까지 평행 이동시키세요.', 'Move the barge sideways into the eastern zone while keeping its heading.',
      '台船の方位を保ち、東側の区域へ横移動させてください。', '保持驳船航向，横移至东侧标记区。', 'Geser tongkang ke zona timur sambil mempertahankan haluannya.'),
    limits: bounds(-200, 190, -170, 210), quays: rocks(-151, 136, 11, 37, 290),
    spawns: [pose(-102, 33, 90), pose(-102, 55, 90)], target: barge(pose(-73, 44), 'barge_aggregate'),
    route: [[-73, 44], [0, 44], [71, 44]], climate: weather(),
    goal: goal(71, 44, 28, 55, 0, 7, .55, 3), rules: { hardImpactKn: 3 }
  }),
  scenario({
    id: 3, role: 'turn',
    title: localize('대형 선박 90도 선회', '90° Ship Turning', '大型船の90度回頭', '大型船舶90度回转', 'Putar kapal besar 90°'),
    objective: localize('선회 수역 안에서 대형선을 우현으로 90도 돌린 뒤 정지시키세요.', 'Turn the ship 90 degrees to starboard within the basin and stop it.',
      '回頭水域内で大型船を右に90度回頭させて停止してください。', '在回旋水域内将大船向右转90度并停稳。', 'Putar kapal besar 90° ke kanan di kolam putar, lalu hentikan.'),
    limits: bounds(-235, 235, -205, 205), quays: rocks(-190, 190, -25, 55, 295),
    spawns: [pose(-35, -45, 90), pose(35, 45, -90)], target: ship(pose(0, 0), 28, 160),
    route: [[0, 85], [0, 0]], climate: weather(),
    goal: goal(0, 0, 52, 192, 90, 8, .5, 3), turningBasin: { x: 0, y: 0, radius: 142 }, rules: { hardImpactKn: 3 }
  }),
  scenario({
    id: 4, role: 'turn',
    title: localize('대형 선박 180도 선회', '180° Ship Turning', '大型船の180度回頭', '大型船舶180度回转', 'Putar kapal besar 180°'),
    objective: localize('선회 수역 안에서 대형선을 180도 돌리고 목표 방위를 유지하세요.', 'Turn the ship 180 degrees and hold the target heading within the basin.',
      '回頭水域内で大型船を180度回頭させ、目標方位を保ってください。', '在回旋水域内将大船转180度并保持目标航向。', 'Putar kapal besar 180° di kolam putar dan tahan pada haluan sasaran.'),
    limits: bounds(-250, 250, -235, 235), quays: rocks(-206, 206, -40, 55, 320),
    spawns: [pose(-38, -54, 90), pose(38, 54, -90)], target: ship(pose(0, 0), 32, 190, 'bulk_carrier'),
    route: [[0, 100], [0, 0]], climate: weather(3, 315),
    goal: goal(0, 0, 56, 224, 180, 7, .45, 4), turningBasin: { x: 0, y: 0, radius: 152 }, rules: { hardImpactKn: 2.8 }
  }),
  passage(5, localize('외항 입항 · 화물선 접안', 'Cargo arrival', '貨物船の入港・着岸', '货轮进港靠泊', 'Kapal kargo masuk dan sandar'),
    { model: 'general_cargo_ship', length: 180, width: 31, terminal: 0 }),
  passage(6, localize('벌크선 이안 · 외항 출항', 'Bulk carrier departure', 'ばら積み船の離岸・出港', '散货船离泊出港', 'Kapal curah lepas sandar dan keluar'),
    { model: 'bulk_carrier', length: 208, width: 36, terminal: 1, outbound: true }),
  scenario({
    id: 7, role: 'tow',
    title: localize('협수로 공동 예인', 'Narrow Channel Towing', '狭水路の共同曳航', '狭水道联合拖带', 'Penundaan di alur sempit'),
    objective: localize('바지선으로 두 수로 표지를 순서대로 지나 출구 쪽 목표 구역에 정지하세요.',
      'Tow the barge past the two channel marks in order and stop beyond the exit.',
      '台船を曳航して水路の2つの標識を順に通過し、出口側の区域で停止してください。', '拖带驳船依次通过两道水道标志，在出口外停稳。', 'Tarik tongkang melewati dua penanda alur secara berurutan, lalu berhenti di luar pintu keluar.'),
    limits: bounds(-170, 170, -295, 315), quays: rocks(-75, 75, -5, 70, 264),
    spawns: [pose(0, 187.85), pose(0, 252.15)], target: barge(pose(0, 220), 'barge_heavy_equipment'),
    route: [[0, 220], [0, 127], [0, -137], [0, -216]], climate: weather(3, 290),
    goal: goal(0, -216, 31, 59, 0, 6, .5, 4),
    rules: { gates: [gate(127, 80), gate(-137, 80)],
      failOnFixedContact: true, towRequired: true, hardImpactKn: 2.3 }
  }),
  passage(8, localize('유조선 이안 · 방파제 통과', 'Tanker departure', 'タンカーの離岸・出港', '油轮离泊出港', 'Kapal tanker lepas sandar dan keluar'),
    { model: 'tanker_oil', length: 250, width: 44, terminal: 2, outbound: true }),
  passage(9, localize('표류선 구조 · 긴급 입항', 'Disabled ship arrival', '漂流船の救助・入港', '失控船救援进港', 'Selamatkan kapal hanyut dan pandu masuk'),
    { model: 'bulk_carrier', length: 222, width: 38, terminal: 3, drift: true }),
  scenario({
    id: 10, role: 'tow',
    title: localize('선거 진입', 'Dry Dock Entry', 'ドライドック入渠', '进干船坞', 'Masuk ke dok kering'),
    objective: localize('선거 중심선에 정렬해 진입한 뒤 표시 지점에 정지하세요.',
      'Line up on the dock centerline, enter, and stop in the marked box.',
      '乾ドックの中心線に合わせて入渠し、指定位置に停止してください。', '对准船坞中心线进坞，在标记位置停稳。', 'Sejajarkan kapal dengan garis tengah dok, masuk, lalu berhenti di zona yang ditandai.'),
    limits: bounds(-190, 190, -390, 410),
    quays: [
      quay('mouth-west', -72, -43, 72, 26), quay('mouth-east', 72, -43, 72, 26),
      quay('dock-west', -79, -201, 72, 290), quay('dock-east', 79, -201, 72, 290),
      quay('dock-end', 0, -358, 230, 24)
    ],
    spawns: [pose(0, 118.85), pose(0, 321.15)], target: ship(pose(0, 220), 30, 174),
    route: [[0, 220], [0, 12], [0, -30], [0, -67], [0, -200]], climate: weather(2.5, 180),
    goal: goal(0, -200, 42, 200, 0, 4, .3, 5),
    tugExitPaths: [-1, 1].map(side => [
      [27 * side, -310], [27 * side, -110], [24 * side, -73], [24 * side, -12], [46 * side, 16]
    ]),
    rules: { gates: [gate(-30, 72), gate(-67, 86)],
      failOnFixedContact: true, towRequired: true, hardImpactKn: 2.1, maxYawDegPerSecond: .7 }
  })
];

module.exports = { stages, languages };

return module.exports;})();
const objectives=(()=>{const module={exports:{}};
'use strict';

const knotsPerMeterPerSecond = 1.943844;
const degrees = radians => radians * 180 / Math.PI;
const headingDifferenceDeg = (a, b) => Math.abs(degrees(Math.atan2(Math.sin(a - b), Math.cos(a - b))));
const speedKn = hull => Math.hypot(hull.vx, hull.vy) * knotsPerMeterPerSecond;

function extent(hull, angle) {
  const relative = hull.h - angle;
  const cos = Math.abs(Math.cos(relative)), sin = Math.abs(Math.sin(relative));
  return { x: (hull.width * cos + hull.length * sin) / 2, y: (hull.width * sin + hull.length * cos) / 2 };
}

function insideGoal(hull, goal) {
  const dx = hull.x - goal.x, dy = hull.y - goal.y;
  const cos = Math.cos(goal.angle), sin = Math.sin(goal.angle);
  const offsetX = dx * cos + dy * sin, offsetY = dy * cos - dx * sin;
  const half = extent(hull, goal.angle);
  return Math.abs(offsetX) + half.x <= goal.width / 2 && Math.abs(offsetY) + half.y <= goal.length / 2;
}

function start() {
  return { status: 'running', reason: '', gateIndex: 0, heldSeconds: 0, usedTow: false, inOpening: false };
}

function failed(state, reason) {
  return { ...state, status: 'failed', reason };
}

// Consume one world sample. The caller supplies fresh contacts and actual line states.
// This evaluator reads mission telemetry and does not change physics or send packets.
function collisionFailure(stage, hit) {
  if (hit.kind === 'assist-impact') return 'hard-impact';
  if (hit.speedKn < stage.rules.hardImpactKn) return '';
  return hit.kind === 'fixed' && stage.rules.failOnFixedContact ? 'fixed-contact' : 'hard-impact';
}

function update(stage, state, frame, dt) {
  if (state.status !== 'running') return state;
  if (!Number.isFinite(dt) || dt < 0 || !frame.target || frame.tugs.length !== stage.players) return state;
  const { rules, goal } = stage;
  const hull = { ...stage.target, ...frame.target };
  const all = [hull, ...frame.tugs];
  if (all.some(body => body.integrity <= 0)) return failed(state, 'hull-damage');
  for (const hit of frame.contacts) {
    const reason = collisionFailure(stage, hit);
    if (reason) return failed(state, reason);
  }
  if (rules.failOnBrokenLine && frame.lines.some(line => line.broken)) return failed(state, 'towline-broken');

  const headingError = headingDifferenceDeg(hull.h, goal.angle);
  const speed = speedKn(hull);
  const half = extent(hull, 0), northEdge = hull.y - half.y, southEdge = hull.y + half.y;
  const gates = rules.gates ?? [];
  const gate = gates[rules.passage ? 0 : state.gateIndex];
  let { gateIndex, inOpening } = state;
  if (gate) {
    const inside = Math.abs(hull.x - gate.x) < gate.width / 2;
    const depth = (gate.depth || 0) / 2;
    const spans = northEdge <= gate.y + depth && southEdge >= gate.y - depth;
    if (rules.passage) {
      const outbound = rules.passage === 'out';
      const clear = outbound ? northEdge > gate.y + depth : southEdge < gate.y - depth;
      if (clear && inOpening) gateIndex = 1;
      else if (!clear && !spans) gateIndex = 0;
      inOpening = spans && inside;
    } else if (spans && inside) {
      gateIndex++;
    }
  }

  const usedTow = state.usedTow || frame.lines.some(line => line.attached && !line.broken);
  const eligible = gateIndex === gates.length && (!rules.towRequired || usedTow) &&
    insideGoal(hull, goal) && headingError <= goal.headingToleranceDeg && speed <= goal.speedKn &&
    Math.abs(degrees(hull.w)) <= rules.maxYawDegPerSecond;
  const heldSeconds = eligible ? state.heldSeconds + dt : 0;
  const status = heldSeconds + 1e-9 >= goal.holdSeconds ? 'complete' : 'running';
  return { status, reason: '', gateIndex, heldSeconds, usedTow, inOpening };
}

module.exports = { start, update, insideGoal, collisionFailure };

return module.exports;})();
const physics=(()=>{const module={exports:{}};
'use strict';

const stepSeconds = 1 / 120;
const knot = 1.943844;
const pickupSpeedKn = 2;
const assistApproachKn = 4;
const towLimit = 350;
const shockLimit = 520;
const overloadSeconds = .65;
const snatchSpeedKn = 12;

function updateTowLoad(line, load, dt = stepSeconds) {
  line.tension += (load - line.tension) * (1 - Math.exp(-dt / .20));
  line.overload = load >= towLimit ? (line.overload || 0) + dt : 0;
  return load >= shockLimit || line.overload + 1e-9 >= overloadSeconds;
}

function linePull(line, gap, opening, dt = 0) {
  const stretch = Math.max(0, gap);
  const load = Math.max(0, 30 * stretch + 14 * opening * Math.min(1, stretch / .7));
  if (dt) {
    // At the first taut sample, use the relative opening speed along the line.
    // The stationary cargo reference is 12 knots of tug speed aligned with the line.
    const taut = gap >= -1e-7;
    const snatch = taut && !line.taut && opening * knot >= snatchSpeedKn - 1e-7;
    line.taut = taut;
    if (updateTowLoad(line, load, dt) || snatch) return null;
  }
  return Math.min(towLimit, load);
}
const wrap = h => Math.atan2(Math.sin(h), Math.cos(h));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const bow = -11.8, stern = 11.8;
const ends = [bow, stern];
const lineSlot = (boat, end) => boat + (end === stern ? 2 : 0);
const winch = (action, length, min, max) => Math.round(clamp(length + (action === 'heave' ? -1 : 1), min, max) * 1000) / 1000;

function create(stage) {
  const spec = stage.target;
  const { width, length } = spec;
  const mass = spec.kind === 'barge' ? 650 : 2500 + length * 13;
  return {
    ...spec.start, vx: 0, vy: 0, w: 0, ...spec.initialVelocity, kind: spec.kind, width, length, mass,
    fittings: fittings(spec), sections: sections(spec),
    inertia: mass * (width * width + length * length) / 12, integrity: 100,
    lines: [null, null, null, null], pushing: [false, false]
  };
}

function point(hull, side, aft) {
  const c = Math.cos(hull.h), s = Math.sin(hull.h);
  const x = c * side - s * aft, y = s * side + c * aft;
  return { x: hull.x + x, y: hull.y + y, vx: hull.vx - hull.w * y, vy: hull.vy + hull.w * x };
}

function endPoints(hull, tug, line) {
  return [point(hull, line.side, line.aft), point(tug, 0, line.tugEnd)];
}

// Waterline half-beams at each end and shoulder, in ship-local coordinates.
function sections(spec) {
  if (spec.kind !== 'ship') return null;
  const cargo = spec.model === 'general_cargo_ship';
  return [[-.5, cargo ? .06 : .18], [-.34, cargo ? .42 : .47], [-.17, .5],
    [.17, .5], [.34, cargo ? .43 : .47], [.5, cargo ? .16 : .28]]
    .map(([aft, side]) => [aft * spec.length, side * spec.width]);
}

function fittings(spec) {
  const points = [];
  const add = (side, aft) => points.push({ side: +(side * spec.width).toFixed(3), aft: +(aft * spec.length).toFixed(3) });
  for (const sign of [-1, 1]) {
    add(0, sign * (spec.kind === 'ship' ? .48 : .45));
    for (const rail of [-1, 1]) {
      if (spec.kind === 'ship') {
        const shoulder = spec.model === 'general_cargo_ship' ? .405 : spec.model === 'tanker_oil' ? .47 : .45;
        add(rail * shoulder, sign * .32);
        add(rail * .47, sign * .08);
      } else add(rail * .44, sign * .36);
    }
  }
  if (spec.kind === 'barge') for (const rail of [-1, 1]) add(rail * .44, 0);
  return points;
}

const fenderGap = .35;
const alongside = tug => ({ ...tug, width: 11, length: 28 });
const touching = (a, b) => !!contact(a, b, fenderGap);
const occupied = (hull, p) => hull.lines.some(l => l?.attached && l.side === p.side && l.aft === p.aft);

function withinPickupSpeed(vx, vy) {
  return Math.hypot(vx, vy) * knot <= pickupSpeedKn + 1e-9;
}

function canHookAtContact(hull, tug) {
  const hit = hullContactTug(hull, alongside(tug), fenderGap);
  if (!hit) return null;
  // Judge relative motion at the fender, including the ship's swing.
  const at = hit.point;
  const relativeVx = tug.vx - tug.w * (at.y - tug.y) - at.vx;
  const relativeVy = tug.vy + tug.w * (at.x - tug.x) - at.vy;
  return withinPickupSpeed(relativeVx, relativeVy) ? hit : null;
}

function findLine(hull, tug, tugEnds = ends, reach = 0) {
  const hit = reach ? null : canHookAtContact(hull, tug);
  if (!reach && !hit) return null;
  let nearest, best = reach || 63;
  for (const tugEnd of tugEnds) {
    const b = point(tug, 0, tugEnd);
    // A bow-on tug cannot pass a line from the far end through its own wheelhouse.
    if (hit && (b.x - tug.x) * hit.x + (b.y - tug.y) * hit.y < -5.5) continue;
    for (const fitting of hull.fittings) {
      if (occupied(hull, fitting)) continue;
      const a = point(hull, fitting.side, fitting.aft);
      const dx = b.x - a.x, dy = b.y - a.y;
      if (reach && (dx * Math.sin(tug.h) - dy * Math.cos(tug.h)) * Math.sign(tugEnd) < -4) continue;
      const side = Math.cos(hull.h) * dx + Math.sin(hull.h) * dy;
      const aft = -Math.sin(hull.h) * dx + Math.cos(hull.h) * dy;
      if (fitting.side ? side * Math.sign(fitting.side) < 0 : aft * Math.sign(fitting.aft) < 0) continue;
      const distance = Math.hypot(dx, dy);
      if (distance < best) { best = distance; nearest = { ...fitting, tugEnd }; }
    }
  }
  return nearest ? { ...nearest, length: Math.max(5, Math.round((best + .65) * 1000) / 1000),
    attached: true, broken: false, tension: 0, overload: 0 } : null;
}

function toggle(hull, tug, i, end) {
  if (hull.lines[i]?.attached) {
    hull.lines[i] = null;
    return true;
  }
  const line = findLine(hull, tug, end === undefined ? ends : [end]);
  if (!line) return false;
  hull.lines[i] = line;
  return true;
}

function radius(hull, x, y) {
  const c = Math.cos(hull.h), s = Math.sin(hull.h);
  return (Math.abs(x * c + y * s) * hull.width + Math.abs(y * c - x * s) * hull.length) / 2;
}

// Normal points from the second body into the first. The four axes are the face normals.
function contact(a, b, margin = 0) {
  let best = null;
  for (const angle of [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2]) {
    const x = Math.cos(angle), y = Math.sin(angle);
    const separation = (a.x - b.x) * x + (a.y - b.y) * y;
    const r = radius(a, x, y);
    const depth = r + radius(b, x, y) - Math.abs(separation);
    if (depth <= -margin) return null;
    if (!best || depth < best.depth) {
      const sign = separation < 0 ? -1 : 1;
      best = { x: x * sign, y: y * sign, depth };
    }
  }
  const c = Math.cos(a.h), s = Math.sin(a.h);
  const towardX = b.x - a.x, towardY = b.y - a.y;
  const side = clamp(c * towardX + s * towardY, -a.width / 2, a.width / 2);
  const aft = clamp(c * towardY - s * towardX, -a.length / 2, a.length / 2);
  best.point = point(a, side, aft);
  return best;
}

// Refine the box test at the curved bow and stern. Use the same envelope
// for pushing and passing lines, so a tug can actually reach the shoulder.
function hullContactTug(hull, tug, margin) {
  const best = contact(hull, tug, margin);
  if (!best || !hull.sections) return best;
  const c = Math.cos(hull.h), s = Math.sin(hull.h);
  const u = (tug.x - hull.x) * c + (tug.y - hull.y) * s;
  const v = (tug.y - hull.y) * c - (tug.x - hull.x) * s;
  const points = hull.sections;
  for (let i = 1; i < points.length; i++) {
    const [z, w] = points[i - 1], [z1, w1] = points[i];
    const slope = (w1 - w) / (z1 - z);
    const scale = Math.hypot(1, slope);
    const sign = u < 0 ? -1 : 1;
    const x = (sign * c + slope * s) / scale, y = (sign * s - slope * c) / scale;
    const depth = (w + slope * (v - z) - Math.abs(u)) / scale + radius(tug, x, y);
    if (depth <= -margin) return null;
    if (depth < best.depth) {
      const aft = clamp(v, z, z1);
      Object.assign(best, { x: -x, y: -y, depth, point: point(hull, sign * (w + slope * (aft - z)), aft) });
    }
  }
  return best;
}

const force = () => ({ x: 0, y: 0, moment: 0 });

function add(load, hull, at, x, y) {
  load.x += x;
  load.y += y;
  load.moment += (at.x - hull.x) * y - (at.y - hull.y) * x;
}

function interact(hull, tug, lines, dt = 0, pushing = false) {
  const load = force(), reaction = force(), hits = [];
  const collision = hullContactTug(hull, alongside(tug), fenderGap);
  // Keep the existing push through the fender's contact margin. A new rapid
  // approach is judged again after the tug actually clears the hull.
  pushing = pushing && Boolean(collision);
  if (collision && collision.depth > -.1) {
    const { x, y, depth, point: hit } = collision;
    const tugVx = tug.vx - tug.w * (hit.y - tug.y), tugVy = tug.vy + tug.w * (hit.x - tug.x);
    const closing = (tugVx - hit.vx) * x + (tugVy - hit.vy) * y;
    const pressure = clamp(460 * (depth + .1) + 165 * closing, 0, 520);
    add(load, hull, hit, x * pressure, y * pressure);
    add(reaction, tug, hit, -x * pressure, -y * pressure);
    if (!pushing && pressure > 5) {
      const speedKn = closing * knot;
      if (speedKn > assistApproachKn + 1e-6) hits.push({ kind: 'assist-impact', speedKn });
      else pushing = true;
    }
  }
  towForces(hull, tug, lines, dt, load, reaction);
  return { load, reaction, hits, pushing };
}

function towForces(hull, tug, lines, dt = 0, load = force(), reaction = force()) {
  for (const line of Array.isArray(lines) ? lines : [lines]) {
    if (!line?.attached) continue;
    const [a, b] = endPoints(hull, tug, line);
    const distance = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const x = (b.x - a.x) / distance, y = (b.y - a.y) / distance;
    const separating = (b.vx - a.vx) * x + (b.vy - a.vy) * y;
    const pull = linePull(line, distance - line.length, separating, dt);
    if (pull === null) {
      line.broken = true;
      line.attached = false;
      continue;
    }
    add(load, hull, a, x * pull, y * pull);
    add(reaction, tug, b, -x * pull, -y * pull);
  }
  return { load, reaction };
}

function hullContact(hull, obstacle, hits) {
  const b = { ...obstacle, width: obstacle.w, length: obstacle.l, vx: 0, vy: 0, w: 0 };
  const hit = contact(hull, b);
  if (!hit) return;
  if (hit.depth < .002) return;
  hull.x += hit.x * (hit.depth + .003);
  hull.y += hit.y * (hit.depth + .003);
  const closing = -(hit.point.vx * hit.x + hit.point.vy * hit.y);
  if (closing <= .008) return;
  hits.push({ kind: 'fixed', speedKn: closing * knot });
  const arm = (hit.point.x - hull.x) * hit.y - (hit.point.y - hull.y) * hit.x;
  const strength = closing / (1 / hull.mass + arm * arm / hull.inertia);
  hull.vx += hit.x * strength / hull.mass;
  hull.vy += hit.y * strength / hull.mass;
  hull.w += arm * strength / hull.inertia;
  hull.integrity = Math.max(0, hull.integrity - Math.max(0, closing - .4) * 9);
}

function step(hull, tugs, obstacles, environment, dt = stepSeconds) {
  const total = force(), hits = [], reactions = [];
  for (let i = 0; i < tugs.length; i++) {
    const { load, reaction, hits: touches, pushing } =
      interact(hull, tugs[i], [hull.lines[i], hull.lines[i + 2]], dt, hull.pushing[i]);
    hull.pushing[i] = pushing;
    total.x += load.x; total.y += load.y; total.moment += load.moment;
    reactions.push(reaction);
    hits.push(...touches);
  }
  const c = Math.cos(hull.h), s = Math.sin(hull.h);
  const vx = hull.vx - environment.vx, vy = hull.vy - environment.vy;
  const side = vx * c + vy * s, ahead = vx * s - vy * c;
  const sideDrag = side * (18 + 19 * Math.abs(side)) * hull.length / 40;
  const axialDrag = ahead * (10 + 7 * Math.abs(ahead)) * hull.width / 14;
  const windSpeed = environment.windKn / knot;
  const exposure = 4.4 * (hull.width + (hull.length - hull.width) * Math.abs(Math.sin(environment.windFrom - hull.h)));
  const windForce = .000613 * exposure * windSpeed ** 2;
  const windX = -Math.sin(environment.windFrom) * windForce, windY = Math.cos(environment.windFrom) * windForce;
  add(total, hull, point(hull, 0, hull.length * .10), windX, windY);
  hull.vx += dt * (total.x - c * sideDrag - s * axialDrag) / hull.mass;
  hull.vy += dt * (total.y - s * sideDrag + c * axialDrag) / hull.mass;
  const yawDrag = hull.kind === 'ship' ? .32 * 90 / hull.length : .32;
  hull.w += dt * (total.moment / hull.inertia - yawDrag * hull.w);
  hull.x += dt * hull.vx;
  hull.y += dt * hull.vy;
  hull.h = wrap(hull.h + dt * hull.w);
  for (const obstacle of obstacles) hullContact(hull, obstacle, hits);
  return { hits, reactions };
}

function applyReaction(tug, reaction, dt = stepSeconds) {
  const mass = 320, inertia = mass * (10.5 ** 2 + 26 ** 2) / 12;
  tug.vx += reaction.x / mass * dt;
  tug.vy += reaction.y / mass * dt;
  tug.w += reaction.moment / inertia * dt;
}

const rigFields = ['side', 'aft', 'tugEnd', 'length', 'tension'];
function packRig(lines) {
  return lines.map(line => line && [...rigFields.map(key => Math.round(line[key] * 1000) / 1000), +line.attached, +line.broken]);
}

function unpackRig(rows) {
  if (!Array.isArray(rows) || rows.length !== 4 || rows.some(row => row !== null &&
      (!Array.isArray(row) || row.length !== 7 || row.some(n => !Number.isFinite(n) || Math.abs(n) >= 10000)))) return null;
  return rows.map(row => row && {
    ...Object.fromEntries(rigFields.map((key, i) => [key, row[i]])),
    attached: row[5] === 1, broken: row[6] === 1
  });
}

module.exports = { create, findLine, toggle, endPoints, interact, towForces, step, stepSeconds, applyReaction, updateTowLoad, linePull, towLimit,
  point, contact, alongside, touching, withinPickupSpeed, occupied, bow, stern, ends, lineSlot, winch, fittings, packRig, unpackRig };

return module.exports;})();
window.CoopScenarioData={...scenes,objectives,physics};})();