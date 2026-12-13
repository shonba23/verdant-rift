// @vitest-environment jsdom
// Level 10 (Prism Grotto), stage 2: there must be some way to put the prism on the east dais and two
// rifts on the stage-2 Moonstones so the Solar Beam reaches Receiver #2 behind the glass.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildZone } from './level-helpers.js';

// Every rift spot a player could pick on this slab (both faces, sampled along its width).
function riftSpots(world, mesh) {
  const box = mesh.userData.collider.box, c = box.getCenter(new THREE.Vector3());
  const rc = new THREE.Raycaster(), spots = [];
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
    const dir = new THREE.Vector3(...d), side = new THREE.Vector3(d[2], 0, d[0]);
    for (let s = -2; s <= 2; s += 0.5) {
      rc.set(c.clone().addScaledVector(dir, 3).addScaledVector(side, s), dir.clone().negate());
      const hit = rc.intersectObjects(world.physics.getAllRaycastMeshes(), false)[0];
      if (hit && hit.object === mesh) spots.push(hit);
    }
  }
  return spots;
}

describe('Level 10 stage 2 beam puzzle', () => {
  it('can route the Solar Beam to Receiver #2 through the stage-2 Moonstones', () => {
    const { world } = buildZone(9);
    world.scene.updateMatrixWorld(true);
    world.vfxGroup = world.vfxGroup || new THREE.Group();
    const receiver = world.receivers.find(r => r.channelId === 'c4a_gallery_gate');
    let lit = false;
    receiver.energize = () => { lit = true; };
    for (const t of world.turrets) t.tipped = true;      // ignore Blooms: this checks beam geometry only
    const emitter = world.emitters.find(e => Math.abs(e.position.z + 26.5) < 0.1);
    const prism = world.prisms[0];
    const slabs = world.physics.getAllRaycastMeshes().filter(m => {
      if (!m.userData.riftable || !m.userData.collider) return false;
      const z = m.userData.collider.box.getCenter(new THREE.Vector3()).z;
      return z < -17.5 && z > -36.0;
    });
    expect(slabs.length).toBeGreaterThanOrEqual(2);
    const tried = [];
    for (let i = 0; i < slabs.length && !lit; i++) {
      for (let j = 0; j < slabs.length && !lit; j++) {
        if (i === j) continue;
        for (const hA of riftSpots(world, slabs[i])) for (const hB of riftSpots(world, slabs[j])) {
        if (lit) break;
        world.primaryRift = null; world.secondaryRift = null;
        if (!world.tryPlaceRift('green', hA) || !world.tryPlaceRift('yellow', hB)) continue;
        for (const r of [world.primaryRift, world.secondaryRift]) { r.openAnim = 1; r.mesh.updateMatrixWorld(true); }
        if (tried.length < 6) tried.push([world.primaryRift.position.toArray(), world.secondaryRift.position.toArray()].map(a => a.map(v => +v.toFixed(2))));
        for (let x = 4.0; x <= 10.0 && !lit; x += 0.5) {
          prism.placeCleanly(new THREE.Vector3(x, 0.8, -26.5), 0, world);
          for (let a = 0; a < 24 && !lit; a++) {
            prism.yaw = (a / 24) * Math.PI * 2;
            emitter.update(1 / 60, world);
          }
        }
        }
      }
    }
    expect(lit, JSON.stringify(tried)).toBe(true);
  });
});
