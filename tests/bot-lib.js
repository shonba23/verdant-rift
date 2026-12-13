// In-page bot: drives the real game simulation (WorldStreamer.update at the engine's 120 Hz
// fixed step) without waiting on rendering. Injected by tests/bot.mjs.
window.bot = (() => {
  const E = window.verdantRift, W = E.world, P = E.player, I = E.input;
  const FIXED = 1 / 120, EYE = 1.62;
  const log = [];
  let nTicks = 0;
  const state = { sneak: false, deaths: [] };
  const _origDamage = P.takeDamage.bind(P);
  let _lastDmgLog = 0;
  P.takeDamage = (amt, w, src) => {
    if (nTicks - _lastDmgLog > 60) { console.log('[bot] DAMAGE ' + amt + ' from ' + src + ' at ' + JSON.stringify(P.position.toArray().map((v, i) => +(v - [base.x, base.y, base.z][i]).toFixed(2))) + ' hp ' + Math.round(P.hp)); _lastDmgLog = nTicks; }
    return _origDamage(amt, w, src);
  };
  const _origRespawn = P._respawnAtWayshrine.bind(P);
  P._respawnAtWayshrine = (w, reason) => {
    state.deaths.push({ reason, at: P.position.toArray().map((v, i) => +(v - [base.x, base.y, base.z][i]).toFixed(2)) });
    console.log('[bot] DEATH ' + reason + ' at ' + JSON.stringify(state.deaths[state.deaths.length - 1].at));
    return _origRespawn(w, reason);
  };
  // Virtual clock: wall-clock based cooldowns (e.g. rift transit) must see simulated time pass.
  const realNow = performance.now.bind(performance); let virtMs = 0;
  performance.now = () => realNow() + virtMs;
  const zoneIdx = () => W.activeZone?.zoneIndex;
  const origin = () => W.activeZone?.origin || { x: 0, y: 0, z: 0 };
  // Coordinates in solve scripts are zone-local; o() converts to world space for the *current* zone.
  let base = { x: 0, y: 0, z: 0 };
  const wx = (x, y, z) => ({ x: x + base.x, y: y + base.y, z: z + base.z });

  function clearInputs() {
    I.moveForward = 0; I.moveStrafe = 0; I.lookYawDelta = 0; I.lookPitchDelta = 0;
    I.swayDeltaX = 0; I.swayDeltaY = 0; I.rotateWheelStep = 0; I.rotateAxis = 0;
    I.jumpPressed = false; I.interactPressed = false; I.riftPrimaryPressed = false; I.riftSecondaryPressed = false;
  }
  function tick(opts = {}, first = true) {
    clearInputs();
    I.moveForward = opts.f || 0; I.moveStrafe = opts.s || 0;
    if (first) { I.jumpPressed = !!opts.jump; I.rotateWheelStep = opts.wheel || 0; }
    P._rawLookDt = FIXED;
    virtMs += FIXED * 1000;
    E._simElapsed += FIXED;
    E.saveSystem.addPlaytime(FIXED);
    W.update(FIXED, E._simElapsed);
    clearInputs();
    if ((++nTicks & 1) === 0) E.scene.updateMatrixWorld(); // a real 60 fps render does this every frame
  }
  function step(n = 1, opts = {}) { for (let i = 0; i < n; i++) tick(opts, i === 0); return info(); }
  function wait(sec) { return step(Math.round(sec * 120)); }
  function face(x, y, z, local = true) {
    const p = local ? wx(x, y, z) : { x, y, z };
    const dx = p.x - P.position.x, dz = p.z - P.position.z, dy = p.y - (P.position.y + EYE);
    P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw;
    P.pitch = Math.max(-Math.PI * 0.485, Math.min(Math.PI * 0.485, Math.atan2(dy, Math.hypot(dx, dz))));
    P._targetPitch = P.pitch; P.syncCamera();
  }
  function walkTo(x, z, opts = {}) {
    const tol = opts.tol ?? 0.35, max = Math.round((opts.maxSec ?? 12) * 120 * ((opts.sneak ?? state.sneak) ? 12 : 1));
    for (let i = 0; i < max; i++) {
      const p = wx(x, 0, z);
      const dx = p.x - P.position.x, dz = p.z - P.position.z, d = Math.hypot(dx, dz);
      if (d < tol) return { ok: true, ...info() };
      P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw;
      if (opts.pitch !== undefined) P.pitch = opts.pitch;
      // Sneak mode (Stalker Blooms): 0.05 s bursts, then freeze 0.2 s so the lock timer never reaches 0.28 s.
      const sneaking = opts.sneak ?? state.sneak;
      const on = !sneaking || (i % 50) < 4;
      tick({ f: on ? (opts.slow && d < 1.2 ? Math.max(0.25, d / 1.2) : 1) : 0, jump: opts.jump && i % 50 === 0 });
      if (opts.until && opts.until()) return { ok: true, ...info() };
    }
    return { ok: false, ...info() };
  }
  function fire(color, x, y, z) {
    face(x, y, z);
    const ok = P.fireRift(color, W);
    const r = color === 'green' ? W.primaryRift : W.secondaryRift;
    return { ok, rift: r ? r.position.toArray().map(v => +(v - 0).toFixed(2)) : null };
  }
  function ray(x, y, z) {
    face(x, y, z);
    const rc = P._raycaster, dir = new P.position.constructor();
    P.camera.getWorldDirection(dir); rc.set(P.camera.position, dir); rc.far = 90;
    const hits = rc.intersectObjects(W.physics.getAllRaycastMeshes(), false).slice(0, 4);
    return hits.map(h => ({ d: +h.distance.toFixed(2), pt: h.point.toArray().map(v => +v.toFixed(2)), ud: Object.entries(h.object.userData).filter(([k,v]) => typeof v !== "object").map(([k,v]) => k + "=" + v).join(" "), name: h.object.name, type: h.object.type }));
  }
  function interact(x, y, z) { if (x !== undefined) face(x, y, z); P.toggleInteract(W); return info(); }
  // Carry the held item to within reach of (x, z) and set it down there.
  function settle(maxSec = 3) { for (let i = 0; i < maxSec * 120 && !(P.grounded && Math.hypot(P.velocity.x, P.velocity.z) < 0.2); i++) tick({}, false); }
  function dropAt(x, z, y = 0, standOff = 1.95) {
    const item = P.heldCube;
    for (let attempt = 0; attempt < 2; attempt++) {
      const t = wx(x, y, z);
      const dx = P.position.x - t.x, dz = P.position.z - t.z, d = Math.hypot(dx, dz) || 1;
      walkTo(x + (dx / d) * standOff, z + (dz / d) * standOff, { maxSec: 10, tol: 0.2 });
      settle();
    }
    // Aim so the 2.1 m hold point sits right above the target, then let go.
    const eyeLocalY = P.position.y - base.y + EYE;
    const hd = Math.hypot(P.position.x - wx(x, 0, z).x, P.position.z - wx(x, 0, z).z);
    face(x, eyeLocalY - Math.sqrt(Math.max(0.05, 2.1 * 2.1 - hd * hd)) + 0.5, z);
    for (let i = 0; i < 60; i++) tick({}, false);
    interact();
    wait(1.2);
    const p = item ? item.position : null;
    return { item: p && p.toArray().map((v, i) => +(v - [base.x, base.y, base.z][i]).toFixed(2)), ...info() };
  }
  function grab(x, y, z) {
    interact(x, y + 0.3, z); if (P.heldCube) return true;
    for (const standOff of [1.6, 1.2, 2.2]) {
      const t = wx(x, 0, z);
      const dx = P.position.x - t.x, dz = P.position.z - t.z, d = Math.hypot(dx, dz) || 1;
      walkTo(x + (dx / d) * standOff, z + (dz / d) * standOff, { maxSec: 10, tol: 0.25 });
      step(20); interact(x, y + 0.3, z);
      if (P.heldCube) return true;
    }
    return false;
  }
  // Step off a ledge toward (x, z) at a gentle speed, then let go of the controls and fall.
  function plunge(x, z, speed = 0.4, maxSec = 4) {
    const startY = P.position.y;
    for (let i = 0; i < maxSec * 120; i++) {
      const p = wx(x, 0, z);
      if (P.position.y < startY - 0.3) break;
      P.yaw = Math.atan2(-(p.x - P.position.x), -(p.z - P.position.z)); P._targetYaw = P.yaw;
      tick({ f: speed });
    }
    const y0 = P.position.y;
    for (let i = 0; i < maxSec * 120; i++) {
      // Air-steer: aim velocity at the target (simple P-controller), like a player nudging WASD mid-fall.
      const p = wx(x, 0, z);
      const wantX = (p.x - P.position.x) * 2.5 - P.velocity.x, wantZ = (p.z - P.position.z) * 2.5 - P.velocity.z;
      const mag = Math.hypot(wantX, wantZ);
      let f = 0, st = 0;
      if (mag > 0.15) {
        const yaw = P.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        f = (wantX * fx + wantZ * fz) / mag * Math.min(1, mag / 2); st = (wantX * rx + wantZ * rz) / mag * Math.min(1, mag / 2);
      }
      tick({ f, s: st });
      if (P.position.y > y0 + 0.5 || (P.grounded && i > 10)) break;
    }
    return info();
  }
  // Coast with no input until grounded again (after a fling).
  function coast(maxSec = 6) { for (let i = 0; i < maxSec * 120; i++) { tick({}); if (P.grounded && i > 10) break; } settle(); return info(); }
  // Chase a moving target (e.g. a shuttle) for maxSec, re-aiming every tick.
  function chase(getXZ, maxSec = 1, opts = {}) {
    for (let i = 0; i < maxSec * 120; i++) {
      const [x, z] = getXZ(); const p = wx(x, 0, z);
      const dx = p.x - P.position.x, dz = p.z - P.position.z, d = Math.hypot(dx, dz);
      if (d < (opts.tol ?? 0.3) && P.grounded) return true;
      P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw;
      tick({ f: Math.min(1, d), jump: opts.jump && i === 0 });
    }
    return false;
  }
  function info() {
    const z = W.activeZone;
    return {
      zone: zoneIdx(),
      zones: W.zones.map(q => q.zoneIndex),
      pos: P.position.toArray().map(v => +v.toFixed(2)),
      local: P.position.toArray().map((v, i) => +(v - [base.x, base.y, base.z][i]).toFixed(2)),
      vel: P.velocity.toArray().map(v => +v.toFixed(2)),
      grounded: P.grounded, hp: Math.round(P.hp),
      held: P.heldCube ? (P.heldCube.isPrism ? 'prism' : 'relic') : null,
      exitOpen: z?.exitDoor ? z.exitDoor.isActive : null,
      buttons: W.buttons.filter(b => b.zoneId === z?.zoneId).map(b => b.channelId + ':' + (b.isActive ? 1 : 0)).join(','),
      receivers: W.receivers.filter(b => b.zoneId === z?.zoneId).map(b => b.channelId + ':' + (b.isActive ? 1 : 0)).join(','),
      rifts: [W.primaryRift, W.secondaryRift].map(r => r ? r.position.toArray().map(v => +v.toFixed(1)).join('/') : '-').join(' '),
    };
  }
  function start(zone) {
    E.saveSystem.unlockAllChapters();
    E.polish?.cinematic?.stopImmediate?.();
    E.startAtZone(zone);
    E.state = 'bot'; // engine loop keeps rendering but stops stepping the simulation
    rebase();
    E.scene.updateMatrixWorld(true);
    return info();
  }
  function rebase() { const o = origin(); base = { x: o.x, y: o.y, z: o.z }; return base; }
  function entities() {
    const z = W.activeZone; const f = l => l.filter(e => e.zoneId === z.zoneId).map(e => ({ cls: e.constructor.name, p: e.position.toArray().map((v, i) => +(v - [base.x, base.y, base.z][i]).toFixed(2)), ch: e.channelId || e.requiredChannels?.join('+') }));
    return { cubes: f(W.cubes), prisms: f(W.prisms), buttons: f(W.buttons), receivers: f(W.receivers), emitters: f(W.emitters), doors: f(W.doors), turrets: f(W.turrets), domes: f(W.chronosDomes), currents: f(W.aetherCurrents), plates: f(W.faithPlates), platforms: f(W.platforms), bridges: f(W.bridges), wayshrines: f(W.wayshrines), lore: f(W.loreMonoliths), exit: z.exitDoor && { p: z.exitDoor.position.toArray(), ch: z.exitDoor.requiredChannels }, exitAnchor: z.exitAnchor.toArray() };
  }
  const pause = (ms = 400) => new Promise(r => setTimeout(r, ms));
  return { tick, state, chase, plunge, coast, settle, dropAt, grab, pause, ray, step, wait, face, walkTo, fire, interact, info, start, rebase, entities, E, W, P, wx, log };
})();
'bot ready';
