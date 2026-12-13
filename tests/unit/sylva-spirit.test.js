// SYLVA's ghost form: builds without WebGL, appears while he speaks, and fades after silence.
import { describe, it, expect } from 'vitest';
import { SylvaSpirit } from '../../js/entities/SylvaSpirit.js';

describe('SylvaSpirit', () => {
  it('materialises while speaking and dissolves after he falls silent', () => {
    const s = new SylvaSpirit();
    expect(s.group.visible).toBe(false);
    for (let i = 0; i < 90; i++) s.update(1 / 60, true, 0.6);
    expect(s.group.visible).toBe(true);
    expect(s._fade).toBeGreaterThan(0.99);
    expect(s.robeMat.uniforms.uReveal.value).toBeGreaterThan(0.99);
    for (let i = 0; i < 60 * 4; i++) s.update(1 / 60, false, 0);
    expect(s._fade).toBe(0);
    expect(s.group.visible).toBe(false);
    s.dispose();
  });

  it('keeps every vertex finite', () => {
    const s = new SylvaSpirit();
    let bad = 0;
    s.group.traverse((o) => {
      const p = o.geometry?.attributes?.position;
      if (!p) return;
      for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) bad++;
    });
    expect(bad).toBe(0);
    s.dispose();
  });
});
