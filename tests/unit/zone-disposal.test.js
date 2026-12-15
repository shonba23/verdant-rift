import { expect, it, vi } from 'vitest';
import { buildZone } from './level-helpers.js';
import { getSoftDotTexture } from '../../js/core/ConceptKit.js';

it('releases zone motes and instance buffers while retaining the shared particle texture', () => {
  const { world, zone } = buildZone(12);
  const points = [];
  const batches = [];
  zone.group.traverse(obj => {
    if (obj.isPoints) points.push(obj);
    if (obj.isInstancedMesh) batches.push(obj);
  });
  expect(points.length).toBeGreaterThan(0);
  expect(batches.length).toBeGreaterThan(0);
  const buffers = new Set([...batches, ...points.flatMap(p => [p.geometry, p.material])]);
  const released = new Set();
  for (const resource of buffers) resource.addEventListener('dispose', () => released.add(resource));
  const dot = vi.spyOn(getSoftDotTexture(), 'dispose');
  try {
    world._disposeZone(zone);
    expect(released.size).toBe(buffers.size);
    expect(dot).not.toHaveBeenCalled();
  } finally {
    dot.mockRestore();
  }
});
