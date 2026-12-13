// =============================================================================
// VERDANT RIFT v6.4.0 — Bootstrap Entry, Chapter Registration, Commercial Polish & QA Suite
// =============================================================================
// Side-effect imports register all 19 full-scale zones (Zones 0..18) into ZoneBuilder
// strictly BEFORE GameEngine initializes the menu showcase and world streamer.
import './world/zones/PrologueZones.js';
import './world/zones/Chapter1Zones.js';
import './world/zones/Chapter2Zones.js';
import './world/zones/Chapter3Zones.js';
import './world/zones/Chapter4Zones.js';
import './world/zones/Chapter5Zones.js';
import './world/zones/Chapter6Zones.js';
import './world/zones/Chapter7Zones.js';
import './world/zones/Chapter8Zones.js';

import { WORLD_MAP, TOTAL_ZONES } from './core/Constants.js';
import { ZoneBuilder } from './world/ZoneBuilder.js';
import { GameEngine } from './core/GameEngine.js';
import { SanctuaryPolishController } from './core/SanctuaryPolishController.js';

/**
 * Waits N animation frames so deferred zone disposals, WebGL uploads, and
 * render-loop telemetry settle before sampling GPU memory counts.
 *
 * @param {number} [frames=2]
 * @returns {Promise<void>}
 */
function waitAnimationFrames(frames = 2) {
  return new Promise((resolve) => {
    let remaining = Math.max(1, Math.floor(frames));
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/**
 * Ensures any active intro/outro cinematic or resting suspension is cleared
 * before running automated console QA sweeps.
 *
 * @param {SanctuaryPolishController|null} polish
 */
function prepareForAutomatedAudit(polish) {
  SanctuaryPolishController.resumeRenderLoop();
  if (polish) {
    polish.cinematic?.stopImmediate?.();
    polish.polishUI?.hideQuitConfirmation?.();
    polish.polishUI?.hideRestingCurtain?.();
  }
  document.body.classList.remove('vr-cinematic-playing', 'vr-resting-active');
}

/**
 * Non-destructive Automated 19-Zone Solvability, Batching & GPU Memory Sweep.
 *
 * Runs strictly inside `SaveSystem.enterShowcaseMode()` so player `localStorage`
 * progress is NEVER modified, validates every registered zone (`0..18`), logs a
 * formatted console table, and cleanly restores the Main Menu showcase when done.
 *
 * Usage in DevTools Console: `await runQA19ZoneAudit()`
 *
 * @param {GameEngine} engine
 * @param {SanctuaryPolishController} polish
 * @returns {Promise<{
 *   passed: boolean,
 *   totalZones: number,
 *   totalWarnings: number,
 *   missingRegistrations: number[],
 *   rows: object[],
 *   gpuSummary: object
 * }>}
 */
async function runQA19ZoneAudit(engine, polish) {
  const rows = [];
  const missingRegistrations = [];
  let totalWarnings = 0;

  prepareForAutomatedAudit(polish);
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }

  engine.profiler.clearValidationReports();
  const ephemeral = engine.saveSystem.enterShowcaseMode(0, { allowBreakoutTitle: false });

  // Capture steady-state GPU counts right before sweeping all 19 zones
  await waitAnimationFrames(2);
  const startMem = {
    geometries: engine.renderer.info.memory.geometries,
    textures: engine.renderer.info.memory.textures,
    programs: engine.renderer.info.programs ? engine.renderer.info.programs.length : 0,
  };

  for (let i = 0; i < TOTAL_ZONES; i++) {
    const meta = WORLD_MAP[i];
    const registered = ZoneBuilder.hasZone(i);
    if (!registered) {
      missingRegistrations.push(i);
    }

    ephemeral.activeZoneIndex = i;
    ephemeral.activeWayshrineId = meta.wayshrineId;
    engine.world.loadFromZone(i, ephemeral);

    // Let 2 frames tick so any pending zone disposal & GPU upload completes cleanly
    await waitAnimationFrames(2);

    const z = engine.world.activeZone;
    const warnings = Array.isArray(z?.validationWarnings) ? z.validationWarnings : [];
    totalWarnings += warnings.length;

    const mem = engine.renderer.info.memory;
    const batch = z?.batchStats || { rawBoxes: 0, mergedMeshes: 0 };

    rows.push({
      Zone: i,
      Code: meta.code,
      Title: meta.title,
      Registered: registered ? 'YES' : 'MISSING',
      Status: warnings.length === 0 ? 'PASS' : `WARN (${warnings.length})`,
      Batching: `${batch.rawBoxes} -> ${batch.mergedMeshes}`,
      Geos: mem.geometries,
      Texs: mem.textures,
      Warnings: warnings.join(' | ') || '-',
    });
  }

  // Return cleanly to Main Menu Showcase (exits Showcase Mode; real save untouched)
  engine.returnToMainMenu();
  await waitAnimationFrames(3);

  const endMem = {
    geometries: engine.renderer.info.memory.geometries,
    textures: engine.renderer.info.memory.textures,
    programs: engine.renderer.info.programs ? engine.renderer.info.programs.length : 0,
  };

  const gpuSummary = {
    startGeometries: startMem.geometries,
    endGeometries: endMem.geometries,
    deltaGeometries: endMem.geometries - startMem.geometries,
    startTextures: startMem.textures,
    endTextures: endMem.textures,
    deltaTextures: endMem.textures - startMem.textures,
    programs: endMem.programs,
  };

  const passed = totalWarnings === 0 && missingRegistrations.length === 0;

  console.groupCollapsed(
    `[VERDANT RIFT QA] 19-Zone Audit: ${passed ? 'PASS (0 Warnings)' : `FAIL (${totalWarnings} Warnings)`}`
  );
  console.table(rows);
  console.log('GPU Memory Round-Trip (Menu -> 19 Zones -> Menu):', gpuSummary);
  console.log('Hardware Capabilities:', engine.renderPipeline.getCapabilities());
  console.groupEnd();

  return {
    passed,
    totalZones: TOTAL_ZONES,
    totalWarnings,
    missingRegistrations,
    rows,
    gpuSummary,
  };
}

/**
 * Non-destructive GPU Resource Disposal Stress Test.
 *
 * Cycles across 4 heavy biomes (Open Overlook, Enclosed Crystal Grotto, Twilight
 * Chronos Observatory, and the 3-Wing Heartwood Crown Cathedral) to verify zero
 * monotonic GPU geometry or texture leaks across repeated transitions.
 *
 * Usage in DevTools Console: `await runGpuLeakStressTest(3)`
 *
 * @param {GameEngine} engine
 * @param {SanctuaryPolishController} polish
 * @param {number} [cycles=2]
 * @returns {Promise<{ passed: boolean, samples: object[], netGeoDelta: number, netTexDelta: number }>}
 */
async function runGpuLeakStressTest(engine, polish, cycles = 2) {
  const safeCycles = Math.max(1, Math.min(8, Math.floor(Number(cycles) || 2)));
  const testZones = [3, 9, 12, 18];
  const samples = [];

  prepareForAutomatedAudit(polish);
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }

  const ephemeral = engine.saveSystem.enterShowcaseMode(testZones[0], { allowBreakoutTitle: false });

  // Warm up shader programs & shared textures on Cycle 0 baseline
  for (let i = 0; i < testZones.length; i++) {
    engine.world.loadFromZone(testZones[i], ephemeral);
    await waitAnimationFrames(2);
  }
  engine.world.loadFromZone(testZones[0], ephemeral);
  await waitAnimationFrames(3);

  const baselineGeo = engine.renderer.info.memory.geometries;
  const baselineTex = engine.renderer.info.memory.textures;
  engine.profiler.captureGpuBaseline(engine.renderer);

  for (let c = 1; c <= safeCycles; c++) {
    for (let i = 0; i < testZones.length; i++) {
      const zIdx = testZones[i];
      engine.world.loadFromZone(zIdx, ephemeral);
      await waitAnimationFrames(2);
    }
    engine.world.loadFromZone(testZones[0], ephemeral);
    await waitAnimationFrames(3);

    const mem = engine.renderer.info.memory;
    samples.push({
      Cycle: c,
      Geometries: mem.geometries,
      GeoDelta: mem.geometries - baselineGeo,
      Textures: mem.textures,
      TexDelta: mem.textures - baselineTex,
      Programs: engine.renderer.info.programs ? engine.renderer.info.programs.length : 0,
    });
  }

  engine.returnToMainMenu();
  await waitAnimationFrames(2);

  const last = samples[samples.length - 1] || { GeoDelta: 0, TexDelta: 0 };
  const passed = Math.abs(last.GeoDelta) <= 4 && Math.abs(last.TexDelta) <= 2;

  console.group(`[VERDANT RIFT GPU LEAK AUDIT] ${passed ? 'PASS (Zero Leak)' : 'INVESTIGATE DELTA'}`);
  console.table(samples);
  console.groupEnd();

  return {
    passed,
    samples,
    netGeoDelta: last.GeoDelta,
    netTexDelta: last.TexDelta,
  };
}

/**
 * Prints a concise diagnostic readout of active GPU capabilities, FXAA/Bloom mode,
 * single-pass shadow cadence, DPI buffer dimensions, and F3 profiler telemetry.
 *
 * @param {GameEngine} engine
 * @returns {object}
 */
function printGraphicsReport(engine) {
  const report = {
    quality: engine.quality,
    bloomEnabled: engine.bloomEnabled,
    portalResolution: engine.portalResolution,
    devicePixelRatio: window.devicePixelRatio || 1,
    capabilities: engine.renderPipeline.getCapabilities(),
    renderMetrics: { ...engine.renderPipeline.metrics },
    postProcessMetrics: { ...engine.postProcess.metrics },
    profilerSnapshot: engine.profiler.getSnapshot(),
  };
  console.log('[VERDANT RIFT Graphics Report]', report);
  return report;
}

/**
 * @returns {boolean} true when the browser can create a WebGL2 context.
 */
function hasWebGL2() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

/** Shows a full-screen message when the game cannot start (no WebGL2). */
function showNoWebGLNotice() {
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:#07110c;color:#e8f2ea;font:16px/1.6 Inter,system-ui,sans-serif;text-align:center;padding:24px';
  box.innerHTML = '<div style="max-width:560px"><h1 style="font-family:Cinzel,serif;letter-spacing:.2em;margin:0 0 16px">VERDANT RIFT</h1>'
    + '<p>This browser cannot start the game because WebGL 2 is turned off or not supported.</p>'
    + '<p>Try a current desktop Chrome, Edge or Firefox with hardware acceleration turned on, '
    + 'or download the Windows version from the '
    + '<a style="color:#8fe3a8" href="https://github.com/shonba23/verdant-rift/releases">Releases page</a>.</p></div>';
  document.body.appendChild(box);
}

// =============================================================================
// APPLICATION BOOTSTRAP
// =============================================================================
window.addEventListener('DOMContentLoaded', () => {
  // Three.js r164 needs WebGL2. Without it, explain why instead of a dead menu.
  if (!hasWebGL2()) {
    showNoWebGLNotice();
    return;
  }

  // Install the 0%-GPU RAF Suspension Gate strictly BEFORE GameEngine starts its loop
  SanctuaryPolishController.installRafGate();

  const engine = new GameEngine();
  const polish = new SanctuaryPolishController(engine);
  engine.polish = polish;

  // Primary engine instance & commercial polish console helpers
  window.verdantRift = engine;
  window.playIntro = (opts = {}) => polish.playIntro({ enterPrologueAfter: false, ...opts });
  window.playOutro = (opts = {}) => polish.playOutro({ preview: true, ...opts });
  window.quitGame = () => polish.quitGame();

  // Developer & QA console helpers
  window.unlockAllChapters = () => engine.unlockAllChapters();
  window.warpToZone = (zoneIndex) => engine.warpToZone(zoneIndex);
  window.runQA19ZoneAudit = () => runQA19ZoneAudit(engine, polish);
  window.runGpuLeakStressTest = (cycles = 2) => runGpuLeakStressTest(engine, polish, cycles);
  window.printGraphicsReport = () => printGraphicsReport(engine);

  // Clean save flush & cinematic teardown when desktop Electron window or browser tab closes
  window.addEventListener('beforeunload', () => {
    polish.cinematic?.stopImmediate?.();
    engine.saveSystem.flushIfDirty();
  });
});