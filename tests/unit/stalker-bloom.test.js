import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../../js/core/PhysicsWorld.js';
import { StalkerBloom } from '../../js/entities/ArcaneMechanics.js';

function makeWorld(playerPos) {
  const physics = new PhysicsWorld();
  const player = {
    position: playerPos.clone(),
    motionSpeed: 7.8, // walking normally
    damageTaken: 0,
    takeDamage(amount) { this.damageTaken += amount; },
  };
  return {
    physics,
    player,
    cubes: [],
    prisms: [],
    primaryRift: null,
    secondaryRift: null,
    assets: null,
    audio: { play() {} },
    spawnBurst() {},
    triggerReactiveLine() {},
    getTimeScaleAt: () => 1,
  };
}

function runBloom(world, seconds) {
  const bloom = new StalkerBloom(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1));
  for (let t = 0; t < seconds; t += 1 / 60) bloom.update(1 / 60, world, t);
  return bloom;
}

describe('Stalker Bloom sight range', () => {
  it('shoots a moving player standing in front of it in the same courtyard', () => {
    const world = makeWorld(new THREE.Vector3(0, 0, 9));
    runBloom(world, 1.0);
    expect(world.player.damageTaken).toBeGreaterThan(0);
  });

  it('ignores a player in a neighbouring room more than 20 m away', () => {
    // Trial V: mezzanine Bloom was hitting the player back in the entry atrium ~22 m away.
    const world = makeWorld(new THREE.Vector3(3, -4.6, 21));
    runBloom(world, 1.0);
    expect(world.player.damageTaken).toBe(0);
  });
});
