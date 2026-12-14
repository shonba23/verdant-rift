// Concept-sheet assets (Dec 2026): slow-motion fields, floor buttons, sliding doors, arch ribs.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildZone } from './level-helpers.js';
import { ChronosDome, ChronosTunnel } from '../../js/entities/ArcaneMechanics.js';
import { SunstonePedestal, SanctuaryGate } from '../../js/entities/SanctuaryObjects.js';
import { getArchRibGeometry } from '../../js/world/ArchRibKit.js';

function fakeWorld(playerPos, physics = null) {
  return {
    player: { position: playerPos },
    audio: { play() {} },
    physics,
    isChannelActive: () => true,
    triggerReactiveLine() {},
  };
}

describe('concept-sheet assets', () => {
  it('level 11 corridor has an amber slow-motion tunnel that only slows inside the tube', () => {
    const { world } = buildZone(11);
    const tunnel = world.chronosDomes.find((d) => d instanceof ChronosTunnel);
    expect(tunnel).toBeTruthy();
    const c = tunnel.position;
    expect(tunnel.containsPoint(c)).toBe(true);
    expect(tunnel.containsPoint(new THREE.Vector3(c.x, c.y, c.z + tunnel.length * 0.45))).toBe(true);
    expect(tunnel.containsPoint(new THREE.Vector3(c.x, c.y, c.z + tunnel.length * 0.55))).toBe(false);
    expect(tunnel.containsPoint(new THREE.Vector3(c.x + tunnel.radius + 0.1, c.y, c.z))).toBe(false);
    expect(world.getTimeScaleAt(c)).toBeLessThan(1);
    expect(() => tunnel.update(1 / 60, fakeWorld(c.clone()), 1)).not.toThrow();
  });

  it('chronos dome grows its membrane in and stands its monoliths on the floor', () => {
    const { world } = buildZone(11);
    const dome = world.chronosDomes.find((d) => !(d instanceof ChronosTunnel));
    expect(dome).toBeInstanceOf(ChronosDome);
    const w = fakeWorld(new THREE.Vector3(999, 0, 999), world.physics);
    w.zoneId = dome.zoneId;
    for (let i = 0; i < 120; i++) dome.update(1 / 60, w, i / 60);
    expect(dome.shell.visible).toBe(true);
    expect(dome.shell.scale.x).toBeGreaterThan(0.9);
    expect(dome.monoliths.children.length).toBe(4);
  });

  it('floor button core sinks 0.10 m when pressed', () => {
    const p = new SunstonePedestal(new THREE.Vector3(0, 0, 0), 'x');
    const idleY = p.plate.position.y;
    const w = { player: { position: new THREE.Vector3(0, 0.1, 0) }, cubes: [], audio: { play() {} }, spawnBurst() {}, isWingFlagSet: () => false };
    for (let i = 0; i < 120; i++) p.update(1 / 60, w);
    expect(p.isActive).toBe(true);
    expect(idleY - p.plate.position.y).toBeCloseTo(0.1, 2);
  });

  it('sliding door leaves move sideways out of the opening', () => {
    const g = new SanctuaryGate(new THREE.Vector3(0, 0, 0), []);
    const w = {
      player: { position: new THREE.Vector3(0, 0, 3) },
      audio: { play() {} },
      physics: { setDynamicColliders() {} },
      isChannelActive: () => true,
    };
    for (let i = 0; i < 120; i++) g.update(1 / 60, w);
    expect(g.leftLeaf.position.x).toBeLessThan(-g.doorW * 0.5);
    expect(g.rightLeaf.position.x).toBeGreaterThan(g.doorW * 0.5);
    expect(g._colliderEntry.solid).toBe(false);
  });

  it('arch rib geometry spans the requested width and rise', () => {
    const geo = getArchRibGeometry(2.0, 1.6, 0.42, 0.35);
    geo.stone.computeBoundingBox();
    const b = geo.stone.boundingBox;
    expect(b.max.x - b.min.x).toBeCloseTo(4.42, 1);
    expect(b.max.y).toBeCloseTo(1.6 + 0.21, 1);
    expect(b.max.z - b.min.z).toBeCloseTo(0.35, 2);
  });
});
