import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import { COLORS } from '../../core/Constants.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  WindstoneSigil,
  SanctuaryGate,
} from '../../entities/SanctuaryObjects.js';
import {
  StalkerBloom,
  StoneShuttle,
  ChronosDome,
  AetherCurrent,
} from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter VI: The Sunken Spire (Zones 13 & 14).
 *
 * Vertical tower & deep-abyss momentum expeditions (6–8 minutes per zone):
 *  - C6A (Zone 13 — The Ascending Shaft): 3-story sunlit sunken spire (y = 0 -> 5.4 -> 10.8)
 *    chaining a gated vertical Aether Updraft, a Chronos-slowed vertical Spire Shuttle, and
 *    a dramatic top-down central-shaft Rift extraction of Floor 1's Relic.
 *  - C6B (Zone 14 — Echoes Across Floors): Clerestory live-portal scouting & Cloister heist ->
 *    6.7m deep spire-well momentum Relic fling across a 13.75m chasm -> Upper Rampart finale.
 */

// =============================================================================
// ZONE 13 — C6A: The Ascending Shaft (3-Story Vertical Spire Stack)
// =============================================================================
ZoneBuilder.registerZone(13, {
  isV64Redesigned: true,
  quote: 'The Sunken Spire once pierced the clouds before the roots drew it earthward. Awaken the vertical Aether Updraft, tame the stone lift, and peer down the shaft to reclaim what you left below.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 10.8, -44),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 20.5,
      d: 34,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 10.8, w: 3.6, h: 4.0 },
    });

    // --- FLOOR 1 (y = 0): SPIRE BASE & CENTRAL SKYLIGHT SHAFT ---
    // Relic #1 Plinth on the East Atrium Floor (top at y = 0.52)
    ctx.pedestalPlinth(7.8, 0, -10.5, { width: 1.7, height: 0.52 });

    // Floor 1 Stealth Cover Pillars shielding Wayshrine & East approach from Bloom #1
    ctx.box(4.6, 1.35, -17.5, 1.5, 2.7, 1.3, 'dark');
    ctx.box(0.5, 1.35, -16.5, 1.5, 2.7, 1.3, 'dark');

    // Central Shaft Relic-Extraction Anchor Wall (z = -25.6) + South-Facing Moonstone F1_SHAFT (z = -25.2)
    // Clearly visible looking straight down the 3-story open central skylight from Floor 3!
    ctx.box(0, 2.2, -25.6, 4.4, 4.0, 0.5, 'dark');
    ctx.box(0, 2.2, -25.2, 3.8, 3.4, 0.3, 'white');
    ctx.pillar(-2.3, 0, -25.6, 5.2, { solid: true, radius: 0.36, moss: false });
    ctx.pillar(2.3, 0, -25.6, 5.2, { solid: true, radius: 0.36, moss: false });

    // --- FLOOR 2 (y = 5.4): GALLERY RING AROUND CENTRAL SHAFT (x ∈ [-4.6, +4.6], z ∈ [-12.5, -26.5]) ---
    // Floor 2 South Deck (z ∈ [-4.5, -12.5], leaves Wayshrine skylight open at z ∈ [0, -4.5])
    ctx.catwalk(0, 5.4, -8.5, 24.0, 8.0, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.4, 0, -12.0, 4.9, { solid: true, radius: 0.42, moss: false });
    ctx.pillar(4.4, 0, -12.0, 4.9, { solid: true, radius: 0.42, moss: false });
    ctx.pedestalPlinth(8.6, 5.4, -10.5, { width: 1.7, height: 0.52 });

    // Floor 2 West Bridge North of Aether Updraft #1 Cutout (z ∈ [-17.5, -26.5], x ∈ [-12.0, -4.6])
    // Leaves Updraft #1 opening cleanly clear across x ∈ [-12.0, -4.6], z ∈ [-12.5, -17.5]!
    ctx.catwalk(-8.3, 5.4, -22.0, 7.4, 9.0, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-5.0, 0, -18.2, 4.9, { solid: true, radius: 0.40, moss: false });
    ctx.pillar(-5.0, 0, -26.0, 4.9, { solid: true, radius: 0.40, moss: false });

    // Floor 2 East Gallery stopping cleanly at z = -22.2 (South rim of East Vertical Shuttle shaft)
    ctx.catwalk(8.3, 5.4, -17.35, 7.4, 9.7, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(5.0, 0, -21.8, 4.9, { solid: true, radius: 0.40, moss: false });

    // Floor 2 North Deck (z ∈ [-26.5, -34.0], full width, meets East Shuttle cleanly at z = -26.5)
    ctx.catwalk(0, 5.4, -30.25, 24.0, 7.5, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.4, 0, -27.0, 4.9, { solid: true, radius: 0.42, moss: false });
    ctx.pillar(4.4, 0, -27.0, 4.9, { solid: true, radius: 0.42, moss: false });
    // Floor 2 North Deck Stealth Cover Piers flanking Bloom #2
    ctx.box(-4.4, 6.75, -27.8, 1.5, 2.7, 1.2, 'dark');
    ctx.box(4.4, 6.75, -27.8, 1.5, 2.7, 1.2, 'dark');

    // --- FLOOR 3 (y = 10.8): CROWN RAMPART RING AROUND CENTRAL SKYLIGHT ---
    // Floor 3 North Exit Deck (z ∈ [-26.5, -34.0], full width, meets East Shuttle top cleanly at z = -26.5)
    ctx.catwalk(0, 10.8, -30.25, 24.0, 7.5, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.4, 5.4, -27.0, 4.9, { solid: true, radius: 0.42, moss: false });
    ctx.pillar(4.4, 5.4, -27.0, 4.9, { solid: true, radius: 0.42, moss: false });

    // Floor 3 West Rampart (x ∈ [-12.0, -4.6], z ∈ [-12.5, -26.5])
    ctx.catwalk(-8.3, 10.8, -19.5, 7.4, 14.0, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-5.0, 5.4, -18.2, 4.9, { solid: true, radius: 0.40, moss: false });
    ctx.pillar(-5.0, 5.4, -26.0, 4.9, { solid: true, radius: 0.40, moss: false });

    // Inner stone parapet along Floor 3 West Rampart edge (x = -4.8, y = 10.8..12.2)
    // Guarantees ZERO upward portal-skip sightline onto F3_W from Floor 1 or Floor 2!
    ctx.box(-4.8, 11.5, -19.5, 0.4, 1.4, 13.4, 'dark');
    // Floor 3 West Wall Moonstone F3_W (links down through the open central shaft to F1_SHAFT!)
    ctx.box(-11.85, 12.8, -19.5, 0.3, 3.8, 4.4, 'white');

    // Floor 3 South Overlook Bridge (z ∈ [-7.5, -12.5], full width) — dramatic vantage down the 3-story shaft!
    ctx.catwalk(0, 10.8, -10.0, 24.0, 5.0, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.4, 5.4, -12.0, 4.9, { solid: true, radius: 0.42, moss: false });
    ctx.pillar(4.4, 5.4, -12.0, 4.9, { solid: true, radius: 0.42, moss: false });
    // Relic #3 Plinth & Stealth Cover Block shielding West side of South Overlook from Bloom #3
    ctx.pedestalPlinth(-8.8, 10.8, -9.8, { width: 1.7, height: 0.52 });
    ctx.box(-1.2, 12.15, -9.8, 1.5, 2.7, 1.3, 'dark');

    // Monumental Overhead Crown Arch Ribs framing the sunlit 3-story spire skylight
    ctx.ruinArchRib(0, 15.2, -13.0, 11.2, 0.38, 0);
    ctx.ruinArchRib(0, 15.2, -25.5, 11.2, 0.38, 0);

    // Automated Step/Boarding Checks across all vertical lift interfaces
    ctx.registerJumpCheck([8.5, 5.4, -22.2], [8.5, 5.4, -22.7], 'C6A_Floor2ToShuttle');
    ctx.registerJumpCheck([8.5, 10.8, -26.3], [8.5, 10.8, -26.5], 'C6A_ShuttleToFloor3');

    // High Rampart Sky-Corridor -> Zone 14 (C6B) at y = 10.8
    ctx.corridor({
      x: 0,
      y: 10.8,
      startZ: -34,
      length: 10,
      width: 4.6,
      height: 4.4,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0);
    ctx.addWayshrine(0, 0, -4.6, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Tiered Lanterns lighting all three vertical spire galleries
    ctx.addLantern(-4.2, 0, -11.4, COLORS.AETHER);
    ctx.addLantern(4.2, 0, -11.4, COLORS.LANTERN);
    ctx.addLantern(-5.2, 5.4, -18.4, COLORS.AETHER);
    ctx.addLantern(5.2, 5.4, -21.2, COLORS.CHRONOS);
    ctx.addLantern(-5.2, 10.8, -11.8, COLORS.LANTERN);
    ctx.addLantern(5.2, 10.8, -11.8, COLORS.LANTERN);
    ctx.addLantern(-3.8, 10.8, -32.6, COLORS.LANTERN);
    ctx.addLantern(3.8, 10.8, -32.6, COLORS.LANTERN);

    // --- FLOOR 1 ENTITIES ---
    ctx.add(new RunicRelic(ctx.vec(7.8, 0.58, -10.5), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.add(new StalkerBloom(ctx.vec(4.8, 0, -25.5), new THREE.Vector3(-0.36, 0, 0.93)), 'turrets');

    ctx.add(new SunstonePedestal(ctx.vec(-3.2, 0, -28.8), 'c6a_updraft1'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-3.2, 0.04, -28.8),
          ctx.vec(-8.5, 0.04, -28.8),
          ctx.vec(-8.5, 0.04, -16.8),
        ],
        'c6a_updraft1'
      ),
      'antlines'
    );

    // Vertical Aether Updraft #1 lifting smoothly from Floor 1 (y = 0) through the West Cutout to Floor 2 (y = 5.4)
    ctx.add(
      new AetherCurrent(ctx.vec(-8.5, 0.2, -15.0), new THREE.Vector3(0, 1, 0), 1.65, {
        channelId: 'c6a_updraft1',
        maxLength: 6.8,
        speed: 9.8,
      }),
      'aetherCurrents'
    );

    // --- FLOOR 2 ENTITIES ---
    ctx.add(new RunicRelic(ctx.vec(8.6, 5.98, -10.5), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(10.2, 5.4, -6.2, 'lore_11', -Math.PI * 0.28);
    ctx.add(new StalkerBloom(ctx.vec(0, 5.4, -30.5), new THREE.Vector3(0, 0, 1)), 'turrets');

    ctx.add(new SunstonePedestal(ctx.vec(-8.2, 5.4, -30.2), 'c6a_chronos'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-8.2, 5.44, -30.2),
          ctx.vec(8.5, 5.44, -30.2),
          ctx.vec(8.5, 5.44, -26.8),
        ],
        'c6a_chronos'
      ),
      'antlines'
    );

    // Chronos Dome slowing the racing East Vertical Spire Shuttle (y = 5.4 <-> 10.8)
    ctx.add(new ChronosDome(ctx.vec(8.5, 8.0, -24.5), 5.4, 'c6a_chronos'), 'chronosDomes');
    ctx.add(
      new StoneShuttle(
        ctx.vec(8.5, 5.15, -24.5),
        ctx.vec(8.5, 10.55, -24.5),
        new THREE.Vector3(3.6, 0.5, 3.6),
        1.85,
        ctx.world.textures,
        null,
        { motionMode: 'linear' }
      ),
      'platforms'
    );

    // --- FLOOR 3 ENTITIES ---
    ctx.add(new RunicRelic(ctx.vec(-8.8, 11.38, -9.8), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.add(new StalkerBloom(ctx.vec(6.4, 10.8, -10.0), new THREE.Vector3(-1, 0, 0)), 'turrets');

    // Dual-Lock Crown Exit Pedestals (one powered by Relic #3, one by Relic #1 extracted up through the skylight!)
    ctx.add(new SunstonePedestal(ctx.vec(-5.2, 10.8, -30.4), 'c6a_exit_a'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(5.2, 10.8, -30.4), 'c6a_exit_b'), 'buttons');

    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-5.2, 10.84, -30.4),
          ctx.vec(-5.2, 10.84, -32.6),
          ctx.vec(-0.8, 10.84, -32.6),
          ctx.vec(-0.8, 10.84, -33.6),
        ],
        'c6a_exit_a'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(5.2, 10.84, -30.4),
          ctx.vec(5.2, 10.84, -32.6),
          ctx.vec(0.8, 10.84, -32.6),
          ctx.vec(0.8, 10.84, -33.6),
        ],
        'c6a_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 10.8, -34.0, ['c6a_exit_a', 'c6a_exit_b']);
    ctx.setPreloadTrigger(0, 12.8, -29.5, 18, 5.0, 7);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 20.5, d: 34, floorY: 0, hasFerns: true, treeCount: 28 });
    ctx.heroRays([
      { x: 0.0,  y: 11.2, z: -18.5, w: 6.8, h: 24.0, ry: 0.20,  rz: -0.22 },
      { x: -2.2, y: 11.6, z: -22.5, w: 6.2, h: 23.5, ry: -0.26, rz: -0.20 },
      { x: 6.4,  y: 12.5, z: -24.5, w: 5.4, h: 21.0, ry: 0.30,  rz: -0.24 },
    ]);
  },
});

// =============================================================================
// ZONE 14 — C6B: Echoes Across Floors (Clerestory Scouting + Deep Spire-Well Fling)
// =============================================================================
ZoneBuilder.registerZone(14, {
  isV64Redesigned: true,
  quote: 'Trust the view through your rifts. Cast over the high clerestory to scout the watchful cloister, then carry your Relic into the deep spire well to fling onto the upper rampart.',
  localDeathY: -12.0,
  exitAnchor: new THREE.Vector3(0, 4.0, -62),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 18.0,
      d: 52,
      floorStyle: null,
      floorY: -8.5,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 4.0, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Deep Sunken Mire covering the spire chasm floor
    ctx.box(0, -8.3, -26.0, 23.6, 0.4, 51.6, 'acid');

    // --- STAGE 1: SOUTH RAMPART DECK (y = 0, z ∈ [0, -11.5]) & WATCHFUL CLOISTER (y = 0, z ∈ [-11.5, -23.0]) ---
    ctx.box(0, -0.5, -11.5, 24.0, 1.0, 23.0, 'floor');

    // South Rampart West Moonstone S1 (links over the High Clerestory Arch into C1!)
    ctx.box(-11.85, 2.2, -7.2, 0.3, 3.8, 4.4, 'white');

    // Clerestory Divider Wall at z = -11.5: NO ground doorway — high open Clerestory Arch (y = 2.5..8.4)!
    ctx.dividerWall(0, 0, -11.5, 24.0, 18.0, 0.65, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0, y: 2.5, w: 10.0, h: 5.9 },
    });

    // Watchful Cloister North Overlook Balcony (y = 3.4, x ∈ [-12.0, +12.0], z ∈ [-19.2, -23.0])
    ctx.catwalk(0, 3.4, -21.1, 24.0, 3.8, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.6, 0, -19.6, 2.9, { solid: true, radius: 0.38, moss: false });
    ctx.pillar(4.6, 0, -19.6, 2.9, { solid: true, radius: 0.38, moss: false });
    // Cloister Balcony Moonstone C1 mounted on South Face of Divider Wall #2 (y = 5.6 -> visible through Clerestory!)
    ctx.box(0, 5.6, -22.65, 4.4, 3.8, 0.3, 'white');
    // Relic #1 Plinth perched on the East wing of the Cloister Balcony (top at y = 3.92)
    ctx.pedestalPlinth(6.8, 3.4, -20.8, { width: 1.7, height: 0.52 });

    // Auto-Step Compliant East Cloister Staircase connecting Cloister Floor (y = 0) <-> Balcony (y = 3.4)
    ctx.staircase(10.0, 0, -14.2, {
      width: 3.0,
      rise: 3.4,
      run: 5.0,
      dir: 'north',
      style: 'dark',
    });

    // Central Cloister Stealth Cover Screen shielding drop-down & Pedestal approach from Twin Blooms
    ctx.box(0, 1.35, -17.4, 3.4, 2.7, 0.85, 'dark');

    // Divider Wall #2 at z = -23.0: Central Spire Chasm Gate (latched) + Solid upper backing behind C1 & W_LAUNCH
    ctx.dividerWall(0, 0, -23.0, 24.0, 18.0, 0.65, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 4.0, h: 3.8 },
        { kind: 'window', offset: -7.8, y: 4.4, w: 5.2, h: 3.2 },
        { kind: 'window', offset: 7.8,  y: 4.4, w: 5.2, h: 3.2 },
      ],
    });

    // --- STAGE 2: SPIRE ABYSS BRINK (y = 0, z ∈ [-23.0, -29.0]) & DEEP SPIRE PLUNGE WELL (6.7 m drop) ---
    // West & Center Brink Deck (x ∈ [-12.0, +4.2], z ∈ [-23.0, -29.0])
    ctx.box(-3.9, -0.5, -26.0, 16.2, 1.0, 6.0, 'floor');
    // East Rim beside Plunge Well (x ∈ [9.2, 12.0], z ∈ [-23.0, -29.0])
    ctx.box(10.6, -0.5, -26.0, 2.8, 1.0, 6.0, 'floor');
    ctx.pillar(-10.4, -8.1, -28.4, 7.8, { solid: false, radius: 0.56, moss: false });

    // Deep Spire Plunge Well Shaft (x ∈ [4.2, 9.2], z ∈ [-28.5, -23.5], solid stone bottom at y = -7.0)
    ctx.box(6.7, -7.5, -26.0, 5.2, 1.0, 5.2, 'dark');
    ctx.box(4.05, -3.5, -26.0, 0.3, 7.0, 5.2, 'dark'); // West shaft wall
    ctx.box(9.35, -3.5, -26.0, 0.3, 7.0, 5.2, 'dark'); // East shaft wall
    ctx.box(6.7, -3.5, -23.35, 5.2, 7.0, 0.3, 'dark'); // South shaft wall
    ctx.box(6.7, -3.5, -28.65, 5.2, 7.0, 0.3, 'dark'); // North shaft wall
    // Well Floor Moonstone W_FLOOR (top at y = -6.7 -> exact 6.7m vertical plunge from Brink y = 0!)
    ctx.box(6.7, -6.85, -26.0, 4.2, 0.3, 4.2, 'white');

    // High Launch Moonstone W_LAUNCH on North Face of Divider Wall #2 (y = 7.4, facing North -Z across abyss!)
    ctx.box(0, 7.4, -23.45, 4.6, 4.2, 0.3, 'white');

    // --- STAGE 3: NORTH UPPER RAMPART (y = 4.0, z ∈ [-37.2, -52.0] — ZERO Moonstones -> 100% skip-proof!) ---
    ctx.box(0, 3.5, -44.6, 24.0, 1.0, 14.8, 'floor');
    ctx.pillar(-10.4, -8.1, -38.0, 11.6, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(10.4, -8.1, -38.0, 11.6, { solid: false, radius: 0.58, moss: false });

    // Arrival Bastion Cover Wall at z = -42.5 (leaves generous 5.0m open landing apron z ∈ [-37.2, -42.1]!)
    ctx.box(0, 5.35, -42.5, 4.2, 2.7, 0.8, 'dark');
    // Flanking Stealth Cover Screens for Twin Upper Rampart Blooms
    ctx.box(-4.2, 5.35, -44.2, 1.5, 2.7, 1.2, 'dark');
    ctx.box(4.2, 5.35, -44.2, 1.5, 2.7, 1.2, 'dark');
    // Relic #2 Plinth behind East Bloom (top at y = 4.52)
    ctx.pedestalPlinth(9.2, 4.0, -46.8, { width: 1.7, height: 0.52 });

    // Grand Overhead Spire Canyon Arch Ribs framing the 13.75m Momentum Fling
    ctx.ruinArchRib(0, 10.6, -29.5, 11.4, 0.38, 0);
    ctx.ruinArchRib(0, 10.8, -35.5, 11.4, 0.38, 0);

    // Automated Parabolic Momentum Fling Proof (6.7m drop, dy = -3.4m, 13.75m gap <= 14.54m safe reach!)
    ctx.registerFlingCheck(6.7, 4.0 - 7.4, 13.75, 'C6B_DeepSpireWellFling');

    // High Windward Corridor -> Chapter VII: The Gale Sanctum (Zone 15) at y = 4.0
    ctx.corridor({
      x: 0,
      y: 4.0,
      startZ: -52,
      length: 10,
      width: 4.6,
      height: 4.4,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0);
    ctx.addWayshrine(0, 0, -4.6, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Sanctuary Lanterns framing South Deck, Cloister Balcony, Brink & Upper Rampart
    ctx.addLantern(-4.4, 0, -1.6);
    ctx.addLantern(4.4, 0, -1.6);
    ctx.addLantern(-4.4, 3.4, -19.8);
    ctx.addLantern(4.4, 3.4, -19.8);
    ctx.addLantern(-4.2, 0, -28.0);
    ctx.addLantern(-4.2, 4.0, -50.6);
    ctx.addLantern(4.2, 4.0, -50.6);

    // --- STAGE 1 ENTITIES ---
    ctx.add(new RunicRelic(ctx.vec(6.8, 3.98, -20.8), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(-8.4, 3.4, -21.2, 'lore_12', Math.PI * 0.25);

    ctx.add(new StalkerBloom(ctx.vec(-6.8, 0, -14.8), new THREE.Vector3(0.84, 0, -0.54)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(6.8, 0, -14.8), new THREE.Vector3(-0.84, 0, -0.54)), 'turrets');

    // Cloister Sunstone Pedestal -> permanently latches open Spire Chasm Gate (so you can carry Relic #1 into Stage 2!)
    ctx.add(new SunstonePedestal(ctx.vec(0, 0, -14.2), 'c6b_spire_gate'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(0, 0.04, -14.2),
          ctx.vec(-3.0, 0.04, -14.2),
          ctx.vec(-3.0, 0.04, -22.6),
          ctx.vec(0, 0.04, -22.6),
        ],
        'c6b_spire_gate'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(0, 0, -23.0), ['c6b_spire_gate'], {
        isExitGate: false,
        latchOpen: true,
        width: 4.0,
        height: 3.8,
      }),
      'doors'
    );

    // --- STAGE 3 ENTITIES ---
    // Anti-Softlock Return Windstone Plate -> arcs cleanly back to (0.5, 0, -26.25) on the Spire Brink!
    ctx.add(
      new WindstoneSigil(ctx.vec(8.5, 4.0, -38.8), new THREE.Vector3(-6.5, 11.5, 10.2)),
      'faithPlates'
    );

    ctx.add(new StalkerBloom(ctx.vec(-6.8, 4.0, -46.8), new THREE.Vector3(0.78, 0, 0.62)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(6.8, 4.0, -46.8), new THREE.Vector3(-0.78, 0, 0.62)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(9.2, 4.58, -46.8), ctx.world.textures, ctx.world.assets), 'cubes');

    // Dual-Lock Upper Rampart Exit Pedestals (Relic #1 flung from Stage 1 + Relic #2 from Rampart!)
    ctx.add(new SunstonePedestal(ctx.vec(-4.8, 4.0, -48.6), 'c6b_exit_a'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(4.8, 4.0, -48.6), 'c6b_exit_b'), 'buttons');

    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-4.8, 4.04, -48.6),
          ctx.vec(-4.8, 4.04, -50.6),
          ctx.vec(-0.8, 4.04, -50.6),
          ctx.vec(-0.8, 4.04, -51.6),
        ],
        'c6b_exit_a'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(4.8, 4.04, -48.6),
          ctx.vec(4.8, 4.04, -50.6),
          ctx.vec(0.8, 4.04, -50.6),
          ctx.vec(0.8, 4.04, -51.6),
        ],
        'c6b_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 4.0, -52.0, ['c6b_exit_a', 'c6b_exit_b']);
    ctx.setPreloadTrigger(0, 6.0, -46.0, 18, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 18.0, d: 52, floorY: -8.0, hasFerns: false, treeCount: 32 });
    ctx.heroRays([
      { x: 0.0,  y: 9.2,  z: -16.5, w: 6.6, h: 21.0, ry: 0.22,  rz: -0.25 },
      { x: 3.4,  y: 9.8,  z: -29.5, w: 7.4, h: 23.0, ry: -0.24, rz: -0.26 },
      { x: -2.8, y: 10.4, z: -36.5, w: 7.6, h: 23.5, ry: 0.18,  rz: -0.24 },
      { x: 0.0,  y: 9.6,  z: -46.5, w: 6.8, h: 21.5, ry: -0.20, rz: -0.25 },
    ]);
  },
});