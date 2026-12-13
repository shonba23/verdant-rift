// @vitest-environment jsdom
// Every level's wayshrine (where you respawn) must be safe: no Stalker Bloom may shoot a player
// who walks around the spawn point and the shrine itself.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildZone } from './level-helpers.js';

function damageAt(world, zone, pos) {
  const player = {
    position: pos.clone(), motionSpeed: 7.8, damageTaken: 0, heldCube: null,
    takeDamage(a) { this.damageTaken += a; },
  };
  const saved = world.player;
  world.player = player;
  world.getTimeScaleAt = world.getTimeScaleAt || (() => 1);
  try {
    for (const b of zone.turrets) {
      for (let t = 0; t < 1.5; t += 1 / 60) b.update(1 / 60, world, t);
    }
  } finally { world.player = saved; }
  return player.damageTaken;
}

describe('safe wayshrine spawns', () => {
  for (let i = 0; i < 19; i++) {
    it(`level ${i + 1}: no bloom can hit you at the spawn point or shrine`, () => {
      const { world, zone } = buildZone(i);
      if (!zone.turrets.length) return;
      world.scene.updateMatrixWorld(true);
      const ws = zone.wayshrines[0];
      const spots = [ws.spawnPos, ws.position, ws.position.clone().add(new THREE.Vector3(1.5, 0, 0)), ws.position.clone().add(new THREE.Vector3(-1.5, 0, 0))];
      const hits = spots.map(p => [p.toArray().map(v => +v.toFixed(1)), damageAt(world, zone, p)]).filter(h => h[1] > 0);
      expect(hits).toEqual([]);
    });
  }
});
