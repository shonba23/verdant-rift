import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import { COLORS } from '../../core/Constants.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  WindstoneSigil,
  PurgeVeil,
  SolarEmitter,
  SolarReceiver,
  HeartwoodCore,
} from '../../entities/SanctuaryObjects.js';
import {
  StalkerBloom,
  SunbeamBridge,
  StoneShuttle,
  ResonancePrism,
  ChronosDome,
  AetherCurrent,
} from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter VIII: Heart of the Canopy (Zones 17 & 18).
 *
 * Grand culmination expeditions (6–10 minutes per zone):
 *  - C8A (Zone 17 — Approach to the Heartwood): Grand Synthesis Courtyard weaving together
 *    Sunbeam Bridges, Chronos Lift, diagonal Resonance Prism scorch, and Aether Abyss flight.
 *  - C8B (Zone 18 — The Heartwood Crown): Monumental 3-Wing Cathedral Finale uniting West
 *    (Chronos Lift & Back-Face Rift Heist), East (Purge Veil Smuggle & Aether Geyser), and
 *    North (High-Beam Fold & Twin-Prism Crystal Reliquary) to awaken the Heartwood Core.
 */

// =============================================================================
// ZONE 17 — C8A: Approach to the Heartwood (Grand Synthesis Courtyard)
// =============================================================================
ZoneBuilder.registerZone(17, {
  isV64Redesigned: true,
  quote: 'The Heartwood rises ahead. Every art you mastered—Sunbeams, still time, refracted flame, and emerald wind—must turn as one mechanism to open the final threshold.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 3.6, -66),

  buildGeometry(ctx) {
    ctx.shell({
      w: 26,
      h: 17.5,
      d: 56,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 3.6, w: 4.2, h: 4.6 },
      autoLanterns: false,
    });

    // Sunken Golden-Emerald Mire covering the grand courtyard abyss
    ctx.box(0, -6.8, -28.0, 25.6, 0.4, 55.6, 'acid');

    // --- STAGE 1: SOUTH SYNTHESIS BRIDGEHEAD (y = 0, z ∈ [0, -11.0]) ---
    ctx.box(0, -0.5, -5.5, 26.0, 1.0, 11.0, 'floor');
    ctx.pillar(-11.4, 0, -10.2, 8.2, { solid: true, radius: 0.52 });
    ctx.pillar(11.4, 0, -10.2, 8.2, { solid: true, radius: 0.52 });

    // Master Sunbeam Source Moonstone S_BRIDGE on East Canyon Wall (z = -9.2, y = 1.2)
    ctx.box(12.85, 1.2, -9.2, 0.3, 3.0, 4.0, 'white');

    // --- STAGE 2: CENTRAL SYNTHESIS ISLAND (y = 0, x ∈ [-9.0, +9.0], z ∈ [-20.0, -34.0]) ---
    ctx.box(0, -0.5, -27.0, 18.0, 1.0, 14.0, 'floor');
    ctx.pillar(-8.2, -6.6, -20.8, 6.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(8.2, -6.6, -20.8, 6.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(-8.2, -6.6, -33.2, 6.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(8.2, -6.6, -33.2, 6.2, { solid: false, radius: 0.56, moss: false });

    // South-Facing Sunbeam Bridge Moonstone M_SOUTH_BR (y = 0.15, flush bridge to South Bridgehead!)
    ctx.box(0, 0.15, -19.85, 3.8, 2.6, 0.3, 'white');

    // Arrival Cover Screen & Twin Flanking Stealth Pillars shielding Stage 1 bridge disembarkation
    ctx.box(0, 1.35, -22.2, 3.4, 2.7, 0.8, 'dark');
    ctx.box(-3.6, 1.35, -25.2, 1.4, 2.7, 1.2, 'dark');
    ctx.box(3.6, 1.35, -25.2, 1.4, 2.7, 1.2, 'dark');

    // Central Optical Blocker Obelisk at (0, 3.0, -32.2) — blocks straight West Emitter shot (z = -32.2)
    // while leaving z = -34.06 completely open for angled Prism refraction into West Receiver #1!
    ctx.box(0, 3.0, -32.2, 1.8, 6.0, 1.6, 'dark');

    // Relic #1 Plinth on South-West corner of Central Island (top at y = 0.52)
    ctx.pedestalPlinth(-6.8, 0, -31.0, { width: 1.7, height: 0.52 });

    // --- EAST PRISM BELFRY (y = 3.6, x ∈ [6.2, 12.8], z ∈ [-29.2, -36.5]) ---
    // Reached cleanly via East Chronos Lift Shuttle (0.3 m boarding step); 3.1 m headroom above Pedestal A!
    ctx.catwalk(9.5, 3.6, -32.85, 6.6, 7.3, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(12.2, -6.6, -29.8, 9.8, { solid: false, radius: 0.52, moss: false });
    ctx.pillar(12.2, -6.6, -35.8, 9.8, { solid: false, radius: 0.52, moss: false });
    ctx.pillar(6.6, 0, -35.8, 3.1, { solid: true, radius: 0.36, moss: false });
    // Prism #1 & Relic #2 Plinths atop East Prism Belfry (top at y = 4.12)
    ctx.pedestalPlinth(7.8, 3.6, -34.5, { width: 1.6, height: 0.52 });
    ctx.pedestalPlinth(10.6, 3.6, -30.5, { width: 1.6, height: 0.52 });

    // --- STAGE 4: WEST CHASM OBELISK (y = 3.6, x ∈ [-12.8, -6.4], z ∈ [-35.5, -41.5]) ---
    // Holds Receiver #1 on West Wall (-12.55, 4.15, -36.8), Bloom #3 (-7.2, 3.6, -35.63) & Relic #3!
    ctx.box(-9.6, 3.1, -38.5, 6.4, 1.0, 6.0, 'floor');
    ctx.pillar(-7.0, -6.6, -36.2, 9.6, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(-7.0, -6.6, -40.8, 9.6, { solid: false, radius: 0.56, moss: false });
    ctx.pedestalPlinth(-9.5, 3.6, -38.5, { width: 1.7, height: 0.52 });

    // North-Facing Sunbeam Bridge Moonstone M_WEST_OB (z = -41.65, projects Sunbeam North to Gatehouse!)
    ctx.box(-9.5, 3.70, -41.65, 3.8, 2.6, 0.3, 'white');

    // --- STAGE 3: NORTH HEARTWOOD GATEHOUSE (y = 3.6, z ∈ [-47.0, -56.0] — ZERO Moonstones -> skip-proof!) ---
    ctx.box(0, 3.1, -51.5, 26.0, 1.0, 9.0, 'floor');
    ctx.pillar(-11.4, -6.6, -47.8, 9.6, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(11.4, -6.6, -47.8, 9.6, { solid: false, radius: 0.58, moss: false });

    // East Arrival Monolith stopping Northbound Aether Current #1 & shielding from Gatehouse Blooms
    ctx.box(9.5, 5.1, -49.5, 3.2, 3.0, 0.8, 'dark');
    // Central Gatehouse Stealth Cover Monolith framing the final push
    ctx.box(0, 4.95, -49.0, 2.6, 2.7, 0.8, 'dark');
    // West cover pillar: hides the West Obelisk relic run (bridge, moonstone hop, plinth) from the west
    // gatehouse Bloom, which otherwise watches the whole trip from 15 m away.
    ctx.box(-5.3, 4.95, -48.5, 1.8, 2.7, 1.2, 'dark');

    // Grand Overhead Cathedral Approach Arch Ribs
    ctx.ruinArchRib(0, 10.0, -15.5, 12.2, 0.40, 0);
    ctx.ruinArchRib(0, 10.6, -29.5, 12.2, 0.40, 0);
    ctx.ruinArchRib(0, 10.4, -44.0, 12.2, 0.40, 0);

    // Automated Step Proofs across the East Chronos Lift interfaces
    ctx.registerJumpCheck([9.0, 0.0, -27.0], [9.1, 0.0, -27.0], 'C8A_IslandToShuttle');
    ctx.registerJumpCheck([10.8, 3.6, -28.9], [10.8, 3.6, -29.2], 'C8A_ShuttleToBelfry');

    // Grand Sunlit Cathedral Promenade -> Zone 18 (C8B: The Heartwood Crown) at y = 3.6
    ctx.corridor({
      x: 0,
      y: 3.6,
      startZ: -56,
      length: 10,
      width: 5.2,
      height: 5.0,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0);
    ctx.addWayshrine(0, 0, -4.6, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.4,
    });

    // Golden-Emerald Sanctuary Lanterns framing the synthesis landmarks
    ctx.addLantern(-4.8, 0, -1.6, COLORS.LANTERN);
    ctx.addLantern(4.8, 0, -1.6, COLORS.LANTERN);
    ctx.addLantern(-7.4, 0, -21.2, COLORS.LANTERN);
    ctx.addLantern(7.4, 0, -21.2, COLORS.CHRONOS);
    ctx.addLantern(7.0, 3.6, -35.8, COLORS.AETHER);
    ctx.addLantern(-4.2, 3.6, -54.6, COLORS.LANTERN);
    ctx.addLantern(4.2, 3.6, -54.6, COLORS.LANTERN);

    // --- STAGE 1: MASTER SUNBEAM BRIDGE EMITTER ---
    ctx.add(
      new SunbeamBridge(ctx.vec(-12.75, 1.2, -9.2), new THREE.Vector3(1, 0, 0), 3.4),
      'bridges'
    );

    // --- STAGE 2: CENTRAL ISLAND BLOOMS, CHRONOS LIFT & EAST PRISM BELFRY ---
    ctx.add(new StalkerBloom(ctx.vec(-5.8, 0, -27.5), new THREE.Vector3(0.76, 0, 0.65)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(5.8, 0, -27.5), new THREE.Vector3(-0.76, 0, 0.65)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(-6.8, 0.58, -31.0), ctx.world.textures, ctx.world.assets), 'cubes');

    ctx.add(new SunstonePedestal(ctx.vec(6.8, 0, -31.0), 'c8a_chronos'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(6.8, 0.04, -31.0),
          ctx.vec(8.6, 0.04, -31.0),
          ctx.vec(8.6, 0.04, -27.0),
        ],
        'c8a_chronos'
      ),
      'antlines'
    );

    ctx.add(new ChronosDome(ctx.vec(10.2, 2.0, -27.0), 5.4, 'c8a_chronos'), 'chronosDomes');
    ctx.add(
      new StoneShuttle(
        ctx.vec(10.8, -0.25, -27.0),
        ctx.vec(10.8, 3.35, -27.0),
        new THREE.Vector3(3.4, 0.5, 3.8),
        1.85,
        ctx.world.textures,
        null,
        { motionMode: 'linear' }
      ),
      'platforms'
    );

    // East Prism Belfry Entities (Emitter #1, Prism #1, Relic #2, Lore Echo XV)
    ctx.add(new SolarEmitter(ctx.vec(12.6, 4.15, -32.2), new THREE.Vector3(-1, 0, 0)), 'emitters');
    ctx.add(new ResonancePrism(ctx.vec(7.8, 4.18, -34.5), ctx.world.textures, 0.42, ctx.world.assets), 'prisms');
    ctx.add(new RunicRelic(ctx.vec(10.6, 4.18, -30.5), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(11.2, 3.6, -34.8, 'lore_15', -Math.PI * 0.35);

    // --- STAGE 3 & 4: WEST OBELISK RECEIVER + NORTHBOUND AETHER CURRENT + GATEHOUSE ---
    // Bloom #3 sits directly on the diagonal Prism -> Receiver #1 beam line (scorch it from East Belfry!)
    ctx.add(new StalkerBloom(ctx.vec(-7.2, 3.6, -35.63), new THREE.Vector3(0.95, 0, 0.31)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(-9.5, 4.18, -38.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // West Wall Receiver #1 -> ignites Northbound Aether Current #1 from East Prism Belfry!
    ctx.add(new SolarReceiver(ctx.vec(-12.55, 4.15, -36.8), new THREE.Vector3(1, 0, 0), 'c8a_aether'), 'receivers');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-12.2, 3.64, -36.8),
          ctx.vec(-6.6, 3.64, -36.8),
        ],
        'c8a_aether'
      ),
      'antlines'
    );

    // Northbound Aether Current carrying player & Relic #2 across the 10.5m chasm to North Gatehouse
    ctx.add(
      new AetherCurrent(ctx.vec(9.5, 5.0, -35.8), new THREE.Vector3(0, 0, -1), 1.65, {
        channelId: 'c8a_aether',
        maxLength: 15.0,
        speed: 10.6,
      }),
      'aetherCurrents'
    );

    // Anti-Softlock Return Windstone -> arcs cleanly to (8.74, 3.6, -36.14) on East Prism Belfry!
    ctx.add(
      new WindstoneSigil(ctx.vec(4.5, 3.6, -47.8), new THREE.Vector3(4.8, 10.6, 13.2)),
      'faithPlates'
    );

    // Twin North Gatehouse Stalker Blooms
    ctx.add(new StalkerBloom(ctx.vec(-3.5, 3.6, -51.5), new THREE.Vector3(0.55, 0, 0.84)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(3.5, 3.6, -51.5), new THREE.Vector3(-0.55, 0, 0.84)), 'turrets');

    // Dual-Lock Cathedral Approach Pedestals (Relic #2 via Aether + Relic #3 via Sunbeam Bridge!)
    ctx.add(new SunstonePedestal(ctx.vec(5.2, 3.6, -53.0), 'c8a_exit_a'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(-5.2, 3.6, -53.0), 'c8a_exit_b'), 'buttons');

    ctx.add(
      new LeyConduit(
        [
          ctx.vec(5.2, 3.64, -53.0),
          ctx.vec(5.2, 3.64, -54.8),
          ctx.vec(0.9, 3.64, -54.8),
          ctx.vec(0.9, 3.64, -55.6),
        ],
        'c8a_exit_a'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-5.2, 3.64, -53.0),
          ctx.vec(-5.2, 3.64, -54.8),
          ctx.vec(-0.9, 3.64, -54.8),
          ctx.vec(-0.9, 3.64, -55.6),
        ],
        'c8a_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 3.6, -56.0, ['c8a_exit_a', 'c8a_exit_b'], {
      width: 4.2,
      height: 4.6,
    });
    ctx.setPreloadTrigger(0, 5.6, -50.0, 20, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 26, h: 17.5, d: 56, floorY: -6.5, hasFerns: false, treeCount: 34 });
    ctx.biomeProps('gale', { w: 26, h: 17.5, d: 56, floorY: 0 });
    ctx.heroRays([
      { x: 0.0,  y: 9.2,  z: -15.5, w: 7.4, h: 22.5, ry: 0.22,  rz: -0.26 },
      { x: 5.2,  y: 10.2, z: -32.0, w: 7.2, h: 23.0, ry: -0.25, rz: -0.24 },
      { x: -5.8, y: 10.0, z: -41.5, w: 7.2, h: 22.5, ry: 0.26,  rz: -0.25 },
      { x: 0.0,  y: 9.8,  z: -51.5, w: 7.6, h: 22.0, ry: -0.18, rz: -0.26 },
    ]);
  },
});

// =============================================================================
// ZONE 18 — C8B: The Heartwood Crown (Monumental 3-Wing Cathedral Finale)
// =============================================================================
ZoneBuilder.registerZone(18, {
  isV64Redesigned: true,
  quote: 'Behold the Heartwood Crown. Three wings bind the ancient canopy—Chronos to the West, Aether to the East, and Refracted Sun to the North. Awaken all three seals to heal the rift.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -60),

  buildGeometry(ctx) {
    ctx.shell({
      w: 40,
      h: 19.0,
      d: 56,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 4.2, h: 4.6 },
      northArch: null,
      autoLanterns: false,
    });

    // =========================================================================
    // CENTRAL HEARTWOOD NAVE (x ∈ [-10.0, +10.0], z ∈ [0, -34.0])
    // =========================================================================
    // Monumental Colonnade Pillars encircling the Heartwood Core Dais at (0, 0, -22.0)
    ctx.pillar(-6.6, 0, -15.5, 11.2, { solid: true, radius: 0.56 });
    ctx.pillar(6.6,  0, -15.5, 11.2, { solid: true, radius: 0.56 });
    ctx.pillar(-6.6, 0, -28.5, 11.2, { solid: true, radius: 0.56 });
    ctx.pillar(6.6,  0, -28.5, 11.2, { solid: true, radius: 0.56 });

    // Overhead Cathedral Crown Arch Ribs bathing the Heartwood Core in golden rays
    ctx.ruinArchRib(0, 11.4, -15.5, 9.6, 0.40, 0);
    ctx.ruinArchRib(0, 11.8, -22.0, 9.8, 0.42, 0);
    ctx.ruinArchRib(0, 11.4, -28.5, 9.6, 0.40, 0);

    // West Cloister Partition Wall (x = -10.0, z ∈ [-4.0, -34.0]) with Archway at z = -18.0 + Glass Views
    ctx.dividerWall(-10.0, 0, -19.0, 30.0, 15.0, 0.6, {
      axis: 'x',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -8.5, y: 1.2, w: 7.0, h: 4.2 },
        { kind: 'arch',   offset: 1.0,  y: 0.0, w: 4.4, h: 4.4 },
        { kind: 'window', offset: 9.5,  y: 1.2, w: 6.4, h: 4.2 },
      ],
    });

    // East Cloister Partition Wall (x = +10.0, z ∈ [-4.0, -34.0]) with Archway at z = -18.0 + Glass Views
    ctx.dividerWall(10.0, 0, -19.0, 30.0, 15.0, 0.6, {
      axis: 'x',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -8.5, y: 1.2, w: 7.0, h: 4.2 },
        { kind: 'arch',   offset: 1.0,  y: 0.0, w: 4.4, h: 4.4 },
        { kind: 'window', offset: 9.5,  y: 1.2, w: 6.4, h: 4.2 },
      ],
    });

    // North Sanctuary Colonnade Wall (z = -34.0, full width 40m) with Grand North Wing Archway at x = 0!
    ctx.dividerWall(0, 0, -34.0, 40.0, 15.0, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -6.8, y: 1.2, w: 4.2, h: 3.8 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 5.2, h: 4.8 },
        { kind: 'window', offset: 6.8,  y: 1.2, w: 4.2, h: 3.8 },
      ],
    });

    // =========================================================================
    // WING 1 — WEST WING: CHRONOS LIFT & BACK-FACE RIFT HEIST (x ∈ [-20, -10])
    // =========================================================================
    // Solid South End Wall at z = -4.0 holding North-Facing Moonstone W_LOW (-15.0, 2.2, -4.45)
    ctx.box(-15.0, 7.5, -4.0, 10.0, 15.0, 0.6, 'dark');
    ctx.box(-15.0, 2.2, -4.45, 3.8, 3.4, 0.3, 'white');

    // South-West Stealth Cover Screen (at x = -12.6, keeps x = -15.0 W_LOW sightline 100% unobstructed!)
    ctx.box(-12.6, 1.35, -13.2, 1.8, 2.7, 1.0, 'dark');
    // West Relic #1 Plinth (top at y = 0.52)
    ctx.pedestalPlinth(-18.2, 0, -6.2, { width: 1.7, height: 0.52 });

    // Elevated West Chronos Balcony (y = 4.2, x ∈ [-20.0, -10.3], z ∈ [-27.5, -33.7])
    ctx.catwalk(-15.15, 4.2, -30.6, 9.7, 6.2, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-11.2, 0, -28.0, 3.7, { solid: true, radius: 0.38, moss: false });
    ctx.pillar(-19.0, 0, -28.0, 3.7, { solid: true, radius: 0.38, moss: false });

    // Balcony Front Privacy Wall at z = -27.5 (y = 4.2..8.6):
    // Open landing doorway at x = -15.0 (w = 3.4, h = 3.8); solid stone on x ∈ [-20.0, -16.7] backs W_HIGH!
    ctx.dividerWall(-15.15, 4.2, -27.5, 9.7, 4.4, 0.5, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0.15, y: 0, w: 3.4, h: 3.8 },
    });
    // North-Facing Back-Face Balcony Moonstone W_HIGH (-18.2, 6.2, -27.95) — 100% unskippable from below!
    ctx.box(-18.2, 6.2, -27.95, 3.0, 3.4, 0.3, 'white');
    // Arrival Cover Pillar shielding West Lift landing from slowed Bloom W2
    ctx.box(-12.4, 5.55, -28.6, 1.4, 2.7, 1.1, 'dark');

    // Automated Step Check from West Lift top (z = -27.2) onto West Balcony (z = -27.5)
    ctx.registerJumpCheck([-15.0, 4.2, -27.2], [-15.0, 4.2, -27.5], 'C8B_WestLiftToBalcony');

    // =========================================================================
    // WING 2 — EAST WING: PURGE VEIL SMUGGLE & OVERHEAD AETHER GEYSER (x ∈ [+10, +20])
    // =========================================================================
    // Solid South End Wall at z = -4.0 holding North-Facing Moonstone E_SOUTH (15.0, 2.2, -4.45)
    ctx.box(15.0, 7.5, -4.0, 10.0, 15.0, 0.6, 'dark');
    ctx.box(15.0, 2.2, -4.45, 3.8, 3.4, 0.3, 'white');

    // South-East Cover Screen (keeps x = +15.0 Purge Veil -> E_SOUTH sightline wide open!) & Relic #1 Plinth
    ctx.box(12.2, 1.35, -13.2, 1.8, 2.7, 1.0, 'dark');
    ctx.pedestalPlinth(17.5, 0, -7.2, { width: 1.7, height: 0.52 });

    // East Wing Mid-Divider at z = -20.5 with Central Purge Veil Archway (x = 15.0, w = 4.4, h = 4.0)
    ctx.dividerWall(15.0, 0, -20.5, 10.0, 15.0, 0.6, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0, y: 0, w: 4.4, h: 4.0 },
    });

    // North-East Wall Moonstones: Lower Veil-Exit E_NORTH_LOW (y = 2.0) & High Aether-Source E_SRC (y = 6.2)
    ctx.box(19.85, 2.0, -24.0, 0.3, 3.4, 3.8, 'white');
    ctx.box(19.85, 6.2, -24.0, 0.3, 2.8, 3.8, 'white');

    // Flush Floor Moonstone E_FLOOR_UP (15.0, -0.14, -26.5) + Overhead Stone Arch Canopy capping Geyser at y = 7.5!
    ctx.box(15.0, -0.14, -26.5, 3.4, 0.3, 3.4, 'white');
    ctx.box(15.0, 7.8, -26.5, 4.0, 0.6, 3.8, 'dark');

    // Elevated East Crown Balcony (y = 4.6, x ∈ [10.3, 20.0], z ∈ [-28.5, -33.7] — ZERO Balcony Moonstones!)
    ctx.catwalk(15.15, 4.6, -31.1, 9.7, 5.2, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(11.2, 0, -29.0, 4.1, { solid: true, radius: 0.38, moss: false });
    ctx.pillar(19.0, 0, -29.0, 4.1, { solid: true, radius: 0.38, moss: false });
    // Arrival Cover Pillar shielding Geyser disembarkation from Bloom E2
    ctx.box(12.6, 5.95, -30.5, 1.4, 2.7, 1.1, 'dark');

    // =========================================================================
    // WING 3 — NORTH WING: HIGH-BEAM FOLD & TWIN-PRISM CRYSTAL RELIQUARY (z ∈ [-34, -56])
    // =========================================================================
    // Side Cloister Walls bounding the North Wing interior cleanly at x = -14.0 & x = +14.0
    ctx.box(-14.0, 7.5, -45.0, 0.6, 15.0, 22.0, 'dark');
    ctx.box(14.0,  7.5, -45.0, 0.6, 15.0, 22.0, 'dark');

    // High Overhead Beam Capture Moonstone N_HIGH_E (y = 4.2) & Lower Dais-Level Moonstone N_LOW_E (y = 1.3)
    ctx.box(13.55, 4.2, -39.5, 0.3, 2.8, 3.8, 'white');
    ctx.box(13.55, 1.3, -44.5, 0.3, 2.6, 3.8, 'white');

    // Raised Central Prism Dais #1 (y = 0.8, x ∈ [-2.0, +5.0], z ∈ [-42.0, -47.0]) -> aligns Prism #1 with N_LOW_E!
    ctx.box(1.5, 0.4, -44.5, 7.0, 0.8, 5.0, 'dark');
    ctx.staircase(1.5, 0, -40.5, { width: 3.2, rise: 0.8, run: 1.5, dir: 'north', style: 'dark' });
    ctx.staircase(-3.5, 0, -44.5, { width: 3.0, rise: 0.8, run: 1.5, dir: 'east', style: 'dark' });

    // Raised North-West Prism Dais #2 (y = 0.8, x ∈ [-9.5, -4.5], z ∈ [-47.0, -51.5]) -> aligns Prism #2!
    ctx.box(-7.0, 0.4, -49.25, 5.0, 0.8, 4.5, 'dark');
    ctx.staircase(-7.0, 0, -45.5, { width: 3.0, rise: 0.8, run: 1.5, dir: 'north', style: 'dark' });

    // Monumental Cathedral Altar Blocker (0, 2.2, -49.2) blocking straight North shots from Central Dais!
    ctx.box(0, 2.2, -49.2, 4.2, 4.4, 1.4, 'dark');

    // Stealth Cover Pillars & Prism Plinths (kept strictly clear of the z = -44.5 beam lane!)
    ctx.box(-4.8, 1.35, -39.5, 1.4, 2.7, 1.2, 'dark');
    ctx.box(7.4,  1.35, -48.0, 1.4, 2.7, 1.2, 'dark');
    ctx.pedestalPlinth(-10.5, 0, -38.5, { width: 1.6, height: 0.52 });
    ctx.pedestalPlinth(10.4,  0, -48.5, { width: 1.6, height: 0.52 });

    // Ornate Crystal Reliquary Glass Chamber (x ∈ [-3.5, +3.5], z ∈ [-51.5, -55.8], y = 0..3.6)
    // Both South (z = -51.5) and West (x = -3.5) walls have wide glass windows so Prism #2's beam slices straight in!
    ctx.dividerWall(0, 0, -51.5, 7.0, 3.6, 0.35, {
      axis: 'z',
      style: 'dark',
      window: { offset: 0, y: 0.4, w: 5.6, h: 2.6 },
    });
    ctx.dividerWall(-3.5, 0, -53.65, 4.3, 3.6, 0.35, {
      axis: 'x',
      style: 'dark',
      window: { offset: 0, y: 0.4, w: 3.2, h: 2.6 },
    });
    ctx.box(3.5, 1.8, -53.65, 0.4, 3.6, 4.3, 'dark');
    ctx.box(0, 3.8, -53.65, 7.4, 0.4, 4.6, 'dark');

    // Overhead Cathedral North Wing Arch Ribs
    ctx.ruinArchRib(0, 11.2, -41.5, 13.4, 0.40, 0);
    ctx.ruinArchRib(0, 11.2, -49.5, 13.4, 0.40, 0);
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0, { width: 4.2, height: 4.6 });
    ctx.addWayshrine(0, 0, -5.0, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.6,
    });

    // Cathedral Nave & Wing Lanterns color-coded to each wing's discipline!
    ctx.addLantern(-4.8, 0, -2.0, COLORS.LANTERN);
    ctx.addLantern(4.8,  0, -2.0, COLORS.LANTERN);
    ctx.addLantern(-9.0, 0, -15.4, COLORS.CHRONOS);
    ctx.addLantern(-9.0, 0, -20.6, COLORS.CHRONOS);
    ctx.addLantern(9.0,  0, -15.4, COLORS.AETHER);
    ctx.addLantern(9.0,  0, -20.6, COLORS.AETHER);
    ctx.addLantern(-3.4, 0, -33.0, COLORS.LANTERN);
    ctx.addLantern(3.4,  0, -33.0, COLORS.LANTERN);

    // =========================================================================
    // CENTRAL HEARTWOOD CORE (Awakened when West + East + North Wing Seals ignite!)
    // =========================================================================
    const core = new HeartwoodCore(ctx.vec(0, 0, -22.0), ['c8b_west', 'c8b_east', 'c8b_north']);
    core.zoneId = ctx.zone.zoneId;
    ctx.zone.heartwoodCore = core;
    if (core.mesh) ctx.zone.group.add(core.mesh);

    // =========================================================================
    // WING 1 ENTITIES — WEST WING (Chronos Lift & Back-Face Rift Heist)
    // =========================================================================
    ctx.add(new StalkerBloom(ctx.vec(-17.8, 0, -8.5), new THREE.Vector3(0.84, 0, -0.54)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(-18.2, 0.58, -6.2), ctx.world.textures, ctx.world.assets), 'cubes');

    ctx.add(new SunstonePedestal(ctx.vec(-12.6, 0, -8.2), 'c8b_w_chronos'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-12.6, 0.04, -8.2),
          ctx.vec(-11.4, 0.04, -8.2),
          ctx.vec(-11.4, 0.04, -25.4),
          ctx.vec(-13.4, 0.04, -25.4),
        ],
        'c8b_w_chronos'
      ),
      'antlines'
    );

    ctx.add(new ChronosDome(ctx.vec(-15.0, 2.2, -25.4), 5.6, 'c8b_w_chronos'), 'chronosDomes');
    ctx.add(
      new StoneShuttle(
        ctx.vec(-15.0, -0.25, -25.4),
        ctx.vec(-15.0, 3.95, -25.4),
        new THREE.Vector3(3.4, 0.5, 3.6),
        1.9,
        ctx.world.textures,
        null,
        { motionMode: 'linear' }
      ),
      'platforms'
    );

    // Slowed West Balcony Sentinel & West Wing Seal Pedestal (c8b_west)
    ctx.add(new StalkerBloom(ctx.vec(-15.0, 4.2, -29.2), new THREE.Vector3(0, 0, 1)), 'turrets');
    ctx.add(new SunstonePedestal(ctx.vec(-15.0, 4.2, -31.8), 'c8b_west'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-15.0, 4.24, -31.8),
          ctx.vec(-10.8, 4.24, -31.8),
          ctx.vec(-10.8, 0.04, -31.8),
          ctx.vec(-10.8, 0.04, -18.0),
          ctx.vec(-2.4, 0.04, -18.0),
          ctx.vec(-2.4, 0.04, -22.0),
        ],
        'c8b_west'
      ),
      'antlines'
    );

    // =========================================================================
    // WING 2 ENTITIES — EAST WING (Purge Veil Smuggle & Vertical Aether Geyser)
    // =========================================================================
    ctx.add(new StalkerBloom(ctx.vec(13.5, 0, -6.8), new THREE.Vector3(0.45, 0, -0.89)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(17.5, 0.58, -7.2), ctx.world.textures, ctx.world.assets), 'cubes');

    // East Wing Mid-Hall Purge Veil (world-space coordinates via ctx.vec!)
    const ev = ctx.vec(15.0, 2.0, -20.5);
    ctx.add(new PurgeVeil(ev.x, ev.y, ev.z, 4.4, 4.0, 0.28), 'fizzlers');

    // Overhead East Aether Current firing East (+X) at y = 6.2 directly into E_SRC
    ctx.add(
      new AetherCurrent(ctx.vec(10.4, 6.2, -24.0), new THREE.Vector3(1, 0, 0), 1.65, {
        maxLength: 10.5,
        routedMaxLength: 10.5,
        speed: 10.4,
      }),
      'aetherCurrents'
    );

    // East Crown Balcony Sentinel & East Wing Seal Pedestal (c8b_east)
    ctx.add(new StalkerBloom(ctx.vec(18.0, 4.6, -31.8), new THREE.Vector3(-0.92, 0, 0.39)), 'turrets');
    ctx.add(new SunstonePedestal(ctx.vec(15.0, 4.6, -31.8), 'c8b_east'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(15.0, 4.64, -31.8),
          ctx.vec(10.8, 4.64, -31.8),
          ctx.vec(10.8, 0.04, -31.8),
          ctx.vec(10.8, 0.04, -18.0),
          ctx.vec(2.4, 0.04, -18.0),
          ctx.vec(2.4, 0.04, -22.0),
        ],
        'c8b_east'
      ),
      'antlines'
    );

    // =========================================================================
    // WING 3 ENTITIES — NORTH WING (High-Beam Fold & Twin-Prism Crystal Reliquary)
    // =========================================================================
    // High West Solar Emitter firing East (+X) at y = 4.2 directly into N_HIGH_E
    ctx.add(new SolarEmitter(ctx.vec(-13.4, 4.2, -39.5), new THREE.Vector3(1, 0, 0)), 'emitters');

    // Twin Resonance Prisms & North Wing Guardian Blooms
    ctx.add(new ResonancePrism(ctx.vec(-10.5, 0.58, -38.5), ctx.world.textures, -0.45, ctx.world.assets), 'prisms');
    ctx.add(new ResonancePrism(ctx.vec(10.4, 0.58, -48.5), ctx.world.textures, 0.85, ctx.world.assets), 'prisms');
    ctx.add(new StalkerBloom(ctx.vec(-8.5, 0, -43.0), new THREE.Vector3(0.84, 0, 0.54)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(9.8, 0, -41.5), new THREE.Vector3(-0.84, 0, 0.54)), 'turrets');

    // Final Memory Echo XVI (The Awakening of the Heartwood) beside the Crystal Reliquary
    ctx.addLoreMonolith(6.8, 0, -53.2, 'lore_16', -Math.PI * 0.22);

    // North Wing Seal Receiver inside the Crystal Reliquary (c8b_north) -> feeds Heartwood Core!
    ctx.add(new SolarReceiver(ctx.vec(0, 1.25, -55.35), new THREE.Vector3(0, 0, 1), 'c8b_north'), 'receivers');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(0, 0.04, -55.0),
          ctx.vec(3.9, 0.04, -55.0),
          ctx.vec(3.9, 0.04, -34.0),
          ctx.vec(0, 0.04, -34.0),
          ctx.vec(0, 0.04, -24.4),
        ],
        'c8b_north'
      ),
      'antlines'
    );
  },

  buildForest(ctx) {
    ctx.forest({ w: 40, h: 19.0, d: 56, floorY: 0, hasFerns: true, treeCount: 38 });
    // The Heartwood Tree: sacred landmark rising behind the north wall of the Heartwood hall
    ctx.heartwoodTree(0, -0.65, -66, { scale: 1.3 });
    ctx.biomeProps('observatory', { w: 40, h: 19.0, d: 56, floorY: 0 });
    ctx.heroRays([
      { x: 0.0,   y: 10.6, z: -22.0, w: 8.6, h: 24.5, ry: 0.16,  rz: -0.22 },
      { x: -15.0, y: 10.0, z: -24.0, w: 6.4, h: 22.0, ry: 0.28,  rz: -0.24 },
      { x: 15.0,  y: 10.0, z: -24.0, w: 6.4, h: 22.0, ry: -0.28, rz: -0.24 },
      { x: 0.0,   y: 10.4, z: -46.0, w: 7.4, h: 23.0, ry: -0.20, rz: -0.25 },
    ]);
  },
});