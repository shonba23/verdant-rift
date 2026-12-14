// @vitest-environment jsdom
// Stepping off the edge of a wide balcony must not shove the player across the whole slab
// (Level 15 cloister balcony: the player ended up outside the map and died).
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../../js/core/PhysicsWorld.js';

describe('Physics edge grazing', () => {
  it('lets a body drop past a wide slab edge without teleporting it sideways', () => {
    const physics = new PhysicsWorld();
    physics.addBox(0, -0.5, -11.5, 24, 1, 23, null);        // cloister floor, top y = 0
    physics.addBox(0, 3.15, -21.1, 24, 0.5, 3.8, null);     // balcony slab y 2.9..3.4, z -19.2..-23
    const body = {
      position: new THREE.Vector3(0.04, 3.37, -18.79), velocity: new THREE.Vector3(-0.02, -1.15, 0.18),
      halfW: 0.42, height: 1.8, useGravity: true, grounded: false, onHazard() { this.died = true; },
    };
    const world = { player: body, cubes: [], prisms: [], physics, getDeathY: () => -12, audio: { play() {} } };
    for (let i = 0; i < 240 && !body.died; i++) {
      const prev = body.position.clone();
      physics.stepBody(body, 1 / 120, world, false);
      expect(body.position.distanceTo(prev)).toBeLessThan(0.5);
    }
    expect(body.died).toBeFalsy();
    expect(body.position.y).toBeCloseTo(0, 1);
    expect(Math.abs(body.position.x)).toBeLessThan(0.5);
  });
});
