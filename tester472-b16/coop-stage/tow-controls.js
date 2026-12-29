(() => {
  'use strict';
  const { bow, stern, towLimit } = CoopScenarioData.physics;
  const { cautionLoad, dangerLoad } = CoopTowView;
  const labels = {
    menu: ['협동모드', 'Co-op', '協力モード', '联机模式', 'Mode kooperatif'],
    bow: ['선수', 'Bow', '船首', '船首', 'Haluan'],
    stern: ['선미', 'Stern', '船尾', '船尾', 'Buritan'],
    request: ['예인요청', 'Request tow', '曳航要請', '请求拖带', 'Minta ditunda'],
    cancel: ['요청 취소', 'Cancel request', '要請取消', '取消请求', 'Batalkan permintaan'],
    accept: ['요청 수락·연결', 'Accept tow', '要請を受ける', '接受并连接', 'Terima permintaan tunda'],
    release: ['예인줄 분리', 'Disconnect', '曳航索を外す', '解开拖缆', 'Lepas tali tunda'],
    remote: ['상대 조작', 'Peer controls', '相手が操作', '对方操作', 'Dikendalikan rekan'],
    ship: ['대형선 연결', 'Connect ship', '大型船に接続', '连接大船', 'Sambungkan ke kapal'],
    barge: ['바지선 연결', 'Connect barge', '台船に接続', '连接驳船', 'Sambungkan tongkang'],
    choose: ['연결 메뉴', 'Tow options', '接続メニュー', '拖带选项', 'Opsi tunda'],
    heave: ['예인줄 감기', 'Heave in', '巻き取り', '收缆', 'Tarik tali'],
    pay: ['예인줄 풀기', 'Pay out', '繰り出し', '放缆', 'Ulur tali'],
    tension: ['장력', 'Tension', '張力', '张力', 'Tegangan']
  };
  const local = key => TugNavigation.select(...labels[key]);
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const controls = document.createElement('div');
  controls.id = 'coop-tow-controls';
  controls.dataset.noI18n = '';
  controls.hidden = true;

  function button(parent, className) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    parent.append(node);
    return node;
  }

  const slots = [bow, stern].map(end => {
    const panel = document.createElement('div');
    panel.className = 'coop-winch';
    panel.dataset.end = end === bow ? 'bow' : 'stern';
    controls.append(panel);
    const heading = document.createElement('span');
    panel.append(heading);
    const heave = button(panel, 'coop-winch-arrow heave');
    heave.textContent = '−';
    const length = document.createElement('output');
    panel.append(length);
    const pay = button(panel, 'coop-winch-arrow pay');
    pay.textContent = '+';
    const main = button(panel, 'coop-winch-main');
    const label = document.createElement('span');
    main.append(label);
    const choices = document.createElement('div');
    choices.className = 'coop-tow-choices';
    choices.hidden = true;
    panel.append(choices);
    const player = button(choices, 'coop-tow-player-option'), cargo = button(choices, 'coop-tow-cargo-option');
    const gauge = document.createElement('div');
    gauge.className = 'coop-tension';
    gauge.hidden = true;
    gauge.innerHTML = '<span></span><div class="coop-tension-track"><i class="coop-tension-fill"></i></div>';
    gauge.dataset.end = panel.dataset.end;
    gauge.dataset.noI18n = '';
    gauge.setAttribute('role', 'meter');
    gauge.setAttribute('aria-valuemin', '0');
    gauge.setAttribute('aria-valuemax', String(towLimit));
    stats.append(gauge);
    return { end, panel, heading, heave, main, label, length, pay, choices, player, cargo, gauge,
      peak: 0, peakAt: 0, source: '' };
  });

  document.body.append(controls);
  let warnAt = 0;
  function gauge(slot, source, line, now) {
    slot.gauge.hidden = !line;
    if (!line || source !== slot.source) { slot.peak = slot.peakAt = 0; slot.source = line ? source : ''; }
    if (!line) return;
    const load = line.tension || 0;
    const danger = line.broken || load >= dangerLoad;
    if (load >= slot.peak) { slot.peak = load; slot.peakAt = now; }
    const held = Math.max(load, slot.peak - Math.max(0, now - slot.peakAt - 1200) * .05);
    const label = local(slot.panel.dataset.end) + ' ' + local('tension');
    setText(slot.gauge.firstElementChild, label);
    slot.gauge.setAttribute('aria-label', label);
    slot.gauge.setAttribute('aria-valuenow', String(line.broken ? towLimit : Math.min(towLimit, Math.round(load))));
    slot.gauge.querySelector('i').style.width = (line.broken ? 100 : Math.min(100, held / towLimit * 100)) + '%';
    slot.gauge.classList.toggle('danger', Boolean(danger));
    slot.gauge.classList.toggle('caution', !danger && load >= cautionLoad);
    if (danger && now - warnAt > 1200) { warnAt = now; try { navigator.vibrate?.(60); } catch {} }
  }

  function render(state) {
    controls.hidden = !state.visible || !state.operating;
    if (!controls.hidden && innerWidth <= innerHeight) {
      const activeLevers = Physics.isAsd(s.vesselType) ? touch : conventionalTouch;
      const tops = Array.from(activeLevers.querySelectorAll('.station'), node => node.getBoundingClientRect())
        .filter(rect => rect.width > 0).map(rect => rect.top);
      controls.style.setProperty('--tow-bottom', Math.max(10, innerHeight - Math.min(innerHeight, ...tops) + 6) + 'px');
    }
    const now = Date.now();
    for (const slot of slots) {
      const { end, main, choices, heave, pay } = slot;
      const player = state.playerChoice(end), cargo = state.reserved(end) ? null : state.cargoChoice(end);
      const fixed = player?.line ? player : cargo?.key === 'release' ? cargo : null;
      const playerLoad = state.load(end);
      const cargoLoad = cargo?.line || cargo?.load;
      const load = fixed?.line || (playerLoad?.broken ? playerLoad : cargoLoad);
      gauge(slot, load === playerLoad ? 'player' : 'cargo', state.visible ? load : null, now);
      if (controls.hidden) { choices.hidden = true; continue; }
      const canChoose = !fixed && player && cargo && !cargo.disabled &&
        ((player.key === 'request' && state.peerAlongside) || (player.incoming && !player.disabled));
      const primary = fixed || (canChoose ? { key: 'choose' } :
        cargo && !cargo.disabled ? cargo : player || cargo);
      const key = primary?.key;
      const send = (choice, action) => {
        choices.hidden = true;
        if (paused || StageCoop.blocked() || gameStatus !== 'playing') return;
        (choice === player ? state.playerAction : state.cargoAction)(action, end);
      };
      const press = choice => send(choice, ({ accept: 'connect', ship: 'connect', barge: 'connect' })[choice.key] || choice.key);
      setText(slot.heading, local(slot.panel.dataset.end));
      const rigged = Boolean(fixed?.line && Number.isFinite(fixed.min) && Number.isFinite(fixed.max));
      slot.panel.hidden = !primary;
      slot.panel.classList.toggle('rigged', rigged);
      setText(slot.label, rigged && key === 'release' ? '×' : key ? local(key) : '');
      setText(slot.length, rigged ? fixed.line.length.toFixed(1) + ' m' : '');
      slot.length.hidden = heave.hidden = pay.hidden = !rigged;
      main.setAttribute('aria-label', key ? local(slot.panel.dataset.end) + ' ' + local(key) : '');
      main.title = key ? local(key) : '';
      main.dataset.action = key || '';
      main.disabled = state.blocked || !primary || !!primary.disabled;
      main.classList.toggle('incoming', !!player?.incoming && !fixed && (primary === player || canChoose));
      if (!canChoose || state.blocked) choices.hidden = true;
      main.setAttribute('aria-expanded', String(!choices.hidden));
      main.onclick = canChoose ? () => {
        const show = choices.hidden;
        for (const entry of slots) entry.choices.hidden = true;
        choices.hidden = !show;
      } : primary && (() => press(primary));
      if (canChoose) {
        setText(slot.player, local(player.key));
        slot.player.disabled = !!player.disabled;
        slot.player.onclick = () => press(player);
        setText(slot.cargo, local(cargo.key));
        slot.cargo.onclick = () => press(cargo);
      }
      for (const [node, action, bound] of [[heave, 'heave', 'min'], [pay, 'pay', 'max']]) {
        node.setAttribute('aria-label', local(slot.panel.dataset.end) + ' ' + local(action));
        node.disabled = state.blocked || !fixed?.line || !!fixed.disabled || fixed.line.length === fixed[bound];
        node.onclick = fixed && (() => send(fixed, action));
      }
    }
  }

  function reset() {
    controls.hidden = true;
    for (const slot of slots) { slot.choices.hidden = true; gauge(slot, '', null); }
  }

  window.CoopTowControls = { render, reset, local };
})();
