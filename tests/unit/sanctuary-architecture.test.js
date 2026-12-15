import { describe, it, expect } from 'vitest';
import { buildZone } from './level-helpers.js';

// The Sanctuary floor tiles, wall panels, door archways and torches are visual only:
// they must never become something the player, rifts or laser beams can hit.
describe('sanctuary architecture is visual only', () => {
  for (const z of [0, 1, 2, 5, 12, 18]) {
    it(`zone ${z}: decorations are not collision or raycast targets`, () => {
      const { physics, zone, world } = buildZone(z);
      const hitMeshes = new Set([...physics.raycastMeshes, ...physics.laserMeshes]);
      const decorative = [];
      zone.group.traverse((o) => {
        if (o.isMesh && o.userData.decorative) decorative.push(o);
      });
      const water = decorative.filter(m => m.material === world.textures.get('cascade'));
      expect(water).toHaveLength(z < 3 ? 1 : 0);
      for (const m of decorative) expect(hitMeshes.has(m)).toBe(false);
      for (const c of physics.colliders) {
        if (c.mesh) expect(c.mesh.userData.decorative).not.toBe(true);
      }
    });
  }

  it('keeps the first spawn centered, in range of the offset shrine and facing a clear aisle', () => {
    const { zone } = buildZone(0);
    const shrine = zone.wayshrines[0];
    expect(zone.spawnPos.x).toBe(0);
    expect(zone.spawnPos.z).toBeCloseTo(-2.6);
    expect(zone.spawnYaw).toBe(0);
    expect(shrine.position.x).toBeLessThan(-1);
    expect(shrine.position.distanceTo(zone.spawnPos)).toBeLessThan(shrine.activationRadius);
  });

  it('room shells use the sanctuary wall panel and floor tile', () => {
    const { zone, world } = buildZone(0);
    const mats = new Set();
    zone.group.traverse((o) => { if (o.isMesh) mats.add(o.material); });
    expect(mats.has(world.textures.get('sanctuaryWall'))).toBe(true);
    expect(mats.has(world.textures.get('floor'))).toBe(true);
    expect(mats.has(world.textures.get('floorMedallion'))).toBe(true);
  });

  it('meadow ruins, chasm grass islands and the Heartwood Tree are built as scenery', () => {
    const z0 = buildZone(0).zone;
    expect(z0.meadowRuinCount).toBeGreaterThan(0);
    const { zone: z1 } = buildZone(1);
    expect(z1.floatingLeafCount).toBeGreaterThan(0);
    expect(z1.grassBedCount).toBeGreaterThan(0);
    const { zone: z18, world } = buildZone(18);
    expect(z18.heartwoodTreeBuilt).toBe(true);
    let glow = false;
    z18.group.traverse((o) => { if (o.isMesh && o.material === world.textures.get('heartwoodGlow')) glow = o.userData.decorative === true; });
    expect(glow).toBe(true);
  });
});
