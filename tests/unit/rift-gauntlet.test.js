// @vitest-environment jsdom
// The Rift Gauntlet (Right Hand) from shon's 15 Dec sheets: light enough for the Performance
// preset, a right hand (thumb on -X), and the in-game hand uses it in the sculpt's place.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildRiftGauntlet } from '../../js/player/RiftGauntlet.js';
import { RiftHand, CUSTOM_MODEL_FRAME } from '../../js/player/RiftHand.js';

describe('Rift Gauntlet (sheet)', () => {
  it('builds a light right hand with 4 animated fingers and a thumb on the inner (-X) side', () => {
    const { group, fingerPivots, thumbPivot } = buildRiftGauntlet();
    let tris = 0;
    group.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    expect(tris).toBeLessThan(6000);
    expect(fingerPivots).toHaveLength(4);
    expect(thumbPivot.position.x).toBeLessThan(0);
  });

  it('takes the sculpt\'s place at the same pose, and a later GLB does not replace it', () => {
    const hand = new RiftHand(16 / 9);
    hand.useSheetGauntlet();
    expect(hand.proceduralPivot.visible).toBe(false);
    expect(hand._idlePos.toArray()).toEqual(CUSTOM_MODEL_FRAME.idlePos);
    const pivot = hand._customPivot;
    hand.setCustomModel(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    expect(hand._customPivot).toBe(pivot);
    expect(() => hand.update(1 / 60, { speed: 0, grounded: true })).not.toThrow();
  });
});
