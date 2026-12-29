(() => {
  'use strict';
  const native = window.TugBluetooth;
  const tester = !native && document.documentElement.hasAttribute('data-harbor-tester');
  if (!native && !tester) return;

  const version = 6;
  const freshFor = 2400;
  const poseFields = ['x', 'y', 'h', 'vx', 'vy', 'w'];
  const fleetFields = ['x', 'y', 'h', 'vx', 'vy', 'progress', 'cruise'];
  const bargeFields = [...poseFields, 'integrity', 'tension'];
  const text = TugNavigation.select;
  const words = {
    idle: ['휴대폰 두 대를 블루투스 설정에서 먼저 페어링하세요.', 'Pair both phones in Bluetooth settings first.', '先にBluetooth設定で2台をペアリングしてください。', '请先在蓝牙设置中配对两部手机。', 'Pasangkan kedua ponsel di pengaturan Bluetooth terlebih dahulu.'],
    hosting: ['다른 휴대폰에서 방에 참가하세요.', 'Join this room from the other phone.', 'もう1台の端末でルームに参加してください。', '请在另一部手机上加入房间。', 'Gabung ke ruang ini dari ponsel lainnya.'],
    connecting: ['연결하는 중', 'Connecting', '接続中', '正在连接', 'Menghubungkan'],
    connected: ['같은 버전의 휴대폰과 동기화 중', 'Synchronizing with the other phone', 'もう1台の端末と同期中', '正在与另一部手机同步', 'Menyinkronkan dengan ponsel lain'],
    lost: ['연결이 끊겼습니다. 다시 연결하면 같은 항로를 이어갑니다.', 'Connection lost. Reconnect to continue this stage.', '接続が切れました。再接続すると同じ航路を続けられます。', '连接已断开。重新连接即可继续当前航线。', 'Koneksi terputus. Sambungkan kembali untuk melanjutkan tahap ini.'],
    off: ['블루투스를 켜세요.', 'Turn Bluetooth on.', 'Bluetoothをオンにしてください。', '请开启蓝牙。', 'Aktifkan Bluetooth.'],
    permission: ['근처 기기 권한을 허용하세요.', 'Allow Nearby devices permission.', '付近のデバイスへのアクセスを許可してください。', '请允许访问附近的设备。', 'Izinkan akses Perangkat di sekitar.'],
    unpaired: ['두 휴대폰을 먼저 페어링하세요.', 'Pair both phones first.', '先に2台をペアリングしてください。', '请先配对两部手机。', 'Pasangkan kedua ponsel terlebih dahulu.'],
    failed: ['연결에 실패했습니다. 방이 열려 있는지 확인하세요.', 'Could not connect. Make sure the room is open.', '接続できませんでした。ルームが開いているか確認してください。', '连接失败。请确认房间已开放。', 'Gagal terhubung. Pastikan ruang sudah dibuka.'],
    timeout: ['연결 시간이 초과됐습니다.', 'Connection timed out.', '接続がタイムアウトしました。', '连接超时。', 'Waktu penyambungan habis.'],
    unsupported: ['이 기기에서는 블루투스를 사용할 수 없습니다.', 'Bluetooth is unavailable on this device.', 'この端末ではBluetoothを利用できません。', '此设备无法使用蓝牙。', 'Bluetooth tidak tersedia di perangkat ini.'],
    mismatched: ['두 기기에 같은 블루투스 APK를 설치하세요.', 'Install the same Bluetooth APK on both phones.', '2台に同じBluetooth版APKをインストールしてください。', '请在两部手机上安装相同的蓝牙版APK。', 'Pasang APK Bluetooth yang sama pada kedua ponsel.']
  };

  const button = (id, target, fn) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.id = id;
    node.onclick = fn;
    target.append(node);
    return node;
  };
  const room = document.createElement('dialog');
  room.id = 'coop-stage-room';
  room.setAttribute('data-no-i18n', '');
  room.setAttribute('aria-labelledby', 'coop-room-title');
  room.innerHTML = '<h2 id="coop-room-title"></h2><p role="status"></p><div class="room-actions"></div>';
  document.body.append(room);
  const notice = room.querySelector('p'), choices = room.querySelector('.room-actions');
  const hostButton = button('coop-host', choices, () => link('host'));
  const guestButton = button('coop-join', choices, () => link('guest'));
  const pickButton = button('coop-pick', choices, () => { armed = true; room.close(); StagePicker.open(); });
  const missionButton = button('coop-exclusive', choices, () => {
    catalog = true;
    room.close();
    StagePicker.open();
  });
  const reconnectButton = button('coop-reconnect', choices, () => link(role));
  const settingsButton = button('coop-settings', choices, () => native.settings());
  const closeButton = button('coop-close', choices, leave);
  // Match the outline icons and labels used by the start menu.
  const roomIcons = [
    [hostButton, 'M3 11h18v9H3z M8 11V7h8v4 M12 7V3 M6 16h3m6 0h3'],
    [guestButton, 'M14 3h6a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-6 M3 12h13m-5-5 5 5-5 5'],
    [pickButton, 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15M15 6v15'],
    [missionButton, 'M9.5 12a4 4 0 0 0 5.7.3l3.3-3.3a4 4 0 0 0-5.7-5.7l-2.1 2.1 M14.5 12a4 4 0 0 0-5.7-.3L5.5 15a4 4 0 0 0 5.7 5.7l2.1-2.1'],
    [reconnectButton, 'M20 10a8 8 0 1 0-.6 6 M20 4v6h-6'],
    [settingsButton, 'M12 3v18l6-5.3L6 6 M12 3l6 5.3L6 18'],
    [closeButton, 'M5 5l14 14M5 19 19 5']
  ];
  for (const [control, path] of roomIcons) {
    control.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="' + path + '"/></svg><b></b>';
  }
  const menuButton = button('coop471', document.querySelector('#nav420'), showRoom);
  menuButton.dataset.noI18n = '';
  menuButton.innerHTML = '<svg aria-hidden="true" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">' +
    '<path d="M4 10 2 7Q3 5 9 4Q15 5 16 7L14 10Q9 12 4 10ZM4 9Q9 7 14 9M9 6V8M5 11Q5 17 9 18Q13 17 13 11M6 17V19L2 21Q1 22 1 26H17Q17 22 16 21L12 19V17M6 19L9 22L12 19M8 26L9 22L10 26"/>' +
    '<path d="M18 6Q23 4 29 6L28 9Q23 8 19 9ZM19 5Q23-2 28 5M19 9Q19 15 23 15Q27 15 28 9M21 15V17L17 19M26 15V17L29 18M21 17Q23 19 26 17"/>' +
    '<path d="M29 22L26 25A2.6 2.6 0 0 1 22 21L25 18Q27 16 29 18M27 21Q29 23 31 21L34 18A2.6 2.6 0 0 0 30 14L28 16"/></svg><b></b>';
  menuButton.parentElement.classList.add('coop-menu');
  const inGameButton = button('coop-stage-menu', actions, showRoom);
  inGameButton.hidden = true;

  let role = '', connection = 'idle', lastPacket = -Infinity, peerReady = false, peerPaused = true, peerSeesTug = false;
  let sequence = Date.now() * 1024 + Math.floor(Math.random() * 1000);
  let match = 0, armed = false, launch = false, oldPause = false, rejoining = false;
  let catalog = false, peerMissions = false;
  let peerPlayers = false, peerStatus = 'playing', watchStart = 0;
  let peer, peerSpawn, peerModel, pendingModel, shownPeer;
  let towOwner = '', legacyPending = null, legacyAck = 0, guestTowReady = false;
  const originalConnect = Barge.connect;
  const isActive = () => !!match;
  const fresh = () => connection === 'connected' && performance.now() - lastPacket < freshFor;
  const hasModel = () => peer && peerModel?.userData.coopType === peer.type;
  const blocked = () => !tester && isActive() && (!fresh() || !peerReady || peerPaused || !peerSeesTug || !hasModel() || room.open);

  const independent = () => isActive() && peerPlayers && !CoopMission.id() && !CoopBargeTow.uses(s.barge);
  const clearedBoat = () => independent() && gameStatus === 'cleared';
  const peerCleared = () => independent() && peerStatus === 'cleared';
  const watching = () => clearedBoat() && peerStatus === 'playing';
  const canWorkWithPeer = () => isActive() && peerPlayers && peer && gameStatus === 'playing' && peerStatus === 'playing';

  function lockVessel(locked) {
    vesselSelect.disabled = locked;
    const group = vesselChoiceGroups.find(entry => entry.select === vesselSelect);
    for (const { button } of group.buttons) button.disabled = locked;
  }

  function refresh() {
    const connected = connection === 'connected' && fresh();
    const busy = ['connected', 'hosting', 'connecting'].includes(connection);
    const title = tester ? text('협동 맵', 'Co-op maps', '協力マップ', '合作地图', 'Peta bersama')
      : text('블루투스 협동', 'Bluetooth co-op', 'Bluetooth協力プレイ', '蓝牙联机', 'Mode kooperatif Bluetooth');
    menuButton.lastElementChild.textContent = CoopTowControls.local('menu');
    inGameButton.textContent = room.querySelector('h2').textContent = title;
    inGameButton.hidden = !isActive();
    hostButton.lastElementChild.textContent = text('방 열기', 'Host room', 'ルーム作成', '创建房间', 'Buat ruang');
    guestButton.lastElementChild.textContent = text('방 참가', 'Join room', 'ルーム参加', '加入房间', 'Gabung');
    pickButton.lastElementChild.textContent = text('항로 선택', 'Choose stage', '航路選択', '选择航线', 'Pilih tahap');
    reconnectButton.lastElementChild.textContent = text('다시 연결', 'Reconnect', '再接続', '重新连接', 'Hubungkan lagi');
    settingsButton.lastElementChild.textContent = text('블루투스 설정', 'Bluetooth settings', 'Bluetooth設定', '蓝牙设置', 'Setelan Bluetooth');
    closeButton.lastElementChild.textContent = role ? text('연결 해제', 'Disconnect', '切断', '断开连接', 'Putuskan') : text('닫기', 'Close', '閉じる', '关闭', 'Tutup');
    hostButton.hidden = guestButton.hidden = busy || isActive();
    pickButton.hidden = !connected || role !== 'host';
    missionButton.hidden = !connected || role !== 'host' || !peerMissions;
    missionButton.lastElementChild.textContent = text('협동 전용 항로', 'Co-op missions', '協力専用航路', '合作专用航线', 'Misi bersama');
    reconnectButton.hidden = !role || busy;
    settingsButton.hidden = isActive();
    notice.textContent = connected
      ? role === 'host' ? text('연결됨. 기존 항로를 선택하세요.', 'Connected. Select an existing stage.', '接続済み。既存の航路を選択してください。', '已连接。请选择一条现有航线。', 'Terhubung. Pilih tahap yang tersedia.')
        : text('연결됨. 방장이 항로를 열면 함께 시작합니다.', 'Connected. Waiting for the host to select a stage.', '接続済み。ホストが航路を選ぶまでお待ちください。', '已连接。等待房主选择航线。', 'Terhubung. Menunggu tuan rumah memilih tahap.')
      : text(...words[connection]);
  }

  function showRoom() {
    if (tester) {
      catalog = true;
      StagePicker.open();
      return;
    }
    if (room.open) return;
    oldPause = paused;
    paused = true;
    refresh();
    room.showModal();
  }

  function link(nextRole) {
    if (!nextRole) return;
    role = nextRole;
    peerMissions = false;
    connection = nextRole === 'host' ? 'hosting' : 'connecting';
    peerReady = false;
    lastPacket = -Infinity;
    if (role === 'host') native.host();
    else native.join();
    refresh();
  }

  function clearPeer() {
    peer = shownPeer = null;
    peerStatus = 'playing';
    watchStart = 0;
    CoopPlayers.reset();
    CoopTowControls.reset();
    legacyPending = null;
    legacyAck = 0;
    guestTowReady = false;
    if (peerModel) peerModel.visible = false;
  }

  function leave() {
    const wasActive = isActive();
    match = 0;
    armed = catalog = false;
    CoopMission.clear();
    rejoining = false;
    role = '';
    connection = 'idle';
    clearPeer();
    delete s.coopContact;
    native.close();
    document.body.classList.remove('coop-stage-guest');
    lockVessel(false);
    room.close();
    refresh();
    if (wasActive) showHome();
  }
  room.addEventListener('cancel', event => { event.preventDefault(); leave(); });
  room.addEventListener('close', () => { if (!home.open && !$('stage-picker-dialog').open) paused = oldPause; });
  $('stage-picker-dialog').addEventListener('close', () => {
    if (catalog) { catalog = false; if (!tester) showRoom(); return; }
    if (armed && !match) { armed = false; showRoom(); }
  });

  const gameHome = showHome;
  showHome = function () {
    if (role) {
      match = 0;
      role = '';
      armed = catalog = false;
      CoopMission.clear();
      rejoining = false;
      clearPeer();
      delete s.coopContact;
      native?.close();
      document.body.classList.remove('coop-stage-guest');
      lockVessel(false);
      room.close();
      refresh();
    }
    gameHome();
  };
  $('result-home').onclick = showHome;
  const previousResume = $('retry-checkpoint').onclick;
  $('retry-checkpoint').onclick = function () {
    if (role !== 'guest' && previousResume.call(this) && isActive()) startHostStage();
  };

  function startHostStage() {
    const level = currentStage();
    peerSpawn = findPeerSpawn471(level, s, Stages.traffic(s, level));
    if (!peerSpawn) {
      armed = false;
      paused = true;
      showRoom();
      notice.textContent = text('이 위치에서 두 번째 배를 띄울 수 없습니다. 항로를 다시 선택하세요.',
        'There is no room for a second tug here. Select the stage again.');
      return;
    }
    match = ++sequence;
    calmPassage();
    oldPause = false;
    armed = peerReady = peerSeesTug = guestTowReady = false;
    towOwner = !CoopBargeTow.uses(s.barge) && s.barge?.connected ? 'host' : '';
    if (CoopBargeTow.uses(s.barge)) {
      s.barge.coopRig = CoopBargeTow.checkpoint(s.barge);
      CoopBargeTow.resolve(s.barge);
    }
    clearPeer();
    lockVessel(true);
    if (room.open) room.close();
    refresh();
  }

  function resetMissionMatch(id) {
    peerSpawn = CoopMission.get(id).spawns[1];
    peerReady = peerSeesTug = false;
    towOwner = '';
    oldPause = false;
    clearPeer();
    lockVessel(true);
    if (room.open) room.close();
  }

  function startMission(id, remoteMatch) {
    if (TugModel.waiting() || !CoopMission.get(id)) return false;
    if (tester) role = 'host';
    armed = catalog = false;
    CoopMission.select(id, role);
    launch = true;
    homeVessel.value = s.vesselType;
    try { beginMode('stage', id - 1); } finally { launch = false; }
    match = remoteMatch || ++sequence;
    resetMissionMatch(id);
    document.body.classList.toggle('coop-stage-guest', role === 'guest');
    StagePicker.closeCoop();
    followShip();
    refresh();
    return true;
  }

  function renderCatalog({ title, dismiss, cancel, progress, hint, grid, next }) {
    if (!catalog) return false;
    title.textContent = missionButton.lastElementChild.textContent;
    dismiss.textContent = cancel.textContent = text('닫기', 'Close', '閉じる', '关闭', 'Tutup');
    progress.textContent = '';
    hint.textContent = tester ? text('웹에서는 예인선 한 척으로 체험합니다. 두 명이 함께하려면 APK를 설치하세요.',
      'Try one tug here. Install the APK for two-player co-op.',
      'ウェブでは曳船1隻で体験できます。2人プレイにはAPKをインストールしてください。',
      '网页版可单船体验。双人合作请安装 APK。',
      'Coba satu kapal tunda di web. Pasang APK untuk bermain berdua.')
      : text('두 기기에서 각자 선택한 예인선으로 출항합니다.', 'Each phone uses its selected tug.', '各端末で選んだ曳船で出航します。', '每部手机使用各自选定的拖轮出航。', 'Setiap ponsel berangkat dengan kapal tunda yang dipilih.');
    next.hidden = true;
    grid.replaceChildren();
    for (const mission of CoopMission.stages) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'stage-picker-card';
      card.dataset.coopMission = mission.id;
      const name = document.createElement('strong'), brief = document.createElement('small');
      name.textContent = String(mission.id).padStart(2, '0') + ' / ' + CoopMission.local(mission.title);
      brief.textContent = CoopMission.local(mission.objective);
      card.append(name, brief);
      card.onclick = () => { if (tester || (fresh() && peerMissions && role === 'host')) startMission(mission.id); };
      grid.append(card);
    }
    return true;
  }

  const nextStageButton = $('next-stage'), normalNext = nextStageButton.onclick;
  nextStageButton.onclick = function () {
    if (!CoopMission.id()) {
      if (!independent() || peerCleared()) normalNext.call(this);
      return;
    }
    if (role === 'host' && gameStatus === 'cleared') startMission(CoopMission.id() + 1);
  };

  function startGuestStage(packet) {
    if (TugModel.waiting()) return false;
    if (packet.mission) return startMission(packet.mission, packet.match);
    CoopMission.clear();
    // Enter through the same stage setup, then move the guest clear of the host.
    launch = true;
    homeVessel.value = s.vesselType;
    try { beginMode('stage', packet.stage); } finally { launch = false; }
    Object.assign(s, { x: packet.spawn[0], y: packet.spawn[1], h: packet.spawn[2] });
    followShip();
    match = packet.match;
    calmPassage();
    oldPause = false;
    towOwner = '';
    peerSeesTug = false;
    clearPeer();
    lockVessel(true);
    document.body.classList.add('coop-stage-guest');
    if (room.open) room.close();
    refresh();
    return true;
  }

  const values = (object, fields) => fields.map(field => Math.round((object[field] || 0) * 1000) / 1000);
  const valid = (list, fields) => Array.isArray(list) && list.length === fields.length &&
    list.every(value => Number.isFinite(value) && Math.abs(value) < 1000000);
  const apply = (object, fields, list) => fields.forEach((field, i) => { object[field] = list[i]; });

  function receive(payload) {
    if (connection !== 'connected') return;
    let p;
    try { p = JSON.parse(payload); } catch { return; }
    if (p?.v !== version) {
      if (Number.isSafeInteger(p?.v)) {
        native.close();
        connection = 'mismatched';
        refresh();
      }
      return;
    }
    if (p.role !== (role === 'host' ? 'guest' : 'host') || !Number.isSafeInteger(p.match) || p.match < 0) return;
    if (p.mission !== undefined && (!Number.isInteger(p.mission) || !CoopMission.get(p.mission) || p.stage !== p.mission - 1)) return;
    peerMissions = p.missions === 1;
    peerPlayers = p.players === 1;
    if (p.match && (!Number.isInteger(p.stage) || !Stages.levels[p.stage] ||
        !Object.hasOwn(Physics.vessels, p.ship) || !valid(p.pose, poseFields))) return;
    if (role === 'guest' && p.match && p.match !== match &&
        (!valid(p.spawn, ['x', 'y', 'h']) || !startGuestStage(p))) return;
    lastPacket = performance.now();
    peerReady = Boolean(match && p.match === match && p.stage === stageIndex && (p.mission || 0) === CoopMission.id() && p.ready);
    peerPaused = Boolean(p.paused);
    peerSeesTug = p.seesTug === true;
    if (!peerReady) { refresh(); return; }

    if (peer?.type !== p.ship) shownPeer = null;
    peer = { type: p.ship };
    apply(peer, poseFields, p.pose);
    peerStatus = ['playing', 'cleared', 'failed'].includes(p.playerStatus) ? p.playerStatus : 'playing';
    if (peerPlayers) {
      delete s.coopContact;
      CoopPlayers.receive(p, role, s, peer, Boolean(canWorkWithPeer()), !paused && !blocked());
    } else {
      s.coopContact = peer;
    }

    const level = currentStage();
    const previousOwner = towOwner;
    if (role === 'guest') {
      const traffic = Stages.traffic(s, level);
      if (Array.isArray(p.fleet) && p.fleet.length === traffic.length && p.fleet.every(row => valid(row, fleetFields))) {
        traffic.forEach((ship, i) => apply(ship, fleetFields, p.fleet[i]));
        s.coopFleetSync = true;
      }
      towOwner = ['host', 'guest'].includes(p.tow) ? p.tow : '';
    }
    if (CoopMission.id()) CoopMission.receive(p);
    else if (level.barge) {
      const barge = Barge.ensure(s, level);
      if (role === 'host') {
        const command = p.bargeAction;
        if (Array.isArray(command) && command[0] === legacyAck + 1 && legacyActions.includes(command[1]) && ends.includes(command[2])) {
          legacyAck = command[0];
          if (!paused && !blocked() && !peerPaused) actLegacy(command[1], 'guest', { ...peer, barge }, level, command[2]);
        }
      } else {
        if (legacyPending && p.bargeAck === legacyPending[0]) {
          legacyAck = p.bargeAck;
          legacyPending = null;
        }
        if (CoopBargeTow.uses(barge)) {
          const lines = unpackRig(p.bargeRig);
          if (lines) barge.coopRig = lines;
          if (valid(p.barge, bargeFields)) apply(barge, bargeFields, p.barge);
          if (CoopBargeTow.resolve(barge)) finishBargeTow(barge);
          if (peerStatus === 'cleared' && gameStatus === 'playing') {
            won = true;
            gameStatus = 'cleared';
            s.power = [0, 0];
          }
        } else if (!towOwner) {
          barge.connected = false;
        }
      }
      if (role === 'host' && towOwner === 'guest' && p.tow === 'guest') guestTowReady = true;
      const fromOwner = role === 'guest' ? towOwner !== 'guest' || previousOwner !== 'guest' : towOwner === 'guest' && guestTowReady;
      if (!CoopBargeTow.uses(barge) && fromOwner && valid(p.barge, bargeFields)) {
        apply(barge, bargeFields, p.barge);
        barge.connected = Boolean(towOwner) && !p.broken;
        if (p.broken && gameStatus === 'playing') {
          barge.ropeBroken = true;
          barge.ropeBrokenAt ||= Date.now();
          barge.tensionPeak = Math.max(barge.tension, CoopScenarioData.physics.towLimit);
          s.power = [0, 0];
          failReason = 'towline';
          gameStatus = 'failed';
        }
      }
    }
    if (rejoining && room.open) {
      rejoining = false;
      room.close();
    }
    refresh();
  }

  const legacyActions = ['connect', 'release', 'heave', 'pay'];
  const { stern, ends, packRig, unpackRig } = CoopScenarioData.physics;
  const cargoRole = () => isActive() ? role : 'host';

  function calmPassage() {
    // Also keep ordinary stages calm when the two players launch them together.
    tidalCurrent.mode = 'none';
    Object.assign(weather, { mode: 1, speed: 3, startSpeed: 3, targetSpeed: 3 });
    s.coopCurrentKn = 0;
  }

  function pickupReady(ship, barge, distance, angle) {
    const { touching, alongside, withinPickupSpeed } = CoopScenarioData.physics;
    return !barge.connected && distance < 6 && angle < Math.PI / 9 &&
      withinPickupSpeed(ship.vx - barge.vx, ship.vy - barge.vy) &&
      touching(barge, alongside(ship));
  }

  function legacyEndInUse(who, end) {
    if (CoopMission.id()) return false;
    if (CoopBargeTow.uses(s.barge)) return Boolean(CoopBargeTow.lineFor(s.barge, who, end)?.attached);
    return end === stern && towOwner === who && !!s.barge?.connected;
  }

  function actLegacy(action, who, ship, level, end = stern) {
    const barge = ship.barge;
    if (!barge || gameStatus !== 'playing') return false;
    if (action === 'connect' && isActive() && CoopPlayers.endInUse(who, end)) return false;
    if (CoopBargeTow.uses(barge)) return CoopBargeTow.command(barge, action, who, ship, end);
    if (end !== stern) return false;
    if (action === 'connect' && !towOwner && originalConnect(ship, level)) {
      towOwner = who;
      return true;
    }
    if (action !== 'release' || !barge.connected || (isActive() && towOwner !== who)) return false;
    barge.connected = false;
    barge.tension = 0;
    towOwner = '';
    guestTowReady = false;
    return true;
  }

  function commandLegacy(action, end = stern) {
    if (paused || blocked() || legacyPending || gameStatus !== 'playing') return false;
    if (cargoRole() === 'host') return actLegacy(action, 'host', s, currentStage(), end);
    if (action === 'connect') s.power = [0, 0];
    legacyPending = [legacyAck + 1, action, end];
    return false;
  }

  function legacyControl(end) {
    const barge = s.barge;
    if (!barge) return null;
    const who = cargoRole();
    if (CoopBargeTow.uses(barge)) return CoopBargeTow.control(barge, who, s, end, !!legacyPending);
    if (end !== stern) return null;
    if (barge.connected) {
      const owned = !isActive() || towOwner === who;
      return { key: owned ? 'release' : 'remote', disabled: !owned || !!legacyPending };
    }
    return { key: 'barge', disabled: !!legacyPending || !Barge.status(s, currentStage()).ready };
  }

  function finishBargeTow(barge) {
    if (gameStatus !== 'playing') return;
    barge.ropeBroken = true;
    barge.ropeBrokenAt = Date.now();
    s.power = [0, 0];
    gameStatus = 'failed';
    failReason = 'towline';
  }

  Barge.connect = function (ship, level) {
    if (ship !== s) return originalConnect(ship, level);
    if (CoopMission.id()) { CoopMission.request(); return false; }
    if (CoopBargeTow.uses(Barge.ensure(ship, level))) {
      for (const end of [stern, ends[0]]) {
        const choice = legacyControl(end);
        if (choice?.key === 'barge' && !choice.disabled && (!isActive() || !CoopPlayers.endInUse(role, end))) {
          return commandLegacy('connect', end);
        }
      }
      return false;
    }
    return commandLegacy('connect');
  };

  function releaseClearedTow(barge) {
    if (role !== 'host' || !barge || !independent() || !towOwner) return;
    if (towOwner === 'host' ? clearedBoat() : peerCleared()) {
      barge.connected = false;
      towOwner = '';
      guestTowReady = false;
    }
  }

  function send() {
    if (connection !== 'connected') return;
    const packet = { v: version, role, match, missions: 1, players: 1 };
    if (match) {
      const level = currentStage();
      const barge = Barge.ensure(s, level);
      releaseClearedTow(barge);
      Object.assign(packet, {
        stage: stageIndex, ship: s.vesselType, pose: values(s, poseFields),
        ready: !TugModel.waiting(), seesTug: !!hasModel(), paused: (paused || room.open) && (gameStatus === 'playing' || (role === 'host' && watching())),
        tow: towOwner
      });
      if (role === 'host') Object.assign(packet, {
        spawn: values(peerSpawn, ['x', 'y', 'h']),
        fleet: Stages.traffic(s, level).map(ship => values(ship, fleetFields))
      });
      if (barge && role === 'host') {
        packet.bargeAck = legacyAck;
        if (CoopBargeTow.uses(barge)) packet.bargeRig = packRig(CoopBargeTow.lines(barge));
      }
      if (barge && role === 'guest' && legacyPending) packet.bargeAction = legacyPending;
      if (barge && (CoopBargeTow.uses(barge) ? role === 'host' :
          towOwner === role || (role === 'host' && !guestTowReady))) {
        packet.barge = values(barge, bargeFields);
        packet.broken = !!barge.ropeBroken;
      }
    }
    if (match && CoopMission.id()) CoopMission.packet(packet);
    if (match && peerPlayers) {
      packet.playerStatus = gameStatus;
      const operating = Boolean(canWorkWithPeer());
      if (!operating) CoopPlayers.stop();
      CoopPlayers.send(packet, role, operating);
    }
    native.send(JSON.stringify(packet));
  }

  function preparePeer() {
    if (!peer || home.open || !fresh() || !peerReady || peerCleared()) {
      if (peerModel) peerModel.visible = false;
      return null;
    }
    if (peerModel?.userData.coopType !== peer.type) {
      if (peerModel) peerModel.visible = false;
      if (pendingModel) return;
      const type = peer.type;
      pendingModel = TugModel.loadPeer471(type).then(hull => {
        if (peerModel) { scene.remove(peerModel); disposeTree(peerModel); }
        peerModel = new THREE.Group();
        peerModel.name = 'Bluetooth player tug';
        peerModel.userData.coopType = type;
        peerModel.add(hull);
        peerModel.visible = false;
        scene.add(peerModel);
      }).catch(error => {
        console.error('Bluetooth tug model:', error);
      }).finally(() => { pendingModel = null; });
      return;
    }
    shownPeer ||= { ...peer, width: 11, length: 28 };
    for (const field of ['x', 'y', 'vx', 'vy', 'w']) shownPeer[field] += (peer[field] - shownPeer[field]) * .24;
    shownPeer.h += Physics.wrap(peer.h - shownPeer.h) * .24;
    return shownPeer;
  }

  window.StageCoop = {
    active: isActive, blocked, renderCatalog, legacyEndInUse, pickupReady,
    canOpenTow: index => armed && role === 'host' && fresh() && !!Stages.levels[index]?.barge,
    drawBargeChart(ctx, X, Y, line, circle) {
      const barge = s.barge;
      if (!CoopBargeTow.uses(barge)) return false;
      const other = isActive() && fresh() ? shownPeer || peer : null;
      const boats = cargoRole() === 'guest' ? [other, s] : [s, other];
      CoopBargeTow.drawChart(barge, boats, ctx, X, Y, line, circle);
      return true;
    },
    mission: CoopMission.id, level: CoopMission.level,
    beforeLoad() { if (!launch && CoopMission.id()) CoopMission.clear(); },
    preparePeer,
    watching,
    waitingForPeer: () => independent() && !peerCleared(),
    spectatorClock() {
      if (!watching()) { watchStart = 0; return undefined; }
      const now = performance.now() * .001;
      if (!watchStart) watchStart = now;
      return s.time + now - watchStart;
    },
    localCleared: clearedBoat,
    drawPeer(visual) {
      if (visual) {
        Ocean.floatPeer(peerModel, visual);
        peerModel.visible = true;
      }
      CoopMission.draw(player, visual ? peerModel : null, visual);
      const cargo = !home.open && s.barge;
      const remoteModel = visual ? peerModel : null;
      const towTug = !isActive() || towOwner === role ? player : remoteModel;
      if (CoopBargeTow.uses(cargo)) {
        CoopTowView.drawBarge(null, null, null);
        CoopBargeTow.draw(cargo, cargoRole() === 'guest' ? [remoteModel, player] : [player, remoteModel], bargeModel);
      } else {
        CoopBargeTow.draw(null, [], null);
        CoopTowView.drawBarge(towTug, bargeModel, cargo);
      }
      const operating = Boolean(canWorkWithPeer() && fresh() && peerReady && !home.open);
      CoopPlayers.notice(
        role === 'guest' && isActive() && peerReady && fresh() && peerPaused && !room.open && !home.open, watching());
      CoopPlayers.draw(role, player, operating && visual ? peerModel : null);
      CoopTowControls.render({
        visible: !home.open && !clearedBoat() && (isActive() || Boolean(s.barge)),
        operating: operating || (tester && !!CoopMission.id()) || (!isActive() && Boolean(s.barge)),
        blocked: paused || blocked() || gameStatus !== 'playing',
        playerChoice: end => operating ? CoopPlayers.control(role, s, peer, end) : null,
        peerAlongside: operating && CoopScenarioData.physics.touching(CoopScenarioData.physics.alongside(s),
          CoopScenarioData.physics.alongside(peer)),
        cargoChoice: CoopMission.id() ? CoopMission.control : legacyControl,
        reserved: end => operating && CoopPlayers.endInUse(role, end),
        load: end => isActive() ? CoopPlayers.load(role, end) : null,
        playerAction: (action, end) => CoopPlayers.command(action, role, s, peer, end),
        cargoAction: (action, end) => CoopMission.id() ? CoopMission.command(action, end) : commandLegacy(action, end)
      });
    },
    blocksReset: () => isActive() && role === 'guest' && !launch,
    reset() {
      const id = CoopMission.id();
      if (id) {
        CoopMission.start(s);
        if (!launch && role === 'host') { match = ++sequence; resetMissionMatch(id); }
      } else if (role === 'host' && (armed || match) && playMode === 'stage') startHostStage();
    },
    towVessel(ship) { return towOwner && towOwner !== role && peer ? shownPeer || peer : ship; },
    towModel() { return towOwner && towOwner !== role ? peerModel : player; },
    tick(ship, level, fleet) {
      if (CoopMission.id()) {
        CoopMission.tick(ship, level, fleet, peer);
        if (canWorkWithPeer()) CoopPlayers.tick(role, ship, peer);
        return;
      }
      const barge = ship.barge;
      if (CoopBargeTow.uses(barge)) {
        const broken = CoopBargeTow.tick(barge, ship, isActive() ? peer : null, cargoRole(),
          () => Pilot.tick(ship, level, fleet, weather, training ? 'none' : tidalCurrent.mode));
        if (broken) finishBargeTow(barge);
        if (canWorkWithPeer()) CoopPlayers.tick(role, ship, peer);
        return;
      }
      if (!isActive()) {
        Pilot.tick(ship, level, fleet, weather, training ? 'none' : tidalCurrent.mode);
        return;
      }
      // The controlling phone advances the rigid alongside mode.
      const shared = barge && (towOwner ? towOwner !== role : role === 'guest');
      if (shared) {
        const { x, y, h, vx, vy, w, connected, integrity, tension, lastHit, contact, angular, reportedHit } = barge;
        barge.connected = false;
        Pilot.tick(ship, level, fleet, weather, tidalCurrent.mode);
        Object.assign(barge, { x, y, h, vx, vy, w, connected, integrity, tension, lastHit, contact, angular, reportedHit });
      } else {
        // The original rigid side-tow solver expects 14.5 m centre spacing.
        // Keep that offset inside its tick only. The rendered 11 m and 14 m
        // hulls meet at 12.5 m plus a 10 cm fender.
        const alongside = barge?.connected && barge.mode === 'side';
        if (alongside) Object.assign(barge, Barge.point(ship, barge.side * 14.5, -3));
        Pilot.tick(ship, level, fleet, weather, tidalCurrent.mode);
        if (alongside) Object.assign(barge, Barge.point(ship, barge.side * 12.6, -3));
      }
      if (canWorkWithPeer()) CoopPlayers.tick(role, ship, peer);
    }
  };

  window.tugCoopEvent = (kind, payload) => {
    if (!role) return;
    if (kind === 'packet') { receive(payload); return; }
    if (kind !== 'status' || !Object.hasOwn(words, payload)) return;
    if (payload === 'idle' && connection !== 'connected') return;
    connection = payload;
    lastPacket = -Infinity;
    peerReady = false;
    if (isActive() && !['connecting', 'connected', 'hosting'].includes(payload)) {
      rejoining = true;
      showRoom();
    }
    refresh();
  };
  if (native) addEventListener('pagehide', () => native.close());
  if (native) setInterval(() => {
    send();
    if (room.open) refresh();
  }, 100);
  I18n.onChange(refresh);
  refresh();
})();
