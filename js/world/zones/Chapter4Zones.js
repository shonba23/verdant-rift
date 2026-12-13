import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import { COLORS } from '../../core/Constants.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  SanctuaryGate,
  SolarEmitter,
  SolarReceiver,
} from '../../entities/SanctuaryObjects.js';
import {
  StalkerBloom,
  StoneShuttle,
  ResonancePrism,
} from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter IV: The Sunken Crystal Grottos (Zones 9 & 10).
 *
 * Subterranean bioluminescent root-vault expeditions (5–8 minutes per zone):
 *  - C4A (Zone 9 — The Prism Grotto): High-beam portal capture + corner scorch ->
 *    glass-piercing Rift refraction & Crystal Gallery lift -> Root-Vault finale.
 *  - C4B (Zone 10 — Hall of Refracted Roots): Single Solar Emitter chained through twin
 *    Resonance Prisms across a mire chasm, then folded vertically via an unwalkable
 *    chasm Moonstone up onto the Elevated Root-Vault's East Crystal Reliquary (leaving
 *    the central North Exit Gate 100% unobstructed).
 */

// =============================================================================
// ZONE 9 — C4A: The Prism Grotto (Portal-First Refraction & Glass-Vault Acoustics)
// =============================================================================
ZoneBuilder.registerZone(9, {
  isV64Redesigned: true,
  quote: 'Descend beneath the roots into the Crystal Grottos. Capture the high Solar Beam through Moonstone first, then dial your Resonance Prism to pierce glass and wither what guards the dark.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -62),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 13.5,
      d: 52,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      enclosedCavern: true,
    });

    // --- STAGE 1: HIGH-BEAM CAPTURE & CORNER REFRACTION (z ∈ [0, -17.5]) ---
    // High East Moonstone S1 (y = 4.2, strictly clear of East Shell Wall x = 12.0)
    ctx.box(11.84, 4.2, -9.0, 0.3, 2.8, 4.2, 'white');
    // Lower East Moonstone S2 (y = 1.3, clamps Rift center at 1.20..1.40 -> hits Prism on y = 0.8 Dais!)
    ctx.box(11.84, 1.3, -14.5, 0.3, 2.6, 4.0, 'white');

    // Raised Central Crystal Dais (y = 0.8, x ∈ [-1.5, +6.5], z ∈ [-11.5, -16.8])
    ctx.box(2.5, 0.4, -14.15, 8.0, 0.8, 5.3, 'dark');
    // Auto-step 3-step staircases approaching Dais cleanly from South and East (stepH = 0.267 m)
    ctx.staircase(2.5, 0, -9.98, { width: 3.2, rise: 0.8, run: 1.5, dir: 'north', style: 'dark' });
    ctx.staircase(8.02, 0, -14.15, { width: 3.0, rise: 0.8, run: 1.5, dir: 'west', style: 'dark' });

    // Blocking Root-Stone Column at (-3.5, -13.8) blocking straight West beam from S2 (z = -14.5)
    // while leaving z = -16.02 completely open for angled Prism refraction to Bloom #1 & Receiver #1!
    ctx.box(-3.5, 2.5, -13.8, 1.6, 5.0, 1.6, 'cavernRock');
    // Entry cover boulder shielding Wayshrine spawn from Bloom #1
    ctx.box(-5.2, 1.35, -10.6, 3.2, 2.7, 0.9, 'cavernRock');

    // Divider Wall #1 at z = -17.5: Central Cavern Gate #1 (latched) + Flanking Crystal Observation Windows
    ctx.dividerWall(0, 0, -17.5, 23.96, 13.5, 0.6, {
      axis: 'z',
      style: 'cavernRock',
      openings: [
        { kind: 'window', offset: -7.2, y: 2.8, w: 5.4, h: 3.4 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 3.8, h: 4.0 },
        { kind: 'window', offset: 7.2,  y: 1.0, w: 5.4, h: 3.6 },
      ],
    });

    // --- STAGE 2: THE GLASS-VAULT GROTTO HALL (z ∈ [-17.8, -36.0]) ---
    // East Raised Prism Dais (y = 0.8, x ∈ [3.2, 10.6], z ∈ [-23.4, -29.6]) -> aligns Prism with Emitter #2 (y = 1.25)!
    ctx.box(6.9, 0.4, -26.5, 7.4, 0.8, 6.2, 'dark');
    ctx.staircase(6.9, 0, -21.88, { width: 3.2, rise: 0.8, run: 1.5, dir: 'north', style: 'dark' });
    ctx.staircase(1.68, 0, -26.5, { width: 3.0, rise: 0.8, run: 1.5, dir: 'east', style: 'dark' });

    // Central Crystal Monolith blocking direct line from East Dais to North-West Receiver #2
    ctx.box(0.0, 4.5, -30.5, 3.4, 9.0, 3.4, 'cavernRock');

    // Stage 2 Rift Pair: North-East M_NE -> South-West M_SW (strictly clear of walls -> zero Z-fighting)
    // M_NE stands free north of the East Dais, face-on to the prism (z = -26.5 -> -32.85). A rift keeps
    // the beam's angle, so only a square-on hit leaves M_SW straight up the x = -8.5 lane; the old
    // east-wall slab took the beam at ~50 deg and sent it into the west wall (puzzle was unsolvable).
    ctx.box(6.9, 1.3, -33.0, 4.0, 2.6, 0.3, 'white');
    ctx.box(-8.5, 1.3, -17.96, 4.0, 2.6, 0.3, 'white');

    // Elevated West Crystal Gallery (y = 3.2, x ∈ [-11.98, -6.8], z ∈ [-20.5, -33.5])
    // Underside sits at y = 2.7 -> leaves x = -8.5, y = 1.30 beam corridor 100% unobstructed underneath!
    ctx.catwalk(-9.39, 3.2, -27.0, 5.18, 13.0, { thickness: 0.5, style: 'floor', curbX: false });
    // Support pillars tucked at x = -7.2 (0.92 m clear of x = -8.5 beam lane, strictly below y = 2.7)
    ctx.pillar(-7.2, 0, -21.2, 2.68, { solid: true, radius: 0.36, moss: false });
    ctx.pillar(-7.2, 0, -28.0, 2.68, { solid: true, radius: 0.36, moss: false });
    ctx.pillar(-7.2, 0, -32.8, 2.68, { solid: true, radius: 0.36, moss: false });
    // Relic #1 Plinth atop West Crystal Gallery (top at y = 3.72)
    ctx.pedestalPlinth(-9.0, 3.2, -24.0, { width: 1.7, height: 0.52 });

    // North-West Glass Receiver Enclosure (butt-jointed cleanly between Divider #2 z = -35.7 and Glass z = -32.2)
    ctx.dividerWall(-8.58, 0, -32.2, 6.76, 2.68, 0.35, {
      axis: 'z',
      style: 'cavernRock',
      window: { offset: 0, y: 0.35, w: 5.2, h: 2.0 },
    });
    ctx.box(-5.0, 1.34, -34.04, 0.4, 2.68, 3.3, 'cavernRock');

    // Divider Wall #2 at z = -36.0: Central Cavern Gate #2 (latched) + East Sightline Window
    ctx.dividerWall(0, 0, -36.0, 23.96, 13.5, 0.6, {
      axis: 'z',
      style: 'cavernRock',
      openings: [
        { kind: 'arch',   offset: 0.0, y: 0.0, w: 3.8, h: 4.0 },
        { kind: 'window', offset: 7.0, y: 1.0, w: 5.6, h: 3.4 },
      ],
    });

    // --- STAGE 3: THE ROOT-VAULT FINALE (z ∈ [-36.3, -52.0] — ZERO Moonstones -> skip-proof) ---
    // Central Root Blocker at (0, -42.1) blocking direct East beam from Emitter #3 (z = -42.5)
    // while leaving z = -43.83 cleanly open for angled Prism refraction through Bloom #3 -> Receiver #3!
    ctx.box(0.0, 1.8, -42.1, 1.6, 3.6, 1.6, 'cavernRock');
    // West stealth cover screen protecting West Exit Pedestal from Bloom #3
    ctx.box(-3.2, 1.35, -46.8, 1.2, 2.7, 3.6, 'cavernRock');

    // Automated Step Proof from West Crystal Lift top (x = -6.6) onto West Crystal Gallery (x = -6.8)
    ctx.registerJumpCheck([-6.6, 3.2, -22.5], [-6.8, 3.2, -22.5], 'C4A_LiftToGallery');

    // Subterranean Crystal Corridor -> Zone 10 (C4B)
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
    ctx.addWayshrine(0, 0, -4.6, {
      spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
      spawnYaw: 0,
      activationRadius: 3.2,
    });

    // Bioluminescent Aether Lanterns illuminating the subterranean root chambers
    ctx.addLantern(-3.2, 0, -14.8, COLORS.AETHER);
    ctx.addLantern(5.6, 0.8, -12.4, COLORS.AETHER);
    ctx.addLantern(4.0, 0.8, -24.2, COLORS.AETHER);
    ctx.addLantern(-7.4, 3.2, -26.5, COLORS.AETHER);
    ctx.addLantern(-7.6, 0, -40.2, COLORS.AETHER);
    ctx.addLantern(7.6, 0, -40.2, COLORS.AETHER);

    // --- STAGE 1 ENTITIES ---
    // High West Solar Emitter firing East (+X) at y = 4.2 into Moonstone S1
    ctx.add(new SolarEmitter(ctx.vec(-11.6, 4.2, -9.0), new THREE.Vector3(1, 0, 0)), 'emitters');

    // Resonance Prism #1 resting on the Stage 1 Raised Crystal Dais (carried through all 3 stages!)
    ctx.add(new ResonancePrism(ctx.vec(2.0, 0.84, -12.8), ctx.world.textures, 0.55, ctx.world.assets), 'prisms');

    // Stalker Bloom #1 guarding Receiver #1 on the diagonal refraction line
    ctx.add(new StalkerBloom(ctx.vec(-5.2, 0, -16.2), new THREE.Vector3(0.86, 0, 0.51)), 'turrets');

    // Stage 1 Receiver #1 -> permanently latches open Cavern Gate #1
    ctx.add(
      new SolarReceiver(ctx.vec(-7.2, 1.25, -17.05), new THREE.Vector3(0, 0, 1), 'c4a_stage1'),
      'receivers'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-7.2, 0.04, -16.8),
          ctx.vec(-7.2, 0.04, -17.1),
          ctx.vec(-1.8, 0.04, -17.1),
        ],
        'c4a_stage1'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(0, 0, -17.5), ['c4a_stage1'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.8,
        height: 4.0,
      }),
      'doors'
    );

    // --- STAGE 2 ENTITIES ---
    // Stage 2 East Solar Emitter firing West (-X) at y = 1.25 across East Raised Dais
    ctx.add(new SolarEmitter(ctx.vec(11.6, 1.25, -26.5), new THREE.Vector3(-1, 0, 0)), 'emitters');

    // Stalker Bloom #2 standing directly along the x = -8.5 Rift exit beam lane!
    ctx.add(new StalkerBloom(ctx.vec(-8.5, 0, -24.5), new THREE.Vector3(1, 0, 0)), 'turrets');

    // Receiver #2 behind the North-West Glass Window -> latches open Gate #2 + powers West Crystal Lift
    ctx.add(
      new SolarReceiver(ctx.vec(-8.5, 1.25, -35.45), new THREE.Vector3(0, 0, 1), 'c4a_gallery_gate'),
      'receivers'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-8.5, 0.04, -35.2),
          ctx.vec(-5.2, 0.04, -35.2),
          ctx.vec(-5.2, 0.04, -22.5),
        ],
        'c4a_gallery_gate'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-5.2, 0.04, -35.2),
          ctx.vec(-1.8, 0.04, -35.2),
          ctx.vec(-1.8, 0.04, -35.8),
        ],
        'c4a_gallery_gate'
      ),
      'antlines'
    );

    // West Crystal Lift ascending smoothly from y = 0 to West Crystal Gallery y = 3.2
    ctx.add(
      new StoneShuttle(
        ctx.vec(-5.2, -0.25, -22.5),
        ctx.vec(-5.2, 2.95, -22.5),
        new THREE.Vector3(2.8, 0.5, 2.8),
        0.55,
        ctx.world.textures,
        'c4a_gallery_gate',
        { motionMode: 'smooth' }
      ),
      'platforms'
    );

    // Relic #1 & Lore Echo VII (Beneath the Root-Vault) perched atop the West Crystal Gallery
    ctx.add(new RunicRelic(ctx.vec(-9.0, 3.78, -24.0), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(-9.5, 3.2, -31.8, 'lore_07', Math.PI * 0.35);

    ctx.add(
      new SanctuaryGate(ctx.vec(0, 0, -36.0), ['c4a_gallery_gate'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.8,
        height: 4.0,
      }),
      'doors'
    );

    // --- STAGE 3 ENTITIES ---
    // Floor-level Solar Emitter #3 firing East (+X) at y = 0.55 (catches floor-placed Prism #1 directly!)
    ctx.add(new SolarEmitter(ctx.vec(-11.6, 0.55, -42.5), new THREE.Vector3(1, 0, 0)), 'emitters');

    // Bloom #3 seated directly along the angled Prism #1 -> Receiver #3 beam line
    ctx.add(new StalkerBloom(ctx.vec(6.4, 0, -45.5), new THREE.Vector3(-0.92, 0, 0.39)), 'turrets');

    // Exit Lock A: East Wall Solar Receiver #3
    ctx.add(
      new SolarReceiver(ctx.vec(11.55, 0.65, -46.8), new THREE.Vector3(-1, 0, 0), 'c4a_exit_a'),
      'receivers'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(11.2, 0.04, -46.8),
          ctx.vec(11.2, 0.04, -50.2),
          ctx.vec(0.8, 0.04, -50.2),
          ctx.vec(0.8, 0.04, -51.6),
        ],
        'c4a_exit_a'
      ),
      'antlines'
    );

    // Exit Lock B: West Root-Vault Sunstone Pedestal
    ctx.add(new SunstonePedestal(ctx.vec(-6.4, 0, -48.2), 'c4a_exit_b'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-6.4, 0.04, -48.2),
          ctx.vec(-6.4, 0.04, -50.2),
          ctx.vec(-0.8, 0.04, -50.2),
          ctx.vec(-0.8, 0.04, -51.6),
        ],
        'c4a_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -52.0, ['c4a_exit_a', 'c4a_exit_b']);
    ctx.setPreloadTrigger(0, 2.4, -45.5, 16, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 13.5, d: 52, floorY: 0, isSubterranean: true });
    ctx.biomeProps('grotto', { w: 24, h: 13.5, d: 52, floorY: 0 });
  },
});

// =============================================================================
// ZONE 10 — C4B: Hall of Refracted Roots (Twin-Prism Chasm & Elevation Fold)
// =============================================================================
ZoneBuilder.registerZone(10, {
  isV64Redesigned: true,
  quote: 'No sky reaches this root-vault—only light you bend yourself. Chain twin Resonance Prisms across the glowing mire, then fold that beam skyward onto the elevated vault.',
  localDeathY: -9.0,
  exitAnchor: new THREE.Vector3(0, 4.2, -64),

  buildGeometry(ctx) {
    ctx.shell({
      w: 26,
      h: 15.5,
      d: 54,
      floorStyle: null,
      floorY: -5.0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 4.2, w: 3.6, h: 4.0 },
      enclosedCavern: true,
      autoLanterns: false,
    });

    // Bioluminescent Subterranean Mire spanning the central cavern chasm (strictly clear of outer walls)
    ctx.box(0, -4.85, -27.5, 25.8, 0.3, 18.0, 'acid');

    // --- STAGE 1: SOUTH CAVERN DECK (y = 0, z ∈ [-18.5, -0.32]) ---
    ctx.box(0, -0.5, -9.41, 25.96, 1.0, 18.18, 'floor');
    ctx.pillar(-11.2, -4.68, -18.0, 3.66, { solid: false, radius: 0.56, moss: false });
    ctx.pillar(11.2, -4.68, -18.0, 3.66, { solid: false, radius: 0.56, moss: false });

    // Prism #1 Plinth on South-West Deck (top at y = 0.52)
    ctx.pedestalPlinth(-6.2, 0, -7.8, { width: 1.7, height: 0.52 });

    // Central Root Pillar blocking direct East beam from Emitter #1 (z = -10.5)
    // (sz = 1.2 -> z ∈ [-11.1, -9.9], leaving z = -11.96 completely open for angled refraction!)
    ctx.box(0.0, 3.5, -10.5, 1.8, 7.0, 1.2, 'cavernRock');

    // South-East Glass Prism Vault (butt-jointed cleanly -> zero corner overlaps!)
    // West glass wall spans z ∈ [-12.26, -4.72] cleanly between South & North walls
    ctx.dividerWall(5.5, 0, -8.49, 7.54, 4.2, 0.4, {
      axis: 'x',
      style: 'cavernRock',
      window: { offset: 0, y: 0.6, w: 5.4, h: 2.8 },
    });
    ctx.box(9.14, 2.1, -4.5, 7.64, 4.2, 0.4, 'cavernRock');
    ctx.dividerWall(9.14, 0, -12.5, 7.64, 4.2, 0.45, {
      axis: 'z',
      style: 'cavernRock',
      arch: { offset: -0.14, y: 0, w: 3.4, h: 3.6 },
    });
    ctx.box(9.14, 4.4, -8.5, 7.66, 0.4, 8.46, 'cavernRock');
    ctx.pedestalPlinth(9.0, 0, -8.5, { width: 1.7, height: 0.52 });

    // --- STAGE 2: CHASM CAUSEWAYS & EAST CRYSTAL ISLAND (y = 0, z ∈ [-18.5, -36.5]) ---
    // East Ruin Catwalk bridging South Deck -> East Crystal Island (x ∈ [5.6, 8.8], z ∈ [-22.5, -18.5])
    ctx.catwalk(7.2, 0, -20.5, 3.2, 4.0, { thickness: 0.5, style: 'floor', curbX: true });
    ctx.pillar(7.2, -4.68, -20.5, 4.16, { solid: false, radius: 0.46, moss: false });

    // East Crystal Island (y = 0, x ∈ [4.8, 12.96], z ∈ [-32.0, -22.5]) — Prism #2 relay hub!
    ctx.box(8.88, -0.5, -27.25, 8.16, 1.0, 9.5, 'floor');
    ctx.pillar(5.6, -4.68, -23.4, 3.66, { solid: false, radius: 0.54, moss: false });
    ctx.pillar(5.6, -4.68, -31.2, 3.66, { solid: false, radius: 0.54, moss: false });

    // Chasm-Suspended Lower Relay Moonstone M_LOW on East Wall at z = -20.5, y = 1.3
    // Hangs purely above open mire (x ∈ [8.8, 13.0], z ∈ [-22.5, -18.5]) -> UNWALKABLE & 100% skip-proof!
    // Hung low (rift centre ~0.4) so a prism on the catwalk (beam height 0.42) hits it near the centre:
    // a rift keeps the entry offset, and at y = 1.3 the beam left M_HIGH 0.9 m low, under the Reliquary window.
    ctx.box(12.84, 0.4, -20.5, 0.3, 2.6, 3.6, 'white');

    // West Cavern Causeway (y = 0, x ∈ [-12.96, -5.0], z ∈ [-36.5, -18.5])
    ctx.box(-8.98, -0.5, -27.5, 7.96, 1.0, 18.0, 'floor');
    ctx.pillar(-5.8, -4.68, -23.0, 3.66, { solid: false, radius: 0.54, moss: false });
    ctx.pillar(-5.8, -4.68, -31.0, 3.66, { solid: false, radius: 0.54, moss: false });

    // West Bulkhead at z = -19.0 shielding Receiver #2 from direct South-Deck Prism #1 shots!
    ctx.dividerWall(-8.98, 0, -19.0, 7.92, 7.5, 0.6, {
      axis: 'z',
      style: 'cavernRock',
      arch: { offset: -0.02, y: 0, w: 3.6, h: 3.8 },
    });

    // West Ascent Gatehouse Archway at z = -29.8 (sealed by latched Gate #2 until Receiver #2 is lit!)
    ctx.dividerWall(-8.98, 0, -29.8, 7.92, 7.5, 0.55, {
      axis: 'z',
      style: 'cavernRock',
      arch: { offset: -0.02, y: 0, w: 3.6, h: 3.8 },
    });

    // Grand Auto-Step West Cavern Staircase ascending y = 0 (z = -30.3) -> y = 4.2 (z = -36.5)
    // 13 steps at 0.323 m rise -> effortlessly walkable!
    ctx.staircase(-9.0, 0, -30.3, {
      width: 3.6,
      rise: 4.2,
      run: 6.2,
      dir: 'north',
      style: 'dark',
    });

    // --- STAGE 3: NORTH RAISED ROOT-VAULT (y = 4.2, z ∈ [-53.68, -36.5]) ---
    // Central Exit Corridor along x = 0 is 100% UNOBSTRUCTED all the way to Exit Gate (0, 4.2, -54.0)!
    ctx.box(0, 3.7, -45.09, 25.96, 1.0, 17.18, 'floor');
    ctx.pillar(-4.5, -4.68, -37.2, 7.86, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(4.5, -4.68, -37.2, 7.86, { solid: false, radius: 0.58, moss: false });
    ctx.pillar(11.4, -4.68, -37.2, 7.86, { solid: false, radius: 0.58, moss: false });

    // East-Offset Arch Pier at x = +6.2, z = -36.5 holding North-Facing Upper Relay Moonstone M_HIGH (y = 5.4)!
    // Solid backing blocks South Deck LOS -> zero portal-skip; shoots straight North along x = +6.2 into Reliquary!
    ctx.box(6.2, 5.8, -36.5, 4.6, 3.2, 0.56, 'cavernRock');
    ctx.box(6.2, 5.4, -36.96, 3.8, 2.6, 0.3, 'white');
    ctx.pillar(3.55, 4.2, -36.5, 5.2, { solid: true, radius: 0.36, moss: false });
    ctx.pillar(8.85, 4.2, -36.5, 5.2, { solid: true, radius: 0.36, moss: false });

    // Flanking Stealth Cover Pillars on the Upper Root-Vault (strictly clear of x = 0 exit lane & x = +6.2 beam lane!)
    ctx.box(-3.8, 5.55, -42.8, 1.5, 2.7, 1.3, 'cavernRock');
    ctx.box(2.2, 5.55, -42.8, 1.5, 2.7, 1.3, 'cavernRock');

    // Relic #1 Plinth on the East Upper Vault Overlook (top at y = 4.72, wide 3.8m walk lane east of Reliquary)
    ctx.pedestalPlinth(10.8, 4.2, -43.5, { width: 1.7, height: 0.52 });

    // East-Offset Glass Receiver Reliquary at x = +6.2 (x ∈ [3.4, 9.0], z ∈ [-53.68, -50.2], y = 4.2..7.6)
    // Leaves central Exit Gate approach (x ∈ [-3.2, +3.2]) 100% open & unobstructed!
    ctx.dividerWall(6.2, 4.2, -50.2, 5.6, 3.4, 0.35, {
      axis: 'z',
      style: 'cavernRock',
      window: { offset: 0, y: 0.4, w: 4.2, h: 2.5 },
    });
    ctx.box(3.4, 5.9, -52.03, 0.4, 3.4, 3.3, 'cavernRock');
    ctx.box(9.0, 5.9, -52.03, 0.4, 3.4, 3.3, 'cavernRock');
    ctx.box(6.2, 7.8, -51.85, 6.0, 0.4, 3.66, 'cavernRock');

    // Dramatic Open-Air Ascending Corridor emerging out of the Grottos into Chapter V: Chronos Observatory!
    ctx.corridor({
      x: 0,
      y: 4.2,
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

    // Bioluminescent Aether Lanterns framing every crystal terrace & relay station
    ctx.addLantern(-4.4, 0, -1.6, COLORS.AETHER);
    ctx.addLantern(4.4, 0, -1.6, COLORS.AETHER);
    ctx.addLantern(6.0, 0, -23.4, COLORS.AETHER);
    ctx.addLantern(-6.2, 0, -24.5, COLORS.AETHER);
    ctx.addLantern(-10.8, 4.2, -38.0, COLORS.AETHER);
    ctx.addLantern(10.8, 4.2, -38.0, COLORS.AETHER);
    ctx.addLantern(-3.0, 4.2, -52.4, COLORS.AETHER);
    ctx.addLantern(2.4, 4.2, -52.4, COLORS.AETHER);

    // --- STAGE 1 ENTITIES ---
    // Master Floor-Level Solar Emitter firing East (+X) at y = 0.55 across South Cavern Deck
    ctx.add(new SolarEmitter(ctx.vec(-12.6, 0.55, -10.5), new THREE.Vector3(1, 0, 0)), 'emitters');

    // Resonance Prism #1 (South-West plinth) & Resonance Prism #2 (inside Glass Vault)
    ctx.add(new ResonancePrism(ctx.vec(-6.2, 0.58, -7.8), ctx.world.textures, -0.35, ctx.world.assets), 'prisms');
    ctx.add(new ResonancePrism(ctx.vec(9.0, 0.58, -8.5), ctx.world.textures, Math.PI * 0.5, ctx.world.assets), 'prisms');

    // Receiver #1 -> permanently latches open Prism #2 Glass Vault Gate
    ctx.add(
      new SolarReceiver(ctx.vec(12.55, 0.65, -15.5), new THREE.Vector3(-1, 0, 0), 'c4b_prism2_vault'),
      'receivers'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(12.2, 0.04, -15.5),
          ctx.vec(9.0, 0.04, -15.5),
          ctx.vec(9.0, 0.04, -12.9),
        ],
        'c4b_prism2_vault'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(9.0, 0, -12.5), ['c4b_prism2_vault'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.4,
        height: 3.6,
      }),
      'doors'
    );

    // --- STAGE 2 ENTITIES ---
    // Stalker Bloom #1 guarding the East Crystal Island (can be scorched across the chasm by Prism #1!)
    ctx.add(new StalkerBloom(ctx.vec(6.4, 0, -25.2), new THREE.Vector3(0.24, 0, 0.97)), 'turrets');

    // Receiver #2 on West Chasm Wall -> permanently latches open West Ascent Staircase Gate!
    ctx.add(
      new SolarReceiver(ctx.vec(-12.55, 0.65, -28.0), new THREE.Vector3(1, 0, 0), 'c4b_stair_gate'),
      'receivers'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-12.2, 0.04, -28.0),
          ctx.vec(-9.0, 0.04, -28.0),
          ctx.vec(-9.0, 0.04, -29.4),
        ],
        'c4b_stair_gate'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(-9.0, 0, -29.8), ['c4b_stair_gate'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.6,
        height: 3.8,
      }),
      'doors'
    );

    // --- STAGE 3 ENTITIES ---
    // Elder Vault Bloom #2 guarding the x = +6.2 Reliquary beam line (eye y = 5.18 -> scorched by M_HIGH at y = 5.4!)
    ctx.add(new StalkerBloom(ctx.vec(6.2, 4.2, -45.2), new THREE.Vector3(-0.32, 0, 0.95)), 'turrets');

    // Runic Relic #1 & Lore Echo VIII (The Split Refraction) on the East Upper Vault Overlook
    ctx.add(new RunicRelic(ctx.vec(10.8, 4.78, -43.5), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.addLoreMonolith(10.8, 4.2, -50.5, 'lore_08', -Math.PI * 0.35);

    // Exit Lock A: East Glass Reliquary Solar Receiver (x = +6.2, y = 5.4 -> aligned with M_HIGH!)
    ctx.add(
      new SolarReceiver(ctx.vec(6.2, 5.4, -53.45), new THREE.Vector3(0, 0, 1), 'c4b_exit_a'),
      'receivers'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(6.2, 4.24, -53.2),
          ctx.vec(2.4, 4.24, -53.2),
          ctx.vec(1.2, 4.24, -53.2),
          ctx.vec(1.2, 4.24, -53.6),
        ],
        'c4b_exit_a'
      ),
      'antlines'
    );

    // Exit Lock B: West Upper Vault Sunstone Pedestal
    ctx.add(new SunstonePedestal(ctx.vec(-7.2, 4.2, -48.5), 'c4b_exit_b'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-7.2, 4.24, -48.5),
          ctx.vec(-7.2, 4.24, -52.2),
          ctx.vec(-1.2, 4.24, -52.2),
          ctx.vec(-1.2, 4.24, -53.6),
        ],
        'c4b_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 4.2, -54.0, ['c4b_exit_a', 'c4b_exit_b']);
    ctx.setPreloadTrigger(0, 6.2, -48.0, 20, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 26, h: 15.5, d: 54, floorY: -4.5, isSubterranean: true });
    ctx.biomeProps('grotto', { w: 26, h: 15.5, d: 54, floorY: -4.5 });
  },
});