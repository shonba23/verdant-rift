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

  it('pushes a player sideways (not down through the floor) when a diagonal lift slides into their head', () => {
    // Level 13 Observatory shuttle: rides diagonally from (5.4, 0.25, -27.2) to (5.4, 3.35, -32.8).
    // Coming down it also slides south, so its leading edge can clip a walker's head from the side.
    const physics = new PhysicsWorld();
    physics.addBox(0, -0.5, -26, 25.2, 1, 52, null);                     // big floor slab, top y = 0
    const lift = new StoneShuttle(new THREE.Vector3(5.4, 0.25, -27.2), new THREE.Vector3(5.4, 3.35, -32.8),
      new THREE.Vector3(3.4, 0.5, 3.4), 1.55, textures, null, { motionMode: 'smooth', initialPhase: 1.0 });
    const body = {
      position: new THREE.Vector3(5.36, 0, -26.76), velocity: new THREE.Vector3(), halfW: 0.42, height: 1.8,
      useGravity: true, grounded: true, onHazard() { this.died = true; },
    };
    const world = {
      player: body, cubes: [], prisms: [], physics, getDeathY: () => -8,
      isChannelActive: () => true, audio: { play() {} }, spawnBurst() {},
    };
    // Put the lift where it was in the bot run: bottom at y 0.92, south edge at z -27.16, coming down.
    lift.phase = 1.0 + 0.62; lift.update(0, world);
    lift.update(1 / 120, world);
    for (let i = 0; i < 240 && !body.died; i++) {
      // the player keeps walking north-west into the lift's path
      body.velocity.x = -0.5; body.velocity.z = -0.5;
      const prev = body.position.clone();
      lift.update(1 / 120, world);
      physics.stepBody(body, 1 / 120, world, false);
      expect(body.position.distanceTo(prev)).toBeLessThan(0.5);   // no teleport out of the map
      expect(body.position.y).toBeGreaterThan(-0.05);
    }
    expect(body.died).toBeFalsy();
  });
});
