// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../../js/core/PhysicsWorld.js';
import { Rift } from '../../js/entities/Rift.js';

function makeBody(x, y, z) {
  return {
    position: new THREE.Vector3(x, y, z),
    velocity: new THREE.Vector3(),
    halfW: 0.42,
    height: 1.8,
    useGravity: true,
    grounded: false,
    onHazard() { this.died = true; },
  };
}

function makeWorld(physics, a, b) {
  return { primaryRift: a, secondaryRift: b, getDeathY: () => -8, audio: { play() {} }, spawnBurst() {} };
}

// Mirrors Trial I: Moonstone slab on the west wall, exit slab on the east balcony.
function buildTrialOneRoom() {
  const physics = new PhysicsWorld();
  physics.addBox(0, -0.5, -15, 20, 1, 30, null);            // main floor (top y = 0)
  physics.addBox(-9.84, 2.2, -6.5, 0.3, 3.8, 4.4, null);    // entry slab, face x = -9.69
  physics.addBox(9.84, 5.4, -16.5, 0.3, 3.8, 4.4, null);    // exit slab,  face x =  9.69
  physics.addBox(6.8, 3.4, -16.5, 6.2, 0.5, 6.4, null);     // east balcony (top y = 3.65)
  physics.addBox(10.3, 5.75, -15, 0.6, 11.5, 30, null);     // east shell wall
  const entry = new Rift('green', new THREE.Vector3(-9.654, 1.5, -6.5), new THREE.Vector3(1, 0, 0));
  const exit = new Rift('yellow', new THREE.Vector3(9.654, 5.06, -16.5), new THREE.Vector3(-1, 0, 0));
  entry.openAnim = 1; exit.openAnim = 1;
  return { physics, entry, exit };
}

describe('rift transit between wall rifts', () => {
  it('lands the player on the exit balcony instead of dropping them through the floor', () => {
    const { physics, entry, exit } = buildTrialOneRoom();
    const world = makeWorld(physics, entry, exit);
    const body = makeBody(-9.0, 0, -6.5);          // walking west into the entry rift
    body.velocity.set(-7.8, 0, 0);
    body.grounded = true;

    for (let i = 0; i < 30 && !body.died; i++) physics.stepBody(body, 1 / 120, world, true);

    expect(body.died).toBeFalsy();
    expect(body.position.x).toBeGreaterThan(3.7);   // still above the balcony
    expect(body.position.y).toBeCloseTo(3.65, 1);   // standing on top of it
  });

  it('places the body fully clear of the exit wall', () => {
    const { physics, entry, exit } = buildTrialOneRoom();
    const world = makeWorld(physics, entry, exit);
    const body = makeBody(-9.02, 0, -6.5);
    body.velocity.set(-7.8, 0, 0);
    entry.transitBody(body, exit, world);
    expect(body.position.x + body.halfW).toBeLessThanOrEqual(9.69);
  });
});

describe('rift transit through floor rifts', () => {
  // Trial II plunge well: floor rift at the bottom of a shaft, exit rift high on the south wall.
  function buildPlungeWell() {
    const physics = new PhysicsWorld();
    physics.addBox(6, -5.44, -6, 4.4, 0.3, 4.4, null);          // well floor slab, top y = -5.29
    physics.addBox(0, 6.2, -0.46, 4.6, 4.2, 0.3, null);         // south wall launch slab, face z = -0.61
    const entry = new Rift('green', new THREE.Vector3(6, -5.254, -6), new THREE.Vector3(0, 1, 0));
    const exit = new Rift('yellow', new THREE.Vector3(0, 5.6, -0.646), new THREE.Vector3(0, 0, -1));
    entry.openAnim = 1; exit.openAnim = 1;
    return { physics, entry, exit, world: makeWorld(physics, entry, exit) };
  }

  it('a falling player enters a floor rift and is flung out of the wall rift', () => {
    const { physics, entry, exit, world } = buildPlungeWell();
    const body = makeBody(6, -1, -6);
    body.velocity.set(0, -10, 0);

    for (let i = 0; i < 120 && !body.died; i++) physics.stepBody(body, 1 / 120, world, true);

    expect(body.died).toBeFalsy();
    expect(body.position.z).toBeLessThan(-2);       // flung north, away from the south wall
    expect(body.position.y).toBeGreaterThan(2);     // still airborne high up, nowhere near the well
  });
});
