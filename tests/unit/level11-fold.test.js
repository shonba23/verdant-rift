// @vitest-environment jsdom
// Level 11 (Hall of Refracted Roots), stage 3: with Prism #2 on the east catwalk feeding the chasm
// Moonstone, some rift placement on the two relay Moonstones must carry the beam into the Reliquary receiver.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildZone } from './level-helpers.js';

function riftSpots(world, mesh) {
  const box = mesh.userData.collider.box, c = box.getCenter(new THREE.Vector3());
  const rc = new THREE.Raycaster(), spots = [];
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
    const dir = new THREE.Vector3(...d), side = new THREE.Vector3(d[2], 0, d[0]);
    for (let s = -2; s <= 2; s += 0.5) for (let h = -1.2; h <= 1.2; h += 0.6) {
      rc.set(c.clone().addScaledVector(dir, 3).addScaledVector(side, s).add(new THREE.Vector3(0, h, 0)), dir.clone().negate());
      const hit = rc.intersectObjects(world.physics.getAllRaycastMeshes(), false)[0];
      if (hit && hit.object === mesh) spots.push(hit);
    }
  }
  return spots;
}

describe('Level 11 stage 3 beam fold', () => {
  it('can light the Reliquary receiver through the chasm and vault Moonstones', () => {
    const { world } = buildZone(10);
    world.scene.updateMatrixWorld(true);
    const receiver = world.receivers.find(r => r.channelId === 'c4b_exit_a');
    let lit = false;
    receiver.energize = () => { lit = true; };
    for (const t of world.turrets) t.tipped = true;
    const [p1, p2] = world.prisms;
    p1.placeCleanly(new THREE.Vector3(-4.0, 0, -10.5), 0, world);
    p2.placeCleanly(new THREE.Vector3(7.2, 0, -20.5), 0, world);
    const aim = (p, t) => { p.yaw = Math.atan2(-(t.x - p.position.x), -(t.z - p.position.z)); };
    aim(p1, p2.position);
    const emitter = world.emitters[0];
    const slabs = world.physics.getAllRaycastMeshes().filter(m => m.userData.riftable && m.userData.collider);
    const low = slabs.find(m => m.userData.collider.box.getCenter(new THREE.Vector3()).x > 12.5);
    const high = slabs.find(m => Math.abs(m.userData.collider.box.getCenter(new THREE.Vector3()).z + 36.96) < 0.2);
    const ends = [];
    for (const hA of riftSpots(world, low)) for (const hB of riftSpots(world, high)) {
      if (lit) break;
      world.primaryRift = null; world.secondaryRift = null;
      if (!world.tryPlaceRift('green', hA) || !world.tryPlaceRift('yellow', hB)) continue;
      for (const r of [world.primaryRift, world.secondaryRift]) { r.openAnim = 1; r.mesh.updateMatrixWorld(true); }
      aim(p2, world.primaryRift.position);
      emitter.update(1 / 60, world);
      if (ends.length < 4) ends.push(emitter.segments.filter(s => s.visible).length);
    }
    expect(lit, JSON.stringify(ends)).toBe(true);
  });
});
