// @vitest-environment jsdom
// A lift coming down on a player standing underneath it must not push them through the floor.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../../js/core/PhysicsWorld.js';
import { StoneShuttle } from '../../js/entities/ArcaneMechanics.js';

const textures = { get: () => new THREE.MeshStandardMaterial() };

describe('Stone Shuttle crush safety', () => {
  it('stops above a player standing under it instead of crushing them through the floor', () => {
    const physics = new PhysicsWorld();
    physics.addBox(0, -0.5, -22.5, 20, 1, 20, null);                     // floor, top y = 0
    // Level 10 west lift: rides from y = -0.25 up to 2.95; start the cycle at the top, coming down.
    const lift = new StoneShuttle(new THREE.Vector3(-5.2, -0.25, -22.5), new THREE.Vector3(-5.2, 2.95, -22.5),
      new THREE.Vector3(2.8, 0.5, 2.8), 0.55, textures, null, { motionMode: 'smooth', initialPhase: 1.0 });
    const body = {
      position: new THREE.Vector3(-4.3, 0, -22.5), velocity: new THREE.Vector3(), halfW: 0.42, height: 1.8,
      useGravity: true, grounded: true, onHazard() { this.died = true; },
    };
    const world = {
      player: body, cubes: [], prisms: [], physics, getDeathY: () => -8,
      isChannelActive: () => true, audio: { play() {} }, spawnBurst() {},
    };
    body.position.y = -50; lift.update(1 / 120, world); body.position.y = 0;   // settle the lift at the top first
    for (let i = 0; i < 600 && !body.died; i++) {
      lift.update(1 / 120, world);
      physics.stepBody(body, 1 / 120, world, false);
    }
    expect(body.died).toBeFalsy();
    expect(body.position.y).toBeCloseTo(0, 1);
    expect(body.position.x).toBeCloseTo(-4.3, 1);
    expect(lift.position.y - 0.25).toBeGreaterThanOrEqual(1.8);   // lift bottom held above the head
  });
});
