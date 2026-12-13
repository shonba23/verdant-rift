// @vitest-environment jsdom
// Level 8 (Crossing of Light): a player who re-aims the Sunbeam Bridge onto the obelisk
// Moonstone must be able to get off the far end of that bridge.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildZone } from './level-helpers.js';
import { Rift } from '../../js/entities/Rift.js';

function setup() {
  const { world, physics } = buildZone(7);
  // Rifts exactly where the game clamps them: S0 catches the emitter, M2 re-emits the bridge west.
  const s0 = new Rift('green', new THREE.Vector3(11.66, 1.4, -9.8), new THREE.Vector3(-1, 0, 0));
  const m2 = new Rift('yellow', new THREE.Vector3(5.16, 3.8, -29.0), new THREE.Vector3(-1, 0, 0));
  s0.openAnim = 1; m2.openAnim = 1;
  world.primaryRift = s0; world.secondaryRift = m2;
  world.scene.updateMatrixWorld(true);
  world.bridges[0].update(1 / 60, world, 0);
  return { world, physics };
}

function walkEast(world, physics, z, jumpAtX) {
  const body = {
    position: new THREE.Vector3(0, 3.95, z), velocity: new THREE.Vector3(), halfW: 0.42, height: 1.8,
    useGravity: true, grounded: false, onHazard() { this.died = true; },
  };
  let jumped = false;
  for (let i = 0; i < 240 && !body.died; i++) {
    body.velocity.x = 7.8; body.velocity.z = 0;
    if (jumpAtX !== null && !jumped && body.grounded && body.position.x >= jumpAtX) { body.velocity.y = 9.8; jumped = true; }
    physics.stepBody(body, 1 / 120, world, true);
  }
  return body;
}

describe('Level 8 tier-2 sunbeam bridge', () => {
  it('lets the player step off the bridge onto the East Obelisk', () => {
    const { world, physics } = setup();
    const ends = [];
    let reached = false;
    for (let z = -27.4; z >= -30.6 && !reached; z -= 0.1) {
      for (const jumpAt of [null, 1.5, 2.5, 3.5]) {
        const b = walkEast(world, physics, z, jumpAt);
        ends.push([+z.toFixed(1), jumpAt, b.position.toArray().map(v => +v.toFixed(2))]);
        if (!b.died && b.position.x > 6.5 && Math.abs(b.position.y - 3.6) < 0.1 && b.position.z < -25.5) { reached = true; break; }
      }
    }
    expect(reached, JSON.stringify(ends.slice(0, 8))).toBe(true);
  });
});
