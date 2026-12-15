import * as THREE from 'three';
import { buildGarden } from '../PrologueGardens.js';
import { ZoneBuilder } from '../ZoneBuilder.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  WindstoneSigil,
  PurgeVeil,
  SanctuaryGate,
} from '../../entities/SanctuaryObjects.js';

/**
 * Verdant Rift v6.4 — Prologue: The Initiation Sanctum (Zones 0, 1, 2).
 *
 * Tight, punchy 5–7 minute initiation arc engineered to hook players fast while teaching:
 *  - P1 (Zone 0): Sightline deduction through glass & clerestory arches + Portal Leapfrogging.
 *  - P2 (Zone 1): 2-Stage Momentum Conservation & mid-air Relic chasm fling (zero overlaps / zero Z-fighting).
 *  - P3 (Zone 2): Unobstructed entry + Purge Veil portal-bypass extraction & elevated Glass Vault -> Great Seal.
 */

// =============================================================================
// ZONE 0 — P1: Trial I: First Spark
// =============================================================================
ZoneBuilder.registerZone(0, {
  isV64Redesigned: true,
  quote: 'Awaken, Initiate. Cast Emerald and Solar Rifts onto pale Moonstone—peer through folded space and leapfrog toward the sunlit arch.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -40),

  buildGeometry(ctx) {
    ctx.shell({
      w: 20,
      h: 11.5,
      d: 30,
      floorStyle: 'floor',
      floorY: 0,
      southArch: null,
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
    });

    // Mid-hall stone partition: West glass gallery (shows Relic & Pedestal) + high East Clerestory Arch (y = 2.6..7.8)
    ctx.dividerWall(0, 0, -11.5, 20, 11.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -4.4, y: 1.0, w: 6.8, h: 3.8 },
        { kind: 'arch', offset: 5.4, y: 2.6, w: 4.6, h: 5.2 },
      ],
    });

    // Decorative framed bronze sill & flanking pilasters beneath the East Clerestory Arch
    ctx.pillar(2.7, 0, -10.8, 8.2, { solid: false, radius: 0.34 });
    ctx.pillar(8.1, 0, -10.8, 8.2, { solid: false, radius: 0.34 });

    // South-West Moonstone Slab #1 (entry portal anchor, strictly clear of West wall x = -10.0)
    ctx.box(-9.84, 2.2, -6.5, 0.3, 3.8, 4.4, 'white');

    // East Overlook Balcony (y = 3.4) — landing deck reached through the East Clerestory Arch
    ctx.catwalk(6.8, 3.4, -16.5, 6.2, 6.4, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(4.0, 0, -13.6, 2.9, { solid: true, radius: 0.38, moss: false });
    ctx.pillar(4.0, 0, -19.4, 2.9, { solid: true, radius: 0.38, moss: false });
    // East Balcony Moonstone Slab #2 (centered at y = 5.4, directly visible through East Clerestory Arch)
    ctx.box(9.84, 5.4, -16.5, 0.3, 3.8, 4.4, 'white');

    // West Relic Balcony (y = 3.4) — reached by leapfrogging from East Balcony
    ctx.catwalk(-6.8, 3.4, -22.5, 6.2, 6.0, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.0, 0, -19.8, 2.9, { solid: true, radius: 0.38, moss: false });
    ctx.pillar(-4.0, 0, -25.2, 2.9, { solid: true, radius: 0.38, moss: false });
    ctx.pedestalPlinth(-7.2, 3.4, -22.5, { width: 1.7, height: 0.52 });
    // West Balcony Moonstone Slab #3 (directly opposite East Balcony across the sunlit hall)
    ctx.box(-9.84, 5.4, -22.5, 0.3, 3.8, 4.4, 'white');

    // North-side Divider Moonstone Slab #4 (strictly north of Divider Wall z = -11.8 -> zero overlap)
    ctx.box(0, 2.2, -11.96, 4.2, 3.8, 0.3, 'white');

    // Overhead ruin arch ribs framing the North Courtyard sightline
    ctx.ruinArchRib(0, 7.0, -16.5, 9.2, 0.30, 0);
    ctx.ruinArchRib(0, 7.0, -23.5, 9.2, 0.30, 0);

    // Sunlit Exit Corridor -> Zone 1 (P2)
    ctx.corridor({
      x: 0,
      y: 0,
      startZ: -30,
      length: 10,
      width: 4.6,
      height: 4.4,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    // Keep the original spawn and leave the view through the clerestory clear.
    const shrine = ctx.addWayshrine(-1.9, 0, -5.1, {
      spawnOffset: new THREE.Vector3(1.9, 0.1, 2.5),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    shrine.mesh.rotation.y = Math.atan2(1.9, 2.5);

    // Runic Relic perched atop the West Balcony plinth (top at y = 3.92)
    ctx.add(new RunicRelic(ctx.vec(-7.2, 3.98, -22.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // Central North Courtyard Sunstone Pedestal -> opens P1 Exit Gate
    ctx.add(new SunstonePedestal(ctx.vec(0, 0, -24.5), 'p1_exit'), 'buttons');
    ctx.add(
      new LeyConduit(
        [ctx.vec(0, 0.04, -24.5), ctx.vec(0, 0.04, -29.6)],
        'p1_exit'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -30, ['p1_exit']);
    ctx.setPreloadTrigger(0, 2.0, -25.0, 12, 4.5, 6);
  },

  buildForest(ctx) {
    ctx.forest({ w: 20, h: 11.5, d: 30, floorY: 0, hasFerns: true, treeCount: 22 });
    buildGarden(ctx, {
      springs: [[0.95, -11.2]],
      beds: [[-3.6, 0, -4.8, 1.3, 1.4], [-2, 0, -5.6, 1.5, 0.6],
        [-5, 0, -10.68, 6, 0.7], [5.4, 0, -10.64, 5.8, 0.85],
        [4, 0, -14, 1, 1.6], [-4, 0, -20, 1, 1.4]],
      ledges: [[-3.35, 5.25, -10.99, 9.3, 1.65], [5.4, 2.52, -10.98, 4.35, 2.05],
        [-6.8, 3.4, -19.48, 5.6, 2.6], [6.8, 3.4, -13.28, 5.6, 2.1]],
    });
    ctx.heroRays([
      { x: -1.9, y: 4.5, z: -8.4, w: 3.8, h: 12, ry: 0.1, rz: 0.46 },
      { x: 4.2, y: 6.2, z: -15.5, w: 5.4, h: 15.0, ry: 0.25, rz: -0.26 },
      { x: -3.8, y: 6.4, z: -22.5, w: 5.6, h: 15.5, ry: -0.22, rz: -0.25 },
    ]);
  },
});

// =============================================================================
// ZONE 1 — P2: Trial II: Law of Momentum (2-Stage Momentum Chasm & Relic Fling)
// =============================================================================
ZoneBuilder.registerZone(1, {
  isV64Redesigned: true,
  quote: 'Velocity endures across every fold. Plunge into the first well to claim the Relic on the central island, then carry it into the deeper shaft to soar across the abyss.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 0, -48),

  buildGeometry(ctx) {
    ctx.shell({
      w: 22,
      h: 15.0,
      d: 38,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Sunken Bioluminescent Enchanted Mire (y ∈ [-7.0, -6.7], strictly below well bases -> zero Z-fighting!)
    ctx.box(0, -6.85, -19.0, 21.8, 0.3, 37.4, 'acid');

    // --- SOUTH LAUNCH DECK (y ∈ [-1.0, 0.0], cleanly butt-jointed around Plunge Well #1) ---
    // West & Center South Deck (x ∈ [-11.0, +3.5], z ∈ [-7.5, -0.32]) — includes showcaseShot(2) spot
    ctx.box(-3.75, -0.5, -3.91, 14.5, 1.0, 7.18, 'floor');
    // South strip behind Well #1 (x ∈ [+3.5, +11.0], z ∈ [-3.5, -0.32])
    ctx.box(7.25, -0.5, -1.91, 7.5, 1.0, 3.18, 'floor');
    // East rim beside Well #1 (x ∈ [+8.5, +11.0], z ∈ [-8.5, -3.5])
    ctx.box(9.75, -0.5, -6.0, 2.5, 1.0, 5.0, 'floor');

    // Plunge Well #1 Shaft (cavity x ∈ [3.5, 8.5], z ∈ [-8.5, -3.5], floor top at y = -5.6)
    // Butt-jointed walls sit strictly between bottom (y = -5.6) and underside of deck (y = -1.0) -> ZERO overlaps!
    ctx.box(6.0, -6.05, -6.0, 5.6, 0.9, 5.6, 'dark');     // Well #1 bottom block (y ∈ [-6.5, -5.6])
    ctx.box(3.35, -3.3, -6.0, 0.3, 4.6, 5.0, 'dark');     // West wall (x ∈ [3.2, 3.5], z ∈ [-8.5, -3.5])
    ctx.box(8.65, -3.3, -6.0, 0.3, 4.6, 5.0, 'dark');     // East wall (x ∈ [8.5, 8.8], z ∈ [-8.5, -3.5])
    ctx.box(6.0, -3.3, -3.35, 5.6, 4.6, 0.3, 'dark');     // South wall (z ∈ [-3.5, -3.2])
    ctx.box(6.0, -3.3, -8.65, 5.6, 4.6, 0.3, 'dark');     // North wall (z ∈ [-8.8, -8.5])
    // Well #1 Moonstone Floor Slab (y ∈ [-5.59, -5.29], strictly inside shaft -> zero Z-fighting!)
    ctx.box(6.0, -5.44, -6.0, 4.4, 0.3, 4.4, 'white');

    // Stage-1 Exit Launch Slab on South Wall (y ∈ [4.1, 8.3], z ∈ [-0.61, -0.31])
    // Strictly above southArch (h = 4.0) and clear of South Shell Wall (z = -0.30) -> ZERO Z-fighting!
    ctx.box(0, 6.2, -0.46, 4.6, 4.2, 0.3, 'white');

    // --- MID-CHASM SANCTUARY ISLAND (y ∈ [1.4, 2.4], spans z = -11.2..-18.2) ---
    ctx.box(-0.75, 1.9, -14.7, 10.5, 1.0, 7.0, 'floor'); // Main island deck (x ∈ [-6.0, +4.5])
    // Structural ruin columns supporting the Mid-Chasm Island out of the mire
    ctx.pillar(-5.2, -6.65, -11.8, 8.0, { solid: false, radius: 0.55, moss: false });
    ctx.pillar(-5.2, -6.65, -17.6, 8.0, { solid: false, radius: 0.55, moss: false });
    ctx.pillar(3.8, -6.65, -11.8, 8.0, { solid: false, radius: 0.55, moss: false });
    ctx.pillar(3.8, -6.65, -17.6, 8.0, { solid: false, radius: 0.55, moss: false });

    // Relic Plinth on West side of Mid-Chasm Island (top at y = 2.92)
    ctx.pedestalPlinth(-3.2, 2.4, -14.5, { width: 1.8, height: 0.52 });

    // Plunge Well #2 appended cleanly to East flank of Mid-Chasm Island (cavity x ∈ [4.5, 9.5], z ∈ [-17.5, -12.5])
    // Butt-jointed walls terminate strictly at y = 1.4 (underside of island) or y = 2.4 (outer rims) -> ZERO overlaps!
    ctx.box(7.0, -6.05, -15.0, 5.6, 0.9, 5.6, 'dark');    // Well #2 bottom block (y ∈ [-6.5, -5.6])
    ctx.box(4.35, -2.1, -15.0, 0.3, 7.0, 5.0, 'dark');    // West wall under island edge (y ∈ [-5.6, +1.4])
    ctx.box(9.65, -1.6, -15.0, 0.3, 8.0, 5.0, 'dark');    // East wall up to island deck (y ∈ [-5.6, +2.4])
    ctx.box(7.0, -1.6, -12.35, 5.0, 8.0, 0.3, 'dark');    // South wall (x ∈ [4.5, 9.5], y ∈ [-5.6, +2.4])
    ctx.box(7.0, -1.6, -17.65, 5.0, 8.0, 0.3, 'dark');    // North wall (x ∈ [4.5, 9.5], y ∈ [-5.6, +2.4])
    // Well #2 Moonstone Floor Slab (y ∈ [-5.59, -5.29] -> 7.7m plunge from y = 2.4!)
    ctx.box(7.0, -5.44, -15.0, 4.4, 0.3, 4.4, 'white');

    // Stage-2 Overhead Launch Beam & Moonstone Slab B (strictly separated in Z -> ZERO Z-fighting!)
    // Backing beam z ∈ [-12.10, -11.60]; Moonstone slab z ∈ [-12.41, -12.11]
    ctx.box(0, 7.2, -11.85, 5.4, 4.6, 0.5, 'dark');
    ctx.box(0, 7.2, -12.26, 4.6, 4.2, 0.3, 'white');
    // Framing stone pylons cleanly supporting the outer ends of the Launch Beam (x = ±3.15, clear of beam width 5.4)
    ctx.pillar(-3.15, 2.4, -11.85, 7.2, { solid: true, radius: 0.38 });
    ctx.pillar(3.15, 2.4, -11.85, 7.2, { solid: true, radius: 0.38 });

    // --- NORTH EXIT TERRACE (y = 0, spans z = -28.0..-37.68 — ZERO Moonstones -> 100% skip-proof!) ---
    ctx.box(0, -0.5, -32.84, 22.0, 1.0, 9.68, 'floor');
    ctx.pillar(-9.8, -6.65, -28.6, 5.6, { solid: false, radius: 0.55, moss: false });
    ctx.pillar(9.8, -6.65, -28.6, 5.6, { solid: false, radius: 0.55, moss: false });

    // Overhead canyon arch ribs framing the two momentum chasm flights
    ctx.ruinArchRib(0, 8.0, -9.2, 10.2, 0.34, 0);
    ctx.ruinArchRib(0, 8.6, -22.5, 10.4, 0.34, 0);

    // Automated Parabolic Fling Proofs (verified live by ZoneBuilder.validateZone on F3)
    ctx.registerFlingCheck(5.3, 2.4 - 6.2, 10.59, 'P2_Stage1_IslandFling');
    ctx.registerFlingCheck(7.7, 0.0 - 7.2, 15.59, 'P2_Stage2_AbyssRelicFling');

    // Exit Corridor -> Zone 2 (P3)
    ctx.corridor({
      x: 0,
      y: 0,
      startZ: -38,
      length: 10,
      width: 4.6,
      height: 4.4,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0);
    ctx.addWayshrine(0, 0, -5.2, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Sanctuary Lanterns illuminating both launch decks and the Mid-Chasm Island
    ctx.addLantern(-4.2, 0, -1.4);
    ctx.addLantern(4.2, 0, -1.4);
    ctx.addLantern(-4.8, 2.4, -17.4);
    ctx.addLantern(3.4, 2.4, -17.4);
    ctx.addLantern(-4.4, 0, -36.6);
    ctx.addLantern(4.4, 0, -36.6);

    // Runic Relic resting atop the Mid-Chasm Island plinth (carried through Fling #2!)
    ctx.add(new RunicRelic(ctx.vec(-3.2, 2.98, -14.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // Anti-Softlock Return Windstone on North Terrace -> arcs cleanly back to Mid-Chasm Island (0.3, 2.4, -15.1)
    ctx.add(
      new WindstoneSigil(ctx.vec(7.5, 0, -29.5), new THREE.Vector3(-7.5, 14.0, 15.0)),
      'faithPlates'
    );

    // North Terrace Sunstone Pedestal -> unlocks P2 Exit Gate
    ctx.add(new SunstonePedestal(ctx.vec(0, 0, -33.8), 'p2_exit'), 'buttons');
    ctx.add(
      new LeyConduit(
        [ctx.vec(0, 0.04, -33.8), ctx.vec(0, 0.04, -37.6)],
        'p2_exit'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -38, ['p2_exit']);
    ctx.setPreloadTrigger(0, 2.0, -32.5, 16, 5.0, 6);
  },

  buildForest(ctx) {
    ctx.forest({ w: 22, h: 15.0, d: 38, floorY: -6.5, hasFerns: false, treeCount: 28 });
    buildGarden(ctx, {
      // Water drains off the island into the mire, away from both plunge wells.
      falls: [[-4.5, -10.92, 2.36, -6.7, 1.7], [2.4, -10.92, 2.36, -6.7, 1.05]],
      beds: [[-8.8, 0, -6.6, 3, 1.1], [-5.5, 2.4, -16.3, 0.7, 2.8],
        [3.7, 2.4, -16.3, 0.7, 2.5], [-8, 0, -29, 4, 1.3], [8, 0, -29, 4, 1.3]],
      ledges: [[-0.8, 2.39, -11.16, 10.3, 2.5], [0, 0, -28, 20, 3.8]],
    });
    ctx.heroRays([
      { x: 0.0,  y: 7.4, z: -13.5, w: 7.2, h: 20.5, ry: 0.22, rz: -0.28 },
      { x: -3.0, y: 7.6, z: -22.5, w: 7.0, h: 20.5, ry: -0.24, rz: -0.26 },
      { x: 4.5,  y: 6.0, z: -6.5,  w: 5.0, h: 16.5, ry: 0.35, rz: -0.20 },
    ]);
  },
});

// =============================================================================
// ZONE 2 — P3: Trial III: The Great Seal (Purge Veil Extraction + Glass Vault)
// =============================================================================
ZoneBuilder.registerZone(2, {
  isV64Redesigned: true,
  quote: 'Purge Veils unravel carried Relics and sever wild rifts—yet space can still be folded through their mist. Unlock the elevated Glass Vault and awaken the Great Seal.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -42),

  buildGeometry(ctx) {
    ctx.shell({
      w: 22,
      h: 12.5,
      d: 28,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 4.4, h: 4.8 },
    });

    // --- STAGE 1: SOUTH ATRIUM (z = 0..-10.5) & PURGE VEIL DIVIDER ---
    ctx.dividerWall(0, 0, -10.5, 22, 12.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -6.8, y: 1.0, w: 5.4, h: 3.4 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 4.0, h: 4.2 },
        { kind: 'window', offset: 6.8,  y: 1.0, w: 5.4, h: 3.4 },
      ],
    });

    // South Wall Moonstone Slab placed cleanly West of the Entry Arch (x ∈ [-6.1, -2.3], z ∈ [-0.61, -0.31])
    // Leaves southArch (x ∈ [-1.8, +1.8]) 100% unobstructed while maintaining direct diagonal LOS through Purge Veil!
    ctx.box(-4.2, 2.2, -0.46, 3.8, 3.8, 0.3, 'white');

    // Pedestal plinth for the South Sanctum Key Relic (south of the Purge Veil)
    ctx.pedestalPlinth(-7.4, 0, -6.5, { width: 1.8, height: 0.55 });

    // --- STAGE 2: NORTH COURTYARD (z = -10.8..-28) & ELEVATED EAST GLASS VAULT ---
    // North-West Courtyard Moonstone Slab (strictly inside West Wall x = -11.0 -> zero overlap)
    ctx.box(-10.84, 2.2, -16.5, 0.3, 3.8, 4.4, 'white');

    // Elevated East Glass Vault (x ∈ [5.0, 10.8], z ∈ [-18.5, -25.0], floor top at y = 2.6, ceiling at y = 6.4)
    ctx.box(7.9, 1.3, -21.75, 5.8, 2.6, 6.5, 'dark');
    ctx.box(7.9, 6.7, -21.75, 6.0, 0.6, 6.8, 'dark');
    // Vault West Glass Observation Wall (x = 5.0, y = 2.6..6.4) — cleanly inset between z = -18.72 and -24.78
    ctx.dividerWall(5.0, 2.6, -21.75, 6.06, 3.8, 0.4, {
      axis: 'x',
      style: 'dark',
      window: { offset: 0, y: 0.5, w: 4.6, h: 2.6 },
    });
    // Vault North Back Wall (z = -25.0, y = 2.6..6.4) + interior Moonstone Slab (z ∈ [-24.79, -24.49])
    ctx.box(7.9, 4.5, -25.0, 5.8, 3.8, 0.4, 'dark');
    ctx.box(7.8, 4.5, -24.64, 4.0, 3.4, 0.3, 'white');
    // Vault South Wall with doorway frame at (7.8, 2.6, -18.5) sealed by SanctuaryGate (p3_vault)
    ctx.dividerWall(7.9, 2.6, -18.5, 5.8, 3.8, 0.45, {
      axis: 'z',
      style: 'dark',
      arch: { offset: -0.1, y: 0, w: 3.4, h: 3.6 },
    });

    // Monumental framing pillars flanking the Great Seal at z = -27.2
    ctx.pillar(-3.2, 0, -27.2, 7.6, { solid: true, radius: 0.48 });
    ctx.pillar(3.2, 0, -27.2, 7.6, { solid: true, radius: 0.48 });
    ctx.ruinArchRib(0, 7.2, -14.5, 10.0, 0.32, 0);
    ctx.ruinArchRib(0, 7.2, -23.0, 10.0, 0.32, 0);

    // Sunlit Breakout Promenade -> Chapter I Overlook (Zone 3)
    ctx.corridor({
      x: 0,
      y: 0,
      startZ: -28,
      length: 14,
      width: 5.4,
      height: 5.2,
      openAir: true,
      thresholdVeil: true,
    });
  },

  buildEntities(ctx) {
    ctx.setEntryAirlock(0, 0, 0);
    ctx.addWayshrine(0, 0, -4.4, {
      spawnOffset: new THREE.Vector3(0, 0.1, 1.8),
      spawnYaw: 0,
      activationRadius: 3.1,
    });

    // Central Purge Veil across the mid-hall archway (world-space coordinates via ctx.vec)
    const p3Veil = ctx.vec(0, 2.1, -10.5);
    ctx.add(new PurgeVeil(p3Veil.x, p3Veil.y, p3Veil.z, 4.0, 4.2, 0.28), 'fizzlers');

    // cubes[0] MUST be the Seal Relic so window.showcaseShot(1) seats it cleanly onto (-1.2, 0.1, -21.8)!
    ctx.add(new RunicRelic(ctx.vec(7.8, 2.65, -21.8), ctx.world.textures, ctx.world.assets), 'cubes');
    // cubes[1] is the South Sanctum Key Relic (smuggled around the Purge Veil to power p3_vault)
    ctx.add(new RunicRelic(ctx.vec(-7.4, 0.60, -6.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // Vault Unlock Sunstone Pedestal & Ley Conduit -> East Glass Vault Gate
    ctx.add(new SunstonePedestal(ctx.vec(-6.5, 0, -16.5), 'p3_vault'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-6.5, 0.04, -16.5),
          ctx.vec(2.4, 0.04, -16.5),
          ctx.vec(4.6, 0.04, -18.5),
          ctx.vec(4.6, 2.65, -18.5),
          ctx.vec(6.0, 2.65, -18.5),
        ],
        'p3_vault'
      ),
      'antlines'
    );

    // East Glass Vault Gate (blocks Moonstone sightline until p3_vault is powered)
    const vaultGate = new SanctuaryGate(ctx.vec(7.8, 2.6, -18.5), ['p3_vault'], {
      isExitGate: false,
      latchOpen: false,
      width: 3.4,
      height: 3.6,
    });
    ctx.add(vaultGate, 'doors');

    // Great Seal Sunstone Pedestal at (-1.2, 0, -21.8) — exact showcaseShot(1) coordinate!
    ctx.add(new SunstonePedestal(ctx.vec(-1.2, 0, -21.8), 'p3_seal'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-1.2, 0.04, -21.8),
          ctx.vec(-1.2, 0.04, -25.2),
          ctx.vec(0, 0.04, -25.2),
          ctx.vec(0, 0.04, -27.6),
        ],
        'p3_seal'
      ),
      'antlines'
    );

    // The Monumental Great Seal -> opens onto the Breakout Promenade & Chapter I Overlook
    ctx.setExitDoor(0, 0, -28, ['p3_seal'], {
      width: 4.4,
      height: 4.8,
      isGreatSeal: true,
    });

    ctx.setPreloadTrigger(0, 2.2, -23.0, 14, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 22, h: 12.5, d: 28, floorY: 0, hasFerns: true, treeCount: 26 });
    buildGarden(ctx, {
      springs: [[-3.05, -10.2], [3.05, -10.2]],
      beds: [[-8, 0, -9.7, 3.5, 0.65], [8, 0, -9.7, 3.5, 0.65],
        [-5.8, 0, -27, 4, 1], [5.8, 0, -27, 4, 1]],
      ledges: [[-6.5, 4.85, -10, 7.5, 1.8], [6.5, 4.85, -10, 7.5, 1.8]],
    });
    ctx.heroRays([
      { x: 0.0,  y: 5.6, z: -29.6, w: 5.8, h: 15.0, ry: 0.12, rz: -0.22 },
      { x: -1.8, y: 6.0, z: -34.5, w: 6.4, h: 15.5, ry: -0.22, rz: -0.26 },
      { x: 2.0,  y: 6.0, z: -38.5, w: 6.4, h: 15.5, ry: 0.26, rz: -0.24 },
      { x: 5.8,  y: 7.0, z: -21.5, w: 5.2, h: 14.5, ry: -0.30, rz: -0.24 },
    ]);
  },
});