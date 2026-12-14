// @vitest-environment jsdom
// The gauntlet's forearm from shon's Rift Hand sheet: built in the hand GLB's model space,
// light enough for the Performance preset, and long enough to leave the frame.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildRiftVambrace, ARM_CUT_Y } from '../../js/player/RiftVambrace.js';

describe('Rift vambrace', () => {
  it('builds a light bronze vambrace below the wrist cut that runs out of frame', () => {
    const g = buildRiftVambrace();
    let tris = 0;
    const box = new THREE.Box3();
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry;
      const n = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      tris += n * (o.isInstancedMesh ? o.count : 1);
      box.expandByObject(o);
    });
    expect(tris).toBeGreaterThan(500);
    expect(tris).toBeLessThan(8000);
    expect(box.max.y).toBeGreaterThan(ARM_CUT_Y);
    expect(box.min.y).toBeLessThan(-3);
  });
});
