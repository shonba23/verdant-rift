// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../../js/core/PhysicsWorld.js';
import { Rift } from '../../js/entities/Rift.js';

function makeBody(x, y, z, extra = {}) {
  return {
    position: new THREE.Vector3(x, y, z),
    velocity: new THREE.Vector3(),
    halfW: 0.42, height: 1.8, useGravity: true, grounded: false,
    onHazard() { this.died = true; },
    ...extra,
  };
}
const world = (a, b, player = null) => ({ primaryRift: a, secondaryRift: b, player, getDeathY: () => -8, audio: { play() {} }, spawnBurst() {} });

describe('live portal view', () => {
  it('places the virtual camera behind the exit rift even though matrixAutoUpdate is off', () => {
    const entry = new Rift('green', new THREE.Vector3(0, 1.5, -5), new THREE.Vector3(0, 0, 1));
    const exit = new Rift('yellow', new THREE.Vector3(20, 1.5, 0), new THREE.Vector3(-1, 0, 0));
    const main = new THREE.PerspectiveCamera(74, 16 / 9, 0.1, 240);
    main.position.set(0, 1.6, 0);              // 5 m in front of the entry, looking at it (-z)
    main.updateMatrixWorld(true);
    const virt = new THREE.PerspectiveCamera(74, 16 / 9, 0.1, 240);
    virt.matrixAutoUpdate = false;             // exactly how RenderPipeline creates it
    entry.computeVirtualCamera(main, exit, virt);

    const camPos = new THREE.Vector3().setFromMatrixPosition(virt.matrixWorld);
    // Should sit 5 m behind the exit plane (x = 25), at the same height
    expect(camPos.x).toBeCloseTo(25, 3);
    expect(camPos.y).toBeCloseTo(1.6, 3);
    expect(camPos.z).toBeCloseTo(0, 3);
    // Looking out through the exit, i.e. along the exit normal (-x)
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(virt.matrixWorld);
    expect(fwd.x).toBeCloseTo(-1, 3);
    // matrixWorldInverse must match the matrix the renderer will use
    const id = new THREE.Matrix4().multiplyMatrices(virt.matrixWorld, virt.matrixWorldInverse);
    const I = new THREE.Matrix4().elements;
    expect(id.elements.every((v, i) => Math.abs(v - I[i]) < 1e-6)).toBe(true);
  });
});

describe('safe rift exits', () => {
  it('a wall exit set low near a thin ledge lifts the player onto the ledge, never through it', () => {
    const physics = new PhysicsWorld();
    physics.addBox(0, -0.5, 0, 30, 1, 30, null);                  // ground, top y = 0
    physics.addBox(-9.85, 2, 0, 0.3, 4, 4, null);                 // entry wall face x = -9.7
    physics.addBox(8, 2.9, -8, 6, 0.2, 6, null);                  // thin ledge, top y = 3.0
    physics.addBox(8, 4.5, -11.15, 6, 3, 0.3, null);              // exit wall face z = -11.0
    const entry = new Rift('green', new THREE.Vector3(-9.66, 1.0, 0), new THREE.Vector3(1, 0, 0));
    const exit = new Rift('yellow', new THREE.Vector3(8, 3.55, -10.96), new THREE.Vector3(0, 0, 1));
    entry.openAnim = 1; exit.openAnim = 1;
    const w = world(entry, exit);
    const body = makeBody(-9.1, 0, 0);
    body.velocity.set(-6, 0, 0);
    for (let i = 0; i < 90 && !body.died; i++) physics.stepBody(body, 1 / 120, w, true);
    expect(body.died).toBeFalsy();
    expect(body.position.y).toBeGreaterThanOrEqual(2.99);       // on the ledge, not under it
    expect(body.position.z).toBeGreaterThan(-11.0 + 0.42 - 0.01);
  });

  it('a relic carried through a floor rift pops out of a wall rift in front of the wall', () => {
    const physics = new PhysicsWorld();
    physics.addBox(0, -0.5, 0, 30, 1, 30, null);
    physics.addBox(0, 2, -6.15, 6, 4, 0.3, null);                  // wall face z = -6.0
    const entry = new Rift('green', new THREE.Vector3(4, 0.03, 4), new THREE.Vector3(0, 1, 0));
    const exit = new Rift('yellow', new THREE.Vector3(0, 1.4, -5.96), new THREE.Vector3(0, 0, 1));
    entry.openAnim = 1; exit.openAnim = 1;
    const w = world(entry, exit);
    const relic = makeBody(4, 1.5, 4, { halfW: 0.42, height: 0.84 });
    relic.velocity.set(0, -6, 0);
    let teleported = false;
    relic.onTeleport = () => { teleported = true; };
    for (let i = 0; i < 120 && !relic.died; i++) physics.stepBody(relic, 1 / 120, w, true);
    expect(teleported).toBe(true);
    expect(relic.died).toBeFalsy();
    expect(relic.position.z).toBeGreaterThan(-6.0 + 0.4);         // out in the room
    expect(relic.position.y).toBeGreaterThanOrEqual(-0.001);      // above the ground
  });

  it('notifies the player controller hook without overriding the transformed yaw', () => {
    const entry = new Rift('green', new THREE.Vector3(0, 1.5, -5), new THREE.Vector3(0, 0, 1));
    const exit = new Rift('yellow', new THREE.Vector3(20, 1.5, 0), new THREE.Vector3(-1, 0, 0));
    entry.openAnim = 1; exit.openAnim = 1;
    let hooked = 0;
    const player = makeBody(0, 0, -4.4, { yaw: 0, pitch: 0, onRiftTransit() { hooked++; } });
    const w = world(entry, exit, player);
    entry.transitBody(player, exit, w);
    expect(hooked).toBe(1);
    // Walking -z into a +z-facing rift, out of a -x-facing rift: now facing -x (yaw = +PI/2)
    expect(player.yaw).toBeCloseTo(Math.PI / 2, 3);
  });
});
