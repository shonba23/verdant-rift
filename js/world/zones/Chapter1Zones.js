import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  WindstoneSigil,
  PurgeVeil,
  SanctuaryGate,
} from '../../entities/SanctuaryObjects.js';
import {
  StalkerBloom,
  StoneShuttle,
  ChronosDome,
} from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter I: The Stillness Causeway (Zones 3 & 4).
 *
 * Full-scale multi-stage puzzle expeditions (5–7 minutes per zone):
 *  - C1A (Zone 3 — The Broken Aqueduct): Windstone launch + Belfry portal extraction ->
 *    Chronos Dome shuttle slow-down -> Mid-chasm Relic hop -> Twin Stalker Bloom stillness courtyard.
 *  - C1B (Zone 4 — The Time-Veiled Cloister): Unobstructed entry + Double-Relic Purge Veil bypass ->
 *    Chronos-slowed vertical lift + Mezzanine Stalker ambush -> High-gallery portal extraction.
 */

// =============================================================================
// ZONE 3 — C1A: The Broken Aqueduct (also powers the live Main Menu Showcase Vista)
// =============================================================================
ZoneBuilder.registerZone(3, {
  isV64Redesigned: true,
  quote: 'The seal yields. Behold the Stillness Causeway—launch onto the aqueduct terrace, awaken the violet Chronos Dome to tame the racing shuttle, and hold still beneath the Blooms.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 3.0, -58),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 15.5,
      d: 48,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 4.4, h: 4.8 },
      northArch: { x: 0, y: 3.0, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Sunken Bioluminescent Enchanted Mire across the gorge floor (strictly inside shell walls)
    ctx.box(0, -6.85, -24.0, 23.8, 0.3, 47.4, 'acid');

    // --- STAGE 1: SOUTH SANCTUARY OVERLOOK (y = 0, z ∈ [-11.0, -0.32]) ---
    ctx.box(0, -0.5, -5.66, 23.96, 1.0, 10.68, 'floor');
    // Framing overlook colonnade pillars
    ctx.pillar(-9.8, 0, -10.0, 7.2, { solid: true, radius: 0.48 });
    ctx.pillar(9.8, 0, -10.0, 7.2, { solid: true, radius: 0.48 });
    // Broken aqueduct stub piers jutting into the gorge for unmistakable visual storytelling
    ctx.box(0, 0.6, -10.3, 4.4, 1.2, 1.4, 'dark');
    ctx.pillar(-2.0, -6.68, -10.3, 5.66, { solid: false, radius: 0.52, moss: false });
    ctx.pillar(2.0, -6.68, -10.3, 5.66, { solid: false, radius: 0.52, moss: false });

    // --- WEST AQUEDUCT CONTROL TERRACE (y = 3.2, x ∈ [-11.98, -5.0], z ∈ [-27.5, -15.5]) ---
    ctx.box(-8.49, 2.7, -21.5, 6.98, 1.0, 12.0, 'floor');
    ctx.pillar(-5.6, -6.68, -16.2, 8.86, { solid: false, radius: 0.54, moss: false });
    ctx.pillar(-5.6, -6.68, -26.8, 8.86, { solid: false, radius: 0.54, moss: false });
    // West Wall Moonstone Slab (strictly clear of West Shell Wall x = -12.0 -> zero overlap)
    ctx.box(-11.84, 5.4, -23.5, 0.3, 4.0, 4.6, 'white');
    // Eastward Boarding Catwalk stepping down 0.2m to Shuttle height (y = 3.0, x ∈ [-5.0, -2.5], gap 0.6m to Shuttle)
    ctx.catwalk(-3.75, 3.0, -16.8, 2.5, 4.0, { thickness: 0.45, style: 'floor', curbZ: true });

    // --- EAST RUIN BELFRY (y = 6.2, x ∈ [5.8, 11.98], z ∈ [-27.0, -18.5]) ---
    ctx.box(8.89, 5.7, -22.75, 6.18, 1.0, 8.5, 'floor');
    ctx.pillar(6.4, -6.68, -19.2, 11.86, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(6.4, -6.68, -26.4, 11.86, { solid: false, radius: 0.56, moss: false });
    // East Wall Moonstone Slab (centered at y = 8.4, clean unobstructed LOS from West Control Terrace)
    ctx.box(11.84, 8.4, -22.5, 0.3, 4.0, 4.6, 'white');
    // Relic #1 Plinth (top at y = 6.72)
    ctx.pedestalPlinth(8.6, 6.2, -20.5, { width: 1.8, height: 0.52 });
    // Low bronze-trimmed belfry balustrade on the north & south rims
    ctx.box(8.8, 6.65, -18.7, 5.6, 0.9, 0.35, 'dark');
    ctx.box(8.8, 6.65, -26.8, 5.6, 0.9, 0.35, 'dark');

    // --- STAGE 2: MID-CHASM SANCTUARY PILLAR (y = 3.0, x ∈ [2.9, 6.5], z ∈ [-26.4, -22.4]) ---
    ctx.box(4.7, 2.5, -24.4, 3.6, 1.0, 4.0, 'floor');
    ctx.pillar(4.7, -6.68, -24.4, 8.66, { solid: false, radius: 0.72, moss: false });
    ctx.pedestalPlinth(5.1, 3.0, -24.4, { width: 1.6, height: 0.52 });

    // --- STAGE 3: NORTH STILLNESS TERRACE (y = 3.0, z ∈ [-47.68, -34.8] — ZERO Moonstones -> skip-proof) ---
    ctx.box(0, 2.5, -41.24, 23.96, 1.0, 12.88, 'floor');
    ctx.pillar(-10.2, -6.68, -35.6, 8.66, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(10.2, -6.68, -35.6, 8.66, { solid: false, radius: 0.58, moss: false });

    // South Parapet Wall along North Terrace edge (shields the Shuttle arrival completely from the Blooms!)
    ctx.dividerWall(0, 3.0, -35.1, 23.92, 2.2, 0.5, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0, y: 0, w: 4.0, h: 2.2 },
    });
    // Central arrival cover obelisk right behind the arch + twin flanking stealth pillars
    ctx.box(0, 4.2, -37.8, 2.6, 2.4, 0.9, 'dark');
    ctx.box(-4.2, 4.3, -39.2, 1.6, 2.6, 1.2, 'dark');
    ctx.box(4.2, 4.3, -39.2, 1.6, 2.6, 1.2, 'dark');

    // Grand ruined aqueduct arch ribs spanning the sunlit canyon
    ctx.ruinArchRib(0, 8.2, -14.5, 11.2, 0.38, 0);
    ctx.ruinArchRib(0, 9.0, -24.0, 11.4, 0.38, 0);
    ctx.ruinArchRib(0, 8.6, -33.5, 11.2, 0.38, 0);

    // Automated Jump Proofs (verified live by ZoneBuilder.validateZone)
    ctx.registerJumpCheck([-2.5, 3.0, -16.8], [-1.9, 3.0, -16.8], 'C1A_CatwalkToShuttle');
    ctx.registerJumpCheck([1.9, 3.0, -24.4], [2.9, 3.0, -24.4], 'C1A_ShuttleToPillar');
    ctx.registerJumpCheck([0, 3.0, -34.3], [0, 3.0, -34.8], 'C1A_ShuttleToNorthTerrace');

    // Elevated Sunlit Aqueduct Corridor -> Zone 4 (C1B) at y = 3.0
    ctx.corridor({
      x: 0,
      y: 3.0,
      startZ: -48,
      length: 10,
      width: 4.6,
      height: 4.4,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0, { width: 4.4, height: 4.8 });
    ctx.addWayshrine(0, 0, -5.2, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.4,
    });

    // Sanctuary Lanterns highlighting the overlook, Windstone, Belfry & North Courtyard
    ctx.addLantern(-4.4, 0, -1.6);
    ctx.addLantern(4.4, 0, -1.6);
    ctx.addLantern(-5.6, 3.2, -16.2);
    ctx.addLantern(6.4, 6.2, -19.2);
    ctx.addLantern(-3.6, 3.0, -46.4);
    ctx.addLantern(3.6, 3.0, -46.4);

    // Stage 1 Windstone Sigil -> arcs cleanly to (-8.5, 3.2, -18.6) on West Control Terrace
    ctx.add(
      new WindstoneSigil(ctx.vec(-7.5, 0, -9.2), new THREE.Vector3(-1.1, 14.2, -10.5)),
      'faithPlates'
    );

    // Relic #1 perched on the East Ruin Belfry (extracted via portal to power c1a_chronos)
    ctx.add(new RunicRelic(ctx.vec(8.6, 6.78, -20.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // Secret Lore Echo I (First Inscription of the Causeway) on the East Ruin Belfry
    ctx.addLoreMonolith(9.6, 6.2, -25.4, 'lore_01', -Math.PI * 0.35);

    // West Terrace Sunstone Pedestal -> awakens central Chronos Dome
    ctx.add(new SunstonePedestal(ctx.vec(-8.8, 3.2, -21.5), 'c1a_chronos'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-8.8, 3.24, -21.5),
          ctx.vec(-5.2, 3.24, -21.5),
          ctx.vec(-5.2, 3.24, -24.0),
        ],
        'c1a_chronos'
      ),
      'antlines'
    );

    // Giant Central Chronos Dome covering the entire Shuttle stroke & Mid-Chasm Pillar
    ctx.add(new ChronosDome(ctx.vec(0, 1.8, -24.0), 9.2, 'c1a_chronos'), 'chronosDomes');

    // Racing Stone Shuttle (speed 1.65 -> tamed to 0.41 when Chronos Dome is active)
    ctx.add(
      new StoneShuttle(
        ctx.vec(0, 2.75, -16.2),
        ctx.vec(0, 2.75, -32.2),
        new THREE.Vector3(3.8, 0.5, 4.2),
        1.65,
        ctx.world.textures,
        null,
        { motionMode: 'linear' }
      ),
      'platforms'
    );

    // Relic #2 resting on the Mid-Chasm Sanctuary Pillar (carried across to North Terrace)
    ctx.add(new RunicRelic(ctx.vec(5.1, 3.58, -24.4), ctx.world.textures, ctx.world.assets), 'cubes');

    // Stage 3 Twin Stalker Blooms guarding the North Stillness Courtyard
    ctx.add(
      new StalkerBloom(ctx.vec(-7.2, 3.0, -42.2), new THREE.Vector3(0.86, 0, 0.51)),
      'turrets'
    );
    ctx.add(
      new StalkerBloom(ctx.vec(7.2, 3.0, -42.2), new THREE.Vector3(-0.86, 0, 0.51)),
      'turrets'
    );

    // North Terrace Exit Pedestal & Conduit -> opens C1A Exit Gate
    ctx.add(new SunstonePedestal(ctx.vec(0, 3.0, -44.2), 'c1a_exit'), 'buttons');
    ctx.add(
      new LeyConduit(
        [ctx.vec(0, 3.04, -44.2), ctx.vec(0, 3.04, -47.6)],
        'c1a_exit'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 3.0, -48.0, ['c1a_exit']);
    ctx.setPreloadTrigger(0, 5.0, -41.5, 18, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 15.5, d: 48, floorY: -6.5, hasFerns: false, treeCount: 30 });
    ctx.heroRays([
      { x: -3.2, y: 7.5, z: -9.5,  w: 6.8, h: 20.0, ry: 0.24, rz: -0.28 },
      { x: 3.4,  y: 8.6, z: -18.5, w: 7.4, h: 21.0, ry: -0.26, rz: -0.26 },
      { x: 0.0,  y: 9.2, z: -28.0, w: 8.0, h: 22.0, ry: 0.14, rz: -0.25 },
      { x: -2.2, y: 8.8, z: -41.0, w: 6.6, h: 19.5, ry: -0.20, rz: -0.24 },
    ]);
  },
});

// =============================================================================
// ZONE 4 — C1B: The Time-Veiled Cloister (Double-Relic Veil Bypass & Chronos Lift)
// =============================================================================
ZoneBuilder.registerZone(4, {
  isV64Redesigned: true,
  quote: 'Purge Veils sever wild fractures and unravel carried Relics. Unseal the cloister vault, fold space back through the mist, and let slowed time lift you over the second threshold.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -56),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 14.5,
      d: 46,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
    });

    // --- STAGE 1: SOUTH CLOISTER (z ∈ [0, -14.0]) & SOUTH-EAST GLASS RELIC CAGE ---
    // South Wall Moonstone S1 placed cleanly West of southArch (x ∈ [-6.1, -2.3], z ∈ [-0.61, -0.31])
    // Leaves entry doorway (x ∈ [-1.8, +1.8]) 100% open while keeping direct diagonal LOS through Purge Veil #1!
    ctx.box(-4.2, 2.2, -0.46, 3.8, 3.8, 0.3, 'white');

    // Relic #1 Plinth on the West side of South Cloister (top at y = 0.52)
    ctx.pedestalPlinth(-7.6, 0, -7.2, { width: 1.8, height: 0.52 });

    // South-East Glass Relic Cage (butt-jointed corners -> zero Z-fighting!)
    // West glass wall spans z ∈ [-11.38, -5.44] cleanly between South & North walls
    ctx.dividerWall(5.4, 0, -8.41, 5.94, 4.0, 0.4, {
      axis: 'x',
      style: 'dark',
      window: { offset: 0, y: 0.7, w: 4.2, h: 2.6 },
    });
    // South cage wall with Relic Cage Gate opening centered at x = 8.6
    ctx.dividerWall(8.79, 0, -5.2, 6.38, 4.0, 0.45, {
      axis: 'z',
      style: 'dark',
      arch: { offset: -0.19, y: 0, w: 3.4, h: 3.6 },
    });
    // North cage back wall (z ∈ [-11.8, -11.4], x ∈ [5.6, 11.98])
    ctx.box(8.79, 2.0, -11.6, 6.38, 4.0, 0.4, 'dark');
    // Cage roof cap sitting strictly above walls (y ∈ [4.0, 4.4])
    ctx.box(8.59, 4.2, -8.4, 6.78, 0.4, 6.82, 'dark');
    ctx.pedestalPlinth(8.6, 0, -8.8, { width: 1.8, height: 0.52 });

    // Divider Wall #1 at z = -14.0 (West & East glass sightline windows + Central Purge Veil #1 archway)
    ctx.dividerWall(0, 0, -14.0, 23.96, 14.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -6.8, y: 1.0, w: 6.2, h: 3.6 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 4.0, h: 4.2 },
        { kind: 'window', offset: 6.8,  y: 1.0, w: 6.2, h: 3.6 },
      ],
    });

    // --- STAGE 2: CENTRAL CHRONOS COURTYARD (z ∈ [-14.3, -31.0]) & HIGH MEZZANINE (y = 4.6) ---
    // Central Courtyard West Moonstone C1 (strictly clear of West Shell Wall x = -12.0)
    ctx.box(-11.84, 2.2, -21.5, 0.3, 3.8, 4.4, 'white');

    // Framing stone shafts flanking the East Vertical Chronos Shuttle lane
    ctx.pillar(4.9, 0, -20.5, 5.2, { solid: true, radius: 0.36 });
    ctx.pillar(9.5, 0, -20.5, 5.2, { solid: true, radius: 0.36 });

    // High Mezzanine Bridge spanning the North end of Central Courtyard (y = 4.6, z ∈ [-30.68, -25.0])
    ctx.catwalk(0, 4.6, -27.84, 23.96, 5.68, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-7.8, 0, -25.4, 4.08, { solid: true, radius: 0.44, moss: false });
    ctx.pillar(-2.6, 0, -25.4, 4.08, { solid: true, radius: 0.44, moss: false });
    ctx.pillar(2.6, 0, -25.4, 4.08, { solid: true, radius: 0.44, moss: false });
    // Mezzanine stealth cover block shielding East lift arrival from the West Stalker Bloom
    ctx.box(1.5, 5.9, -27.4, 1.4, 2.6, 1.4, 'dark');
    // Secondary flanking cover stone near the Bloom
    ctx.box(-3.2, 5.7, -26.2, 1.5, 2.2, 1.0, 'dark');

    // --- STAGE 3: SPLIT-TIER DIVIDER WALL #2 (z = -31.0) & NORTH GATEHOUSE (z ∈ [-31.3, -46.0]) ---
    // Lower Tier (y = 0..4.6): Ground Archway sealed by Purge Veil #2
    ctx.dividerWall(0, 0, -31.0, 23.96, 4.6, 0.6, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0, y: 0, w: 4.0, h: 4.0 },
    });
    // Upper Tier (y = 4.6..14.5): Wide Open Mezzanine Archway (y = 4.6..9.4) for Relic carry + Stage 3 Portal sightline!
    ctx.dividerWall(0, 4.6, -31.0, 23.96, 9.9, 0.6, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0, y: 0, w: 7.4, h: 4.8 },
    });

    // North Gatehouse Upper Gallery (y = 4.6, x ∈ [-4.5, +11.98], z ∈ [-36.8, -31.32])
    ctx.catwalk(3.74, 4.6, -34.06, 16.48, 5.48, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.0, 0, -36.3, 4.08, { solid: true, radius: 0.42, moss: false });
    ctx.pillar(2.5, 0, -36.3, 4.08, { solid: true, radius: 0.42, moss: false });
    // North Gallery East Moonstone N1 (17.98m from Exit Door, zero LOS to S1 -> 100% skip-proof)
    ctx.box(11.84, 6.6, -34.2, 0.3, 3.8, 4.4, 'white');

    // Auto-Step Compliant Sculpted East Staircase connecting North Gatehouse Floor (y = 0) <-> Upper Gallery (y = 4.6)
    ctx.staircase(9.6, 0, -43.2, {
      width: 3.4,
      rise: 4.6,
      run: 6.4,
      dir: 'south',
      style: 'dark',
    });

    // Overhead cloister arch ribs
    ctx.ruinArchRib(0, 8.8, -21.5, 11.2, 0.34, 0);
    ctx.ruinArchRib(0, 8.8, -39.0, 11.2, 0.34, 0);

    // Automated Step/Jump Proof from Vertical Shuttle top (z = -24.6) to Mezzanine edge (z = -25.0)
    ctx.registerJumpCheck([7.2, 4.6, -24.6], [7.2, 4.6, -25.0], 'C1B_LiftToMezzanine');

    // Sunlit Exit Corridor -> Chapter II: The Whispering Conservatory (Zone 5)
    ctx.corridor({
      x: 0,
      y: 0,
      startZ: -46,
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

    // Stage 1 Relics & Glass Cage Lock
    ctx.add(new RunicRelic(ctx.vec(-7.6, 0.58, -7.2), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.add(new RunicRelic(ctx.vec(8.6, 0.58, -8.8), ctx.world.textures, ctx.world.assets), 'cubes');

    ctx.add(new SunstonePedestal(ctx.vec(-7.2, 0, -11.4), 'c1b_cage'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-7.2, 0.04, -11.4),
          ctx.vec(-3.2, 0.04, -11.4),
          ctx.vec(-3.2, 0.04, -5.2),
          ctx.vec(5.6, 0.04, -5.2),
        ],
        'c1b_cage'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(8.6, 0, -5.2), ['c1b_cage'], {
        isExitGate: false,
        latchOpen: false,
        width: 3.4,
        height: 3.6,
      }),
      'doors'
    );

    // Purge Veil #1 (z = -14.0) & Purge Veil #2 (z = -31.0, ground level) — world-space coords!
    const v1 = ctx.vec(0, 2.1, -14.0);
    ctx.add(new PurgeVeil(v1.x, v1.y, v1.z, 4.0, 4.2, 0.28), 'fizzlers');
    const v2 = ctx.vec(0, 2.0, -31.0);
    ctx.add(new PurgeVeil(v2.x, v2.y, v2.z, 4.0, 4.0, 0.28), 'fizzlers');

    // Stage 2 Chronos Pedestal, Chronos Dome & Racing Vertical Lift
    ctx.add(new SunstonePedestal(ctx.vec(-7.2, 0, -21.5), 'c1b_chronos'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-7.2, 0.04, -21.5),
          ctx.vec(1.5, 0.04, -21.5),
          ctx.vec(1.5, 0.04, -22.8),
          ctx.vec(5.0, 0.04, -22.8),
        ],
        'c1b_chronos'
      ),
      'antlines'
    );

    ctx.add(new ChronosDome(ctx.vec(7.2, 2.8, -22.8), 6.8, 'c1b_chronos'), 'chronosDomes');

    ctx.add(
      new StoneShuttle(
        ctx.vec(7.2, 0.08, -22.8),
        ctx.vec(7.2, 4.35, -22.8),
        new THREE.Vector3(3.6, 0.5, 3.6),
        1.9,
        ctx.world.textures,
        null,
        { motionMode: 'linear' }
      ),
      'platforms'
    );

    // Mezzanine Stalker Bloom & Secret Lore Echo II (The Veil Decree)
    ctx.add(
      new StalkerBloom(ctx.vec(-6.8, 4.6, -27.8), new THREE.Vector3(1.0, 0, 0.06)),
      'turrets'
    );
    ctx.addLoreMonolith(-10.2, 4.6, -28.8, 'lore_02', Math.PI * 0.35);

    // Stage 3 Dual-Lock North Gatehouse Pedestals & Ley Conduits
    ctx.add(new SunstonePedestal(ctx.vec(-5.8, 0, -40.5), 'c1b_exit_a'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(3.6, 0, -40.5), 'c1b_exit_b'), 'buttons');

    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-5.8, 0.04, -40.5),
          ctx.vec(-5.8, 0.04, -43.6),
          ctx.vec(-0.8, 0.04, -43.6),
          ctx.vec(-0.8, 0.04, -45.6),
        ],
        'c1b_exit_a'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(3.6, 0.04, -40.5),
          ctx.vec(3.6, 0.04, -43.6),
          ctx.vec(0.8, 0.04, -43.6),
          ctx.vec(0.8, 0.04, -45.6),
        ],
        'c1b_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -46.0, ['c1b_exit_a', 'c1b_exit_b']);
    ctx.setPreloadTrigger(0, 2.4, -40.0, 16, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 14.5, d: 46, floorY: 0, hasFerns: true, treeCount: 28 });
    ctx.heroRays([
      { x: 5.5,  y: 7.4, z: -22.5, w: 6.4, h: 18.5, ry: -0.24, rz: -0.26 },
      { x: -4.2, y: 7.8, z: -28.0, w: 6.0, h: 18.0, ry: 0.28,  rz: -0.24 },
      { x: 2.0,  y: 7.2, z: -39.0, w: 6.4, h: 18.0, ry: -0.18, rz: -0.26 },
    ]);
  },
});