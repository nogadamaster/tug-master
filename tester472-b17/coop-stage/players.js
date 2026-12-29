(() => {
  'use strict';

  const maths = window.CoopPlayerPhysics;
  const physics = window.CoopScenarioData.physics;
  const labels = {
    pause: ['일시정지 · 방장 재개 대기', 'Paused by host', 'ホストが一時停止中', '房主已暂停', 'Dijeda oleh tuan rumah'],
    watching: ['관전 중 · 상대 선박 운항', 'Watching the other tug', '相手の曳船を観戦中', '正在观战对方拖船', 'Menonton kapal tunda rekan']
  };
  const local = key => TugNavigation.select(...labels[key]);
  const status = document.createElement('div');
  status.id = 'coop-player-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  status.dataset.noI18n = '';
  document.body.append(status);

  const hosts = ['host', 'guest'];
  const endFor = (role, line) => role === 'host' ? line.a : line.b;
  let request = null, rig = null, ack = 0, pending = null, touching = false, damage = 0, receivedDamage = 0;
  let rope = null;
  const actions = new Set(['request', 'cancel', 'connect', 'release', 'heave', 'pay']);
  const activeRig = () => rig && !rig.broken;

  function reset() {
    stop();
    rig = null; ack = 0; pending = null; damage = 0; receivedDamage = 0;
    status.hidden = true;
    if (rope) rope.visible = false;
  }

  function stop() {
    request = null;
    if (activeRig()) rig = null;
    touching = false;
    if (rope) rope.visible = false;
  }

  function endInUse(role, end) {
    return (activeRig() && endFor(role, rig) === end) || (request?.from === role && request.end === end);
  }

  function berthInUse(role, end) {
    return CoopMission.endInUse(role, end) || StageCoop.legacyEndInUse(role, end);
  }

  function findRig(role, end, host, guest) {
    if (berthInUse(role, end) || berthInUse(request.from, request.end)) return null;
    const [a, b] = role === 'host' ? [end, request.end] : [request.end, end];
    return maths.findTow(host, guest, [a], [b]);
  }

  function act(action, who, end, host, guest) {
    if (!guest) return;
    if (action === 'request' && !request && !activeRig() && !berthInUse(who, end)) request = { from: who, end };
    if (action === 'cancel' && request?.from === who && request.end === end) request = null;
    if (action === 'connect' && request && request.from !== who && !activeRig()) {
      const line = findRig(who, end, host, guest);
      if (line) { rig = { ...line, owner: who }; request = null; }
    }
    if (activeRig() && rig.owner === who && endFor(who, rig) === end) {
      if (action === 'release') rig = null;
      if (action === 'heave' || action === 'pay') rig.length = physics.winch(action, rig.length, maths.minLength, maths.maxLength);
    }
  }

  function send(packet, role, operating) {
    if (role === 'host') {
      if (rig?.broken && Date.now() >= rig.brokenUntil) rig = null;
      packet.playerTow = { ask: operating && request ? [request.from, request.end] : null, ack, damage,
        rig: rig && [rig.a, rig.b, rig.length, rig.tension, rig.owner, +!!rig.broken] };
    } else if (pending) {
      packet.playerAction = pending;
    }
  }

  function receive(packet, role, ship, peer, operating, allowCommands) {
    if (role === 'host') {
      const command = packet.playerAction;
      if (Array.isArray(command) && command.length === 3 && command[0] === ack + 1 &&
          actions.has(command[1]) && physics.ends.includes(command[2])) {
        ack = command[0];
        if (operating && allowCommands) act(command[1], 'guest', command[2], ship, peer);
      }
      return;
    }
    const tow = packet.playerTow;
    if (!tow || !Number.isSafeInteger(tow.ack) ||
        tow.ack < 0 || !Number.isFinite(tow.damage) || tow.damage < 0 || tow.damage > 10000) return;
    if (pending && tow.ack >= pending[0]) pending = null;
    ack = Math.max(ack, tow.ack);
    if (tow.damage > receivedDamage) {
      ship.integrity = Math.max(0, ship.integrity - (tow.damage - receivedDamage));
      receivedDamage = tow.damage;
    }
    const ask = tow.ask;
    request = operating && Array.isArray(ask) && hosts.includes(ask[0]) && physics.ends.includes(ask[1])
      ? { from: ask[0], end: ask[1] } : null;
    const r = tow.rig;
    rig = Array.isArray(r) && r.length === 6 && physics.ends.includes(r[0]) && physics.ends.includes(r[1]) &&
      Number.isFinite(r[2]) && r[2] >= maths.minLength && r[2] <= maths.maxLength &&
      Number.isFinite(r[3]) && r[3] >= 0 && hosts.includes(r[4]) && [0, 1].includes(r[5]) && (operating || r[5])
      ? { a: r[0], b: r[1], length: r[2], tension: r[3], owner: r[4], broken: r[5] === 1 } : null;
  }

  function tick(role, ship, peer) {
    const boats = role === 'host' ? [ship, peer] : [peer, ship];
    const i = role === 'host' ? 0 : 1;
    const contact = maths.push(...boats, touching);
    touching = contact.touching;
    physics.applyReaction(ship, contact.reactions[i]);
    if (role === 'host' && contact.damage) {
      ship.integrity = Math.max(0, ship.integrity - contact.damage);
      damage += contact.damage;
    }
    if (!activeRig()) return;
    const load = maths.tow(...boats, rig, role === 'host');
    if (!load) {
      // A parted player line never changes a hull or a mission result.
      if (role === 'host') Object.assign(rig, { broken: true, brokenUntil: Date.now() + 5000 });
      return;
    }
    physics.applyReaction(ship, load[i]);
  }

  function notice(hostPaused, watching) {
    status.hidden = !hostPaused && !watching;
    if (!status.hidden) {
      const message = local(hostPaused ? 'pause' : 'watching');
      if (status.textContent !== message) status.textContent = message;
    }
  }

  function control(role, ship, peer, end) {
    if (activeRig()) return endFor(role, rig) === end
      ? { key: rig.owner === role ? 'release' : 'remote', line: rig, disabled: !!pending || rig.owner !== role,
        min: maths.minLength, max: maths.maxLength }
      : null;
    if (!request) return { key: 'request', disabled: !!pending };
    if (request.from === role) return request.end === end ? { key: 'cancel', disabled: !!pending } : null;
    const boats = role === 'host' ? [ship, peer] : [peer, ship];
    return { key: 'accept', incoming: true, disabled: !!pending || !findRig(role, end, ...boats) };
  }

  function command(action, role, ship, peer, end) {
    if (pending) return;
    if (role === 'host') act(action, role, end, ship, peer);
    else pending = [ack + 1, action, end];
  }

  function draw(role, localHull, peerHull) {
    if (!activeRig() || !peerHull) { if (rope) rope.visible = false; return; }
    rope ||= CoopTowView.create('Player towline');
    const a = CoopTowView.anchor(localHull, 0, endFor(role, rig));
    const b = CoopTowView.anchor(peerHull, 0, endFor(role === 'host' ? 'guest' : 'host', rig));
    CoopTowView.draw(rope, a, b, rig);
  }

  window.CoopPlayers = { reset, stop, send, receive, tick, notice, control, command, draw, endInUse,
    load: (role, end) => rig && endFor(role, rig) === end ? rig : null };
})();
