import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import { COLORS } from '../../core/Constants.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  WindstoneSigil,
  SanctuaryGate,
  SolarEmitter,
  SolarReceiver,
} from '../../entities/SanctuaryObjects.js';
import {
  StalkerBloom,
  ResonancePrism,
  ChronosDome,
  AetherCurrent,
} from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter VII: The Gale Sanctum (Zones 15 & 16).
 *
 * High-altitude windward canyon & Aether-routing expeditions (6–8 minutes per zone):
 *  - C7A (Zone 15 — The Windward Arches): 1 horizontal Aether Current bent through 4 distinct
 *    cardinal & vertical orientations (North canyon flight -> 90-degree West slingshot ->
 *    Vertical Floor Geyser ascent -> High-altitude North Gatehouse crossing).
 *  - C7B (Zone 16 — The Gale Spire): Vertical Aether Geyser folded off an overhead sky-arch
 *    Moonstone cap across an 8m chasm into a Chronos-slowed Bloom Bastion, combined with a
 *    27.5m cross-canyon glass-piercing Resonance Prism lock & 3-lock Bastion finale.
 */

// =============================================================================
// ZONE 15 — C7A: The Windward Arches (4-Orientation 90-Degree Aether Slingshot)
// =============================================================================
ZoneBuilder.registerZone(15, {
  isV64Redesigned: true,
  quote: 'You stand above the canopy in the Gale Sanctum. Fold one emerald wind stream across four directions—ride north, sling west, rise skyward from floor Moonstone, and carry both Relics home.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 4.2, -66),

  buildGeometry(ctx) {
    ctx.shell({
      w: 26,
      h: 17.0,
      d: 56,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 4.2, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Sunken Windward Mire covering the canyon abyss
    ctx.box(0, -6.8, -28.0, 25.6, 0.4, 55.6, 'acid');

    // --- STAGE 1: SOUTH WINDWARD DECK (y = 0, z ∈ [0, -10.0]) ---
    ctx.box(0, -0.5, -5.0, 26.0, 1.0, 10.0, 'floor');
    ctx.pillar(-11.4, 0, -9.2, 8.0, { solid: true, radius: 0.50 });
    ctx.pillar(11.4, 0, -9.2, 8.0, { solid: true, radius: 0.50 });

    // West Windbreak Wall blocking direct western flight from South Deck (forces East Island Stage 1!)
    ctx.box(-8.25, 4.5, -10.0, 9.5, 9.0, 0.6, 'dark');

    // Master Source Moonstone S0 on East Canyon Wall (catches horizontal Aether Current #1 at y = 1.8!)
    ctx.box(12.85, 1.8, -7.2, 0.3, 3.2, 4.0, 'white');
    // Stage-1 Launch Moonstone M_SOUTH_E on North-Facing South Wall (shoots Aether North along x = +8.5!)
    ctx.box(8.5, 1.8, -0.35, 3.8, 3.2, 0.3, 'white');

    // --- EAST GALE ISLAND (y = 0, x ∈ [4.2, 13.0], z ∈ [-19.5, -31.0]) ---
    ctx.box(8.6, -0.5, -25.25, 8.8, 1.0, 11.5, 'floor');
    ctx.pillar(5.0, -6.6, -20.2, 6.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(5.0, -6.6, -30.2, 6.2, { solid: false, radius: 0.56, moss: false });

    // Arrival Monolith at (8.5, 1.5, -22.6) — stops Stage-1 Aether stream cleanly & shields from Bloom #1!
    ctx.box(8.5, 1.5, -22.6, 3.4, 3.0, 0.8, 'dark');
    // Stealth Cover Screen for flanking Bloom #1 + Relic #1 Plinth
    ctx.box(5.4, 1.35, -25.2, 1.4, 2.7, 1.2, 'dark');
    ctx.pedestalPlinth(10.6, 0, -28.5, { width: 1.7, height: 0.52 });

    // Stage-2 Lateral Slingshot Moonstone M_EAST_MID (facing West -X along z = -25.5 -> West Bastion!)
    ctx.box(12.85, 2.0, -25.5, 0.3, 3.2, 4.0, 'white');

    // --- STAGE 2: WEST WINDWARD BASTION (y = 0, x ∈ [-13.0, -4.2], z ∈ [-20.5, -31.5]) ---
    ctx.box(-8.6, -0.5, -26.0, 8.8, 1.0, 11.0, 'floor');
    ctx.pillar(-5.0, -6.6, -21.2, 6.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(-5.0, -6.6, -30.8, 6.2, { solid: false, radius: 0.56, moss: false });

    // West Arrival Backstop catching the Stage-2 Westward Aether Slingshot cleanly over the Bastion
    ctx.box(-11.4, 1.5, -25.5, 0.8, 3.0, 3.2, 'dark');

    // Stage-3 Flush Floor Moonstone M_FLOOR_UP (top at y = +0.01 -> turns Aether into Vertical Geyser!)
    ctx.box(-10.0, -0.14, -29.4, 3.4, 0.3, 3.4, 'white');
    // Overhead Stone Arch Canopy capping the vertical Aether Geyser cleanly at y = 6.9 (2.7m above y = 4.2 Balcony!)
    ctx.box(-10.0, 7.2, -29.4, 4.0, 0.6, 4.0, 'dark');
    ctx.pillar(-11.8, 0, -27.6, 7.2, { solid: true, radius: 0.34, moss: false });

    // --- STAGE 3: HIGH WEST OVERLOOK BALCONY (y = 4.2, x ∈ [-13.0, -3.8], z ∈ [-31.5, -41.5]) ---
    ctx.box(-8.4, 3.7, -36.5, 9.2, 1.0, 10.0, 'floor');
    ctx.pillar(-4.6, -6.6, -32.2, 10.4, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(-4.6, -6.6, -40.8, 10.4, { solid: false, radius: 0.56, moss: false });

    // High West Relic Cage (x ∈ [-12.8, -8.8], z ∈ [-36.0, -40.8], y = 4.2..7.8) — latched by Pedestal A!
    ctx.dividerWall(-8.8, 4.2, -38.4, 4.8, 3.6, 0.38, {
      axis: 'x',
      style: 'dark',
      window: { offset: 0, y: 0.5, w: 3.4, h: 2.4 },
    });
    ctx.dividerWall(-10.8, 4.2, -36.0, 4.0, 3.6, 0.42, {
      axis: 'z',
      style: 'dark',
      arch: { offset: 0, y: 0, w: 3.0, h: 3.4 },
    });
    ctx.box(-10.8, 6.0, -40.8, 4.0, 3.6, 0.4, 'dark');
    ctx.box(-10.8, 8.0, -38.4, 4.4, 0.4, 5.2, 'dark');
    ctx.pedestalPlinth(-10.8, 4.2, -38.8, { width: 1.6, height: 0.52 });

    // Freestanding Pylon & High North-Launch Moonstone M_HIGH_NORTH (x = -6.0, y = 5.6, facing North -Z!)
    // Clears Relic Cage (x = -8.8) by 2.8m and shoots cleanly across the 6.0m North Abyss onto the Gatehouse!
    ctx.box(-6.0, 5.7, -31.5, 4.2, 3.2, 0.5, 'dark');
    ctx.box(-6.0, 5.6, -31.90, 3.8, 2.8, 0.3, 'white');

    // --- STAGE 4: NORTH GALE GATEHOUSE (y = 4.2, z ∈ [-47.5, -56.0] — ZERO Moonstones -> skip-proof!) ---
    ctx.box(0, 3.7, -51.75, 26.0, 1.0, 8.5, 'floor');
    ctx.pillar(-11.4, -6.6, -48.2, 10.4, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(11.4, -6.6, -48.2, 10.4, { solid: false, radius: 0.58, moss: false });

    // North Arrival Monolith at (-6.0, 5.7, -50.2) — stops Stage-4 Aether stream & shields from Gatehouse Blooms!
    ctx.box(-6.0, 5.7, -50.2, 3.2, 3.0, 0.8, 'dark');
    // Flanking Stealth Cover Pillar protecting East Gatehouse flank. 2.0 m deep (was 1.2) so it
    // really hides the wind-stream landing spot in front of the North Arrival Monolith from the
    // East Bloom; at 1.2 m its sightline slipped past the pillar's north face.
    ctx.box(2.8, 5.55, -50.4, 1.5, 2.7, 2.0, 'dark');

    // High Windward Corridor -> Zone 16 (C7B: The Gale Spire) at y = 4.2
    ctx.corridor({
      x: 0,
      y: 4.2,
      startZ: -56,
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

    // Emerald-Gold Aether Lanterns marking every windward landing deck
    ctx.addLantern(-4.6, 0, -1.6, COLORS.AETHER);
    ctx.addLantern(4.6, 0, -1.6, COLORS.AETHER);
    ctx.addLantern(5.4, 0, -20.6, COLORS.AETHER);
    ctx.addLantern(-5.4, 0, -21.4, COLORS.AETHER);
    ctx.addLantern(-4.6, 4.2, -40.6, COLORS.AETHER);
    ctx.addLantern(-3.8, 4.2, -54.6, COLORS.AETHER);
    ctx.addLantern(3.8, 4.2, -54.6, COLORS.AETHER);

    // Master Aether Current #1 firing East (+X) at y = 1.8 directly into Source Moonstone S0
    ctx.add(
      new AetherCurrent(ctx.vec(-12.6, 1.8, -7.2), new THREE.Vector3(1, 0, 0), 1.65, {
        maxLength: 26.0,
        routedMaxLength: 26.0,
        speed: 10.6,
      }),
      'aetherCurrents'
    );

    // --- STAGE 1 & 2 ENTITIES ---
    ctx.add(new StalkerBloom(ctx.vec(8.5, 0, -28.0), new THREE.Vector3(0, 0, 1)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(10.6, 0.58, -28.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // West Bastion Pedestal A -> permanently latches open High West Relic Cage (reclaim Relic #1 after!)
    ctx.add(new SunstonePedestal(ctx.vec(-10.6, 0, -22.5), 'c7a_overlook_cage'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-10.6, 0.04, -22.5),
          ctx.vec(-12.2, 0.04, -22.5),
          ctx.vec(-12.2, 0.04, -31.2),
          ctx.vec(-12.2, 4.24, -31.8),
          ctx.vec(-10.8, 4.24, -35.6),
        ],
        'c7a_overlook_cage'
      ),
      'antlines'
    );

    // --- STAGE 3 ENTITIES ---
    ctx.add(
      new SanctuaryGate(ctx.vec(-10.8, 4.2, -36.0), ['c7a_overlook_cage'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.0,
        height: 3.4,
      }),
      'doors'
    );
    ctx.add(new RunicRelic(ctx.vec(-10.8, 4.78, -38.8), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(-11.4, 4.2, -33.2, 'lore_13', Math.PI * 0.25);

    // --- STAGE 4 ENTITIES ---
    // Anti-Softlock Return Windstone -> arcs cleanly to (-6.0, 4.2, -37.0) on High West Overlook!
    ctx.add(
      new WindstoneSigil(ctx.vec(-10.5, 4.2, -48.5), new THREE.Vector3(5.0, 10.8, 12.8)),
      'faithPlates'
    );

    ctx.add(new StalkerBloom(ctx.vec(-1.0, 4.2, -52.8), new THREE.Vector3(-0.78, 0, 0.62)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(7.8, 4.2, -52.2), new THREE.Vector3(-0.88, 0, 0.47)), 'turrets');

    // Dual-Lock North Gatehouse Exit Pedestals & Conduits
    ctx.add(new SunstonePedestal(ctx.vec(-4.8, 4.2, -53.2), 'c7a_exit_a'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(4.8, 4.2, -53.2), 'c7a_exit_b'), 'buttons');

    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-4.8, 4.24, -53.2),
          ctx.vec(-4.8, 4.24, -54.8),
          ctx.vec(-0.8, 4.24, -54.8),
          ctx.vec(-0.8, 4.24, -55.6),
        ],
        'c7a_exit_a'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(4.8, 4.24, -53.2),
          ctx.vec(4.8, 4.24, -54.8),
          ctx.vec(0.8, 4.24, -54.8),
          ctx.vec(0.8, 4.24, -55.6),
        ],
        'c7a_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 4.2, -56.0, ['c7a_exit_a', 'c7a_exit_b']);
    ctx.setPreloadTrigger(0, 6.2, -50.0, 20, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 26, h: 17.0, d: 56, floorY: -6.5, hasFerns: false, treeCount: 32 });
    ctx.biomeProps('gale', { w: 26, h: 17.0, d: 56, floorY: 0 });
    ctx.heroRays([
      { x: 6.5,  y: 9.0,  z: -14.5, w: 7.4, h: 22.0, ry: 0.24,  rz: -0.26 },
      { x: 0.0,  y: 9.6,  z: -25.5, w: 7.8, h: 23.0, ry: -0.22, rz: -0.25 },
      { x: -6.2, y: 10.2, z: -38.5, w: 7.0, h: 22.5, ry: 0.28,  rz: -0.24 },
      { x: 0.0,  y: 9.6,  z: -51.5, w: 7.2, h: 21.5, ry: -0.18, rz: -0.26 },
    ]);
  },
});

// =============================================================================
// ZONE 16 — C7B: The Gale Spire (Overhead Cap-Fold, Chronos Bastion & Glass Prism)
// =============================================================================
ZoneBuilder.registerZone(16, {
  isV64Redesigned: true,
  quote: 'Awaken the sky-geyser, fold it off the arch overhead to cross into the Chronos Bastion, and thread a golden beam through canyon glass to unseal the Three-Lock Spire.',
  localDeathY: -10.5,
  exitAnchor: new THREE.Vector3(0, 6.0, -66),

  buildGeometry(ctx) {
    ctx.shell({
      w: 26,
      h: 19.0,
      d: 56,
      floorStyle: null,
      floorY: -7.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 6.0, w: 3.6, h: 4.0 },
      autoLanterns: false,
    });

    // Sunken Gale Abyss Mire
    ctx.box(0, -6.8, -28.0, 25.6, 0.4, 55.6, 'acid');

    // --- STAGE 1: SOUTH WINDWARD ATRIUM (y = 0, z ∈ [0, -14.0]) ---
    ctx.box(0, -0.5, -7.0, 26.0, 1.0, 14.0, 'floor');
    ctx.pillar(-11.4, 0, -13.2, 6.0, { solid: true, radius: 0.50 });
    ctx.pillar(11.4, 0, -13.2, 6.0, { solid: true, radius: 0.50 });

    // Stealth Cover Pillar & Relic #1 Plinth shielding Atrium spawn from Bloom #1
    ctx.box(3.5, 1.35, -9.8, 1.5, 2.7, 1.3, 'dark');
    ctx.pedestalPlinth(9.8, 0, -11.8, { width: 1.7, height: 0.52 });

    // Overhead Cantilevered Stone Sky-Arch & Downward-Facing Moonstone Cap M_CAP above Geyser #1!
    ctx.box(-7.5, 9.95, -10.5, 4.6, 0.6, 4.6, 'dark');
    ctx.box(-10.8, 9.95, -10.5, 4.4, 0.6, 2.2, 'dark');
    ctx.box(-7.5, 9.55, -10.5, 3.8, 0.3, 3.8, 'white'); // M_CAP (bottom face at y = 9.40 -> catches Geyser #1!)

    // --- STAGE 2: WEST SKY-GALLERY (y = 6.0, x ∈ [-13.0, -4.0], z ∈ [-12.8, -32.0]) ---
    ctx.box(-8.5, 5.5, -22.4, 9.0, 1.0, 19.2, 'floor');
    ctx.pillar(-4.8, -6.6, -13.6, 12.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(-4.8, -6.6, -22.4, 12.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(-4.8, -6.6, -31.2, 12.2, { solid: false, radius: 0.56, moss: false });

    // West Gallery Eastward Launch Moonstone W_LAUNCH (folds Geyser #1 from M_CAP East across the 8m chasm!)
    ctx.box(-12.85, 7.4, -25.0, 0.3, 2.8, 3.8, 'white');

    // --- EAST CHRONOS BASTION (y = 6.0, x ∈ [4.0, 13.0], z ∈ [-16.0, -34.0]) ---
    ctx.box(8.5, 5.5, -25.0, 9.0, 1.0, 18.0, 'floor');
    ctx.pillar(4.8, -6.6, -16.8, 12.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(4.8, -6.6, -25.0, 12.2, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(4.8, -6.6, -33.2, 12.2, { solid: false, radius: 0.56, moss: false });

    // Arrival Shield Monolith at (7.2, 7.4, -25.0) — stops Eastward Aether stream & shields from both slowed Blooms!
    ctx.box(7.2, 7.4, -25.0, 0.8, 2.8, 3.4, 'dark');
    // Prism #1 & Relic #2 Plinths on the East Chronos Bastion
    ctx.pedestalPlinth(10.4, 6.0, -25.2, { width: 1.6, height: 0.52 });
    ctx.pedestalPlinth(10.6, 6.0, -18.5, { width: 1.7, height: 0.52 });

    // North-Edge Blocker Pier at (8.2, 8.4, -33.2) forcing diagonal cross-canyon Prism refraction into Glass Chamber!
    ctx.box(8.2, 8.4, -33.2, 1.8, 4.8, 1.2, 'dark');

    // Freestanding Pylon & North-Launch Moonstone E_LAUNCH_N (x = 10.2, y = 7.4, facing North -Z!)
    // Carries player & Relic #2 across the 7.5m Northern Chasm onto the North Gale Bastion!
    ctx.box(10.2, 7.4, -30.5, 3.8, 2.8, 0.5, 'dark');
    ctx.box(10.2, 7.4, -30.90, 3.4, 2.6, 0.3, 'white');

    // --- STAGE 3: NORTH GALE BASTION (y = 6.0, z ∈ [-41.5, -56.0] — ZERO Moonstones -> skip-proof!) ---
    ctx.box(0, 5.5, -48.75, 26.0, 1.0, 14.5, 'floor');
    ctx.pillar(-11.4, -6.6, -42.2, 12.2, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(11.4, -6.6, -42.2, 12.2, { solid: false, radius: 0.58, moss: false });

    // East Arrival Monolith stopping E_LAUNCH_N Aether stream cleanly & shielding from Bloom #4
    ctx.box(10.2, 7.5, -45.5, 3.2, 3.0, 0.8, 'dark');
    // Flanking Stealth Cover Pillar & Relic #3 Plinth
    ctx.box(5.4, 7.35, -47.8, 1.5, 2.7, 1.2, 'dark');
    ctx.pedestalPlinth(10.4, 6.0, -51.5, { width: 1.7, height: 0.52 });

    // Sealed North-West Glass Receiver Sanctuary (x ∈ [-10.5, -3.5], z ∈ [-45.5, -50.5], y = 6.0..9.2)
    // South Glass Window (x ∈ [-9.8, -4.2]) admits the diagonal 27.5m Prism beam at x = -5.18 cleanly!
    ctx.dividerWall(-7.0, 6.0, -45.5, 7.0, 3.2, 0.38, {
      axis: 'z',
      style: 'dark',
      window: { offset: 0, y: 0.35, w: 5.6, h: 2.3 },
    });
    ctx.box(-3.5, 7.6, -48.0, 0.4, 3.2, 5.0, 'dark');
    ctx.box(-10.5, 7.6, -48.0, 0.4, 3.2, 5.0, 'dark');
    ctx.box(-7.0, 7.6, -50.5, 7.0, 3.2, 0.4, 'dark');
    ctx.box(-7.0, 9.4, -48.0, 7.4, 0.4, 5.4, 'dark');

    // Monumental Sky-Corridor -> Chapter VIII: Heart of the Canopy (Zone 17) at y = 6.0
    ctx.corridor({
      x: 0,
      y: 6.0,
      startZ: -56,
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

    // Tiered Aether & Chronos Lanterns
    ctx.addLantern(-4.6, 0, -1.6, COLORS.AETHER);
    ctx.addLantern(4.6, 0, -1.6, COLORS.AETHER);
    ctx.addLantern(-5.2, 6.0, -14.2, COLORS.AETHER);
    ctx.addLantern(5.2, 6.0, -17.2, COLORS.CHRONOS);
    ctx.addLantern(5.2, 6.0, -32.8, COLORS.CHRONOS);
    ctx.addLantern(-3.8, 6.0, -54.6, COLORS.AETHER);
    ctx.addLantern(3.8, 6.0, -54.6, COLORS.AETHER);

    // --- STAGE 1 ENTITIES ---
    ctx.add(new StalkerBloom(ctx.vec(7.8, 0, -11.5), new THREE.Vector3(-0.88, 0, 0.47)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(9.8, 0.58, -11.8), ctx.world.textures, ctx.world.assets), 'cubes');

    ctx.add(new SunstonePedestal(ctx.vec(-2.5, 0, -10.5), 'c7b_geyser'), 'buttons');
    ctx.add(
      new LeyConduit(
        [ctx.vec(-2.5, 0.04, -10.5), ctx.vec(-6.2, 0.04, -10.5)],
        'c7b_geyser'
      ),
      'antlines'
    );

    // Vertical Aether Geyser #1 rising straight into Overhead Moonstone Cap M_CAP (routedMaxLength = 24m)
    ctx.add(
      new AetherCurrent(ctx.vec(-7.5, 0.2, -10.5), new THREE.Vector3(0, 1, 0), 1.65, {
        channelId: 'c7b_geyser',
        maxLength: 10.5,
        routedMaxLength: 24.0,
        speed: 10.8,
      }),
      'aetherCurrents'
    );

    // --- STAGE 2 ENTITIES ---
    ctx.addLoreMonolith(-11.4, 6.0, -15.5, 'lore_14', Math.PI * 0.28);

    // Always-active Violet Chronos Dome covering the East Chronos Bastion & its twin Cliff Blooms!
    ctx.add(new ChronosDome(ctx.vec(9.0, 7.0, -25.2), 6.4, null), 'chronosDomes');

    // Slowed Cliff Blooms (#2 guards Relic #2; #3 sits directly on the diagonal Prism -> Glass Receiver beam!)
    ctx.add(new StalkerBloom(ctx.vec(10.2, 6.0, -21.2), new THREE.Vector3(-0.62, 0, -0.78)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(6.6, 6.0, -30.1), new THREE.Vector3(0.45, 0, 0.89)), 'turrets');

    // East Chronos Bastion Solar Emitter firing West (-X) at y = 6.55 + Resonance Prism #1 + Relic #2
    ctx.add(new SolarEmitter(ctx.vec(12.6, 6.55, -28.0), new THREE.Vector3(-1, 0, 0)), 'emitters');
    ctx.add(new ResonancePrism(ctx.vec(10.4, 6.58, -25.2), ctx.world.textures, 0.72, ctx.world.assets), 'prisms');
    ctx.add(new RunicRelic(ctx.vec(10.6, 6.58, -18.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // --- STAGE 3 ENTITIES ---
    // Anti-Softlock Return Windstone -> clears Blocker Pier by 1.76m in X and lands cleanly at (5.5, 6.0, -31.3) on East Bastion!
    ctx.add(
      new WindstoneSigil(ctx.vec(5.2, 6.0, -42.5), new THREE.Vector3(0.35, 11.4, 11.8)),
      'faithPlates'
    );

    // Lock A: Cross-Canyon Glass-Chamber Solar Receiver
    ctx.add(
      new SolarReceiver(ctx.vec(-8.5, 6.65, -49.85), new THREE.Vector3(0, 0, 1), 'c7b_exit_a'),
      'receivers'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-8.5, 6.04, -50.8),
          ctx.vec(-8.5, 6.04, -54.8),
          ctx.vec(-1.0, 6.04, -54.8),
          ctx.vec(-1.0, 6.04, -55.6),
        ],
        'c7b_exit_a'
      ),
      'antlines'
    );

    // North Bastion Sentinel Bloom #4 & Relic #3
    ctx.add(new StalkerBloom(ctx.vec(1.5, 6.0, -49.5), new THREE.Vector3(0.76, 0, 0.65)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(10.4, 6.58, -51.5), ctx.world.textures, ctx.world.assets), 'cubes');

    // Locks B & C: North Gale Bastion Sunstone Pedestals & Conduits
    ctx.add(new SunstonePedestal(ctx.vec(0, 6.0, -52.5), 'c7b_exit_b'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(6.8, 6.0, -52.5), 'c7b_exit_c'), 'buttons');

    ctx.add(
      new LeyConduit(
        [ctx.vec(0, 6.04, -52.5), ctx.vec(0, 6.04, -55.6)],
        'c7b_exit_b'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(6.8, 6.04, -52.5),
          ctx.vec(6.8, 6.04, -54.8),
          ctx.vec(1.0, 6.04, -54.8),
          ctx.vec(1.0, 6.04, -55.6),
        ],
        'c7b_exit_c'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 6.0, -56.0, ['c7b_exit_a', 'c7b_exit_b', 'c7b_exit_c']);
    ctx.setPreloadTrigger(0, 8.0, -50.0, 20, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 26, h: 19.0, d: 56, floorY: -6.5, hasFerns: false, treeCount: 34 });
    ctx.biomeProps('gale', { w: 26, h: 19.0, d: 56, floorY: 0 });
    ctx.heroRays([
      { x: -6.5, y: 10.6, z: -12.5, w: 6.8, h: 24.0, ry: 0.24,  rz: -0.24 },
      { x: 4.5,  y: 11.4, z: -25.0, w: 7.8, h: 25.0, ry: -0.26, rz: -0.25 },
      { x: -3.2, y: 11.2, z: -38.5, w: 7.4, h: 24.5, ry: 0.20,  rz: -0.24 },
      { x: 0.0,  y: 10.8, z: -50.5, w: 7.2, h: 23.5, ry: -0.18, rz: -0.26 },
    ]);
  },
});