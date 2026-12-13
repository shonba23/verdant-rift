// AI playtester, part 1: a walkable map of the current level, built only from what a player
// could see (floors, walls, hazards), plus a path finder over it.
window.aiNav = (() => {
  const B = window.bot, W = B.W, P = B.P;
  const T = W.physics;
  const CELL = 0.5;
  const HW = 0.40;          // body half width used for clearance (player is 0.42; a little slack)
  const BODY_H = 1.72;
  const STEP = 0.38, JUMP_UP = 1.55, MAX_LEAP = 3.1;

  const key = (ix, iz) => ix * 100003 + iz;

  function zoneBounds(zid, all) {
    const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const c of all) {
      if (c.zoneId !== zid) continue;
      b.x0 = Math.min(b.x0, c.box.min.x); b.x1 = Math.max(b.x1, c.box.max.x);
      b.z0 = Math.min(b.z0, c.box.min.z); b.z1 = Math.max(b.z1, c.box.max.z);
    }
    b.x0 -= 3; b.x1 += 3; b.z0 -= 3; b.z1 += 3;
    return b;
  }

  // Spatial hash of boxes in 2 m columns, for fast "does this body fit here" checks.
  function makeHash(boxes) {
    const H = new Map(), S = 2;
    for (const c of boxes) {
      const bx = c.box;
      for (let i = Math.floor(bx.min.x / S); i <= Math.floor(bx.max.x / S); i++)
        for (let j = Math.floor(bx.min.z / S); j <= Math.floor(bx.max.z / S); j++) {
          const k = i * 100003 + j; let l = H.get(k); if (!l) H.set(k, l = []); l.push(c);
        }
    }
    return {
      any(x0, y0, z0, x1, y1, z1, skip) {
        for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++)
          for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
            const l = H.get(i * 100003 + j); if (!l) continue;
            for (const c of l) {
              if (c === skip) continue;
              const b = c.box;
              if (b.min.x < x1 && b.max.x > x0 && b.min.y < y1 && b.max.y > y0 && b.min.z < z1 && b.max.z > z0) return c;
            }
          }
        return null;
      },
    };
  }

  function build(opts = {}) {
    const zone = W.activeZone, zid = zone.zoneId;
    const all = T._allColliders().slice();
    const bounds = zoneBounds(zid, all);
    const inB = c => c.box.max.x > bounds.x0 && c.box.min.x < bounds.x1 && c.box.max.z > bounds.z0 && c.box.min.z < bounds.z1;
    const shuttles = W.platforms.filter(s => s.zoneId === zid);
    const moving = new Set();
    for (const s of shuttles) {
      const powered = !s.channelId || W.isChannelActive(s.channelId, s.zoneId);
      if (powered && s.startPos.distanceTo(s.endPos) > 0.2) moving.add(s._colliderEntry);
    }
    const solids = all.filter(c => c.solid && !c.isHazard && inB(c) && !moving.has(c));
    const hazards = all.filter(c => c.isHazard && inB(c));
    const hs = makeHash(solids), hh = makeHash(hazards);
    const deathY = W.getDeathY();
    const veils = (W.fizzlers || []).filter(v => v.zoneId === zid && v.box);
    const blooms = W.turrets.filter(t => t.zoneId === zid);
    const streams = W.aetherCurrents.filter(a => a.zoneId === zid && a.isActive && a.activeSegmentCount);

    const fits = (x, y, z) => !hs.any(x - HW, y + 0.06, z - HW, x + HW, y + BODY_H, z + HW) &&
      !hh.any(x - 0.5, y - 0.08, z - 0.5, x + 0.5, y + 1.85, z + 0.5);

    const cells = new Map(); const nodes = [];
    for (const c of solids) {
      const top = c.box.max.y;
      if (top < deathY + 0.5) continue;
      const x0 = Math.ceil((Math.max(c.box.min.x, bounds.x0) - 0.25) / CELL), x1 = Math.floor((Math.min(c.box.max.x, bounds.x1) + 0.25) / CELL);
      const z0 = Math.ceil((Math.max(c.box.min.z, bounds.z0) - 0.25) / CELL), z1 = Math.floor((Math.min(c.box.max.z, bounds.z1) + 0.25) / CELL);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        const x = ix * CELL, z = iz * CELL;
        const k = key(ix, iz); let l = cells.get(k);
        if (l && l.some(n => Math.abs(n.y - top) < 0.06)) continue;
        if (!fits(x, top, z)) continue;
        // a higher floor right on top of this one would be standing on that one instead
        const n = { id: nodes.length, ix, iz, x, z, y: top, col: c, veil: false, risk: 0 };
        for (const v of veils) { const b = v.box; if (x + 0.42 > b.min.x && x - 0.42 < b.max.x && z + 0.42 > b.min.z && z - 0.42 < b.max.z && top + 1.8 > b.min.y && top < b.max.y) n.veil = true; }
        for (const bl of blooms) {
          if (bl.tipped || bl.disabled) continue;
          const dx = x - bl.position.x, dz = z - bl.position.z, d = Math.hypot(dx, dz);
          if (d < 16 && d > 0.3 && (dx * bl.facingDir.x + dz * bl.facingDir.z) / d > 0.42) n.risk++;
        }
        for (const a of streams) for (let si = 0; si < a.activeSegmentCount; si++) { const sg = a.segments[si]; const cx = x - sg.start.x, cy = top + 0.9 - sg.start.y, cz = z - sg.start.z; const al = cx * sg.dir.x + cy * sg.dir.y + cz * sg.dir.z; if (al < -0.35 || al > sg.length + 0.25) continue; const rx = cx - sg.dir.x * al, ry = cy - sg.dir.y * al, rz = cz - sg.dir.z * al; if (rx * rx + ry * ry + rz * rz < (a.radius + 0.25) ** 2) n.stream = a; }
        if (opts.closedGates) for (const d of opts.closedGates) { const r = (d.doorW || 2.8) / 2 + 0.5; if (Math.hypot(x - d.position.x, z - d.position.z) < r && top > d.position.y - 0.6 && top < d.position.y + (d.doorH || 3.2)) n.blocked = true; }
        if (n.blocked) continue;
        if (opts.danger) for (const d of opts.danger) if (Math.abs(d.x - x) < 0.8 && Math.abs(d.z - z) < 0.8 && Math.abs(d.y - top) < 0.6) n.danger = true;
        if (!l) cells.set(k, l = []);
        l.push(n); nodes.push(n);
      }
    }
    // Moving platforms: one virtual "on the platform" node each. You can step on or off wherever
    // the deck passes close to solid ground (you wait for it to come by).
    const rides = [];
    const boards = new Map();
    for (const s of shuttles) {
      if (!moving.has(s._colliderEntry) || (opts.skipShuttles && opts.skipShuttles.has(s))) continue;
      const mid = s.startPos.clone().lerp(s.endPos, 0.5);
      const v = { id: nodes.length, ix: Math.round(mid.x / CELL), iz: Math.round(mid.z / CELL), x: mid.x, z: mid.z, y: mid.y + s.size.y / 2, shuttle: s, risk: 0, virtual: true, links: [] };
      nodes.push(v); rides.push({ s, v });
      const best = new Map();
      for (let t = 0; t <= 1.0001; t += 0.05) {
        const pos = s.startPos.clone().lerp(s.endPos, t), deck = pos.y + s.size.y / 2;
        const hx = s.size.x / 2, hz = s.size.z / 2;
        for (let ix = Math.floor((pos.x - hx - 1) / CELL); ix <= Math.ceil((pos.x + hx + 1) / CELL); ix++)
          for (let iz = Math.floor((pos.z - hz - 1) / CELL); iz <= Math.ceil((pos.z + hz + 1) / CELL); iz++) {
            for (const n of cells.get(key(ix, iz)) || []) {
              const ex = Math.max(0, Math.abs(n.x - pos.x) - hx), ez = Math.max(0, Math.abs(n.z - pos.z) - hz), gap = Math.hypot(ex, ez);
              if (gap < 0.5 || gap > 1.25) continue; // stand clear of the deck footprint (a lift will not come down onto you)
              const dh = n.y - deck;
              if (dh > 1.3 || dh < -2.5) continue;
              const prev = best.get(n);
              if (!prev || gap + Math.abs(dh) * 0.3 < prev.score) best.set(n, { t, score: gap + Math.abs(dh) * 0.3, dh });
            }
          }
      }
      for (const [n, b] of best) {
        v.links.push({ to: n, type: 'alight', t: b.t, cost: 2 + Math.abs(b.dh) * 0.3 });
        if (-b.dh < 1.3) { let l = boards.get(n); if (!l) boards.set(n, l = []); l.push({ to: v, type: 'board', t: b.t, cost: 6 }); }
      }
    }
    const nav = { cells, nodes, hs, hh, fits, rides, boards, zid, deathY, special: [], bounds, builtAt: W.activeZone.zoneIndex };
    return nav;
  }

  function nodesAt(nav, ix, iz) { return nav.cells.get(key(ix, iz)) || []; }

  // Neighbours of node a. carrying: holding a relic or prism (Purge Veils would destroy it).
  function neighbours(nav, a, carrying, out) {
    out.length = 0;
    if (a.virtual) {
      for (const e of a.links) if (!(carrying && e.to.veil)) out.push(e);
      return out;
    }
    const bl = nav.boards.get(a); if (bl) for (const e of bl) out.push(e);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const diag = dx && dz;
      const list = nodesAt(nav, a.ix + dx, a.iz + dz);
      for (const b of list) {
        if (carrying && b.veil) continue;
        if (b.stream || b.danger) continue; // an air current would grab us there / we died going there
        const dh = b.y - a.y;
        const base = (diag ? 0.707 : 0.5) * (1 + b.risk * 0.8);
        if (Math.abs(dh) <= STEP) {
          if (diag) { // no corner cutting
            const ok1 = nodesAt(nav, a.ix + dx, a.iz).some(n => Math.abs(n.y - a.y) <= STEP + 0.05);
            const ok2 = nodesAt(nav, a.ix, a.iz + dz).some(n => Math.abs(n.y - a.y) <= STEP + 0.05);
            if (!ok1 || !ok2) continue;
          }
          out.push({ to: b, type: 'walk', cost: base });
        } else if (dh > STEP && dh <= JUMP_UP && !diag) {
          if (!nav.fits(a.x, b.y + 0.05, a.z)) continue; // headroom for the jump
          out.push({ to: b, type: 'jump', cost: base + 1.2 });
        } else if (dh < -STEP && !diag) {
          // drop: nothing in this column between us and b, and room to step out over it
          if (list.some(n => n !== b && n.y > b.y + 0.1 && n.y <= a.y + STEP)) continue;
          if (!nav.fits(b.x, a.y + 0.02, b.z)) continue;
          out.push({ to: b, type: 'drop', cost: base + Math.min(2, -dh * 0.15) });
        }
      }
    }
    // Running leaps over gaps (straight lines only).
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const step = Math.hypot(dx, dz) * CELL;
      for (let k = 3; k * step <= MAX_LEAP; k++) {
        let gap = true, clear = true;
        for (let j = 1; j < k; j++) {
          const mid = nodesAt(nav, a.ix + dx * j, a.iz + dz * j);
          if (mid.some(n => n.y > a.y - 1.2 && n.y < a.y + 2.2)) { gap = false; break; }
          if (!nav.fits(a.x + dx * j * CELL, a.y + 0.35, a.z + dz * j * CELL)) { clear = false; break; }
        }
        if (!gap || !clear) break;
        for (const b of nodesAt(nav, a.ix + dx * k, a.iz + dz * k)) {
          if (carrying && b.veil) continue;
          if (b.stream || b.danger) continue;
          const dh = b.y - a.y, dist = k * step;
          if (dh > 0.9 || dh < -4) continue;
          if (dh > 0.2 && dist > 2.2) continue;
          out.push({ to: b, type: 'leap', cost: dist * 1.4 + 2.5 + b.risk });
        }
      }
    }
    for (const e of nav.special) if (e.from === a && !(carrying && e.noCarry)) out.push(e);
    return out;
  }

  // Nearest node to a world point (prefers nodes at or just below y).
  function nearest(nav, x, y, z, maxR = 2.5, maxUp = 0.7, maxDown = 2.5) {
    let best = null, bd = Infinity;
    const r = Math.ceil(maxR / CELL), ix = Math.round(x / CELL), iz = Math.round(z / CELL);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      for (const n of nodesAt(nav, ix + i, iz + j)) {
        const dy = n.y - y; if (dy > maxUp || dy < -maxDown) continue;
        const d = Math.hypot(n.x - x, n.z - z) + Math.abs(dy) * 0.5;
        if (d < bd && Math.hypot(n.x - x, n.z - z) <= maxR) { bd = d; best = n; }
      }
    }
    return best;
  }
  function here(nav) {
    const p = P.position;
    return nearest(nav, p.x, p.y, p.z, 1.2, 0.5, 0.8);
  }

  // Everything reachable from start (Dijkstra distances).
  function flood(nav, start, carrying = false, limit = 200000) {
    const dist = new Map(); if (!start) return dist;
    const heap = [[0, start]]; dist.set(start, 0); const nb = []; let pops = 0;
    while (heap.length && pops++ < limit) {
      const [d, a] = popMin(heap);
      if (d > dist.get(a)) continue;
      for (const e of neighbours(nav, a, carrying, nb)) {
        const nd = d + e.cost;
        if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); pushH(heap, [nd, e.to]); }
      }
    }
    return dist;
  }
  // A* to any node satisfying goal(n); h = straight-line distance to (gx, gy, gz).
  function path(nav, start, goal, gx, gy, gz, carrying = false, limit = 120000) {
    if (!start) return null;
    const g = new Map([[start, 0]]), from = new Map(); const heap = [[0, start]]; const nb = []; let pops = 0;
    const h = n => Math.hypot(n.x - gx, n.z - gz) * 0.5 + Math.abs(n.y - gy) * 0.2;
    while (heap.length && pops++ < limit) {
      const [, a] = popMin(heap);
      if (goal(a)) {
        let c = a; const chain = []; // each step carries the edge that leads into its node
        while (from.has(c)) { const [p, e] = from.get(c); chain.unshift({ node: c, edge: e }); c = p; }
        chain.unshift({ node: start, edge: null });
        return chain;
      }
      const ga = g.get(a);
      for (const e of neighbours(nav, a, carrying, nb)) {
        const ng = ga + e.cost;
        if (ng < (g.get(e.to) ?? Infinity)) { g.set(e.to, ng); from.set(e.to, [a, e]); pushH(heap, [ng + h(e.to), e.to]); }
      }
    }
    return null;
  }
  function pushH(h, v) { h.push(v); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
  function popMin(h) {
    const top = h[0], last = h.pop();
    if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
    return top;
  }
  return { build, neighbours, nearest, here, flood, path, nodesAt, CELL, key };
})();
'nav ready';
