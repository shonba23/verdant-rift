// @vitest-environment jsdom
// Level 16: the wind stream is folded through a rift (east wall -> south wall) so it comes back
// north across its own first leg. A rider heading north must stay on the downstream leg, not be
// grabbed by the upstream leg and sent round the loop forever.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { AetherCurrent } from '../../js/entities/ArcaneMechanics.js';

function fakeCurrent(segs) {
  const c = Object.create(AetherCurrent.prototype);
  Object.assign(c, {
    isActive: true, radius: 1.65, speed: 10.6, activeSegmentCount: segs.length,
    segments: segs.map(([s, d, len]) => ({ start: new THREE.Vector3(...s), dir: new THREE.Vector3(...d).normalize(), length: len })),
    _bodyCenter: new THREE.Vector3(), _tmpA: new THREE.Vector3(), _tmpB: new THREE.Vector3(),
  });
  return c;
}

describe('Aether current folded across itself', () => {
  it('keeps a rider at the crossing on the downstream (rifted) leg', () => {
    const cur = fakeCurrent([
      [[-12.45, 1.8, -7.2], [1, 0, 0], 25.1],   // leg 1: west wall -> rift on the east wall (S0)
      [[8.5, 1.85, -0.6], [0, 0, -1], 21.6],    // leg 2: out of the south-wall rift, heading north
    ]);
    const body = { position: new THREE.Vector3(8.5, 0.95, -6.8), height: 1.8, halfW: 0.42 };
    const out = { active: false, dir: new THREE.Vector3(), centerOffset: new THREE.Vector3(), speed: 0, stream: null };
    expect(cur.sampleBody(body, out)).toBe(true);
    expect(out.dir.z).toBeCloseTo(-1, 5);   // still flying north, not diverted east into the loop
  });
});

describe('Aether stream ending on a wall', () => {
  const out = () => ({ active: false, dir: new THREE.Vector3(), centerOffset: new THREE.Vector3(), speed: 0, stream: null });
  it('lets go of a rider pressed against the arrival monolith so they can walk away', () => {
    // Level 16 gatehouse: stream heads north along x = -6 and stops on the monolith face at z = -49.8.
    const cur = fakeCurrent([[[-6, 5.6, -32.2], [0, 0, -1], 17.6]]);
    cur.segments[0].endsAtWall = true;
    const pinned = { position: new THREE.Vector3(-6, 4.7, -49.38), height: 1.8, halfW: 0.42 };
    expect(cur.sampleBody(pinned, out())).toBe(false);
    const midway = { position: new THREE.Vector3(-6, 4.7, -40), height: 1.8, halfW: 0.42 };
    expect(cur.sampleBody(midway, out())).toBe(true);
  });
  it('keeps carrying riders to the top of a vertical geyser', () => {
    const cur = fakeCurrent([[[-10, 0.05, -29.4], [0, 1, 0], 6.85]]);
    cur.segments[0].endsAtWall = true;
    const top = { position: new THREE.Vector3(-10, 4.6, -29.4), height: 1.8, halfW: 0.42 };
    expect(cur.sampleBody(top, out())).toBe(true);
  });
});
