import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildZone } from './level-helpers.js';
import { TOTAL_ZONES, WORLD_MAP } from '../../js/core/Constants.js';

// A Sunstone Pedestal plate (radius ~0.9 m at y = +0.26) must have open air above it,
// otherwise no Relic can ever be set on it.
function blockersAbovePedestal(physics, pedestal) {
  const p = pedestal.position;
  const probe = new THREE.Box3(
    new THREE.Vector3(p.x - 0.5, p.y + 0.3, p.z - 0.5),
    new THREE.Vector3(p.x + 0.5, p.y + 1.2, p.z + 0.5)
  );
  return physics._allColliders().filter((c) => c.solid && !c.isHazard && c.box.intersectsBox(probe));
}

describe('level layout', () => {
  for (let i = 0; i < TOTAL_ZONES; i++) {
    it(`level ${i + 1} (${WORLD_MAP[i].code}): every Sunstone Pedestal has open space above its plate`, () => {
      const { world, physics } = buildZone(i);
      const buried = world.buttons
        .filter((b) => blockersAbovePedestal(physics, b).length > 0)
        .map((b) => `${b.channelId} at (${b.position.x.toFixed(1)}, ${b.position.y.toFixed(1)}, ${b.position.z.toFixed(1)})`);
      expect(buried).toEqual([]);
    });
  }
});
