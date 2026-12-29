(() => {
  'use strict';
  const { stages, objectives, physics } = window.CoopScenarioData;
  const poseKeys = ['x', 'y', 'h', 'vx', 'vy', 'w', 'integrity'];
  const reasons = {
    'hull-damage': ['선체 손상', 'Hull damage', '船体損傷', '船体损坏', 'Kerusakan lambung'],
    'fixed-contact': ['구조물과 접촉', 'Contact with a structure', '構造物との接触', '接触结构物', 'Kapal menyentuh struktur'],
    'hard-impact': ['과도한 충돌 속력', 'Hard impact', '衝突速度超過', '碰撞速度过高', 'Benturan keras'],
    'towline-broken': ['예인줄 파단', 'Towline parted', '曳航索の切断', '拖缆断裂', 'Tali tunda putus']
  };
  const t = TugNavigation.select;
  const local = value => value[I18n.language] || value.en;
  const get = id => stages[id - 1]?.id === id ? stages[id - 1] : null;
  const actions = ['connect', 'release', 'heave', 'pay'];
  const minLength = 5, maxLength = 65;
  const fields = (row, keys) => keys.map(key => Math.round(row[key] * 1000) / 1000);
  const decode = (list, keys) => Object.fromEntries(keys.map((key, i) => [key, list[i]]));
  const numbers = (list, length) => Array.isArray(list) && list.length === length &&
    list.every(n => Number.isFinite(n) && Math.abs(n) < 10000);
  let activeRun = null, model = null, strands = [], marks = [], bollards = null;
  const indexFor = role => role === 'host' ? 0 : 1;
  const slot = (role, end) => physics.lineSlot(indexFor(role), end);

  function asLevel(stage) {
    const theme = stage.id >= 9 ? 2 : 1;
    return {
      ...stage.map, stageNo: stage.id, theme, district: theme === 3 ? 5 : 1, harborType: 'basin',
      name: stage.title.ko, nameEn: stage.title.en, description: stage.objective.ko, descriptionEn: stage.objective.en,
      berthStyle: 'side', mainRoute: stage.map.route,
      climate: { wind: 1, tide: stage.climate.tide,
        currentKn: stage.climate.currentKn }
    };
  }

  function clear() {
    activeRun = null;
    if (model) {
      scene.remove(model);
      if (bollards) {
        scene.remove(bollards);
        bollards.geometry.dispose();
        bollards.material.map.dispose();
        bollards.material.dispose();
        bollards = null;
      }
      for (const thread of [...strands, ...marks]) {
        scene.remove(thread);
        thread.geometry.dispose();
        thread.material.dispose();
      }
      model = null;
      strands = [];
      marks = [];
    }
  }

  function select(id, role) {
    clear();
    const stage = get(id);
    activeRun = { stage, level: asLevel(stage), role };
  }

  function start(ship) {
    const run = activeRun;
    const { stage, role } = run;
    run.target = physics.create(stage);
    run.state = objectives.start(stage);
    run.pending = null;
    run.remoteApplied = 0;
    run.remoteCommand = null;
    run.localHits = [0, 0];
    run.peerHits = [0, 0];
    run.peerIntegrity = 100;
    run.peer = null;
    const { windKn, windFrom, currentKn } = stage.climate;
    Object.assign(ship, stage.spawns[indexFor(role)], { coopCurrentKn: currentKn });
    tidalCurrent.mode = 'none';
    Object.assign(weather, { mode: 1, speed: windKn, startSpeed: windKn, targetSpeed: windKn, direction: windFrom,
      startDirection: windFrom, targetDirection: windFrom });
  }

  function endInUse(role, end) {
    return !!activeRun?.target?.lines[slot(role, end)]?.attached;
  }

  function act(action, role, tug, end) {
    const target = activeRun.target, i = slot(role, end), line = target.lines[i];
    if (action === 'connect' && !line?.attached && !CoopPlayers.endInUse(role, end)) {
      physics.toggle(target, tug, i, end);
    } else if (line?.attached) {
      if (action === 'release') physics.toggle(target, tug, i, end);
      if (action === 'heave' || action === 'pay') line.length = physics.winch(action, line.length, minLength, maxLength);
    }
  }

  function command(action, end) {
    const run = activeRun;
    if (!run?.target || run.pending || gameStatus !== 'playing' || paused || StageCoop.blocked()) return;
    if (run.role === 'host') act(action, 'host', s, end);
    else run.pending = [run.remoteApplied + 1, action, end];
  }

  function request() {
    const end = physics.findLine(activeRun.target, s, physics.ends.filter(end =>
      !endInUse(activeRun.role, end) && !CoopPlayers.endInUse(activeRun.role, end)))?.tugEnd;
    if (end !== undefined) command('connect', end);
    else {
      const attached = physics.ends.filter(end => endInUse(activeRun.role, end));
      if (attached.length === 1) command('release', attached[0]);
    }
  }

  function finish() {
    const state = activeRun.state;
    if (state.status === 'running') return;
    const status = state.status === 'complete' ? 'cleared' : 'failed';
    if (status === gameStatus) return;
    gameStatus = status;
    won = status === 'cleared';
    failReason = state.reason;
    s.power = [0, 0];
  }

  function receive(packet) {
    const run = activeRun;
    if (run.role === 'host') {
      const request = packet.cargoAction;
      if (Array.isArray(request) && request.length === 3 && request[0] === run.remoteApplied + 1 &&
          actions.includes(request[1]) && physics.ends.includes(request[2])) {
        run.remoteCommand = request;
      }
      if (numbers(packet.hit, 2) && packet.hit.every(v => v >= 0)) run.peerHits = packet.hit;
      if (Number.isFinite(packet.hp) && packet.hp >= 0 && packet.hp <= 100) run.peerIntegrity = packet.hp;
      return;
    }
    if (numbers(packet.cargo, 7)) Object.assign(run.target, decode(packet.cargo, poseKeys));
    const lines = physics.unpackRig(packet.rig);
    if (lines) run.target.lines = lines;
    if (run.pending && packet.ack === run.pending[0]) {
      run.remoteApplied = packet.ack;
      run.pending = null;
    }
    if (Array.isArray(packet.result) && packet.result.length === 4) {
      const [status, reason, gateIndex, heldSeconds] = packet.result;
      if (['running', 'complete', 'failed'].includes(status) && (reason === '' || Object.hasOwn(reasons, reason)) &&
          Number.isInteger(gateIndex) && gateIndex >= 0 && gateIndex <= (run.stage.rules.gates?.length || 0) &&
          Number.isFinite(heldSeconds) && heldSeconds >= 0) {
        run.state = { status, reason, gateIndex, heldSeconds };
        finish();
      }
    }
  }

  function packet(out) {
    const { stage, role, target, state, pending, remoteApplied, localHits } = activeRun;
    out.mission = stage.id;
    if (role === 'guest') {
      if (pending) out.cargoAction = pending;
      out.hp = s.integrity;
      out.hit = localHits;
    } else {
      out.cargo = fields(target, poseKeys);
      out.rig = physics.packRig(target.lines);
      out.ack = remoteApplied;
      out.result = [state.status, state.reason, state.gateIndex, Math.round(state.heldSeconds * 1000) / 1000];
    }
  }

  function contacts(row) {
    const [fixed, speed] = row;
    return fixed ? [{ kind: 'fixed', speedKn: speed }] : speed ? [{ kind: 'vessel', speedKn: speed }] : [];
  }

  function tick(ship, level, fleet, peer) {
    const run = activeRun;
    const { role, target, stage } = run;
    const previous = ship.lastHit;
    Pilot.tick(ship, level, fleet, weather, tidalCurrent.mode);
    if (ship.lastHit && ship.lastHit !== previous) {
      const hit = ship.lastHit;
      const fixed = hit.id !== 'coop-tug' && hit.id !== 'mission-barge' &&
        (hit.id === 'quay' || level.obstacles.some(o => o.id === hit.id));
      const speedKn = (hit.speed || 0) * 1.943844;
      const reason = objectives.collisionFailure(stage, { kind: fixed ? 'fixed' : 'vessel', speedKn });
      if (reason) {
        run.localHits[0] = Math.max(run.localHits[0], +(reason === 'fixed-contact'));
        run.localHits[1] = Math.max(run.localHits[1], speedKn);
      }
    }
    if (role === 'guest') {
      physics.applyReaction(ship, physics.interact(target, ship, [target.lines[1], target.lines[3]]).reaction);
      return;
    }
    if (run.remoteCommand) {
      const [seq, action, end] = run.remoteCommand;
      act(action, 'guest', peer, end);
      run.remoteApplied = seq;
      run.remoteCommand = null;
    }
    const environment = { vx: 0, vy: 0, windKn: weather.speed, windFrom: weather.direction * Math.PI / 180 };
    const { hits, reactions } = physics.step(target, peer ? [ship, peer] : [ship], level.obstacles, environment);
    physics.applyReaction(ship, reactions[0]);
    run.state = objectives.update(stage, run.state, {
      target, tugs: [ship, { integrity: run.peerIntegrity }],
      contacts: [...hits, ...contacts(run.localHits), ...contacts(run.peerHits)],
      lines: target.lines.filter(Boolean)
    }, physics.stepSeconds);
    finish();
  }

  function fairlead(fitting) {
    const ship = activeRun.target.kind === 'ship';
    return CoopTowView.anchor(model, fitting.side, fitting.aft, ship ? 7 : 2.2, ship ? 20 : 2.6);
  }

  function updateFittings(target) {
    if (!model.children.length) return;
    if (!bollards) {
      // A single depth-tested point cloud for all deck fittings.
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d');
      ctx.beginPath();
      ctx.arc(16, 16, 13, 0, 2 * Math.PI);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = '#301e19'; ctx.lineWidth = 3; ctx.stroke();
      const geometry = new THREE.BufferGeometry();
      for (const key of ['position', 'color']) geometry.setAttribute(key,
        new THREE.BufferAttribute(new Float32Array(target.fittings.length * 3), 3));
      bollards = new THREE.Points(geometry, new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(canvas), size: 9, sizeAttenuation: false, vertexColors: true,
        alphaTest: .4, toneMapped: false, fog: false
      }));
      bollards.name = 'Shared deck fittings';
      bollards.frustumCulled = false;
      scene.add(bollards);
    }
    const { position, color } = bollards.geometry.attributes;
    target.fittings.forEach((p, i) => {
      const anchor = fairlead(p);
      position.setXYZ(i, anchor.x, anchor.y + .45, anchor.z);
      if (physics.occupied(target, p)) color.setXYZ(i, .12, 1, .68);
      else color.setXYZ(i, 1, .035, .015);
    });
    position.needsUpdate = color.needsUpdate = true;
  }

  function drawChart(ctx, X, Y, hull, line, circle) {
    if (!activeRun?.target) return;
    const { target, stage, role, peer, state } = activeRun;
    for (const [index, gate] of (stage.rules.gates || []).entries()) {
      line(ctx, X(gate.x - gate.width / 2), Y(gate.y), X(gate.x + gate.width / 2), Y(gate.y),
        index < state.gateIndex ? '#70efbe' : '#ffce70', 2, [6, 3]);
    }
    hull(ctx, target, target.width, target.length, '#965f39', '#ffe7bf');
    const boats = role === 'host' ? [s, peer] : [peer, s];
    if (peer) hull(ctx, peer, 11, 28, '#68d8ef', '#d7f5ff');
    target.lines.forEach((l, i) => {
      if (!l?.attached || !boats[i % 2]) return;
      const [a, b] = physics.endPoints(target, boats[i % 2], l);
      line(ctx, X(a.x), Y(a.y), X(b.x), Y(b.y), '#ffeab8', 1.5);
    });
    for (const p of target.fittings) {
      const a = physics.point(target, p.side, p.aft);
      circle(ctx, X(a.x), Y(a.y), 2.6, '#291d17', physics.occupied(target, p) ? '#65ffba' : '#ff534b', .8);
    }
  }

  function draw(localHull, peerHull, peer) {
    if (!activeRun?.target || home.open) return;
    activeRun.peer = peer;
    const { stage, target } = activeRun;
    if (!model) {
      model = new THREE.Group();
      model.name = 'Shared mission hull';
      scene.add(model);
      Port41.cargo(model, stage.target);
      function addMark(points, loop) {
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const material = new THREE.LineBasicMaterial({ color: 0xffca68, transparent: true, opacity: .8 });
        const mark = loop ? new THREE.LineLoop(geometry, material) : new THREE.Line(geometry, material);
        scene.add(mark);
        marks.push(mark);
      }
      if (stage.rules.basinRadius) {
        const radius = stage.rules.basinRadius;
        addMark(Array.from({ length: 64 }, (_, i) => {
          const angle = i * Math.PI / 32;
          return new THREE.Vector3(stage.goal.x + radius * Math.cos(angle), .3, stage.goal.y + radius * Math.sin(angle));
        }), true);
      }
      for (const gate of stage.rules.gates ?? []) {
        addMark([new THREE.Vector3(gate.x - gate.width / 2, .3, gate.y),
          new THREE.Vector3(gate.x + gate.width / 2, .3, gate.y)], false);
      }
      strands = target.lines.map((_, i) => CoopTowView.create('Shared hull towline ' + i));
    }
    model.position.set(target.x, Ocean.height(target.x, target.y) * .55, target.y);
    model.rotation.y = -target.h;
    updateFittings(target);
    if (stage.rules.gates) marks.forEach((mark, i) => mark.material.color.setHex(i < activeRun.state.gateIndex ? 0x70efbe : 0xffca68));
    const tugs = activeRun.role === 'host' ? [localHull, peerHull] : [peerHull, localHull];
    strands.forEach((strand, i) => {
      const line = target.lines[i], tug = tugs[i % 2];
      strand.visible = !!(line?.attached && tug && model.children.length);
      if (!strand.visible) return;
      const a = fairlead(line);
      const b = CoopTowView.anchor(tug, 0, line.tugEnd);
      CoopTowView.draw(strand, a, b, line);
    });
  }

  function control(end) {
    const run = activeRun;
    if (!run?.target) return null;
    const line = run.target.lines[slot(run.role, end)];
    const key = run.stage.target.kind === 'ship' ? 'ship' : 'barge';
    return line?.attached ? { key: 'release', line, disabled: !!run.pending, min: minLength, max: maxLength } :
      { key, load: line, disabled: !!run.pending || !physics.findLine(run.target, s, [end]) };
  }

  function brief() {
    const { stage, role } = activeRun;
    const size = stage.target.length + ' × ' + stage.target.width + ' m';
    return [[local(stage.title) + ' · ' + size, local(stage.objective)], [
      t('내 역할 안내', 'Your suggested role', '役割の目安', '建议分工', 'Saran peran Anda'),
      local(stage.briefingRoles[indexFor(role)])
    ], [
      t('예인줄', 'Towlines', '曳航索', '拖缆', 'Tali tunda'),
      t('상대 속력 2 kn 이하로 선체에 붙으세요. 선수·선미를 각각 누르면 가까운 빨간 점에 연결됩니다. ▲ 풀기 · ▼ 감기',
        'Come alongside at ≤2 kn relative speed. Use bow and stern to connect to nearby red points. ▲ Pay out · ▼ Heave in',
        '相対速力2 kn以下で接触し、船首・船尾から近くの赤い点に接続。▲ 繰り出し · ▼ 巻き取り',
        '以不超过2 kn的相对速度贴靠，分别从船首和船尾连接附近红点。▲ 放缆 · ▼ 收缆',
        'Merapat dengan kecepatan relatif maksimal 2 kn. Gunakan tombol haluan dan buritan untuk menyambungkan tali ke titik merah terdekat. ▲ Ulur · ▼ Tarik')
    ]];
  }

  function display() {
    const { stage, state } = activeRun;
    const slot = String(stage.id).padStart(2, '0');
    $('stage-label').textContent = slot + ' / ' + local(stage.title);
    if (state.status === 'running') return;
    $('result-heading').textContent = state.status === 'complete'
      ? t('협동 미션 완료', 'Co-op mission complete', '協力ミッション完了', '合作任务完成', 'Misi bersama selesai')
      : t('협동 미션 실패', 'Co-op mission failed', '協力ミッション失敗', '合作任务失败', 'Misi bersama gagal');
    $('result-description').textContent = state.reason ? t(...reasons[state.reason]) : local(stage.title);
    $('retry-checkpoint').hidden = true;
    $('next-stage').hidden = activeRun.role !== 'host' || state.status !== 'complete' || !get(stage.id + 1);
  }

  function queue() {
    const { stage, state, target } = activeRun;
    missionQueue.hidden = state.status !== 'running';
    missionQueue.textContent = local(stage.objective);
    const gate = stage.rules.gates?.[state.gateIndex];
    if (stage.rules.passage) {
      const depart = stage.rules.passage === 'out';
      const align = depart && gate && Math.abs(target.x - gate.x) > (gate.width - target.width) / 2;
      const instruction = align ? t('이안 후 항로 중앙으로', 'Clear quay, line up', '離岸・整列', '离泊并对中', 'Lepas sandar dan sejajar dengan alur') :
        gate ? (depart ? t('방파제 통과 · 남쪽', 'Pass heads south', '南へ出港', '向南出港', 'Lewati pemecah gelombang ke selatan') :
          t('방파제 통과 · 북쪽', 'Pass heads north', '北へ入港', '向北进港', 'Lewati pemecah gelombang ke utara')) :
        depart ? t('외항 대기 구역에 정지', 'Stop offshore', '港外で停止', '港外停稳', 'Berhenti di area tunggu luar pelabuhan') :
          t('표시 선석에 평행 접안', 'Berth alongside', '平行着岸', '平行靠泊', 'Sandar sejajar di zona yang ditandai');
      const x = gate?.x ?? stage.goal.x, y = gate?.y ?? stage.goal.y;
      missionQueue.textContent = instruction + ' · ' + Math.round(Math.hypot(target.x - x, target.y - y)) + ' m';
    }
    if (state.heldSeconds > 0) missionQueue.textContent += ' · ' + state.heldSeconds.toFixed(1) + '/' + stage.goal.holdSeconds + ' s';
    // The nautical layout hides mission-queue. Keep the current instruction in the visible HUD.
    const speed = (Math.hypot(target.vx, target.vy) * 1.943844).toFixed(2) + ' kn';
    $('message').textContent = stage.rules.passage ? speed + ' · ' + missionQueue.textContent :
      t('공유 선체', 'Shared hull', '共有船体', '共享船体', 'Kapal yang ditangani bersama') + ' · ' + speed;
  }

  function chartTarget() {
    const { stage, state } = activeRun;
    if (state.status !== 'running') return null;
    return stage.rules.gates?.[state.gateIndex] || stage.goal;
  }

  function towBehind() {
    if (!activeRun?.target) return false;
    const { target } = activeRun;
    const dx = target.x - s.x, dy = target.y - s.y;
    const aft = dy * Math.cos(s.h) - dx * Math.sin(s.h);
    const across = dx * Math.cos(s.h) + dy * Math.sin(s.h);
    return aft > 0 && aft - target.length / 2 < 45 && Math.abs(across) < target.width / 2;
  }

  window.CoopMission = { stages, get, local, select, start, clear, request, receive, packet, tick, draw, drawChart, chartTarget, control, command, endInUse, brief, display, queue, towBehind,
    id: () => activeRun?.stage.id || 0, level: () => activeRun?.level };
})();
