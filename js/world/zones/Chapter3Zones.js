import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  WindstoneSigil,
  SanctuaryGate,
} from '../../entities/SanctuaryObjects.js';
import {
  StalkerBloom,
  SunbeamBridge,
  StoneShuttle,
} from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter III: The Sunbeam Aqueducts (Zones 7 & 8).
 *
 * Full-scale multi-stage light-architecture expeditions (5–7 minutes per zone):
 *  - C3A (Zone 7 — Crossing of Light): 1 Sunbeam Emitter leapfrogged across 3 vertical
 *    aqueduct tiers (y = 0 -> 3.6 -> 7.2 -> 3.6) with 100% chasm-suspended Moonstones.
 *  - C3B (Zone 8 — Aegis of Dawn): Vertical Aegis Shield gauntlet against twin Blooms ->
 *    repurposing the exact same Sunbeam into a West Gorge Flank Bridge and High East Bastion Bridge.
 */

// =============================================================================
// ZONE 7 — C3A: Crossing of Light (3-Tier Sunbeam Bridge Leapfrog)
// =============================================================================
ZoneBuilder.registerZone(7, {
  isV64Redesigned: true,
  quote: 'Welcome to the Sunbeam Aqueducts. Weave one golden walkway across three rising tiers of ruined stone—lift the eastern relics and span the northern abyss.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 3.6, -64),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 16.5,
      d: 54,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 3.6, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Sunken Enchanted Mire across the entire aqueduct canyon floor
    ctx.box(0, -6.8, -27.0, 23.6, 0.4, 53.6, 'acid');

    // --- STAGE 1: SOUTH OVERLOOK TERRACE (y = 0, z ∈ [0, -7.8]) ---
    ctx.box(0, -0.5, -3.9, 24.0, 1.0, 7.8, 'floor');
    ctx.pillar(-10.2, 0, -7.2, 7.6, { solid: true, radius: 0.48 });
    ctx.pillar(10.2, 0, -7.2, 7.6, { solid: true, radius: 0.48 });

    // Source Moonstone S0 suspended on East Canyon Wall at z = -9.8, y = 1.2 (catches Sunbeam Emitter!)
    ctx.box(11.85, 1.2, -9.8, 0.3, 2.8, 4.0, 'white');

    // --- CENTRAL AQUEDUCT PIER (y = 0, x ∈ [-12.0, +2.0], z ∈ [-22.0, -28.0]) ---
    ctx.box(-5.0, -0.5, -25.0, 14.0, 1.0, 6.0, 'floor');
    ctx.pillar(-10.8, -6.6, -22.6, 6.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(1.2, -6.6, -22.6, 6.2, { solid: false, radius: 0.56, moss: false });

    // Moonstone M1 on South Face of Central Pier (y = 0.15, facing South +Z over chasm -> Tier-1 Bridge!)
    ctx.box(-4.8, 0.15, -21.85, 1.7, 2.6, 0.3, 'white');

    // Sculpted Auto-Step West Staircase climbing Central Pier (y = 0) -> West Mid-Tier Terrace (y = 3.6)
    ctx.staircase(-10.0, 0, -22.6, {
      width: 3.2,
      rise: 3.6,
      run: 5.4,
      dir: 'north',
      style: 'dark',
    });

    // --- STAGE 2: WEST MID-TIER TERRACE (y = 3.6) & CENTRAL NORTH BRIDGEHEAD (y = 3.6) ---
    // West Terrace (x ∈ [-12.0, -4.5], z ∈ [-28.0, -35.5])
    ctx.box(-8.25, 3.1, -31.75, 7.5, 1.0, 7.5, 'floor');
    ctx.pillar(-5.2, -6.6, -28.6, 9.6, { solid: false, radius: 0.54, moss: false });
    ctx.pillar(-5.2, -6.6, -34.8, 9.6, { solid: false, radius: 0.54, moss: false });

    // Central North Bridgehead extending east at z ∈ [-31.8, -35.5] (x ∈ [-4.5, +3.5], y = 3.6)
    ctx.catwalk(-0.5, 3.6, -33.65, 8.0, 3.7, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(2.8, -6.6, -34.6, 9.8, { solid: false, radius: 0.52, moss: false });

    // East Relic Obelisk (y = 3.6, x ∈ [5.5, 11.8], z ∈ [-25.5, -32.5])
    ctx.box(8.65, 3.1, -29.0, 6.3, 1.0, 7.0, 'floor');
    ctx.pillar(6.2, -6.6, -26.2, 9.6, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(6.2, -6.6, -31.8, 9.6, { solid: false, radius: 0.56, moss: false });
    ctx.pedestalPlinth(8.8, 3.6, -28.2, { width: 1.7, height: 0.52 });

    // Moonstone M2 on West Face of East Obelisk (y = 3.70, facing West -X -> Tier-2 Bridge!)
    // Bridge-exit Moonstones are only 1.7 m wide (rift is 1.6 m) so the 3.4 m bridge leaves a lane
    // past each side; full-width slabs walled off the far end of every bridge.
    ctx.box(5.35, 3.70, -29.0, 0.3, 2.6, 1.7, 'white');

    // --- STAGE 3: HIGH CROWN BALCONY (y = 7.2) & HIGH EAST RELIC SANCTUARY (y = 7.2) ---
    // West High Crown Balcony (x ∈ [-12.0, -4.5], z ∈ [-24.5, -31.9], 3.1m headroom above West Terrace)
    ctx.catwalk(-8.25, 7.2, -28.2, 7.5, 7.4, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.9, 3.6, -28.2, 3.1, { solid: true, radius: 0.36, moss: false });
    ctx.pillar(-4.9, 3.6, -31.5, 3.1, { solid: true, radius: 0.36, moss: false });

    // High East Relic Sanctuary (y = 7.2, x ∈ [5.5, 11.8], z ∈ [-25.5, -31.5], 3.1m headroom above East Obelisk)
    ctx.catwalk(8.65, 7.2, -28.5, 6.3, 6.0, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(6.0, 3.6, -26.0, 3.1, { solid: true, radius: 0.36, moss: false });
    ctx.pillar(6.0, 3.6, -31.0, 3.1, { solid: true, radius: 0.36, moss: false });
    ctx.pedestalPlinth(8.8, 7.2, -28.5, { width: 1.7, height: 0.52 });

    // Moonstone M3 on West Face of High East Sanctuary (y = 7.30, facing West -X -> Tier-3 Sky-Bridge!)
    ctx.box(5.35, 7.30, -28.5, 0.3, 2.6, 1.7, 'white');

    // --- STAGE 4: NORTH EXIT GATEHOUSE (y = 3.6, z ∈ [-45.5, -54.0]) ---
    ctx.box(0, 3.1, -49.75, 24.0, 1.0, 8.5, 'floor');
    ctx.pillar(-10.2, -6.6, -46.2, 9.6, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(10.2, -6.6, -46.2, 9.6, { solid: false, radius: 0.58, moss: false });

    // Moonstone M4 on South Face of North Gatehouse (y = 3.70, facing South +Z -> Stage-4 Abyss Bridge!)
    ctx.box(0, 3.70, -45.35, 1.7, 2.6, 0.3, 'white');

    // Monumental ruined aqueduct arch ribs spanning the 3-tier sunlit gorge
    ctx.ruinArchRib(0, 9.5, -14.8, 11.4, 0.38, 0);
    ctx.ruinArchRib(0, 10.6, -28.5, 11.4, 0.38, 0);
    ctx.ruinArchRib(0, 9.8, -40.5, 11.4, 0.38, 0);

    // Automated Step Check from Powered West Stone Shuttle top (z = -32.3) to High Crown Balcony (z = -31.9)
    ctx.registerJumpCheck([-6.2, 7.2, -32.3], [-6.2, 7.2, -31.9], 'C3A_ShuttleToHighCrown');

    // Elevated Sunlit Aqueduct Corridor -> Zone 8 (C3B) at y = 3.6
    ctx.corridor({
      x: 0,
      y: 3.6,
      startZ: -54,
      length: 10,
      width: 4.6,
      height: 4.4,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0);
    ctx.addWayshrine(0, 0, -4.4, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Sanctuary Lanterns marking every tier landing & bridgehead
    ctx.addLantern(-4.4, 0, -1.6);
    ctx.addLantern(4.4, 0, -1.6);
    ctx.addLantern(-1.6, 0, -22.8);
    ctx.addLantern(-2.6, 3.6, -34.8);
    ctx.addLantern(2.6, 3.6, -34.8);
    ctx.addLantern(-4.2, 3.6, -52.4);
    ctx.addLantern(4.2, 3.6, -52.4);

    // Master Sunbeam Bridge Emitter firing East (+X) across the South Gorge into Source S0
    ctx.add(
      new SunbeamBridge(ctx.vec(-11.75, 1.2, -9.8), new THREE.Vector3(1, 0, 0), 3.4),
      'bridges'
    );

    // Stage 2: Relic #1 & Lore Echo V (Architecture of Sunlight) on the East Obelisk (y = 3.6)
    ctx.add(new RunicRelic(ctx.vec(8.8, 4.18, -28.2), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(9.6, 3.6, -31.0, 'lore_05', -Math.PI * 0.35);

    // West Mid-Tier Pedestal A -> activates the West Stone Shuttle to Tier 3 (y = 7.2)
    ctx.add(new SunstonePedestal(ctx.vec(-9.4, 3.6, -33.6), 'c3a_lift'), 'buttons');
    ctx.add(
      new LeyConduit(
        [ctx.vec(-9.4, 3.64, -33.6), ctx.vec(-7.6, 3.64, -33.6)],
        'c3a_lift'
      ),
      'antlines'
    );

    // West Stone Shuttle lifting player smoothly from y = 3.6 to y = 7.2
    ctx.add(
      new StoneShuttle(
        ctx.vec(-6.2, 3.35, -33.8),
        ctx.vec(-6.2, 6.95, -33.8),
        new THREE.Vector3(3.0, 0.5, 3.0),
        0.52,
        ctx.world.textures,
        'c3a_lift',
        { motionMode: 'smooth' }
      ),
      'platforms'
    );

    // Stage 3: Relic #2 on the High East Relic Sanctuary (y = 7.2)
    ctx.add(new RunicRelic(ctx.vec(8.8, 7.78, -28.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // Stage 4: North Gatehouse Exit Pedestal & Ley Conduit
    ctx.add(new SunstonePedestal(ctx.vec(0, 3.6, -50.2), 'c3a_exit'), 'buttons');
    ctx.add(
      new LeyConduit(
        [ctx.vec(0, 3.64, -50.2), ctx.vec(0, 3.64, -53.6)],
        'c3a_exit'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 3.6, -54.0, ['c3a_exit']);
    ctx.setPreloadTrigger(0, 5.6, -48.5, 18, 5.0, 7);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 16.5, d: 54, floorY: -6.5, hasFerns: false, treeCount: 32 });
    ctx.heroRays([
      { x: -2.0, y: 8.6,  z: -14.0, w: 7.4, h: 22.0, ry: 0.24,  rz: -0.26 },
      { x: 2.5,  y: 9.8,  z: -28.5, w: 7.8, h: 23.0, ry: -0.26, rz: -0.24 },
      { x: 0.0,  y: 9.2,  z: -40.5, w: 7.6, h: 22.0, ry: 0.18,  rz: -0.26 },
      { x: -1.8, y: 8.8,  z: -50.0, w: 6.4, h: 20.0, ry: -0.20, rz: -0.25 },
    ]);
  },
});

// =============================================================================
// ZONE 8 — C3B: Aegis of Dawn (Vertical Shield-to-Bridge Repurposing)
// =============================================================================
ZoneBuilder.registerZone(8, {
  isV64Redesigned: true,
  quote: 'Light can shelter as swiftly as it carries. Project the Sunbeam skyward from floor Moonstone to blind the Stalker Blooms, then repurpose that very beam to bridge the northern viaduct.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 0, -62),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 15.5,
      d: 52,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Sunken Enchanted Mire beneath the northern chasm bay
    ctx.box(0, -6.8, -36.5, 23.6, 0.4, 30.6, 'acid');

    // --- STAGE 1: THE AEGIS GAUNTLET COURTYARD (y = 0, z ∈ [0, -25.0]) ---
    ctx.box(0, -0.5, -12.5, 24.0, 1.0, 25.0, 'floor');

    // Overhead Source Moonstone S0 on East Wall at y = 4.4 (above head height -> walkable atrium!)
    ctx.box(11.85, 4.4, -8.5, 0.3, 2.8, 4.2, 'white');

    // South Atrium Threshold Parapet framing the Aegis Courtyard (shields spawn cleanly)
    ctx.dividerWall(0, 0, -10.2, 24.0, 2.6, 0.55, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0, y: 0, w: 5.2, h: 2.6 },
    });

    // 3 Flush Floor Moonstone Mosaic Pads for leapfrogging vertical glowing Aegis Shield walls!
    ctx.box(0.0,  -0.14, -13.2, 3.4, 0.3, 3.4, 'white'); // F1: Center Shield Pad
    ctx.box(-6.8, -0.14, -17.2, 3.4, 0.3, 3.4, 'white'); // F2: West Bloom Blind Pad
    ctx.box(6.8,  -0.14, -17.2, 3.4, 0.3, 3.4, 'white'); // F3: East Bloom Blind Pad

    // Outer flanking stealth columns beside F2 & F3 for crisp rear palm-strike approaches
    ctx.box(-10.2, 1.4, -18.8, 1.5, 2.8, 1.2, 'dark');
    ctx.box(10.2,  1.4, -18.8, 1.5, 2.8, 1.2, 'dark');

    // Relic #1 Plinth tucked in the North-East corner of Stage 1 (top at y = 0.52)
    ctx.pedestalPlinth(9.2, 0, -22.5, { width: 1.7, height: 0.52 });

    // Divider Wall #1 at z = -25.0: Central Viaduct Gate (latched) + Flanking Glass + High East Clerestory LOS Arch
    ctx.dividerWall(0, 0, -25.0, 24.0, 15.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -7.4, y: 1.0, w: 5.6, h: 3.4 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 4.2, h: 4.2 },
        { kind: 'window', offset: 7.4,  y: 0.8, w: 5.6, h: 2.0 },
        { kind: 'arch',   offset: 8.4,  y: 3.0, w: 5.4, h: 5.0 },
      ],
    });

    // --- STAGE 2: MID VIADUCT DECK (y = 0, z ∈ [-25.3, -30.5]) & EAST OVERLOOK BASTION (y = 3.4) ---
    ctx.box(0, -0.5, -27.9, 24.0, 1.0, 5.2, 'floor');
    ctx.pillar(-10.2, -6.6, -29.8, 6.2, { solid: false, radius: 0.54, moss: false });
    ctx.pillar(10.2, -6.6, -29.8, 6.2, { solid: false, radius: 0.54, moss: false });

    // East Overlook Bastion (y = 3.4, x ∈ [5.2, 11.8], z ∈ [-32.0, -37.2]) — reached via Windstone!
    ctx.box(8.5, 2.9, -34.6, 6.6, 1.0, 5.2, 'floor');
    ctx.pillar(5.8, -6.6, -32.6, 9.4, { solid: false, radius: 0.54, moss: false });
    ctx.pillar(5.8, -6.6, -36.6, 9.4, { solid: false, radius: 0.54, moss: false });
    ctx.pedestalPlinth(8.6, 3.4, -33.6, { width: 1.7, height: 0.52 });

    // --- STAGE 3: NORTH VIADUCT GATEHOUSE (y = 0, z ∈ [-43.0, -52.0]) + EAST UPPER BALCONY (y = 3.4) ---
    ctx.box(0, -0.5, -47.5, 24.0, 1.0, 9.0, 'floor');
    ctx.pillar(-10.2, -6.6, -43.6, 6.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(10.2, -6.6, -43.6, 6.2, { solid: false, radius: 0.56, moss: false });

    // West Gorge Moonstone M_W on South Face of North Gatehouse (y = 0.15, facing South +Z -> Stage 2 Flank Bridge!)
    ctx.box(-6.8, 0.15, -42.85, 3.8, 2.6, 0.3, 'white');

    // West Cover Parapet shielding your bridge arrival from Bloom #3 at (0, 0, -46.2)
    ctx.box(-4.0, 1.4, -45.2, 0.9, 2.8, 3.6, 'dark');
    // Flanking rear cover pillar behind Bloom #3
    // (kept clear of the c3b_exit_a pedestal plate at x = -4.8)
    ctx.box(-2.6, 1.35, -48.6, 1.8, 2.7, 0.8, 'dark');

    // North Gatehouse East Upper Balcony (y = 3.4, x ∈ [5.0, 12.0], z ∈ [-43.0, -46.6])
    ctx.catwalk(8.5, 3.4, -44.8, 7.0, 3.6, { thickness: 0.45, style: 'floor', curbZ: false });
    ctx.pillar(5.4, 0, -43.5, 3.0, { solid: true, radius: 0.36, moss: false });
    ctx.pillar(5.4, 0, -46.2, 3.0, { solid: true, radius: 0.36, moss: false });

    // High East Gatehouse Moonstone M_E on South Face of East Balcony (y = 3.50, facing South +Z -> Stage 3 High Bridge!)
    ctx.box(8.5, 3.50, -42.85, 3.8, 2.6, 0.3, 'white');

    // Auto-Step Compliant Staircase descending North Gatehouse East Balcony (y = 3.4 -> y = 0)
    ctx.staircase(8.6, 0, -51.4, {
      width: 3.2,
      rise: 3.4,
      run: 4.8,
      dir: 'south',
      style: 'dark',
    });

    // Overhead viaduct arch ribs framing both the Aegis Courtyard & Northern Gorge
    ctx.ruinArchRib(0, 9.0, -16.5, 11.4, 0.36, 0);
    ctx.ruinArchRib(0, 9.4, -36.5, 11.4, 0.38, 0);
    ctx.ruinArchRib(0, 9.0, -47.5, 11.4, 0.36, 0);

    // Automated Return Hop Verification from East Overlook Bastion back to Mid Viaduct Deck
    ctx.registerJumpCheck([8.5, 3.4, -32.0], [8.5, 0.0, -30.2], 'C3B_BastionReturnHop');

    // Descending Stone Corridor -> Chapter IV: The Sunken Crystal Grottos (Zone 9)
    ctx.corridor({
      x: 0,
      y: 0,
      startZ: -52,
      length: 10,
      width: 4.6,
      height: 4.4,
      openAir: false,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0);
    ctx.addWayshrine(0, 0, -4.4, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Sanctuary Lanterns illuminating atrium, viaduct deck & exit gatehouse
    ctx.addLantern(-4.4, 0, -1.6);
    ctx.addLantern(4.4, 0, -1.6);
    ctx.addLantern(-4.2, 0, -29.6);
    ctx.addLantern(4.2, 0, -29.6);
    ctx.addLantern(-3.6, 0, -50.6);
    ctx.addLantern(3.6, 0, -50.6);

    // Overhead Canopy Sunbeam Emitter firing East (+X) at y = 4.4 straight into Source S0
    ctx.add(
      new SunbeamBridge(ctx.vec(-11.75, 4.4, -8.5), new THREE.Vector3(1, 0, 0), 3.4),
      'bridges'
    );

    // --- STAGE 1 ENTITIES ---
    ctx.add(new StalkerBloom(ctx.vec(-6.8, 0, -21.5), new THREE.Vector3(0.42, 0, 0.91)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(6.8, 0, -21.5), new THREE.Vector3(-0.42, 0, 0.91)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(9.2, 0.58, -22.5), ctx.world.textures, ctx.world.assets), 'cubes');

    ctx.add(new SunstonePedestal(ctx.vec(-9.2, 0, -22.5), 'c3b_viaduct_gate'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-9.2, 0.04, -22.5),
          ctx.vec(-9.2, 0.04, -24.2),
          ctx.vec(0, 0.04, -24.2),
          ctx.vec(0, 0.04, -24.7),
        ],
        'c3b_viaduct_gate'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(0, 0, -25.0), ['c3b_viaduct_gate'], {
        isExitGate: false,
        latchOpen: true,
        width: 4.2,
        height: 4.2,
      }),
      'doors'
    );

    // --- STAGE 2 & 3 ENTITIES ---
    // East Windstone Plate -> arcs cleanly to (8.5, 3.4, -34.86) on East Overlook Bastion
    ctx.add(
      new WindstoneSigil(ctx.vec(8.5, 0, -28.8), new THREE.Vector3(0, 14.2, -7.0)),
      'faithPlates'
    );

    // Relic #2 & Lore Echo VI (The Aegis Covenant) perched on the East Overlook Bastion
    ctx.add(new RunicRelic(ctx.vec(8.6, 3.98, -33.6), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(9.6, 3.4, -36.0, 'lore_06', -Math.PI * 0.32);

    // Bloom #3 watching the Northern Viaduct Crossing
    ctx.add(new StalkerBloom(ctx.vec(0, 0, -46.2), new THREE.Vector3(0, 0, 1)), 'turrets');

    // Dual Exit Sunstone Pedestals & Ley Conduits
    ctx.add(new SunstonePedestal(ctx.vec(-4.8, 0, -49.2), 'c3b_exit_a'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(4.8, 0, -49.2), 'c3b_exit_b'), 'buttons');

    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-4.8, 0.04, -49.2),
          ctx.vec(-4.8, 0.04, -50.8),
          ctx.vec(-0.8, 0.04, -50.8),
          ctx.vec(-0.8, 0.04, -51.6),
        ],
        'c3b_exit_a'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(4.8, 0.04, -49.2),
          ctx.vec(4.8, 0.04, -50.8),
          ctx.vec(0.8, 0.04, -50.8),
          ctx.vec(0.8, 0.04, -51.6),
        ],
        'c3b_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -52.0, ['c3b_exit_a', 'c3b_exit_b']);
    ctx.setPreloadTrigger(0, 2.4, -46.0, 18, 5.0, 7);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 15.5, d: 52, floorY: -6.5, hasFerns: false, treeCount: 32 });
    ctx.heroRays([
      { x: 0.0,  y: 8.2, z: -15.5, w: 7.0, h: 21.0, ry: 0.22,  rz: -0.26 },
      { x: -3.4, y: 8.8, z: -36.5, w: 7.4, h: 22.0, ry: -0.24, rz: -0.25 },
      { x: 6.2,  y: 8.6, z: -34.5, w: 6.4, h: 20.5, ry: 0.30,  rz: -0.24 },
      { x: 0.0,  y: 8.2, z: -47.5, w: 6.6, h: 20.0, ry: -0.18, rz: -0.26 },
    ]);
  },
});