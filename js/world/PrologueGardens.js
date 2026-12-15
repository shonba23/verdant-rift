import * as THREE from 'three';
import { PropKit } from './RuinProps.js';

// Geometry is local to the trial. PropKit batches each material into a single
// scenery mesh, outside the puzzle's collision, aiming and laser lists.
export function buildGarden(ctx, { springs = [], falls = [], beds, ledges }) {
  const kit = new PropKit();
  const { x, y, z } = ctx.origin;
  kit.place(x, y, z);
  const fern = ctx.fernCluster();
  const grass = ctx.grassCluster();
  let seed = 731;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  function gardenBed(cx, cy, cz, width, depth, size = 1) {
    const count = Math.ceil(width * depth * 9);
    for (let i = 0; i < count; i++) {
      const isFern = i % 5 === 0;
      const scale = size * (isFern ? 0.85 + random() * 0.58 : 0.35 + random() * 0.54);
      const tuft = (isFern ? fern : grass).clone();
      tuft.scale(scale, scale, scale).rotateY(random() * Math.PI * 2);
      tuft.translate(cx + (random() - 0.5) * width, cy, cz + (random() - 0.5) * depth);
      kit.add(isFern ? 'fern' : 'grass', tuft);
    }
  }

  function ledge(cx, cy, cz, width, drop) {
    kit.box('pillarStone', width, 0.28, 0.55, cx, cy - 0.14, cz);
    kit.box('trimMetal', width + 0.06, 0.06, 0.58, cx, cy - 0.22, cz);
    gardenBed(cx, cy, cz, width, 0.38, 0.88);
    for (let i = 0; i < width; i++) {
      const length = drop * (0.45 + random() * 0.55);
      const ivy = new THREE.PlaneGeometry(1.1 + random() * 0.9, length);
      ivy.rotateY((random() - 0.5) * 0.4);
      if (i % 2) ivy.scale(-1, 1, 1);
      ivy.translate(cx - width / 2 + i + 0.5, cy - length / 2, cz + 0.34 + random() * 0.05);
      kit.add('vine', ivy);
    }
  }

  // A bronze sun disc feeds a thin veil of water into a recessed drain.
  for (const [cx, wallZ] of springs) {
    const cz = wallZ + 0.18;
    kit.box('pillarStone', 1.53, 1.53, 0.23, cx, 3.52, cz, [0, 0, Math.PI / 4]);
    for (const radius of [0.55, 0.73]) {
      kit.add('astrolabeGold', new THREE.TorusGeometry(radius, 0.045, 5, 32).translate(cx, 3.52, cz + 0.13));
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      kit.box('bronze', 0.12, 0.42, 0.1, cx + 0.34 * Math.sin(a), 3.52 + 0.34 * Math.cos(a), cz + 0.13, [0, 0, -a]);
    }
    kit.box('heartwoodGlow', 0.22, 0.22, 0.12, cx, 3.52, cz + 0.18, [0, 0, Math.PI / 4]);
    kit.box('trimMetal', 1.52, 0.15, 0.5, cx, 2.62, cz);
    kit.box('bronze', 1.76, 0.08, 0.52, cx, 0.04, cz + 0.26);
    cascade(cx, cz + 0.26, 2.64, 0.08, 1.36);
    for (const side of [-1, 1]) gardenBed(cx + side * 1.24, 0, cz + 0.46, 0.86, 0.74, 1.24);
  }
  function cascade(cx, cz, top, bottom, width) {
    const sheet = new THREE.PlaneGeometry(width, top - bottom, 1, 10);
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = 1 - sheet.attributes.uv.getY(i);
      p.setZ(i, 0.22 * Math.sqrt(t));
    }
    kit.add('cascade', sheet.translate(cx, (top + bottom) / 2, cz));
  }
  for (const fall of falls) cascade(...fall);
  for (const bed of beds) gardenBed(...bed);
  for (const shelf of ledges) ledge(...shelf);
  fern.dispose();
  grass.dispose();
  kit.build(ctx.zone, ctx.world, { castShadow: false });
}
