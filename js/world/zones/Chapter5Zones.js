import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import { COLORS } from '../../core/Constants.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  WindstoneSigil,
  PurgeVeil,
  SanctuaryGate,
  SolarEmitter,
  SolarReceiver,
} from '../../entities/SanctuaryObjects.js';
import {
  StalkerBloom,
  StoneShuttle,
  ResonancePrism,
  ChronosDome,
} from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter V: The Chronos Observatory (Zones 11 & 12).
 *
 * Twilight celestial time-dilation expeditions (6–8 minutes per zone):
 *  - C5A (Zone 11 — The Shattered Astrolabe): Windstone Belfry extraction -> Chronos Dome
 *    de-synchronizing twin out-of-phase pendulum shuttles -> Diagonal Chronos lift ->
 *    North Astrolabe sundial Prism refraction finale.
 *  - C5B (Zone 12 — Vault of Still Time): Stage 1 Mid-Air Chronos Drop across Purge Veil ->
 *    Stage 2 Showcase Chronos Observatory Atrium (exact `showcaseShot(3)` setpiece combining
 *    astrolabes, violet Chronos Dome, crawling shuttle, Stalker Bloom & live Prism refraction) ->
 *    Stage 3 Pendulum Sanctum dual-lock finale.
 */

// =============================================================================
// ZONE 11 — C5A: The Shattered Astrolabe (Out-of-Phase Shuttle Time-Sync)
// =============================================================================
ZoneBuilder.registerZone(11, {
  isV64Redesigned: true,
  quote: 'High above the mist turns the Chronos Observatory. Bend time over the southern pendulum until twin shuttles align, then ride slowed clockwork to the northern astrolabe.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 3.6, -64),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 16.0,
      d: 54,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 3.6, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Sunken Twilight Mire across the deep observatory chasm
    ctx.box(0, -6.8, -27.0, 23.6, 0.4, 53.6, 'acid');

    // --- STAGE 1: SOUTH ASTROLABE TERRACE (y = 0, z ∈ [0, -11.5]) ---
    ctx.box(0, -0.5, -5.75, 24.0, 1.0, 11.5, 'floor');
    ctx.pillar(-10.4, 0, -10.8, 7.6, { solid: true, radius: 0.48 });
    ctx.pillar(10.4, 0, -10.8, 7.6, { solid: true, radius: 0.48 });

    // East Clockwork Balcony (y = 3.6, x ∈ [6.2, 12.0], z ∈ [-12.8, -19.2]) — reached via Windstone!
    // Underside at y = 3.1 leaves 3.1m headroom above Shuttle #1 (y = 0)
    ctx.catwalk(9.1, 3.6, -16.0, 5.8, 6.4, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(11.4, -6.6, -13.4, 9.8, { solid: false, radius: 0.52, moss: false });
    ctx.pillar(11.4, -6.6, -18.6, 9.8, { solid: false, radius: 0.52, moss: false });
    // East Balcony Moonstone E1 (links straight across chasm to West Clockwork Belfry W1)
    ctx.box(11.85, 5.6, -16.0, 0.3, 3.8, 4.2, 'white');

    // West Clockwork Belfry (y = 3.6, x ∈ [-12.0, -6.2], z ∈ [-12.8, -20.5])
    ctx.catwalk(-9.1, 3.6, -16.65, 5.8, 7.7, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-11.4, -6.6, -13.4, 9.8, { solid: false, radius: 0.52, moss: false });
    ctx.pillar(-11.4, -6.6, -19.8, 9.8, { solid: false, radius: 0.52, moss: false });
    // West Belfry Moonstone W1
    ctx.box(-11.85, 5.6, -16.0, 0.3, 3.8, 4.2, 'white');
    // Relic #1 Plinth on West Belfry (top at y = 4.12)
    ctx.pedestalPlinth(-8.5, 3.6, -15.2, { width: 1.7, height: 0.52 });

    // --- STAGE 2: CENTRAL MERIDIAN PIER (y = 0, z ∈ [-26.0, -34.0]) ---
    ctx.box(0, -0.5, -30.0, 24.0, 1.0, 8.0, 'floor');
    ctx.pillar(-10.4, -6.6, -26.8, 6.2, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(10.4, -6.6, -26.8, 6.2, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(-10.4, -6.6, -33.2, 6.2, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(10.4, -6.6, -33.2, 6.2, { solid: false, radius: 0.58, moss: false });

    // Arrival Cover Screen shielding Shuttle #2 jump from the twin Pier Stalker Blooms
    ctx.box(0, 1.35, -27.8, 3.4, 2.7, 0.75, 'dark');
    // Flanking Stealth Cover Pillars for palm-strike approaches
    ctx.box(-4.0, 1.35, -30.2, 1.4, 2.7, 1.2, 'dark');
    ctx.box(4.0, 1.35, -30.2, 1.4, 2.7, 1.2, 'dark');
    // Relic #2 Plinth on West side of Central Meridian Pier (top at y = 0.52)
    ctx.pedestalPlinth(-9.2, 0, -30.5, { width: 1.7, height: 0.52 });

    // --- STAGE 3: NORTH ASTROLABE TERRACE (y = 3.6, z ∈ [-45.5, -54.0] — ZERO Moonstones -> skip-proof) ---
    ctx.box(0, 3.1, -49.75, 24.0, 1.0, 8.5, 'floor');
    ctx.pillar(-10.4, -6.6, -46.2, 9.6, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(10.4, -6.6, -46.2, 9.6, { solid: false, radius: 0.58, moss: false });

    // Arrival Cover Monolith shielding Shuttle #3 disembarkation (leaves z = -49.2 Emitter lane open!)
    ctx.box(0, 4.95, -47.0, 3.2, 2.7, 0.75, 'dark');
    // Sundial Blocker Obelisk at (-1.0, 4.8, -48.8) blocking direct West Emitter shot (z = -49.2)
    // while leaving z = -50.39 wide open for angled Prism refraction through Bloom #3 -> Receiver!
    ctx.box(-1.0, 4.8, -48.8, 1.6, 2.4, 1.2, 'dark');
    // East Stealth Cover Pillar & Prism/Relic Plinths
    ctx.box(4.4, 4.95, -47.2, 1.3, 2.7, 1.1, 'dark');
    ctx.pedestalPlinth(8.2, 3.6, -47.2, { width: 1.6, height: 0.52 });
    ctx.pedestalPlinth(9.6, 3.6, -51.5, { width: 1.6, height: 0.52 });

    // Overhead observatory stone arch ribs framing the chasm & astrolabe
    ctx.ruinArchRib(0, 9.4, -18.8, 11.4, 0.36, 0);
    ctx.ruinArchRib(0, 9.6, -39.5, 11.4, 0.36, 0);

    // Automated Jump Envelope Proofs (all <= 2.3m << 4.6m safe cap)
    ctx.registerJumpCheck([8.0, 3.6, -12.8], [8.0, 0.0, -11.5], 'C5A_BalconyReturnHop');
    ctx.registerJumpCheck([0, 0.0, -11.5], [0, 0.0, -13.8], 'C5A_TerraceToShuttle1');
    ctx.registerJumpCheck([0, 0.0, -17.8], [0, 0.0, -19.8], 'C5A_Shuttle1ToShuttle2');
    ctx.registerJumpCheck([0, 0.0, -23.8], [0, 0.0, -26.0], 'C5A_Shuttle2ToPier');
    ctx.registerJumpCheck([0, 0.0, -34.0], [0, 0.0, -34.2], 'C5A_PierToShuttle3');
    ctx.registerJumpCheck([0, 3.6, -44.8], [0, 3.6, -45.5], 'C5A_Shuttle3ToNorthTerrace');

    // Twilight Observatory Corridor -> Zone 12 (C5B) at y = 3.6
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
    ctx.addWayshrine(0, 0, -4.6, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Violet Chronos Lanterns guiding the twilight astrolabe sightlines
    ctx.addLantern(-4.4, 0, -1.6, COLORS.CHRONOS);
    ctx.addLantern(4.4, 0, -1.6, COLORS.CHRONOS);
    ctx.addLantern(7.0, 3.6, -13.6, COLORS.CHRONOS);
    ctx.addLantern(-7.0, 3.6, -13.6, COLORS.CHRONOS);
    ctx.addLantern(-4.8, 0, -26.8, COLORS.CHRONOS);
    ctx.addLantern(4.8, 0, -26.8, COLORS.CHRONOS);
    ctx.addLantern(-4.2, 3.6, -52.4, COLORS.CHRONOS);
    ctx.addLantern(4.2, 3.6, -52.4, COLORS.CHRONOS);

    // --- STAGE 1 ENTITIES ---
    // South-East Windstone Plate -> arcs cleanly to (8.0, 3.6, -15.22) on East Clockwork Balcony
    ctx.add(
      new WindstoneSigil(ctx.vec(8.0, 0, -8.5), new THREE.Vector3(0, 14.4, -7.8)),
      'faithPlates'
    );

    // Relic #1 & Lore Echo IX (Borrowing a Heartbeat) on West Clockwork Belfry
    ctx.add(new RunicRelic(ctx.vec(-8.5, 4.18, -15.2), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(-10.2, 3.6, -19.2, 'lore_09', Math.PI * 0.35);

    // East Balcony Chronos Pedestal -> slows Shuttle #1 ONLY (de-syncing the twin shuttles!)
    ctx.add(new SunstonePedestal(ctx.vec(8.6, 3.6, -18.0), 'c5a_chronos_1'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(8.6, 3.64, -18.0),
          ctx.vec(6.4, 3.64, -18.0),
          ctx.vec(6.4, 3.64, -15.8),
        ],
        'c5a_chronos_1'
      ),
      'antlines'
    );

    // Chronos Dome #1 covering Shuttle #1's entire stroke (r = 5.4) while leaving Shuttle #2 outside!
    ctx.add(new ChronosDome(ctx.vec(0, 0.2, -14.8), 5.4, 'c5a_chronos_1'), 'chronosDomes');

    // Out-of-Phase Twin Pendulum Shuttles (#1 slowed to 0.25x inside Dome #1; #2 runs freely)
    ctx.add(
      new StoneShuttle(
        ctx.vec(-5.0, -0.25, -15.8),
        ctx.vec(5.0, -0.25, -15.8),
        new THREE.Vector3(4.2, 0.5, 4.0),
        1.15,
        ctx.world.textures,
        null,
        { motionMode: 'linear', initialPhase: 0.0 }
      ),
      'platforms'
    );
    ctx.add(
      new StoneShuttle(
        ctx.vec(5.0, -0.25, -21.8),
        ctx.vec(-5.0, -0.25, -21.8),
        new THREE.Vector3(4.2, 0.5, 4.0),
        0.78,
        ctx.world.textures,
        null,
        { motionMode: 'linear', initialPhase: 1.0 }
      ),
      'platforms'
    );

    // --- STAGE 2 ENTITIES ---
    ctx.add(new StalkerBloom(ctx.vec(-6.8, 0, -31.8), new THREE.Vector3(0.76, 0, 0.65)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(6.8, 0, -31.8), new THREE.Vector3(-0.76, 0, 0.65)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(-9.2, 0.58, -30.5), ctx.world.textures, ctx.world.assets), 'cubes');

    ctx.add(new SunstonePedestal(ctx.vec(9.2, 0, -30.5), 'c5a_chronos_2'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(9.2, 0.04, -30.5),
          ctx.vec(9.2, 0.04, -33.4),
          ctx.vec(1.8, 0.04, -33.4),
        ],
        'c5a_chronos_2'
      ),
      'antlines'
    );

    // Chronos Dome #2 slowing the racing diagonal ascent Pendulum Shuttle #3
    ctx.add(new ChronosDome(ctx.vec(0, 1.8, -39.5), 6.2, 'c5a_chronos_2'), 'chronosDomes');
    ctx.add(
      new StoneShuttle(
        ctx.vec(0, -0.25, -36.2),
        ctx.vec(0, 3.35, -42.8),
        new THREE.Vector3(4.0, 0.5, 4.0),
        1.65,
        ctx.world.textures,
        null,
        { motionMode: 'linear' }
      ),
      'platforms'
    );

    // --- STAGE 3 ENTITIES ---
    // East Solar Emitter firing West (-X) at y = 4.15 (floor y = 3.6 + 0.55)
    ctx.add(new SolarEmitter(ctx.vec(11.6, 4.15, -49.2), new THREE.Vector3(-1, 0, 0)), 'emitters');

    // Resonance Prism #1 & Relic #3 on the North-East Astrolabe Terrace
    ctx.add(new ResonancePrism(ctx.vec(8.2, 4.18, -47.2), ctx.world.textures, 1.25, ctx.world.assets), 'prisms');
    ctx.add(new RunicRelic(ctx.vec(9.6, 4.18, -51.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // Twin North Terrace Stalker Blooms (Bloom #3 sits dead-center on the refracted Prism -> Receiver beam!)
    ctx.add(new StalkerBloom(ctx.vec(-6.4, 3.6, -51.6), new THREE.Vector3(0.84, 0, 0.54)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(6.8, 3.6, -50.2), new THREE.Vector3(-0.84, 0, 0.54)), 'turrets');

    // Exit Lock A: West Wall Solar Receiver
    ctx.add(new SolarReceiver(ctx.vec(-11.55, 4.25, -52.8), new THREE.Vector3(1, 0, 0), 'c5a_exit_a'), 'receivers');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-11.2, 3.64, -52.8),
          ctx.vec(-1.0, 3.64, -52.8),
          ctx.vec(-1.0, 3.64, -53.6),
        ],
        'c5a_exit_a'
      ),
      'antlines'
    );

    // Exit Lock B: West Terrace Sunstone Pedestal
    ctx.add(new SunstonePedestal(ctx.vec(-6.2, 3.6, -47.2), 'c5a_exit_b'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-6.2, 3.64, -47.2),
          ctx.vec(-3.2, 3.64, -47.2),
          ctx.vec(-3.2, 3.64, -53.2),
          ctx.vec(1.0, 3.64, -53.2),
          ctx.vec(1.0, 3.64, -53.6),
        ],
        'c5a_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 3.6, -54.0, ['c5a_exit_a', 'c5a_exit_b']);
    ctx.setPreloadTrigger(0, 5.6, -48.5, 18, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 16.0, d: 54, floorY: -6.5, hasFerns: false, treeCount: 28 });
    ctx.biomeProps('observatory', { w: 24, h: 16.0, d: 54, floorY: 0 });
    ctx.heroRays([
      { x: 0.0,  y: 8.6, z: -16.0, w: 6.8, h: 20.0, ry: 0.22,  rz: -0.25 },
      { x: -3.2, y: 8.4, z: -30.0, w: 6.4, h: 19.5, ry: -0.26, rz: -0.24 },
      { x: 2.8,  y: 9.2, z: -40.0, w: 6.8, h: 20.5, ry: 0.18,  rz: -0.26 },
      { x: 0.0,  y: 9.0, z: -49.5, w: 6.6, h: 19.5, ry: -0.20, rz: -0.24 },
    ], true);
  },
});

// =============================================================================
// ZONE 12 — C5B: Vault of Still Time (Mid-Air Chronos Drop + `showcaseShot(3)` Arena)
// =============================================================================
ZoneBuilder.registerZone(12, {
  isV64Redesigned: true,
  quote: 'Drop your Relic into the Chronos shaft so it drifts in slowed air while you cross the Purge Veil, then tame the twilight Observatory and refract light through the final sanctum.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -62),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 15.5,
      d: 52,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
    });

    // --- STAGE 1: THE CHRONOS DROP GALLERY (z ∈ [0, -16.5]) ---
    // Relic #1 Plinth on the South-West Floor (top at y = 0.52)
    ctx.pedestalPlinth(-8.5, 0, -5.2, { width: 1.7, height: 0.52 });

    // Low & High West Wall Moonstones (W_LOW -> W_HIGH launches Relic #1 at y = 7.6 into Chronos Dome #1!)
    ctx.box(-11.85, 2.2, -6.5, 0.3, 3.6, 3.8, 'white');
    ctx.box(-11.85, 7.6, -10.5, 0.3, 3.6, 3.8, 'white');

    // Open-Top Glass Chronos Catch Tube (x ∈ [-8.8, -4.8], z ∈ [-12.5, -8.5], wall height 2.4m > 2.00m jump)
    // Solid stone lip + glass observation sides so you watch Relic #1 descend in 0.25x slow-mo onto F_DROP!
    ctx.box(-6.8, -0.14, -10.5, 3.6, 0.3, 3.6, 'white'); // Floor Moonstone F_DROP
    ctx.dividerWall(-6.8, 0, -8.5, 4.0, 2.4, 0.32, {
      axis: 'z',
      style: 'dark',
      window: { offset: 0, y: 0.35, w: 3.0, h: 1.7 },
    });
    ctx.dividerWall(-6.8, 0, -12.5, 4.0, 2.4, 0.32, {
      axis: 'z',
      style: 'dark',
      window: { offset: 0, y: 0.35, w: 3.0, h: 1.7 },
    });
    ctx.dividerWall(-4.8, 0, -10.5, 4.0, 2.4, 0.32, {
      axis: 'x',
      style: 'dark',
      window: { offset: 0, y: 0.35, w: 3.0, h: 1.7 },
    });
    ctx.dividerWall(-8.8, 0, -10.5, 4.0, 2.4, 0.32, {
      axis: 'x',
      style: 'dark',
      window: { offset: 0, y: 0.35, w: 3.0, h: 1.7 },
    });

    // Divider Wall #1 at z = -16.5:
    // - West Clerestory Sightline Arch (x = -6.8, y = 2.4..8.2) lets Stage 2 Balcony cast directly down onto F_DROP!
    // - Central Archway sealed by Purge Veil #1 (x = 0, y = 0..4.0)
    // - East Observation Window (x = +7.2, y = 1.0..4.6) framing the Observatory beyond
    ctx.dividerWall(0, 0, -16.5, 24.0, 15.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'arch',   offset: -6.8, y: 2.4, w: 4.4, h: 5.8 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 4.0, h: 4.0 },
        { kind: 'window', offset: 7.2,  y: 1.0, w: 5.6, h: 3.6 },
      ],
    });

    // --- STAGE 2: THE CHRONOS OBSERVATORY ATRIUM (z ∈ [-16.8, -37.5] — Exact `showcaseShot(3)` Arena!) ---
    // Note: Player at (-3.8, 0.1, -20.8), yaw = -1.18 has 100% open floor & unobstructed vista East-North-East!
    // West Catch Balcony (y = 3.6, x ∈ [-12.0, -5.6], z ∈ [-16.8, -22.5]) — 1.8m West of showcaseShot(3) spot!
    ctx.catwalk(-8.8, 3.6, -19.65, 6.4, 5.7, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-6.1, 0, -17.4, 3.1, { solid: true, radius: 0.38, moss: false });
    ctx.pillar(-6.1, 0, -22.0, 3.1, { solid: true, radius: 0.38, moss: false });
    // Stage 2 West Balcony Moonstone S2_W (links straight through Clerestory Arch down to F_DROP!)
    ctx.box(-11.85, 5.6, -20.5, 0.3, 3.6, 3.8, 'white');

    // Auto-Step Compliant West Balcony Staircase (y = 0 -> y = 3.6, 11 steps, cleanly at x = -9.6, z = -27.5..-22.5)
    ctx.staircase(-9.6, 0, -27.5, {
      width: 3.2,
      rise: 3.6,
      run: 5.0,
      dir: 'south',
      style: 'dark',
    });

    // North Observatory Upper Balcony (y = 3.6, x ∈ [-1.0, +12.0], z ∈ [-34.6, -37.2]) — reached via Chronos Shuttle!
    ctx.catwalk(5.5, 3.6, -35.9, 13.0, 2.6, { thickness: 0.45, style: 'floor', curbZ: false });
    ctx.pillar(-0.4, 0, -35.0, 3.15, { solid: true, radius: 0.38, moss: false });
    ctx.pillar(11.2, 0, -35.0, 3.15, { solid: true, radius: 0.38, moss: false });

    // Low Atrium Stealth Cover Block tucked at (-1.4, 1.35, -31.8) (well outside showcaseShot(3) sightline!)
    ctx.box(-1.4, 1.35, -31.8, 1.6, 2.7, 1.2, 'dark');

    // Divider Wall #2 at z = -37.5: West Vault Gate #2 (latched by c5b_vault_a + c5b_vault_b) + East Sightline Window
    ctx.dividerWall(0, 0, -37.5, 24.0, 15.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'arch',   offset: -4.0, y: 0.0, w: 3.8, h: 4.0 },
        { kind: 'window', offset: 5.2,  y: 4.4, w: 7.4, h: 3.2 },
      ],
    });

    // --- STAGE 3: THE PENDULUM SANCTUM (z ∈ [-37.8, -52.0] — ZERO Moonstones -> skip-proof) ---
    // Central Sundial Blocker at (0, 1.8, -43.5) blocking direct West shot from Solar Emitter #2 (z = -43.5)
    // while leaving z = -45.36 wide open for angled Prism refraction through Bloom #2 -> Exit Receiver!
    ctx.box(0, 1.8, -43.5, 1.6, 3.6, 1.4, 'dark');
    // Relic #2 Plinth & Flanking Stealth Pillars
    ctx.pedestalPlinth(-8.4, 0, -39.5, { width: 1.6, height: 0.52 });
    ctx.box(-4.2, 1.35, -42.4, 1.3, 2.7, 1.1, 'dark');
    ctx.box(4.2, 1.35, -46.8, 1.3, 2.7, 1.1, 'dark');

    // Automated Step Check from Observatory Chronos Shuttle top (z = -34.5) onto North Balcony (z = -34.6)
    ctx.registerJumpCheck([5.4, 3.6, -34.5], [5.4, 3.6, -34.6], 'C5B_ShuttleToNorthBalcony');

    // Twilight Exit Corridor -> Chapter VI: The Sunken Spire (Zone 13)
    ctx.corridor({
      x: 0,
      y: 0,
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
    ctx.addWayshrine(0, 0, -4.4, {
      spawnOffset: new THREE.Vector3(0, 0.1, 1.8),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Twilight Violet Lanterns framing all three Observatory chambers
    ctx.addLantern(-3.6, 0, -14.8, COLORS.CHRONOS);
    ctx.addLantern(3.6, 0, -14.8, COLORS.CHRONOS);
    ctx.addLantern(-6.2, 3.6, -17.6, COLORS.CHRONOS);
    ctx.addLantern(0.2, 3.6, -35.2, COLORS.CHRONOS);
    ctx.addLantern(10.6, 3.6, -35.2, COLORS.CHRONOS);

    // --- STAGE 1 ENTITIES ---
    ctx.add(new RunicRelic(ctx.vec(-8.5, 0.58, -5.2), ctx.world.textures, ctx.world.assets), 'cubes');

    // Always-active Stage 1 Chronos Dome slowing Relic #1's drop down the Glass Catch Tube!
    ctx.add(new ChronosDome(ctx.vec(-6.8, 4.5, -10.5), 5.4, null), 'chronosDomes');

    // Purge Veil #1 spanning the central Stage 1 -> Stage 2 archway (world-space coords!)
    const v1 = ctx.vec(0, 2.0, -16.5);
    ctx.add(new PurgeVeil(v1.x, v1.y, v1.z, 4.0, 4.0, 0.28), 'fizzlers');

    // --- STAGE 2 ENTITIES (Exact `showcaseShot(3)` Money-Shot Composition!) ---
    // East Solar Emitter firing West (-X) at y = 0.55 straight into Resonance Prism #1!
    ctx.add(new SolarEmitter(ctx.vec(11.6, 0.55, -23.0), new THREE.Vector3(-1, 0, 0)), 'emitters');

    // Resonance Prism #1 staged cleanly in foreground-center of showcaseShot(3) (pre-angled visibly!)
    ctx.add(new ResonancePrism(ctx.vec(1.8, 0.02, -23.0), ctx.world.textures, -2.35, ctx.world.assets), 'prisms');

    // Hero Always-Active Violet Chronos Dome #2 slowing BOTH the Observatory Shuttle AND Stalker Bloom #1!
    ctx.add(new ChronosDome(ctx.vec(6.2, 1.6, -28.6), 6.4, null), 'chronosDomes');

    // Slowed Diagonal Observatory Shuttle lifting player & Relic #1 smoothly up to North Balcony (y = 3.6)
    ctx.add(
      new StoneShuttle(
        ctx.vec(5.4, 0.25, -27.2),
        ctx.vec(5.4, 3.35, -32.8),
        new THREE.Vector3(3.4, 0.5, 3.4),
        1.55,
        ctx.world.textures,
        null,
        { motionMode: 'smooth' }
      ),
      'platforms'
    );

    // Hero Stalker Bloom #1 inside Chronos Dome #2 — collinear with Prism #1 -> Receiver #1!
    ctx.add(new StalkerBloom(ctx.vec(8.6, 0, -26.8), new THREE.Vector3(-0.92, 0, 0.39)), 'turrets');

    // Observatory Vault Lock B: East Wall Solar Receiver #1 (collinear with Prism & Bloom #1 to 0.00m!)
    ctx.add(new SolarReceiver(ctx.vec(11.55, 0.65, -28.45), new THREE.Vector3(-1, 0, 0), 'c5b_vault_b'), 'receivers');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(11.2, 0.04, -28.45),
          ctx.vec(11.2, 0.04, -36.4),
          ctx.vec(-2.2, 0.04, -36.4),
          ctx.vec(-2.2, 0.04, -37.1),
        ],
        'c5b_vault_b'
      ),
      'antlines'
    );

    // Observatory Vault Lock A: North Balcony Sunstone Pedestal + Lore Echo X (The Price of Stillness)
    ctx.add(new SunstonePedestal(ctx.vec(1.8, 3.6, -35.8), 'c5b_vault_a'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(1.8, 3.64, -35.8),
          ctx.vec(-0.6, 3.64, -35.8),
          ctx.vec(-0.8, 0.04, -35.8),
          ctx.vec(-5.8, 0.04, -35.8),
          ctx.vec(-5.8, 0.04, -37.1),
        ],
        'c5b_vault_a'
      ),
      'antlines'
    );
    ctx.addLoreMonolith(9.8, 3.6, -35.8, 'lore_10', -Math.PI * 0.25);

    // Latched Vault Gate #2 -> Stage 3 Pendulum Sanctum
    ctx.add(
      new SanctuaryGate(ctx.vec(-4.0, 0, -37.5), ['c5b_vault_a', 'c5b_vault_b'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.8,
        height: 4.0,
      }),
      'doors'
    );

    // --- STAGE 3 ENTITIES ---
    // Relic #2 + Optional Sanctum Chronos Pedestal & Dome #3
    ctx.add(new RunicRelic(ctx.vec(-8.4, 0.58, -39.5), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.add(new SunstonePedestal(ctx.vec(-8.4, 0, -41.5), 'c5b_sanctum_chronos'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-8.4, 0.04, -41.5),
          ctx.vec(-8.4, 0.04, -44.8),
          ctx.vec(-5.2, 0.04, -44.8),
        ],
        'c5b_sanctum_chronos'
      ),
      'antlines'
    );
    ctx.add(new ChronosDome(ctx.vec(0, 1.4, -44.8), 5.4, 'c5b_sanctum_chronos'), 'chronosDomes');

    // Stage 3 East Solar Emitter firing West (-X) at y = 0.55
    ctx.add(new SolarEmitter(ctx.vec(11.6, 0.55, -43.5), new THREE.Vector3(-1, 0, 0)), 'emitters');

    // Twin Pendulum Sanctum Blooms (Bloom #2 lies dead-center on the Prism -> Exit Receiver line!)
    ctx.add(new StalkerBloom(ctx.vec(-5.6, 0, -47.2), new THREE.Vector3(0.74, 0, 0.67)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(5.6, 0, -47.2), new THREE.Vector3(-0.74, 0, 0.67)), 'turrets');

    // Exit Lock A: West Wall Solar Receiver #2
    ctx.add(new SolarReceiver(ctx.vec(-11.55, 0.65, -49.2), new THREE.Vector3(1, 0, 0), 'c5b_exit_a'), 'receivers');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-11.2, 0.04, -49.2),
          ctx.vec(-11.2, 0.04, -50.8),
          ctx.vec(-0.8, 0.04, -50.8),
          ctx.vec(-0.8, 0.04, -51.6),
        ],
        'c5b_exit_a'
      ),
      'antlines'
    );

    // Exit Lock B: East Sanctum Sunstone Pedestal
    ctx.add(new SunstonePedestal(ctx.vec(6.8, 0, -49.5), 'c5b_exit_b'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(6.8, 0.04, -49.5),
          ctx.vec(6.8, 0.04, -50.8),
          ctx.vec(0.8, 0.04, -50.8),
          ctx.vec(0.8, 0.04, -51.6),
        ],
        'c5b_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -52.0, ['c5b_exit_a', 'c5b_exit_b']);
    ctx.setPreloadTrigger(0, 2.4, -46.0, 16, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 15.5, d: 52, floorY: 0, hasFerns: true, treeCount: 28 });
    ctx.biomeProps('observatory', { w: 24, h: 15.5, d: 52, floorY: 0 });
    ctx.heroRays([
      { x: -6.8, y: 8.2, z: -10.5, w: 5.8, h: 18.5, ry: 0.18,  rz: -0.22 },
      { x: 5.8,  y: 8.4, z: -27.5, w: 7.0, h: 19.5, ry: -0.25, rz: -0.26 },
      { x: -3.2, y: 8.2, z: -24.0, w: 5.8, h: 18.5, ry: 0.30,  rz: -0.22 },
      { x: 0.0,  y: 8.0, z: -44.8, w: 6.4, h: 19.0, ry: -0.18, rz: -0.24 },
    ], true);
  },
});