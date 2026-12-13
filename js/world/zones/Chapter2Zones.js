import * as THREE from 'three';
import { ZoneBuilder } from '../ZoneBuilder.js';
import {
  RunicRelic,
  SunstonePedestal,
  LeyConduit,
  SanctuaryGate,
  SolarEmitter,
  SolarReceiver,
} from '../../entities/SanctuaryObjects.js';
import { StalkerBloom } from '../../entities/ArcaneMechanics.js';

/**
 * Verdant Rift v6.4 — Chapter II: The Whispering Conservatory (Zones 5 & 6).
 *
 * Full-scale multi-stage stillness-stealth & solar-tactics expeditions (5–7 minutes per zone):
 *  - C2A (Zone 5 — The Stillness Pavilion):
 *      Stage 1: Overlapping Stalker Bloom crossfire & cover/Rift flanking palm-strike.
 *      Stage 2: Floor-Moonstone Rift drop execution + elevated Conservatory Balcony infiltration.
 *      Stage 3: Mobile Relic shield crossing & twin-Bloom antechamber finale.
 *  - C2B (Zone 6 — The Watchful Courtyard):
 *      Stage 1: Solar Beam routing through Bloom #1 to latch open the Courtyard Gate.
 *      Stage 2: Mobile Relic shielding across the Watchful Courtyard + Clerestory Rift routing
 *               to incinerate the elevated Elder Bloom and awaken the Dais Receiver.
 *      Stage 3: Briar Sanctum dual-Relic heist & Lore Overlook ascent.
 */

// =============================================================================
// ZONE 5 — C2A: The Stillness Pavilion (3-Stage Botanical Stealth & Rift Takedowns)
// =============================================================================
ZoneBuilder.registerZone(5, {
  isV64Redesigned: true,
  quote: 'Enter the Whispering Conservatory. Stalker Blooms hunt only motion—flank behind them from cover, drop them through floor Moonstone, or carry a Runic Relic to shield your stride.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -58),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 13.5,
      d: 48,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
    });

    // --- STAGE 1: THE WHISPERING CLOISTER (z ∈ [0, -17.0]) ---
    // Central entry cover screen shielding Wayshrine spawn from both Stage 1 Blooms
    ctx.box(0, 1.4, -7.6, 4.4, 2.8, 0.8, 'dark');
    // West stealth cover hedge-wall separating Bloom #1's sightline from the West flank lane
    ctx.box(-3.8, 1.35, -10.8, 1.2, 2.7, 4.4, 'dark');
    // East garden cover screen for stillness pauses & close flanking
    ctx.box(4.2, 1.35, -9.2, 3.6, 2.7, 0.8, 'dark');

    // Stage 1 Flanking Moonstones (optional Rift flank right behind Bloom #1!)
    ctx.box(-11.85, 2.2, -5.5, 0.3, 3.8, 4.4, 'white'); // South-West S1
    ctx.box(11.85, 2.2, -14.8, 0.3, 3.8, 4.4, 'white'); // North-East E1 (behind Bloom #1)

    // Relic #1 Plinth tucked in the North-East garden corner (top at y = 0.52)
    ctx.pedestalPlinth(8.6, 0, -14.2, { width: 1.8, height: 0.52 });

    // Divider Wall #1 at z = -17.0: West Sanctuary Gate + Center & East Conservatory Glass Windows
    ctx.dividerWall(0, 0, -17.0, 24.0, 13.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'arch',   offset: -7.0, y: 0.0, w: 3.6, h: 3.8 },
        { kind: 'window', offset: 0.4,  y: 1.0, w: 7.4, h: 3.6 },
        { kind: 'window', offset: 7.8,  y: 1.0, w: 5.0, h: 3.6 },
      ],
    });

    // --- STAGE 2: THE SUNKEN CONSERVATORY VAULT (z ∈ [-17.3, -33.5]) ---
    // North-facing Rift Exit Moonstone on Divider Wall #1 (pairs with floor Moonstone under Bloom #3!)
    ctx.box(1.5, 2.8, -17.45, 3.8, 3.6, 0.3, 'white');

    // Flush Moonstone Mosaic Pad directly beneath Bloom #3 at (6.8, 0, -24.5) (top at y = 0.01)
    ctx.box(6.8, -0.14, -24.5, 3.6, 0.3, 3.6, 'white');

    // Conservatory low divider parapet separating West entry lane from Bloom #3's floor-rift pad
    ctx.box(1.6, 1.35, -24.6, 0.9, 2.7, 5.2, 'dark');

    // Stage 2 Ground Moonstone G1 (links up to the Elevated Conservatory Balcony!)
    ctx.box(-11.85, 2.2, -19.4, 0.3, 3.8, 4.2, 'white');

    // Elevated West Conservatory Balcony (y = 4.4, x ∈ [-12.0, -3.5], z ∈ [-22.0, -31.5])
    ctx.catwalk(-7.75, 4.4, -26.75, 8.5, 9.5, { thickness: 0.5, style: 'floor', curbZ: false });
    ctx.pillar(-4.1, 0, -22.5, 3.9, { solid: true, radius: 0.42, moss: false });
    ctx.pillar(-4.1, 0, -30.9, 3.9, { solid: true, radius: 0.42, moss: false });
    // Balcony Wall Moonstone B1 (centered at y = 6.4, clear LOS across Stage 2)
    ctx.box(-11.85, 6.4, -23.2, 0.3, 3.8, 4.2, 'white');
    // Balcony Cover Column shielding Rift arrival from Bloom #4 + Relic #2 Plinth behind cover
    ctx.box(-9.2, 5.7, -25.4, 1.5, 2.6, 1.2, 'dark');
    ctx.pedestalPlinth(-9.8, 4.4, -23.6, { width: 1.6, height: 0.52 });

    // Divider Wall #2 at z = -33.5: Central Archway sealed by Gate 2 + Twin Scouting Glass Windows
    ctx.dividerWall(0, 0, -33.5, 24.0, 13.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -6.8, y: 1.0, w: 5.8, h: 3.4 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 3.8, h: 4.0 },
        { kind: 'window', offset: 6.8,  y: 1.0, w: 5.8, h: 3.4 },
      ],
    });

    // --- STAGE 3: TWIN-SENTINEL ANTECHAMBER (z ∈ [-33.8, -48.0] — ZERO Moonstones -> skip-proof) ---
    // Arrival cover shield & Relic #3 plinth immediately behind cover
    ctx.box(0, 1.4, -37.2, 3.2, 2.8, 0.8, 'dark');
    ctx.pedestalPlinth(0, 0, -35.8, { width: 1.6, height: 0.52 });
    // Twin flanking stealth screens for tactical cover-to-cover palm-strikes
    ctx.box(-4.6, 1.35, -39.8, 1.6, 2.7, 1.2, 'dark');
    ctx.box(4.6, 1.35, -39.8, 1.6, 2.7, 1.2, 'dark');

    // Overhead conservatory stone arch ribs
    ctx.ruinArchRib(0, 8.2, -11.5, 11.2, 0.34, 0);
    ctx.ruinArchRib(0, 8.6, -26.0, 11.2, 0.34, 0);
    ctx.ruinArchRib(0, 8.2, -41.0, 11.2, 0.34, 0);

    // Sunlit Conservatory Corridor -> Zone 6 (C2B)
    ctx.corridor({
      x: 0,
      y: 0,
      startZ: -48,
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

    // --- STAGE 1 ENTITIES ---
    ctx.add(new StalkerBloom(ctx.vec(6.8, 0, -12.6), new THREE.Vector3(-0.82, 0, 0.57)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(-6.8, 0, -11.4), new THREE.Vector3(0.84, 0, 0.54)), 'turrets');
    ctx.add(new RunicRelic(ctx.vec(8.6, 0.58, -14.2), ctx.world.textures, ctx.world.assets), 'cubes');

    ctx.add(new SunstonePedestal(ctx.vec(-2.6, 0, -14.6), 'c2a_stage1'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-2.6, 0.04, -14.6),
          ctx.vec(-7.0, 0.04, -14.6),
          ctx.vec(-7.0, 0.04, -16.6),
        ],
        'c2a_stage1'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(-7.0, 0, -17.0), ['c2a_stage1'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.6,
        height: 3.8,
      }),
      'doors'
    );

    // --- STAGE 2 ENTITIES ---
    // Bloom #3 rooted on the flush Moonstone Mosaic Pad (drop through floor Rift!)
    ctx.add(new StalkerBloom(ctx.vec(6.8, 0.01, -24.5), new THREE.Vector3(-1.0, 0, 0)), 'turrets');
    // Bloom #4 patrolling the Elevated West Conservatory Balcony
    ctx.add(new StalkerBloom(ctx.vec(-6.8, 4.4, -28.0), new THREE.Vector3(0, 0, 1)), 'turrets');
    // Relic #2 behind Balcony cover (serves as mobile shield, crush weapon, & Pedestal B key)
    ctx.add(new RunicRelic(ctx.vec(-9.8, 4.98, -23.6), ctx.world.textures, ctx.world.assets), 'cubes');
    // Lore Echo III (Genesis of the Stalker Bloom) tucked on the Conservatory Balcony
    ctx.addLoreMonolith(-10.2, 4.4, -30.0, 'lore_03', Math.PI * 0.28);

    ctx.add(new SunstonePedestal(ctx.vec(6.8, 0, -29.2), 'c2a_stage2'), 'buttons');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(6.8, 0.04, -29.2),
          ctx.vec(6.8, 0.04, -31.8),
          ctx.vec(0, 0.04, -31.8),
          ctx.vec(0, 0.04, -33.1),
        ],
        'c2a_stage2'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(0, 0, -33.5), ['c2a_stage2'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.8,
        height: 4.0,
      }),
      'doors'
    );

    // --- STAGE 3 ENTITIES ---
    ctx.add(new RunicRelic(ctx.vec(0, 0.58, -35.8), ctx.world.textures, ctx.world.assets), 'cubes');
    ctx.add(new StalkerBloom(ctx.vec(-6.2, 0, -42.4), new THREE.Vector3(0.78, 0, 0.62)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(6.2, 0, -42.4), new THREE.Vector3(-0.78, 0, 0.62)), 'turrets');

    ctx.add(new SunstonePedestal(ctx.vec(0, 0, -44.2), 'c2a_exit'), 'buttons');
    ctx.add(
      new LeyConduit(
        [ctx.vec(0, 0.04, -44.2), ctx.vec(0, 0.04, -47.6)],
        'c2a_exit'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -48.0, ['c2a_exit']);
    ctx.setPreloadTrigger(0, 2.4, -41.5, 16, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 13.5, d: 48, floorY: 0, hasFerns: true, treeCount: 30 });
    ctx.heroRays([
      { x: 4.2,  y: 7.0, z: -12.5, w: 6.2, h: 17.5, ry: -0.24, rz: -0.26 },
      { x: -5.4, y: 7.6, z: -26.5, w: 6.6, h: 18.5, ry: 0.28,  rz: -0.25 },
      { x: 5.2,  y: 7.2, z: -25.0, w: 5.8, h: 17.5, ry: -0.20, rz: -0.24 },
      { x: 0.0,  y: 7.0, z: -41.5, w: 6.8, h: 18.0, ry: 0.16,  rz: -0.26 },
    ]);
  },
});

// =============================================================================
// ZONE 6 — C2B: The Watchful Courtyard (Solar Scorch, Elder Bloom Dais & Sanctum)
// =============================================================================
ZoneBuilder.registerZone(6, {
  isV64Redesigned: true,
  quote: 'An Elder Bloom crowns the northern dais. Bend the conservatory’s Solar Beam through folded stone to wither its petals, shield yourself with Runic stone, and unseal the Briar Sanctum.',
  localDeathY: -8.0,
  exitAnchor: new THREE.Vector3(0, 0, -58),

  buildGeometry(ctx) {
    ctx.shell({
      w: 24,
      h: 14.5,
      d: 48,
      floorStyle: 'floor',
      floorY: 0,
      southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
      northArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
    });

    // --- STAGE 1: THE BRIAR VESTIBULE (z ∈ [0, -15.5]) ---
    // East Wall Moonstone E1 catching Solar Emitter #1's beam at y = 1.20 (y ∈ [0, 3.6] -> clean Rift clamp at 1.20)
    ctx.box(11.85, 1.8, -9.2, 0.3, 3.6, 4.4, 'white');
    // South-facing Moonstone D1 on Divider Wall #1 directly aligned with Bloom #1 & Receiver #1 at x = -6.8, y = 1.20!
    ctx.box(-6.8, 1.8, -15.05, 3.8, 3.6, 0.3, 'white');
    // Cover screen shielding Wayshrine spawn from Bloom #1
    ctx.box(-3.0, 1.35, -7.2, 1.0, 2.7, 3.4, 'dark');

    // Divider Wall #1 at z = -15.5: Central Gate 1 (latched) + East & West Glass Windows
    ctx.dividerWall(0, 0, -15.5, 24.0, 14.5, 0.6, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'window', offset: -7.4, y: 3.8, w: 5.4, h: 3.2 },
        { kind: 'arch',   offset: 0.0,  y: 0.0, w: 4.0, h: 4.0 },
        { kind: 'window', offset: 7.4,  y: 1.0, w: 5.6, h: 3.6 },
      ],
    });

    // --- STAGE 2: THE WATCHFUL COURTYARD (z ∈ [-15.8, -37.2]) ---
    // Overhead Clerestory Moonstone C1 on North face of Divider Wall #1 (centered at y = 4.20 -> shoots straight
    // across the courtyard through the Elder Bloom's head at y = 3.98 into Dais Receiver #2 at y = 4.20!)
    ctx.box(0, 4.2, -15.95, 4.6, 3.6, 0.3, 'white');

    // Arrival shield cover wall & Relic #1 plinth (mobile shield immediately in reach)
    ctx.box(0, 1.35, -19.2, 3.0, 2.7, 0.7, 'dark');
    ctx.pedestalPlinth(0, 0, -17.6, { width: 1.6, height: 0.52 });

    // Low central courtyard fountain plinth (height 1.0m — strictly below the y = 4.20 Elder Bloom beam lane!)
    ctx.box(0, 0.5, -24.8, 3.6, 1.0, 3.6, 'dark');
    ctx.pillar(-4.4, 0, -22.2, 5.2, { solid: true, radius: 0.44 });
    ctx.pillar(4.4, 0, -22.2, 5.2, { solid: true, radius: 0.44 });
    ctx.box(-7.8, 1.35, -21.2, 2.6, 2.7, 0.7, 'dark');
    ctx.box(7.8, 1.35, -21.2, 2.6, 2.7, 0.7, 'dark');

    // Elevated Northern Elder Bloom Dais (y = 3.0, x ∈ [-5.5, +5.5], z ∈ [-31.0, -37.0])
    ctx.box(0, 1.5, -34.0, 11.0, 3.0, 6.0, 'dark');
    // Decorative low bronze-trimmed side balustrades framing the Elder Bloom's throne
    ctx.box(-5.3, 3.45, -34.0, 0.4, 0.9, 5.8, 'dark');
    ctx.box(5.3, 3.45, -34.0, 0.4, 0.9, 5.8, 'dark');
    ctx.pillar(-5.1, 3.0, -31.4, 4.6, { solid: true, radius: 0.38 });
    ctx.pillar(5.1, 3.0, -31.4, 4.6, { solid: true, radius: 0.38 });

    // Divider Wall #2 at z = -37.3: West Sanctuary Gate (latched via Dais Receiver #2) + Rear Dais Arch at y = 3.0!
    // Lower tier (y = 0..3.0): West Gate archway at x = -8.5
    ctx.dividerWall(0, 0, -37.3, 24.0, 3.0, 0.5, {
      axis: 'z',
      style: 'dark',
      arch: { offset: -8.5, y: 0, w: 3.6, h: 3.0 },
    });
    // Upper tier (y = 3.0..14.5): Solid backing behind Receiver #2 at x = 0, plus East Overlook Arch (x = +4.0, y = 3.0..6.4)
    ctx.dividerWall(0, 3.0, -37.3, 24.0, 11.5, 0.5, {
      axis: 'z',
      style: 'dark',
      openings: [
        { kind: 'arch', offset: -8.5, y: 0, w: 3.6, h: 0.8 },
        { kind: 'arch', offset: 4.0,  y: 0, w: 2.8, h: 3.4 },
      ],
    });

    // --- STAGE 3: THE BRIAR SANCTUM (z ∈ [-37.6, -48.0] — ZERO Moonstones -> skip-proof) ---
    // North Overlook Landing (y = 3.0) behind the East Overlook Arch + Auto-Step Staircase down to floor (y = 0)
    ctx.catwalk(4.2, 3.0, -39.2, 4.4, 3.3, { thickness: 0.45, style: 'floor', curbZ: false });
    ctx.staircase(4.2, 0, -45.2, {
      width: 3.0,
      rise: 3.0,
      run: 4.4,
      dir: 'south',
      style: 'dark',
    });

    // Sanctum Stealth Screen shielding the West Gate arrival from Bloom #5 on the East side
    ctx.box(-1.6, 1.35, -42.4, 0.9, 2.7, 3.8, 'dark');
    // Relic #2 Plinth tucked in the North-West Sanctum alcove (top at y = 0.52)
    ctx.pedestalPlinth(-8.4, 0, -44.2, { width: 1.7, height: 0.52 });

    // Overhead conservatory stone arch ribs (strictly above y = 8.4 -> clear of y = 4.20 beam!)
    ctx.ruinArchRib(0, 8.6, -21.0, 11.2, 0.36, 0);
    ctx.ruinArchRib(0, 8.6, -30.5, 11.2, 0.36, 0);
    ctx.ruinArchRib(0, 8.6, -43.0, 11.2, 0.36, 0);

    // Sunlit Exit Corridor -> Chapter III: The Sunbeam Aqueducts (Zone 7)
    ctx.corridor({
      x: 0,
      y: 0,
      startZ: -48,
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

    // --- STAGE 1 ENTITIES ---
    // West Wall Solar Emitter firing East (+X) at y = 1.20 straight onto Moonstone E1
    ctx.add(new SolarEmitter(ctx.vec(-11.6, 1.20, -9.2), new THREE.Vector3(1, 0, 0)), 'emitters');

    // Bloom #1 seated directly along the x = -6.8 line between Moonstone D1 and Receiver #1!
    ctx.add(new StalkerBloom(ctx.vec(-6.8, 0, -11.4), new THREE.Vector3(1, 0, 0)), 'turrets');

    // South Wall Solar Receiver #1 (latches open Gate 1 once Bloom #1 is scorched!)
    ctx.add(new SolarReceiver(ctx.vec(-6.8, 1.20, -0.48), new THREE.Vector3(0, 0, -1), 'c2b_stage1'), 'receivers');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-6.8, 0.04, -0.8),
          ctx.vec(-1.4, 0.04, -0.8),
          ctx.vec(-1.4, 0.04, -15.1),
        ],
        'c2b_stage1'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(0, 0, -15.5), ['c2b_stage1'], {
        isExitGate: false,
        latchOpen: true,
        width: 4.0,
        height: 4.0,
      }),
      'doors'
    );

    // --- STAGE 2 ENTITIES ---
    // Shield Relic #1 right behind the arrival cover wall
    ctx.add(new RunicRelic(ctx.vec(0, 0.58, -17.6), ctx.world.textures, ctx.world.assets), 'cubes');

    // Twin Courtyard Stalker Blooms (#2 & #3)
    ctx.add(new StalkerBloom(ctx.vec(-7.2, 0, -25.2), new THREE.Vector3(0.76, 0, 0.65)), 'turrets');
    ctx.add(new StalkerBloom(ctx.vec(7.2, 0, -25.2), new THREE.Vector3(-0.76, 0, 0.65)), 'turrets');

    // The Elder Stalker Bloom (#4) crowning the Northern Dais at y = 3.0 (head at y = 3.98)
    ctx.add(new StalkerBloom(ctx.vec(0, 3.0, -34.0), new THREE.Vector3(0, 0, 1)), 'turrets');

    // Dais Solar Receiver #2 mounted behind the Elder Bloom at y = 4.20 -> latches open West Sanctum Gate!
    ctx.add(new SolarReceiver(ctx.vec(0, 4.20, -36.85), new THREE.Vector3(0, 0, 1), 'c2b_dais'), 'receivers');
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(0, 3.04, -36.6),
          ctx.vec(-5.2, 3.04, -36.6),
          ctx.vec(-5.8, 0.04, -36.6),
          ctx.vec(-8.5, 0.04, -36.6),
        ],
        'c2b_dais'
      ),
      'antlines'
    );

    ctx.add(
      new SanctuaryGate(ctx.vec(-8.5, 0, -37.3), ['c2b_dais'], {
        isExitGate: false,
        latchOpen: true,
        width: 3.6,
        height: 3.8,
      }),
      'doors'
    );

    // Lore Echo IV (A Gardener's Confession) overlooking the courtyard from the Elder Dais rear ledge
    ctx.addLoreMonolith(3.8, 3.0, -35.6, 'lore_04', -Math.PI * 0.15);

    // --- STAGE 3 ENTITIES ---
    // Bloom #5 watching the East Briar Sanctum Pedestal
    // Bloom and pedestal A sit east of the staircase (x 2.7..5.7); the pedestal used to be buried under its steps.
    ctx.add(new StalkerBloom(ctx.vec(10.4, 0, -43.2), new THREE.Vector3(-1, 0, 0)), 'turrets');
    // Relic #2 in the North-West Sanctum alcove
    ctx.add(new RunicRelic(ctx.vec(-8.4, 0.58, -44.2), ctx.world.textures, ctx.world.assets), 'cubes');

    // Dual Exit Sunstone Pedestals & Ley Conduits
    ctx.add(new SunstonePedestal(ctx.vec(7.3, 0, -43.2), 'c2b_exit_a'), 'buttons');
    ctx.add(new SunstonePedestal(ctx.vec(-4.8, 0, -43.2), 'c2b_exit_b'), 'buttons');

    ctx.add(
      new LeyConduit(
        [
          ctx.vec(7.3, 0.04, -43.2),
          ctx.vec(7.3, 0.04, -46.2),
          ctx.vec(0.8, 0.04, -46.2),
          ctx.vec(0.8, 0.04, -47.6),
        ],
        'c2b_exit_a'
      ),
      'antlines'
    );
    ctx.add(
      new LeyConduit(
        [
          ctx.vec(-4.8, 0.04, -43.2),
          ctx.vec(-4.8, 0.04, -46.2),
          ctx.vec(-0.8, 0.04, -46.2),
          ctx.vec(-0.8, 0.04, -47.6),
        ],
        'c2b_exit_b'
      ),
      'antlines'
    );

    ctx.setExitDoor(0, 0, -48.0, ['c2b_exit_a', 'c2b_exit_b']);
    ctx.setPreloadTrigger(0, 2.4, -42.0, 16, 5.0, 8);
  },

  buildForest(ctx) {
    ctx.forest({ w: 24, h: 14.5, d: 48, floorY: 0, hasFerns: true, treeCount: 30 });
    ctx.heroRays([
      { x: -3.5, y: 7.4, z: -9.5,  w: 5.8, h: 18.0, ry: 0.24,  rz: -0.25 },
      { x: 0.0,  y: 8.2, z: -25.0, w: 7.2, h: 20.0, ry: -0.22, rz: -0.26 },
      { x: 0.0,  y: 8.8, z: -34.0, w: 6.4, h: 19.5, ry: 0.18,  rz: -0.24 },
      { x: -2.6, y: 7.2, z: -43.5, w: 6.0, h: 18.0, ry: -0.20, rz: -0.25 },
    ]);
  },
});