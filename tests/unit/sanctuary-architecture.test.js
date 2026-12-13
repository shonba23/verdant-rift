import { describe, it, expect } from 'vitest';
import { buildZone } from './level-helpers.js';

// The Sanctuary floor tiles, wall panels, door archways and torches are visual only:
// they must never become something the player, rifts or laser beams can hit.
describe('sanctuary architecture is visual only', () => {
  for (const z of [0, 2, 5, 12]) {
    it(`zone ${z}: decorations are not collision or raycast targets`, () => {
      const { physics, zone } = buildZone(z);
      const hitMeshes = new Set([...physics.raycastMeshes, ...physics.laserMeshes]);
      const decorative = [];
      zone.group.traverse((o) => {
        if (o.isMesh && o.userData.decorative) decorative.push(o);
      });
      for (const m of decorative) expect(hitMeshes.has(m)).toBe(false);
      for (const c of physics.colliders) {
        if (c.mesh) expect(c.mesh.userData.decorative).not.toBe(true);
      }
    });
  }

  it('room shells use the sanctuary wall panel and floor tile', () => {
    const { zone, world } = buildZone(0);
    const mats = new Set();
    zone.group.traverse((o) => { if (o.isMesh) mats.add(o.material); });
    expect(mats.has(world.textures.get('sanctuaryWall'))).toBe(true);
    expect(mats.has(world.textures.get('floor'))).toBe(true);
    expect(mats.has(world.textures.get('floorMedallion'))).toBe(true);
  });
});
