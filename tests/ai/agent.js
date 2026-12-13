// AI playtester, part 2: the "player". It knows the rules a player learns in the tutorial
// (relics go on pedestals, beams light receivers, prisms turn beams, rifts link two white
// Moonstone surfaces, Blooms shoot you if you move in their sight, launch pads throw you),
// but it has NO per-level solution. Each loop it looks at the level as it is now, picks the
// most promising thing to try, tries it with the normal controls, and writes down what happened.
window.ai = (() => {
  const B = window.bot, W = B.W, P = B.P, E = B.E, N = window.aiNav;
  const V3 = P.position.constructor;
  const EYE = 1.62;

  const badShuttles = new Set(), powerCount = new Map(), danger = new Set();
  let rep, nav, zid, zoneIdx, visited = new Set(), fails = new Map(), learned = [], ticks = 0, t0 = 0, lastLog = '';
  const now = () => +(E._simElapsed - t0).toFixed(1);
  const fmt = v => '(' + [v.x, v.y, v.z].map((q, i) => +(q - [base().x, base().y, base().z][i]).toFixed(1)).join(', ') + ')';
  const base = () => W.activeZone?.origin || { x: 0, y: 0, z: 0 };
  function note(kind, msg) {
    if (msg === lastLog) return; lastLog = msg;
    if (kind === 'progress') { for (const k of [...fails.keys()]) if (!k.startsWith('rift ')) fails.delete(k); badShuttles.clear(); } // the level changed: worth retrying
    rep.events.push({ t: now(), kind, msg });
    console.log('[bot] AI ' + now() + 's ' + kind + ': ' + msg);
  }
  const skey = n => n ? Math.round(n.x * 2) + ',' + Math.round(n.z * 2) + ',' + Math.round(n.y * 4) : '';
  const tick = (o = {}) => { B.tick(o); ticks++; };
  const inZone = l => l.filter(e => e.zoneId === zid);
  const failKey = k => fails.get(k) || 0;
  const fail = (k, why) => { fails.set(k, failKey(k) + 1); note('fail', k + ': ' + why); };

  // ---------------------------------------------------------------- senses
  const blooms = () => inZone(W.turrets).filter(b => !b.tipped && !b.disabled);
  const watched = () => blooms().some(b => b.state !== 'idle');
  const maxLock = () => Math.max(0, ...blooms().map(b => b._lockTimer || 0));
  function beamSegments() {
    const out = [];
    for (const em of inZone(W.emitters)) {
      for (const seg of em.segments) {
        if (!seg.visible) break;
        const dir = new V3(0, 1, 0).applyQuaternion(seg.quaternion), len = seg.scale.y;
        const a = seg.position.clone().addScaledVector(dir, -len / 2);
        out.push({ em, a, dir, len, b: a.clone().addScaledVector(dir, len) });
      }
    }
    return out;
  }
  function los(from, to, meshes = W.physics.getAllRaycastMeshes()) {
    const d = to.clone().sub(from), L = d.length(); if (L < 0.05) return true;
    const rc = P._raycaster; rc.set(from, d.multiplyScalar(1 / L)); rc.far = L - 0.1;
    return rc.intersectObjects(meshes, false).length === 0;
  }
  function heldItem() { return P.heldCube; }

  // ---------------------------------------------------------------- moving
  function faceWorld(x, y, z) { B.face(x, y, z, false); }
  async function settle(max = 240) { for (let i = 0; i < max && !(P.grounded && Math.hypot(P.velocity.x, P.velocity.z) < 0.3); i++) tick(); }
  let deaths0 = 0;
  const died = () => B.state.deaths.length !== deaths0;

  async function follow(chain, opts = {}) {
    deaths0 = B.state.deaths.length;
    let i = 1, best = Infinity, lastProg = 0, n0 = ticks;
    const max = (opts.maxSec ?? 90) * 120;
    while (i < chain.length) {
      const k = ticks - n0;
      if (k % 500 === 499) await B.pause(15);
      if (died()) { const c = chain[Math.min(i, chain.length - 1)]; danger.add({ x: c.node.x, y: c.node.y, z: c.node.z }); note('info', 'died on the way (' + (c.edge ? c.edge.type : '?') + ' to ' + fmt(c.node) + ', step ' + i + '/' + chain.length + ', ' + k + ' ticks in, from ' + fmt(chain[0].node) + '); I will avoid that spot'); rebuild(); return { ok: false, why: 'died' }; }
      if (k > max) return { ok: false, why: 'too slow' };
      if (opts.abort && opts.abort()) return { ok: false, why: 'aborted' };
      const { node: n, edge: e } = chain[i], prev = chain[i - 1].node;
      if (e.type === 'board') { if (!await board(n.shuttle, e.t)) { badShuttles.add(n.shuttle); return { ok: false, why: 'could not get onto the moving platform', at: n, shuttle: n.shuttle }; } i++; best = Infinity; lastProg = ticks - n0; continue; }
      if (e.type === 'alight') { if (!await alight(prev.shuttle, n, e.t)) { badShuttles.add(prev.shuttle); return { ok: false, why: 'could not step off the moving platform', at: n, shuttle: prev.shuttle }; } i++; best = Infinity; lastProg = ticks - n0; continue; }
      if (e.type === 'special') { const r = await e.run(); if (!r) return { ok: false, why: e.label + ' did not land where expected', at: n }; i++; best = Infinity; lastProg = ticks - n0; continue; }
      const p = P.position, dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz), dy = p.y - n.y;
      const last = i === chain.length - 1;
      if (d < (last ? (opts.tol ?? 0.3) : 0.42) && Math.abs(dy) < 0.6 && (P.grounded || !last)) { i++; best = Infinity; lastProg = k; continue; }
      if (!last && d < 0.7 && Math.abs(dy) < 0.45 && e.type === 'walk' && chain[i + 1].edge.type === 'walk') { i++; best = Infinity; lastProg = k; continue; }
      if (d < best - 0.2) { best = d; lastProg = k; }
      if (k - lastProg > 420) return { ok: false, why: 'stuck', at: n };
      if (P.grounded && p.y < Math.min(n.y, prev.y) - 1.4) return { ok: false, why: 'fell off the route', at: n };
      let f = 1, jump = false;
      if (P.inAether) jump = true; // caught in an air current: jump out of it toward the route
      if (e.type === 'jump' && P.grounded && d < 1.05) jump = true;
      if (e.type === 'leap' && P.grounded) {
        const lx = n.x - prev.x, lz = n.z - prev.z, L = Math.hypot(lx, lz);
        if (((p.x - prev.x) * lx + (p.z - prev.z) * lz) / L > 0.12 || (Math.hypot(P.velocity.x, P.velocity.z) > 6 && ((p.x - prev.x) * lx + (p.z - prev.z) * lz) / L > -0.1)) jump = true;
      }
      if (last && d < 1.2) f = Math.max(0.25, d / 1.2);
      if (e.type === 'drop' && d < 0.9 && P.grounded) f = 0.55;
      if (watched() && P.grounded && maxLock() > 0.04) { f = 0; jump = false; }
      if (d > 0.05) { P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw; }
      tick({ f, jump });
    }
    return { ok: true };
  }
  const shuttleAt = (s, t) => s.startPos.clone().lerp(s.endPos, t);
  function onDeck(s) { const dx = s.position.x - P.position.x, dz = s.position.z - P.position.z; return P.grounded && Math.abs(P.position.y - (s.position.y + s.size.y / 2)) < 0.2 && Math.abs(dx) < s.size.x / 2 + 0.2 && Math.abs(dz) < s.size.z / 2 + 0.2; }
  // Wait until the deck passes close enough to node n (or the target spot at t) to step across.
  function deckGap(s, x, y, z) {
    const hx = s.size.x / 2, hz = s.size.z / 2, deck = s.position.y + s.size.y / 2;
    const ex = Math.max(0, Math.abs(x - s.position.x) - hx), ez = Math.max(0, Math.abs(z - s.position.z) - hz);
    return { h: Math.hypot(ex, ez), dy: y - deck };
  }
  async function waitShuttle(s, t, keepOn, n = null) {
    const target = shuttleAt(s, t);
    const ref = n || P.position;
    for (let k = 0; k < 120 * (2 / Math.max(0.05, s.speed) * 4.5 + 4); k++) { // a Chronos dome can slow it 4x
      if (k % 500 === 499) await B.pause(15);
      if (died()) return false;
      const g = deckGap(s, ref.x, ref.y, ref.z);
      if (s.position.distanceTo(target) < 0.3 || (g.h < 1.0 && g.dy < 0.85 && g.dy > -0.6)) return true;
      let f = 0;
      if (keepOn) { const dx = s.position.x - P.position.x, dz = s.position.z - P.position.z, d = Math.hypot(dx, dz); if (d > 0.35) { P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw; f = Math.min(0.5, d); } }
      tick({ f });
    }
    return false;
  }
  async function board(s, t) {
    if (!await waitShuttle(s, t, false)) { console.log('[bot] board: shuttle never reached t=' + t + ' target ' + fmt(shuttleAt(s, t)) + ' now ' + fmt(s.position) + ' start ' + fmt(s.startPos) + ' end ' + fmt(s.endPos)); return false; }
    for (let k = 0; k < 300; k++) {
      if (onDeck(s)) { for (let i = 0; i < 20; i++) tick(); return onDeck(s); }
      const dx = s.position.x - P.position.x, dz = s.position.z - P.position.z, d = Math.hypot(dx, dz);
      P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw;
      const dy = s.position.y + s.size.y / 2 - P.position.y;
      tick({ f: Math.min(1, d + 0.2), jump: P.grounded && dy > 0.3 && d < 2.2 });
      if (died()) return false;
    }
    console.log('[bot] board: chase failed, me ' + fmt(P.position) + ' deck ' + fmt(s.position) + ' size ' + s.size.toArray());
    return false;
  }
  async function alight(s, n, t) {
    if (!onDeck(s)) return false;
    if (!await waitShuttle(s, t, true, n)) return false;
    for (let k = 0; k < 300; k++) {
      const dx = n.x - P.position.x, dz = n.z - P.position.z, d = Math.hypot(dx, dz);
      if (P.grounded && d < 0.5 && Math.abs(P.position.y - n.y) < 0.3) return true;
      P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw;
      tick({ f: Math.min(1, d + 0.3), jump: P.grounded && n.y - P.position.y > 0.3 && d < 2.0 });
      if (died()) return false;
      if (P.grounded && k > 40 && P.position.y < n.y - 1.0) return false;
    }
    return false;
  }

  function rebuild() {
    nav = N.build({ skipShuttles: badShuttles, danger });
    // learned moves (launch pads, currents) become map edges
    for (const L of learned) {
      const from = nav.nodes.find(n => !n.virtual && skey(n) === L.from), to = nav.nodes.find(n => !n.virtual && skey(n) === L.to);
      if (from && to) nav.special.push({ from, to, type: 'special', label: L.label, cost: 6, noCarry: false, run: () => L.run(to) });
    }
    return nav;
  }
  function start() { const s = N.here(nav); if (s) return s; return N.nearest(nav, P.position.x, P.position.y, P.position.z, 2.5, 1.0, 3); }
  function pathTo(goal, gx, gy, gz, carrying = !!heldItem()) { return N.path(nav, start(), goal, gx, gy, gz, carrying); }
  // Go to any node within r of point (and optionally passing test).
  async function goNear(pt, r, opts = {}) {
    const test = n => !n.virtual && Math.hypot(n.x - pt.x, n.z - pt.z) <= r && (opts.minR === undefined || Math.hypot(n.x - pt.x, n.z - pt.z) >= opts.minR) && n.y <= pt.y + (opts.up ?? 1.0) && n.y >= pt.y - (opts.down ?? 2.5) && (!opts.test || opts.test(n));
    const ch = pathTo(test, pt.x, pt.y, pt.z);
    if (!ch) return { ok: false, why: 'no path' };
    const r2 = await follow(ch, opts); markVisited();
    return r2;
  }
  function markVisited() { const h = N.here(nav); if (h) visited.add(skey(h)); }

  // ---------------------------------------------------------------- what is left to do
  function exitInfo() {
    const z = W.activeZone;
    if (z.exitDoor) return { open: z.exitDoor.isActive, req: z.exitDoor.requiredChannels || [], anchor: z.exitAnchor };
    const core = W.heartwoodCore; if (core) return { open: core.requiredChannels.every(c => W.isChannelActive(c, zid)), req: core.requiredChannels, core };
    return { open: false, req: [] };
  }
  function devices() {
    return [
      ...inZone(W.buttons).map(d => ({ d, kind: 'pedestal', ch: d.channelId, on: d.isActive })),
      ...inZone(W.receivers).map(d => ({ d, kind: 'receiver', ch: d.channelId, on: d.isActive })),
    ];
  }
  function onPedestal(item) { return inZone(W.buttons).some(b => Math.hypot(b.position.x - item.position.x, b.position.z - item.position.z) < 1.0 && Math.abs(item.position.y - b.position.y) < 1.0); }

  // ---------------------------------------------------------------- actions
  async function lightShrine() {
    for (const s of inZone(W.wayshrines)) {
      if (s.lit || failKey('shrine') > 1) continue;
      const r = await goNear(s.position, 2.2);
      if (r.ok) { for (let i = 0; i < 30; i++) tick(); if (s.lit) { note('progress', 'lit the wayshrine (checkpoint saved)'); return true; } }
      fail('shrine', 'could not reach the wayshrine (' + (r.why || 'not lit') + ')');
    }
    return false;
  }
  async function readLore() {
    for (const m of inZone(W.loreMonoliths)) {
      if (m.discovered || failKey('lore') > 0) continue;
      const top = m.position.clone(); top.y += 1.55;
      const r = await goNear(m.position, 2.4, { minR: 1.0 });
      if (r.ok) { await settle(); faceWorld(top.x, top.y, top.z); P.toggleInteract(W); if (m.discovered) { note('progress', 'read the lore stone'); return true; } }
      fail('lore', 'could not read the lore stone (' + (r.why || 'interact did nothing') + ')');
    }
    return false;
  }
  async function grab(item) {
    if (heldItem() && heldItem() !== item) await dropHere();
    const c = item.position.clone(); c.y += item.height * 0.5;
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await goNear(item.position, [1.7, 1.3, 2.3][attempt], { minR: 0.7, up: 0.6, down: 1.6 });
      if (!r.ok) return r;
      await settle();
      faceWorld(c.x, c.y, c.z); for (let i = 0; i < 3; i++) tick();
      faceWorld(c.x, c.y, c.z); P.toggleInteract(W);
      if (P.heldCube === item) return { ok: true };
    }
    return { ok: false, why: 'interact did not pick it up' };
  }
  async function dropAt(pt, opts = {}) {
    const item = heldItem(); if (!item) return { ok: false, why: 'nothing held' };
    const r = await goNear(pt, 2.1, { minR: 1.5, up: 0.5, down: 1.2, ...opts });
    if (!r.ok) return r;
    await settle();
    const hd = Math.hypot(P.position.x - pt.x, P.position.z - pt.z);
    const eyeY = P.position.y + EYE;
    faceWorld(pt.x, eyeY - Math.sqrt(Math.max(0.05, 2.1 * 2.1 - hd * hd)) + 0.5, pt.z);
    for (let i = 0; i < 60; i++) tick();
    P.toggleInteract(W);
    for (let i = 0; i < 150; i++) tick();
    return { ok: !heldItem() };
  }
  async function dropHere() { if (!heldItem()) return; faceWorld(P.position.x - Math.sin(P.yaw) * 2, P.position.y + 0.2, P.position.z - Math.cos(P.yaw) * 2); P.toggleInteract(W); for (let i = 0; i < 90; i++) tick(); }

  // Relic -> empty pedestal.
  function relicTasks(reach, exitReq) {
    const tasks = [];
    const pedestals = inZone(W.buttons).filter(b => !b.isActive);
    // A relic sitting on a pedestal can be borrowed: free if the gate it opened stays open (latches),
    // otherwise only as a last resort (and never from an exit pedestal).
    const pedOf = c => inZone(W.buttons).find(b => Math.hypot(b.position.x - c.position.x, b.position.z - c.position.z) < 1.0 && Math.abs(c.position.y - b.position.y) < 1.0);
    const relics = [];
    for (const c of inZone(W.cubes)) {
      if (P.heldCube === c) { relics.push([c, 0]); continue; }
      const pb = pedOf(c);
      if (!pb || !pb.isActive) { relics.push([c, 0]); continue; }
      if (exitReq.includes(pb.channelId)) continue;
      if ((powerCount.get(pb.channelId) || 0) >= 3) continue; // we keep putting it back: stop borrowing it
      const gates = inZone(W.doors).filter(d => (d.requiredChannels || []).includes(pb.channelId));
      const latched = pb.latched || (gates.length && gates.every(d => d.latchOpen && d.unlockedOnce));
      relics.push([c, latched ? 1 : 15]);
    }
    for (const ped of pedestals) {
      for (const [rel, borrow] of relics) {
        const k = 'relic->' + ped.channelId;
        if (failKey(k) >= 2) continue;
        const held = P.heldCube === rel;
        const rn = held ? null : nearReach(reach, rel.position, 2.3, 0.6, 1.6);
        if (!held && !rn) continue;
        if (borrow) { // only take a working relic away if we can still carry it there once its pedestal is off
          const pp = ped.position, src = pedOf(rel);
          const hyp = whatIf(src.channelId);
          const rn2 = N.nearest(hyp, rn.x, rn.y, rn.z, 1.0, 0.3, 0.6);
          if (!rn2 || !N.path(hyp, rn2, n => !n.virtual && Math.hypot(n.x - pp.x, n.z - pp.z) <= 2.1 && n.y <= pp.y + 0.5 && n.y >= pp.y - 1.2, pp.x, pp.y, pp.z, true, 40000)) continue;
        }
        const prio = (exitReq.includes(ped.channelId) ? 0 : 10) + borrow + (held ? -5 : 0) + (rn ? reach.get(rn) * 0.05 : 0);
        tasks.push({ prio, key: k, label: 'carry a relic to the ' + ped.channelId + ' pedestal', run: async () => {
          if (!held) { const g = await grab(rel); if (!g.ok) return fail(k, 'could not pick up the relic at ' + fmt(rel.position) + ' (' + g.why + ')'); note('action', 'picked up the relic at ' + fmt(rel.position)); }
          const r = await dropAt(ped.position);
          if (!r.ok) { fail(k, 'could not get the relic to the pedestal at ' + fmt(ped.position) + ' (' + r.why + ')'); if (r.shuttle) badShuttles.add(r.shuttle); return; }
          for (let i = 0; i < 120; i++) tick();
          if (ped.isActive) { powerCount.set(ped.channelId, (powerCount.get(ped.channelId) || 0) + 1); note('progress', 'pedestal ' + ped.channelId + ' powered'); } else fail(k, 'relic dropped but pedestal ' + ped.channelId + ' stayed off');
        } });
      }
    }
    return tasks;
  }
  // The map as it would be if channel ch switched off: its gates shut, its lifts and the lifts in its time domes become unusable.
  const whatIfCache = new Map();
  function whatIf(ch) {
    if (whatIfCache.has(ch) && whatIfCache.get(ch).nav === nav) return whatIfCache.get(ch).hyp;
    const closedGates = inZone(W.doors).filter(d => (d.requiredChannels || []).includes(ch));
    const domes = inZone(W.chronosDomes).filter(d => d.channelId === ch);
    const skip = new Set(badShuttles);
    for (const sh of inZone(W.platforms)) if (sh.channelId === ch || domes.some(d => d.position.distanceTo(sh.position) < (d.radius || 5.5) + 2)) skip.add(sh);
    const hyp = N.build({ skipShuttles: skip, closedGates, danger });
    whatIfCache.set(ch, { nav, hyp });
    return hyp;
  }
  function nearReach(reach, pt, r, up = 1.0, down = 2.5) {
    let best = null, bd = Infinity;
    for (const [n, d] of reach) {
      if (n.virtual) continue;
      const h = Math.hypot(n.x - pt.x, n.z - pt.z);
      if (h <= r && n.y <= pt.y + up && n.y >= pt.y - down && d < bd) { bd = d; best = n; }
    }
    return best;
  }

  // Prism into a beam, then turn it until a receiver lights.
  function prismTasks(reach, exitReq) {
    const tasks = [];
    const off = inZone(W.receivers).filter(r => !r.isActive);
    if (!off.length) return tasks;
    for (const pr of inZone(W.prisms)) {
      const k = 'prism@' + Math.round(pr.spawnPos?.x ?? pr.position.x);
      if (failKey(k) >= 3) continue;
      const held = P.heldCube === pr;
      if (!held && !nearReach(reach, pr.position, 2.3, 0.6, 1.6)) continue;
      // Already lit and sitting still: just try turning it.
      const prio = 4 + (off.some(r => exitReq.includes(r.channelId)) ? 0 : 6);
      tasks.push({ prio, key: k, label: 'use the prism to light a receiver', run: async () => {
        if (pr.isLit && !held) {
          if (await turnPrism(pr, off)) return;
        }
        // Spots along the beams where a prism on the floor would catch the light.
        const spots = [];
        for (const sg of beamSegments()) {
          for (let t = 1.0; t < sg.len - 0.6; t += 0.6) {
            const pt = sg.a.clone().addScaledVector(sg.dir, t);
            const n = N.nearest(nav, pt.x, pt.y, pt.z, 0.3, 0.0, 1.05);
            if (!n || n.virtual || !reach.has(n)) continue;
            const c = new V3(n.x, n.y + 0.42, n.z);
            const sees = off.filter(r => Math.abs(r.position.y - c.y) < 1.0 && los(c, r.position, W.physics.getAllLaserMeshes()));
            spots.push({ n, score: sees.length * 10 - (reach.get(n) ?? 99) * 0.05 });
          }
        }
        spots.sort((a, b) => b.score - a.score);
        const tried = new Set();
        for (const sp of spots.slice(0, 4)) {
          if (tried.has(skey(sp.n))) continue; tried.add(skey(sp.n));
          if (P.heldCube !== pr) { const g = await grab(pr); if (!g.ok) return fail(k, 'could not pick up the prism (' + g.why + ')'); }
          const d = await dropAt(new V3(sp.n.x, sp.n.y, sp.n.z));
          if (!d.ok) { note('fail', 'could not set the prism down at ' + fmt(sp.n)); continue; }
          for (let i = 0; i < 30; i++) tick();
          if (!pr.isLit) { note('info', 'prism at ' + fmt(pr.position) + ' is not in the beam'); continue; }
          note('action', 'prism placed in the beam at ' + fmt(pr.position));
          if (await turnPrism(pr, off)) return;
        }
        if (P.heldCube === pr) await dropHere();
        fail(k, 'no prism position lit a receiver');
      } });
    }
    return tasks;
  }
  async function turnPrism(pr, off) {
    const c = pr.position.clone(); c.y += 0.42;
    const hd = Math.hypot(P.position.x - c.x, P.position.z - c.z);
    if (hd > 3.0 || hd < 0.8) { const r = await goNear(pr.position, 2.2, { minR: 1.2 }); if (!r.ok) return false; await settle(); }
    for (let s = 0; s < 25; s++) {
      faceWorld(c.x, c.y, c.z); tick(); faceWorld(c.x, c.y, c.z);
      tick({ wheel: 1 });
      for (let i = 0; i < 24; i++) tick();
      const lit = off.find(r => r.isActive);
      if (lit) { for (let i = 0; i < 60; i++) tick(); note('progress', 'turned the prism: receiver ' + lit.channelId + ' lit'); return true; }
    }
    return false;
  }

  // ---------------------------------------------------------------- rifts
  function riftFaces(all = false) {
    const out = [];
    for (const c of W.physics._allColliders()) {
      if (!c.riftable || !c.solid || c.zoneId !== W.activeZone.zoneId) continue;
      const b = c.box, s = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
      const ax = s.indexOf(Math.min(...s));
      const ctr = new V3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
      for (const sign of [1, -1]) {
        const n = new V3(ax === 0 ? sign : 0, ax === 1 ? sign : 0, ax === 2 ? sign : 0);
        const fc = ctr.clone(); fc.setComponent(ax, sign > 0 ? b.max.getComponent(ax) : b.min.getComponent(ax));
        // skip faces that are flat against a wall (check a few spots; light-bridge walkways don't count)
        let open = false;
        for (const dv of [0, 0.35, -0.35]) {
          const probe = fc.clone().addScaledVector(n, 0.3); if (ax !== 1) probe.y += dv * (b.max.y - b.min.y); else probe.x += dv * (b.max.x - b.min.x);
          const hit = nav.hs.any(probe.x - 0.05, probe.y - 0.05, probe.z - 0.05, probe.x + 0.05, probe.y + 0.05, probe.z + 0.05);
          if (!hit || hit.isBridge) { open = true; break; }
        }
        if (!open && !all) continue;
        out.push({ c, n, fc, ax, kind: ax === 1 ? (sign > 0 ? 'floor' : 'ceiling') : 'wall' });
      }
    }
    return out;
  }
  // Rift centre on face f, aimed for a body standing on floor height y (wall), else the face centre.
  function riftCentre(f, y, near) {
    const b = f.c.box, p = f.fc.clone();
    if (f.kind === 'wall') {
      p.y = Math.min(b.max.y - 1.2, Math.max(b.min.y + 1.2, y + 1.25));
      const ua = f.ax === 0 ? 'z' : 'x';
      const lo = b.min[ua] + 0.8, hi = b.max[ua] - 0.8;
      if (near) p[ua] = lo > hi ? (b.min[ua] + b.max[ua]) / 2 : Math.min(hi, Math.max(lo, near[ua]));
    } else if (near) {
      for (const ua of ['x', 'z']) { const lo = b.min[ua] + 0.8, hi = b.max[ua] - 0.8; p[ua] = lo > hi ? (b.min[ua] + b.max[ua]) / 2 : Math.min(hi, Math.max(lo, near[ua])); }
    }
    return p;
  }
  // Where the player comes out if this face is the exit.
  // Momentum is kept through a rift: simulate the arc out of the exit face.
  function flingLanding(f, centre, inSpeed, walking = false) {
    let out, vy0;
    if (walking) { out = Math.max(3.6, inSpeed * 1.02); vy0 = f.kind === 'floor' ? Math.max(6.8, out) : 0; if (f.kind === 'floor') out = 0.5; }
    else { out = Math.min(30, Math.max(8.6, inSpeed * 1.18)); vy0 = out > 9.5 ? Math.min(5.6, out * 0.3) : 2.5; }
    const p = centre.clone().addScaledVector(f.n, 0.82); p.y -= 0.86;
    let vx = f.n.x * out, vz = f.n.z * out, vy = vy0; const dt = 0.02;
    if (f.kind === 'floor') { vx = 0; vz = 0; p.y = centre.y + 0.12; }
    for (let t = 0; t < 4; t += dt) {
      const px = p.x, pz = p.z;
      p.x += vx * dt; p.y += vy * dt; p.z += vz * dt; vy -= 24 * dt;
      if (p.y < nav.deathY) return null;
      if (!nav.fits(p.x, p.y, p.z)) { // hit a wall: slide down it
        return N.nearest(nav, px, p.y + 0.3, pz, 1.0, 0.4, 12);
      }
      if (vy < 0) { const n = N.nodesAt(nav, Math.round(p.x / N.CELL), Math.round(p.z / N.CELL)).find(n => n.y <= p.y + 0.05 && n.y >= p.y + vy * dt - 0.1); if (n) return n; }
    }
    return null;
  }
  function landing(f, centre, en) {
    if (en && en.dropH > 1.0 && f.kind === 'wall') return flingLanding(f, centre, Math.sqrt(48 * (en.dropH + 0.3)));
    if (en && f.kind !== 'ceiling') return flingLanding(f, centre, en.f.kind === 'floor' ? 2.0 : 6.2, true);
    if (f.kind === 'floor') return N.nearest(nav, centre.x, centre.y + 0.5, centre.z, 2.0, 1.5, 0.6);
    const q = centre.clone().addScaledVector(f.n, f.kind === 'wall' ? 1.0 : 0.6);
    return N.nearest(nav, q.x, q.y, q.z, 1.2, 0.3, 8);
  }
  // A reachable spot from which a shot at pt hits face f (first hit is that collider, from its front).
  function vantage(reach, f, pt, maxN = 260, skip = null) {
    const meshes = W.physics.getAllRaycastMeshes();
    const cand = [];
    for (const [n, d] of reach) {
      if (n.virtual || (skip && skip.has(n))) continue;
      const e = new V3(n.x, n.y + EYE, n.z), v = pt.clone().sub(e), L = v.length();
      if (L > 60 || L < 1.0) continue;
      if (-v.dot(f.n) / L < 0.15) continue;
      cand.push([d + L * 0.3, n, e, v, L]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const rc = P._raycaster;
    const stride = Math.max(1, cand.length / maxN), picks = [];
    for (let i = 0; i < cand.length && picks.length < maxN; i += i < 60 ? 1 : stride) picks.push(cand[Math.floor(i)]);
    for (const [, n, e, v, L] of picks) {
      rc.set(e, v.clone().multiplyScalar(1 / L)); rc.far = L + 0.5;
      const h = rc.intersectObjects(meshes, false)[0];
      if (h && h.object.userData.collider === f.c && Math.abs(h.distance - L) < 0.25) return n;
    }
    return null;
  }
  async function shoot(color, f, pt, reach) {
    const tried = new Set();
    for (let attempt = 0; attempt < 3; attempt++) {
      const v = vantage(reach, f, pt, 260, tried);
      if (!v) return false;
      tried.add(v);
      const ch = pathTo(n => n === v, v.x, v.y, v.z);
      if (!ch) continue;
      const r = await follow(ch, { tol: 0.12 }); if (!r.ok) { note('info', 'could not get to the shooting spot ' + fmt(v) + ': ' + r.why + ' (path: ' + ch.map(c => c.edge ? c.edge.type : '').filter(t => t && t !== 'walk').join(',') + ')'); continue; }
      await settle();
      faceWorld(pt.x, pt.y, pt.z);
      // check the actual line of fire before pulling the trigger
      const d = new V3(); P.camera.getWorldDirection(d); const rc = P._raycaster; rc.set(P.camera.position, d); rc.far = 90;
      const h = rc.intersectObjects(W.physics.getAllRaycastMeshes(), false)[0];
      if (!h || h.object.userData.collider !== f.c) { note('info', 'shot at ' + fmt(pt) + ' from ' + fmt(P.position) + ' (planned ' + fmt(v) + ') is blocked by ' + (h ? fmt(h.point) : 'nothing (out of range)')); continue; }
      const ok = P.fireRift(color, W);
      const rift = color === 'green' ? W.primaryRift : W.secondaryRift;
      if (ok && rift && rift.position.distanceTo(pt) < 2.6) { pt.copy(rift.position); return true; }
      note('info', 'rift shot at ' + fmt(pt) + ' from ' + fmt(P.position) + (ok ? ' landed at ' + fmt(rift.position) : ' did not stick'));
    }
    return false;
  }
  // Walk into the entrance rift and see where we end up.
  async function walkInto(f, centre, en = {}) {
    const deaths = B.state.deaths.length;
    if (f.kind === 'floor' && en.dropNode && en.dropH > 1.0) { // jump down into it to build speed
      const r = await goNear(en.dropNode, 0.4, { up: 0.3, down: 0.3 }); if (!r.ok) return false;
      const y0 = P.position.y;
      for (let k = 0; k < 360 && P.position.y > y0 - 0.3; k++) { const dx = centre.x - P.position.x, dz = centre.z - P.position.z; P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw; tick({ f: 0.4 }); }
      const start = P.position.clone();
      for (let k = 0; k < 480; k++) {
        const wantX = (centre.x - P.position.x) * 2.5 - P.velocity.x, wantZ = (centre.z - P.position.z) * 2.5 - P.velocity.z, m = Math.hypot(wantX, wantZ);
        let fw = 0, st = 0;
        if (m > 0.15) { const y = P.yaw, fx = -Math.sin(y), fz = -Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y); fw = (wantX * fx + wantZ * fz) / m * Math.min(1, m / 2); st = (wantX * rx + wantZ * rz) / m * Math.min(1, m / 2); }
        const prev = P.position.clone();
        tick({ f: fw, s: st });
        if (P.position.distanceTo(prev) > 2.5) break; // went through
        if (P.grounded && k > 20) break;
      }
      await airSteer(null, 6, en.land || null);
      return B.state.deaths.length === deaths;
    }
    const front = centre.clone().addScaledVector(f.n, 1.4);
    if (f.kind === 'wall') {
      const r = await goNear(front, 0.8, { up: 0.6, down: 2.0 }); if (!r.ok) return false;
    } else if (f.kind === 'floor') {
      const r = await goNear(centre, 2.2, { up: 0.6, down: 0.6, minR: 1.0 }); if (!r.ok) return false;
    }
    const before = P.position.clone();
    const target = f.kind === 'wall' ? centre.clone().addScaledVector(f.n, -1.0) : centre;
    for (let k = 0; k < 360; k++) {
      const dx = target.x - P.position.x, dz = target.z - P.position.z;
      P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw;
      tick({ f: 0.8 });
      if (P.position.distanceTo(before) > 4 && P.position.distanceTo(centre) > 3) break;
      before.copy(P.position);
    }
    await settle(360);
    return B.state.deaths.length === deaths;
  }
  // Aim points spread over a face (rifts clamp to the slab, so a few samples cover it).
  function aimPoints(f) {
    const b = f.c.box, pts = [];
    const axes = f.kind === 'wall' ? [f.ax === 0 ? 'z' : 'x', 'y'] : ['x', 'z'];
    const rng = ax => { const m = ax === 'y' ? 1.2 : 0.8; const lo = b.min[ax] + m, hi = b.max[ax] - m; if (lo > hi) return [(b.min[ax] + b.max[ax]) / 2]; const out = []; const n = Math.max(1, Math.round((hi - lo) / 2.0)); for (let i = 0; i <= n; i++) out.push(lo + (hi - lo) * i / n); return out; };
    for (const u of rng(axes[0])) for (const v of rng(axes[1])) { const p = f.fc.clone(); p[axes[0]] = u; p[axes[1]] = v; pts.push(p); }
    return pts;
  }
  function riftTravelTasks(reach) {
    const tasks = [];
    if (failKey('rift-travel') >= 8) return tasks;
    const faces = riftFaces(); if (faces.length < 2) return tasks;
    const carrying = !!heldItem();
    const interest = interestPoints();
    for (const ip of interest) ip.reached = !!nearReach(reach, ip.p, 2.3, 1.2, 2.5);
    const rifts = [['green', W.primaryRift], ['yellow', W.secondaryRift]];
    // entrances: faces we can walk (or step) into from reachable ground
    const ents = [];
    for (const f of faces) {
      if (f.kind === 'ceiling') continue;
      const existing = rifts.find(([, r]) => r && r.normal.dot(f.n) > 0.9 && f.c.box.distanceToPoint(r.position) < 0.2);
      for (const p of existing ? [existing[1].position.clone()] : aimPoints(f)) {
        let n0;
        if (f.kind === 'wall') { const q = p.clone().addScaledVector(f.n, 1.0); n0 = nearReach(reach, q, 1.0, -0.5, 2.6); if (n0 && p.y - 1.2 > n0.y + 0.8) n0 = null; }
        else n0 = nearReach(reach, p, 2.6, 0.6, 0.6);
        let dropNode = null, dropH = 0;
        if (f.kind === 'floor') for (const [n] of reach) { if (n.virtual) continue; const h = n.y - p.y; if (h > 1.0 && h > dropH && Math.hypot(n.x - p.x, n.z - p.z) < 3.2) { dropH = h; dropNode = n; } }
        if (!n0 && dropNode) n0 = dropNode;
        if (!n0) continue;
        const centre = existing ? p : riftCentre(f, n0.y, p);
        ents.push({ f, n0, centre, existing, dropNode, dropH });
        break;
      }
    }
    const cands = [];
    for (const en of ents) {
      for (const f of faces) {
        if (f === en.f) continue;
        for (const centre of aimPoints(f)) {
          const land = landing(f, centre, en); if (!land) continue;
          if (reach.has(land) && !(carrying)) continue;
          const k = 'rift ' + skey(en.n0) + '>' + skey(land) + (carrying ? ' +relic' : '');
          if (failKey(k) > 0) continue;
          const gain = gainFrom(land, reach, carrying, interest);
          if (gain.score <= 0.5) continue;
          cands.push({ sc: gain.score - (reach.get(en.n0) ?? 0) * 0.02 + (en.existing ? 2 : 0), en, f, centre, land, k, gain });
        }
      }
    }
    cands.sort((a, b) => b.sc - a.sc);
    riftTravelTasks.last = { ents: ents.map(e => [fmt(e.centre), e.f.kind, !!e.existing, fmt(e.n0)]), cands: cands.length };
    // keep the best one we can actually shoot both ends of
    let pick = null;
    for (const c of cands.slice(0, 14)) {
      const vIn = c.en.existing ? true : vantage(reach, c.en.f, c.en.centre);
      if (!vIn) continue;
      const vOut = vantage(reach, c.f, c.centre);
      if (!vOut) continue;
      pick = c; break;
    }
    if (!pick && cands.length) note('info', 'saw ' + cands.length + ' possible rift trips but could not get a clear shot at both ends of the best ones');
    if (pick) {
      const { en, f, centre, land, k, gain } = pick;
      tasks.push({ prio: 20 - Math.min(8, gain.score / 5), key: k, label: 'rift from ' + fmt(en.centre) + ' to ' + fmt(centre) + ' to reach ' + gain.what, run: async () => {
        const inColor = en.existing ? en.existing[0] : 'green', outColor = inColor === 'green' ? 'yellow' : 'green';
        const okA = en.existing || await shoot(inColor, en.f, en.centre, reach);
        if (!okA) return fail(k, 'could not shoot the entrance rift'), fail('rift-travel', 'entrance shot');
        const reach2 = N.flood(nav, start(), !!heldItem());
        const okB = await shoot(outColor, f, centre, reach2);
        if (!okB) return fail(k, 'could not shoot the exit rift at ' + fmt(centre)), fail('rift-travel', 'exit shot');
        note('action', 'opened rifts ' + fmt(en.centre) + ' -> ' + fmt(centre));
        const alive = await walkInto(en.f, en.centre, { ...en, land });
        const h = N.here(nav);
        fails.set(k, 1); // don't ping-pong the same trip
        if (!alive) return fail(k, 'died going through the rift');
        if (h && Math.hypot(h.x - land.x, h.z - land.z) < 3 && Math.abs(h.y - land.y) < 1.5) { note('progress', 'rift trip worked, now at ' + fmt(P.position)); visited.add(skey(h)); }
        else fail(k, 'went through the rift but ended at ' + fmt(P.position) + ' instead of ' + fmt(land));
      } });
    }
    return tasks;
  }
  function interestPoints() {
    const out = [];
    const ex = exitInfo();
    if (ex.anchor) out.push({ p: ex.anchor, what: 'the exit', w: ex.open ? 40 : 6 });
    if (ex.core) out.push({ p: ex.core.position, what: 'the Heartwood', w: ex.open ? 40 : 6 });
    for (const b of inZone(W.buttons)) if (!b.isActive) out.push({ p: b.position, what: 'pedestal ' + b.channelId, w: 12 });
    for (const c of inZone(W.cubes)) if (!onPedestal(c) && P.heldCube !== c) out.push({ p: c.position, what: 'a relic', w: heldItem() ? 2 : 12 });
    for (const c of inZone(W.prisms)) if (P.heldCube !== c) out.push({ p: c.position, what: 'a prism', w: 8 });
    for (const r of inZone(W.receivers)) if (!r.isActive) out.push({ p: r.position, what: 'receiver ' + r.channelId, w: 5 });
    for (const s of inZone(W.faithPlates)) out.push({ p: s.position, what: 'a launch pad', w: 4 });
    return out;
  }
  function gainFrom(land, reach, carrying, interest) {
    const reach2 = N.flood(nav, land, carrying, 30000);
    let fresh = 0; for (const n of reach2.keys()) if (!reach.has(n) && !visited.has(skey(n))) fresh++;
    let score = Math.min(25, fresh / 40), what = fresh + ' new floor cells';
    for (const ip of interest) {
      if (ip.reached) continue;
      const near = [...reach2.keys()].some(n => Math.hypot(n.x - ip.p.x, n.z - ip.p.z) < 2.3 && ip.p.y - n.y < 1.2 && n.y - ip.p.y < 2.5);
      if (near) { score += ip.w; what = ip.what; }
    }
    if (carrying) { // smuggle the relic to a pedestal
      for (const b of inZone(W.buttons)) if (!b.isActive && [...reach2.keys()].some(n => Math.hypot(n.x - b.position.x, n.z - b.position.z) < 2.3)) { score += 25; what = 'pedestal ' + b.channelId + ' with the relic'; }
    }
    return { score, what };
  }

  // Beam -> rift -> receiver (or -> low across the floor so a prism can catch it).
  function lowBeamSpots(reach, from, dir, maxLen = 30) {
    const out = [];
    const meshes = W.physics.getAllLaserMeshes();
    let L = maxLen; { const rc = P._raycaster; rc.set(from, dir); rc.far = maxLen; const h = rc.intersectObjects(meshes, false)[0]; if (h) L = h.distance; }
    for (let t = 1.0; t < L - 0.5; t += 0.5) {
      const q = from.clone().addScaledVector(dir, t);
      const n = N.nearest(nav, q.x, q.y, q.z, 0.3, 0.0, 1.0);
      if (n && reach.has(n) && q.y - n.y > 0.2) out.push(n);
    }
    return out;
  }
  function riftBeamTasks(reach, exitReq) {
    const tasks = [];
    const off = inZone(W.receivers).filter(r => !r.isActive);
    if (!off.length) return tasks;
    const havePrism = inZone(W.prisms).some(pr => P.heldCube === pr || nearReach(reach, pr.position, 2.3, 0.6, 1.6));
    const faces = riftFaces(true);
    const segs = beamSegments();
    const laser = W.physics.getAllLaserMeshes();
    for (const sg of segs) {
      const hitF = faces.find(f => { const b = f.c.box; return sg.b.x > b.min.x - 0.1 && sg.b.x < b.max.x + 0.1 && sg.b.y > b.min.y - 0.1 && sg.b.y < b.max.y + 0.1 && sg.b.z > b.min.z - 0.1 && sg.b.z < b.max.z + 0.1 && sg.dir.dot(f.n) < -0.2; });
      if (!hitF) continue;
      const entryPt = sg.b.clone();
      const k = 'beam-rift@' + Math.round(entryPt.x) + ',' + Math.round(entryPt.y) + ',' + Math.round(entryPt.z);
      if (failKey(k) >= 2) continue;
      // Where could the beam come out? Score exits that point at a receiver, or run low over the floor near a prism.
      const exits = [];
      for (const f of faces) {
        if (f.kind !== 'wall') continue;
        const pts = aimPoints(f);
        for (const rcv of off) { // the spot on this face straight in front of the receiver
          const p = f.fc.clone(), bx = f.c.box, ua = f.ax === 0 ? 'z' : 'x';
          p.y = Math.min(bx.max.y - 1.2, Math.max(bx.min.y + 1.2, rcv.position.y)); p[ua] = Math.min(bx.max[ua] - 0.8, Math.max(bx.min[ua] + 0.8, rcv.position[ua]));
          pts.push(p);
        }
        for (const p of pts) {
          if (f === hitF && p.distanceTo(entryPt) < 2.8) continue;
          const o = p.clone().addScaledVector(f.n, 0.15);
          let score = 0, what = '';
          for (const rcv of off) {
            const v = rcv.position.clone().sub(o), along = v.dot(f.n);
            if (along < 0.5) continue;
            const miss = v.clone().addScaledVector(f.n, -along).length();
            if (miss < 0.75 && los(o, rcv.position, laser)) { score = 20 + (exitReq.includes(rcv.channelId) ? 5 : 0); what = 'receiver ' + rcv.channelId; }
          }
          if (!score && havePrism && Math.abs(f.n.y) < 0.2) {
            const low = lowBeamSpots(reach, o, f.n);
            if (low.length >= 2) { score = 6 + Math.min(4, low.length / 3); what = 'low across the floor for the prism'; }
          }
          if (score) exits.push({ f, p, score, what });
        }
      }
      exits.sort((a, b) => b.score - a.score);
      const tryList = exits.slice(0, 6);
      if (!tryList.length) continue;
      const anyRcv = tryList.some(e => e.what.startsWith('receiver'));
      tasks.push({ prio: anyRcv ? 6 : 9, key: k, label: 'catch the beam at ' + fmt(entryPt) + ' in a rift and send it ' + tryList[0].what, run: async () => {
        let reach2 = N.flood(nav, start(), !!heldItem());
        const bx = hitF.c.box, ua = hitF.ax === 0 ? 'z' : 'x', c = entryPt.clone();
        if (hitF.kind === 'wall') { c.y = Math.min(bx.max.y - 1.2, Math.max(bx.min.y + 1.2, c.y)); c[ua] = Math.min(bx.max[ua] - 0.8, Math.max(bx.min[ua] + 0.8, c[ua])); }
        if (!await shoot('green', hitF, c, reach2)) return fail(k, 'could not shoot a rift where the beam hits ' + fmt(entryPt));
        for (const ex of tryList) {
          reach2 = N.flood(nav, start(), !!heldItem());
          if (!await shoot('yellow', ex.f, ex.p, reach2)) { note('info', 'no clear shot at ' + fmt(ex.p)); continue; }
          for (let i = 0; i < 40; i++) tick();
          const lit = off.find(r => r.isActive);
          if (lit) { note('progress', 'sent the beam through rifts: receiver ' + lit.channelId + ' lit'); return; }
          // did it come out low over reachable floor?
          const r3 = N.flood(nav, start(), false);
          const lowNow = beamSegments().some(sg2 => lowBeamSpots(r3, sg2.a, sg2.dir, sg2.len + 0.5).length >= 2);
          if (ex.what.startsWith('low') && lowNow) { note('progress', 'beam now runs low through the room from ' + fmt(ex.p) + ' (prism can catch it)'); fails.set(k, 2); return; }
        }
        fail(k, 'rifted the beam several ways but no receiver lit');
      } });
    }
    return tasks;
  }

  // Sunbeam bridges: a solid walkway of light. Catch its end in a rift and point the walkway somewhere new.
  // never stand on a light bridge while re-aiming it (it vanishes under you)
  const offBridge = r => new Map([...r].filter(([n]) => !n.col?.isBridge));
  function bridgeTasks(reach) {
    const tasks = [];
    const faces = riftFaces(true); bridgeTasks.why = 'faces ' + faces.length; if (faces.length < 2) return tasks;
    const laser = W.physics.getAllLaserMeshes();
    for (const br of inZone(W.bridges)) {
      const o = br.position.clone().addScaledVector(br.direction, 0.18);
      const rc = P._raycaster; rc.set(o, br.direction); rc.far = 48;
      const h = rc.intersectObjects(laser, false).find(x => x.distance > 0.5 && x.object.userData.collider && !x.object.userData.collider.isBridge); if (!h) { bridgeTasks.why = 'no hit'; continue; }
      const hitF = faces.find(f => f.c === h.object.userData.collider && br.direction.dot(f.n) < -0.2);
      if (!hitF) { bridgeTasks.why = 'hit not riftable at ' + fmt(h.point); continue; }
      const k = 'bridge@' + Math.round(h.point.x) + ',' + Math.round(h.point.z);
      if (failKey(k) >= 2) { bridgeTasks.why = 'failed twice'; continue; }
      const exits = [];
      for (const f of faces) {
        if (f.kind !== 'wall') continue;
        for (const p of aimPoints(f)) {
          if (f === hitF && p.distanceTo(h.point) < 2.8) continue;
          const oo = p.clone().addScaledVector(f.n, 0.2);
          rc.set(oo, f.n); rc.far = 48; const hh = rc.intersectObjects(laser, false)[0];
          const L = hh ? hh.distance : 48;
          if (L < 2) continue;
          // the walkway is a strip of floor from the exit rift; useful if it touches ground we can reach and ground we can't
          const wy = p.y - 0.75;
          let touchR = false, best = null;
          for (let t = -2.5; t < L; t += 0.7) { // includes ground just past the slab edge
            const q = oo.clone().addScaledVector(f.n, t);
            const side = new V3(-f.n.z, 0, f.n.x);
            for (const sd of [-1.6, -0.8, 0, 0.8, 1.6]) {
              const qq = q.clone().addScaledVector(side, sd);
              for (const n of N.nodesAt(nav, Math.round(qq.x / N.CELL), Math.round(qq.z / N.CELL))) {
                if (Math.abs(n.y - wy) > 0.6) continue;
                if (reach.has(n)) touchR = true; else if (!visited.has(skey(n)) && !best) best = n;
              }
            }
          }
          if (!best || !touchR) continue;
          const g = gainFrom(best, reach, !!heldItem(), interestPoints().map(ip => ({ ...ip, reached: !!nearReach(reach, ip.p, 2.3, 1.2, 2.5) })));
          if (g.score > 0.5) exits.push({ f, p, score: g.score, what: g.what, land: best });
        }
      }
      exits.sort((a, b) => b.score - a.score);
      const tryList = exits.slice(0, 5);
      bridgeTasks.last = { hit: fmt(h.point), face: fmt(hitF.fc), exits: exits.length, k, fk: failKey(k) };
      if (!tryList.length) continue;
      tasks.push({ prio: 16 - Math.min(6, tryList[0].score / 5), key: k, label: 'catch the light bridge in a rift and point it toward ' + tryList[0].what, run: async () => {
        let reach2 = offBridge(N.flood(nav, start(), !!heldItem()));
        // aim a little above the walkway (the walkway itself blocks low shots); the rift still covers it
        let shot = false;
        for (const up of [0.75, 0.45, 0]) {
          const c = h.point.clone(); const bx = hitF.c.box, ua = hitF.ax === 0 ? 'z' : 'x';
          c.y = Math.min(bx.max.y - 1.2, Math.max(bx.min.y + 1.2, c.y + up)); c[ua] = Math.min(bx.max[ua] - 0.8, Math.max(bx.min[ua] + 0.8, c[ua]));
          if (await shoot('green', hitF, c, reach2)) { shot = true; break; }
        }
        if (!shot) return fail(k, 'could not shoot a rift where the light bridge ends');
        for (const ex of tryList) {
          reach2 = offBridge(N.flood(nav, start(), !!heldItem()));
          if (!await shoot('yellow', ex.f, ex.p, reach2)) continue;
          for (let i = 0; i < 60; i++) tick();
          rebuild();
          const r3 = offBridge(N.flood(nav, start(), !!heldItem()));
          let fresh = 0; for (const n of r3.keys()) if (!n.virtual && !visited.has(skey(n))) fresh++;
          if (fresh > 30) { note('progress', 'pointed the light bridge out of ' + fmt(ex.p) + ': ' + fresh + ' new floor cells reachable'); return; }
        }
        fail(k, 'tried pointing the light bridge several ways; none opened a walkable route');
      } });
    }
    return tasks;
  }

  // Launch pads and air currents: try them and remember where they go.
  function deviceTasks(reach) {
    const tasks = [];
    for (const s of inZone(W.faithPlates)) {
      const k = 'pad@' + Math.round(s.position.x) + ',' + Math.round(s.position.z);
      if (failKey(k) >= 1 || learned.some(L => L.key === k)) continue;
      const n0 = nearReach(reach, s.position, 1.0, 0.8, 0.6); if (!n0) continue;
      tasks.push({ prio: 14, key: k, label: 'try the launch pad at ' + fmt(s.position), run: async () => {
        const before = new Set(reach.keys());
        const r = await goNear(s.position, 0.5, { up: 0.5, down: 0.6 });
        if (!r.ok && !died()) {} // the pad usually throws us before we "arrive"
        const res = await airSteer(before, 8);
        const h = N.here(nav);
        if (died() || !h) return fail(k, 'launch pad throw ended badly (' + (died() ? 'died' : 'not on known ground') + ')');
        note('progress', 'launch pad threw me to ' + fmt(P.position));
        visited.add(skey(h));
        const from = skey(n0), to = skey(h);
        learned.push({ key: k, from, to, label: 'launch pad', run: async tgt => { await goNear(s.position, 0.5, { up: 0.5, down: 0.6 }); await airSteer(null, 8, tgt); const hh = N.here(nav); return hh && Math.hypot(hh.x - tgt.x, hh.z - tgt.z) < 2.5; } });
      } });
    }
    for (const a of inZone(W.aetherCurrents)) {
      if (!a.isActive || !a.activeSegmentCount) continue;
      const k = 'current@' + Math.round(a.position.x) + ',' + Math.round(a.position.z);
      if (failKey(k) >= 2 || learned.filter(L => L.key === k).length >= 2) continue;
      const seg = a.segments[0];
      let entry = null;
      for (let t = 0; t <= Math.min(seg.length, 8) && !entry; t += 0.5) {
        const pt = seg.start.clone().addScaledVector(seg.dir, t);
        entry = nearReach(reach, pt, a.radius + 1.2, 0.2, 1.8);
      }
      if (!entry) continue;
      tasks.push({ prio: 15, key: k, label: 'ride the air current at ' + fmt(a.position), run: async () => {
        const before = new Set(reach.keys());
        const ch = pathTo(n => n === entry, entry.x, entry.y, entry.z);
        if (ch) await follow(ch.slice(0, Math.max(1, ch.length - 1)), { maxSec: 60 });
        // step into the stream
        const ev = new V3(entry.x, entry.y + 0.9, entry.z).sub(seg.start); const into = seg.start.clone().addScaledVector(seg.dir, Math.max(0.3, Math.min(seg.length, ev.dot(seg.dir))));
        for (let i = 0; i < 240 && !P.inAether; i++) { const dx = into.x - P.position.x, dz = into.z - P.position.z; P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw; tick({ f: 0.6, jump: P.grounded && into.y - 0.9 - P.position.y > 0.4 }); }
        if (!P.inAether) return fail(k, 'could not get into the air current');
        await airSteer(before, 10);
        const h = N.here(nav);
        if (died() || !h) return fail(k, 'air current ride ended badly');
        note('progress', 'air current carried me to ' + fmt(P.position));
        visited.add(skey(h));
        learned.push({ key: k, from: skey(entry), to: skey(h), label: 'air current', run: async tgt => { for (let i = 0; i < 240 && !P.inAether; i++) { const dx = a.position.x - P.position.x, dz = a.position.z - P.position.z; P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw; tick({ f: 0.6 }); } await airSteer(null, 10, tgt); const hh = N.here(nav); return hh && Math.hypot(hh.x - tgt.x, hh.z - tgt.z) < 2.5; } });
      } });
    }
    return tasks;
  }
  // In the air: steer toward target, or toward the most interesting new ground near us.
  async function airSteer(before, maxSec, target = null) {
    let airborne = false, streamT = 0;
    const entryY = P.position.y;
    for (let k = 0; k < maxSec * 120; k++) {
      if (k % 500 === 499) await B.pause(15);
      if (died()) return false;
      if (!P.grounded) airborne = true;
      if (airborne && P.grounded && !P.inAether && k > 30) break;
      if (P.inAether) streamT++;
      let tgt = target;
      if (!tgt && (P.velocity.y < 2 || P.inAether) && k % 30 === 0) {
        let best = null, bs = -Infinity;
        for (const n of nav.nodes) {
          if (n.virtual) continue;
          const dx = n.x - P.position.x, dz = n.z - P.position.z, h = Math.hypot(dx, dz);
          if (h > 9 || n.y > P.position.y + 0.2 || n.y < P.position.y - 6) continue;
          if (P.inAether && n.y < entryY + 1.0 && streamT < 480) continue; // ride it up first
          const sc = (before && !before.has(n) ? 6 : 0) + (visited.has(skey(n)) ? 0 : 2) - h * 0.4 + (n.y - entryY) * 0.3;
          if (sc > bs) { bs = sc; best = n; }
        }
        airSteer.t = best;
      }
      tgt = tgt || airSteer.t;
      if (P.inAether) {
        // You cannot steer inside a current: jump out of it toward the target once level with it.
        const slow = Math.abs(P.velocity.y) < 1.5 || streamT > 480;
        if (tgt && P.position.y >= tgt.y + 0.2 && (slow || P.position.y > tgt.y + 1.2) && Math.hypot(tgt.x - P.position.x, tgt.z - P.position.z) < 8) {
          P.yaw = Math.atan2(-(tgt.x - P.position.x), -(tgt.z - P.position.z)); P._targetYaw = P.yaw;
          tick({ f: 1, jump: true });
        } else tick();
        continue;
      }
      let f = 0, s = 0;
      if (tgt && (P.velocity.y < 3)) {
        const wantX = (tgt.x - P.position.x) * 2.5 - P.velocity.x, wantZ = (tgt.z - P.position.z) * 2.5 - P.velocity.z, m = Math.hypot(wantX, wantZ);
        if (m > 0.15) { const y = P.yaw, fx = -Math.sin(y), fz = -Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y); f = (wantX * fx + wantZ * fz) / m * Math.min(1, m / 2); s = (wantX * rx + wantZ * rz) / m * Math.min(1, m / 2); }
      }
      tick({ f, s });
    }
    airSteer.t = null;
    await settle();
    return true;
  }

  // Bloom from behind: uproot it if we can walk up to its back.
  function bloomTasks(reach) {
    const tasks = [];
    for (const b of blooms()) {
      const k = 'bloom@' + Math.round(b.position.x) + ',' + Math.round(b.position.z);
      if (failKey(k) >= 1) continue;
      const back = b.position.clone().addScaledVector(b.facingDir, -1.6);
      const n0 = nearReach(reach, back, 0.9, 0.6, 0.8); if (!n0) continue;
      tasks.push({ prio: 25, key: k, label: 'sneak behind the Bloom at ' + fmt(b.position) + ' and uproot it', run: async () => {
        const ch = pathTo(n => n === n0, n0.x, n0.y, n0.z); if (!ch) return fail(k, 'no path behind it');
        const r = await follow(ch); if (!r.ok) return fail(k, 'could not get behind it (' + r.why + ')');
        faceWorld(b.position.x, b.position.y + 0.92, b.position.z); P.toggleInteract(W);
        for (let i = 0; i < 60; i++) tick();
        if (b.tipped || b.disabled) note('progress', 'uprooted the Bloom at ' + fmt(b.position)); else fail(k, 'uproot did nothing');
      } });
    }
    return tasks;
  }

  async function goExit() {
    const ex = exitInfo();
    if (ex.core) {
      const r = await goNear(ex.core.position, 2.6, { up: 1.5, down: 3 });
      if (!r.ok) return fail('exit', 'could not reach the Heartwood (' + r.why + ')');
      const c = ex.core.position; faceWorld(c.x, c.y + 0.2, c.z); P.toggleInteract(W); for (let i = 0; i < 120; i++) tick();
      if (ex.core.awakened || rep.ending) { rep.solved = true; note('progress', 'awakened the Heartwood: the game is finished'); }
      else fail('exit', 'interacting with the Heartwood did nothing');
      return;
    }
    const a = ex.anchor;
    const r = await goNear(a, 2.0, { up: 1.0, down: 3 });
    if (!r.ok) return fail('exit', 'could not walk to the open exit (' + r.why + ')');
    // keep walking through the doorway until the next level takes over
    const spawn = inZone(W.wayshrines)[0]?.position || W.activeZone.origin;
    const dir = new V3(a.x - spawn.x, 0, a.z - spawn.z).normalize();
    for (let k = 0; k < 30 && W.activeZone.zoneIndex === zoneIdx; k++) {
      const tgt = a.clone().addScaledVector(dir, 6 + k);
      for (let i = 0; i < 120; i++) { const dx = tgt.x - P.position.x, dz = tgt.z - P.position.z; P.yaw = Math.atan2(-dx, -dz); P._targetYaw = P.yaw; tick({ f: 1 }); }
      await B.pause(200);
    }
    if (W.activeZone.zoneIndex !== zoneIdx) { rep.solved = true; note('progress', 'walked through the exit into Level ' + (W.activeZone.zoneIndex + 1)); }
    else fail('exit', 'stood in the open exit but the next level never started');
  }

  // ---------------------------------------------------------------- main loop
  async function play(zi, budgetSec = 600, wallSec = 600) {
    zoneIdx = zi; rep = { level: zi + 1, solved: false, events: [], deaths: [], damage: 0, hits: 0 };
    visited = new Set(); fails = new Map(); learned = []; badShuttles.clear(); powerCount.clear(); danger.clear(); whatIfCache.clear(); ticks = 0; lastLog = '';
    B.start(zi); zid = W.activeZone.zoneId; B.wait(0.5); t0 = E._simElapsed;
    const wall0 = Date.now();
    const td = P.takeDamage; P.takeDamage = (a, w, s) => { rep.damage += a; rep.hits++; return td(a, w, s); };
    const end0 = W.onJourneyComplete; W.triggerHeartwoodEnding = () => { rep.ending = true; };
    let idle = 0, loops = 0;
    try {
      while (!rep.solved && now() < budgetSec && (Date.now() - wall0) / 1000 < wallSec && loops++ < 200) {
        if (W.activeZone.zoneIndex !== zi) { rep.solved = true; break; }
        await B.pause(10);
        if (P.inAether) { note('info', 'caught in an air current, jumping out'); await airSteer(null, 6); }
        await settle();
        rebuild(); markVisited();
        const s0 = start();
        if (!s0) { note('stuck', 'standing somewhere the map does not cover at ' + fmt(P.position)); for (let i = 0; i < 120; i++) tick({ f: 0.5 }); if (++idle > 5) break; continue; }
        const carrying = !!heldItem();
        const reach = N.flood(nav, s0, carrying);
        for (const n of reach.keys()) if (!n.virtual) visited.add(skey(n));
        if (await lightShrine()) continue;
        const ex = exitInfo();
        if (ex.open && failKey('exit') < 3) { await goExit(); continue; }
        if (await readLore()) continue;
        let tasks = [...relicTasks(reach, ex.req), ...prismTasks(reach, ex.req), ...riftBeamTasks(reach, ex.req), ...bridgeTasks(reach), ...deviceTasks(reach), ...riftTravelTasks(reach), ...bloomTasks(reach)];
        tasks.sort((a, b) => a.prio - b.prio);
        if (!tasks.length) {
          if (carrying) { await dropHere(); continue; }
          const left = devices().filter(d => !d.on).map(d => d.kind + ' ' + d.ch).join(', ');
          note('stuck', 'nothing left I know how to try. Still off: ' + (left || 'none') + (ex.open ? '' : '; exit closed'));
          rep.stuck = { at: fmt(P.position), off: left };
          break;
        }
        const t = tasks[0];
        note('try', t.label);
        const before = rep.events.length;
        await t.run();
        if (died()) { note('death', 'died (' + (B.state.deaths.at(-1)?.reason || '?') + ')'); deaths0 = B.state.deaths.length; }
      }
    } catch (e) { note('error', 'AI crashed: ' + e.message); rep.error = e.stack?.split('\n').slice(0, 3).join(' | '); }
    if (!rep.solved && !rep.stuck) rep.stuck = { at: fmt(P.position), off: devices().filter(d => !d.on).map(d => d.kind + ' ' + d.ch).join(', '), timeout: true };
    rep.time = now(); rep.deaths = B.state.deaths.slice(); rep.damage = Math.round(rep.damage);
    rep.devices = devices().map(d => d.kind + ' ' + d.ch + ':' + (d.on ? 'on' : 'off'));
    return rep;
  }
  return { play, rt: r => riftTravelTasks(r), nearReach, danger, bt: r => { const t = bridgeTasks(r); return [t.map(x => x.label), bridgeTasks.last, bridgeTasks.why]; }, goTest: async pt => { zid = W.activeZone.zoneId; rep = rep || { events: [] }; rebuild(); const c = pathTo(n => !n.virtual && Math.hypot(n.x - pt.x, n.z - pt.z) < 1.5 && Math.abs(n.y - pt.y) < 0.8, pt.x, pt.y, pt.z); if (!c) return 'no path'; const fmtc = c.map(x => (x.edge ? x.edge.type : 'start') + (x.node.virtual ? '@V' : '')).join(' '); const r = await follow(c); return { r: { ok: r.ok, why: r.why }, edges: fmtc.split(' ').filter(e => e !== 'walk').join(' ') }; }, dbg: () => ({ rt: riftTravelTasks.last, fails: [...fails], learned: learned.map(l => [l.from, l.to, l.label]), visited: visited.size }), get nav() { return nav; }, rebuild, riftFaces, beamSegments, vantage, aimPoints, landing, start };
})();
'ai ready';
