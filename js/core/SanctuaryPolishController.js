import * as THREE from 'three';
import * as CONSTANTS from './Constants.js';
import { CinematicAudioEngine } from './CinematicAudioEngine.js';
import { CinematicDirector } from './CinematicDirector.js';
import { SanctuaryPolishUI } from '../ui/SanctuaryPolishUI.js';

const JOURNEY_COMPLETE_KEY = 'verdant_rift_journey_complete_v64';
const FALLBACK_EYE_HEIGHT = 1.65;
const HAND_RISE_DURATION = 0.85;
const HANDOFF_PAUSE_GRACE_MS = 750;

const TOTAL_ZONES = CONSTANTS.TOTAL_ZONES ?? 19;
const TOTAL_LORE_ECHOES = CONSTANTS.TOTAL_LORE_ECHOES ?? 16;
const WORLD_MAP = CONSTANTS.WORLD_MAP || [];

/**
 * Verdant Rift v6.4 — Boot-Safe Polish, Zone-0 Reset & Seamless Handoff Controller
 * (`SanctuaryPolishController`).
 *
 * Wired directly to verified `GameEngine` and `SaveSystem` APIs:
 *  1. Clean Startup & Save Sanitization:
 *     - Lands cleanly on Main Menu without unclicked autoplay; sanitizes any corrupt or
 *       out-of-range persisted `activeZoneIndex` strictly back to Zone 0 (`P1`).
 *     - Guards `window.showcaseShot(...)` so preview shots never alter `localStorage`.
 *  2. Authentic Real-World Intro -> Live Zone 0 (`P1`) Swap:
 *     - Allows `EnvironmentDirector.update()` to run freely during Shots 1–2 so the real
 *       sunlit Chapter I ruins render with full authentic canopy light, clouds, and god-rays.
 *     - Guards `world.loadMenuShowcase()` during active cinematics and unlocked handoffs so
 *       async GLB callbacks never reload Zone 3 (`C1A`) over Zone 0 (`P1`).
 *     - On `New Journey`, exits Showcase Mode, calls `saveSystem.resetJourney()` +
 *       `saveSystem.setActiveZone(0)`, and loads live Zone 0 (`P1`).
 *  3. Pause-Menu-Free Handoff & Late `RiftHand` Reveal:
 *     - Prevents asynchronous browser `pointerlockchange` drops (such as pressing `[ESC]` to
 *       skip the intro) from popping up the Pause Menu (`TRIAL I: FIRST SPARK`) over the
 *       opening `P1` frame; gracefully holds the clean live view with the `"Click anywhere to
 *       take control"` whisper until clicked.
 *     - Keeps `player.gun` (`RiftHand`) hidden throughout the intro and rises it smoothly
 *       into its native idle pose over `0.85s` once live gameplay control unlocks.
 *  4. Grand Finale Outro + Journey Summary + Credits & Graceful Desktop/Browser Shutdown.
 */
export class SanctuaryPolishController {
  // --- Static RAF Suspension Gate (installed in js/main.js before GameEngine boots) ---
  static _rafGateInstalled = false;
  static _rafSuspended = false;
  static _origRAF = null;
  static _origCAF = null;
  static _nextFakeHandle = 900000;
  static _parkedRafMap = new Map();

  static installRafGate() {
    if (this._rafGateInstalled || typeof window === 'undefined') return;
    this._rafGateInstalled = true;
    this._origRAF = window.requestAnimationFrame.bind(window);
    this._origCAF = window.cancelAnimationFrame.bind(window);

    window.requestAnimationFrame = (cb) => {
      if (!SanctuaryPolishController._rafSuspended) {
        return SanctuaryPolishController._origRAF(cb);
      }
      const id = SanctuaryPolishController._nextFakeHandle++;
      SanctuaryPolishController._parkedRafMap.set(id, cb);
      return id;
    };

    window.cancelAnimationFrame = (id) => {
      if (SanctuaryPolishController._parkedRafMap.has(id)) {
        SanctuaryPolishController._parkedRafMap.delete(id);
        return;
      }
      SanctuaryPolishController._origCAF(id);
    };
  }

  static suspendRenderLoop() {
    this.installRafGate();
    this._rafSuspended = true;
  }

  static resumeRenderLoop() {
    if (!this._rafSuspended) return;
    this._rafSuspended = false;
    if (!this._origRAF) return;
    const queued = Array.from(this._parkedRafMap.values());
    this._parkedRafMap.clear();
    for (let i = 0; i < queued.length; i++) {
      this._origRAF(queued[i]);
    }
  }

  /**
   * @param {import('./GameEngine.js').GameEngine} engine
   */
  constructor(engine) {
    this.engine = engine;
    this._styleEl = null;
    this._isShuttingDown = false;
    this._fadeTimer = null;
    this._outroTriggeredThisRun = false;
    this._lastCinematicTickMs = 0;
    this._savedAudioVolumes = null;

    // Seamless intro handoff, pause-guard & post-handoff RiftHand rise state
    this._introSession = null;
    this._awaitingControlWhisper = false;
    this._handoffGraceUntilMs = 0;
    this._lastIntroEscMs = 0;
    this._handRiseElapsed = -1; // -1 = inactive, 0..HAND_RISE_DURATION = rising cleanly into idle
    this._handSavedStates = [];
    this._handOverrideActive = false;

    // Restore callbacks for hooked engine methods
    this._restorePostRender = null;
    this._restoreGlRender = null;
    this._restoreReturnToMenu = null;
    this._restoreLoadMenuShowcase = null;
    this._restoreShowcaseShot = null;

    // Pre-allocated scratch vectors (zero per-frame heap allocations)
    this._coreAnchor = new THREE.Vector3(0, 0, -22.0);
    this._stageOriginScratch = new THREE.Vector3(0, 0, 0);
    this._eyeScratch = new THREE.Vector3(0, FALLBACK_EYE_HEIGHT, -2.6);
    this._spawnPosScratch = new THREE.Vector3(0, 0.1, -2.6);

    // 1. Sanitize any corrupt/out-of-range persisted save data strictly back to Zone 0 (P1)
    this._sanitizePersistedSaveOnBoot();

    // 2. Attach warm Web Audio cinematic cues onto `engine.audio`
    this.cinematicAudio = CinematicAudioEngine.attach(engine.audio);

    // 3. Initialize CinematicDirector with live engine subsystems
    this.cinematic = new CinematicDirector({
      scene: engine.scene,
      camera: engine.camera,
      environment: engine.environment,
      audio: engine.audio,
      music: engine.music,
      voice: engine.voice,
      renderPipeline: engine.renderPipeline,
    });

    // 4. Initialize Non-Destructive Menu Polish, Quit Modal & Resting Curtain UI
    this.polishUI = new SanctuaryPolishUI({
      onReplayIntro: () => {
        this.engine._unlockAllAudio?.();
        this.playIntro({ enterPrologueAfter: false, isReplay: true });
      },
      onReturnToMenu: () => this._handleReturnToMenu(),
      onConfirmQuit: () => this.quitGame(),
      onWakeFromRest: () => this.wakeFromRest(),
      onUIClick: () => this.engine.audio?.play?.('ui_click'),
    });

    this._injectCinematicVisibilityStyles();
    this._installEngineHooks();
    this._guardShowcaseShotStorage();
    this._bindMenuInterceptors();

    this._refreshCompletionBadge();
  }

  // ===========================================================================
  // BOOT SAVE SANITIZATION & REAL SAVESYSTEM INTEGRATION
  // ===========================================================================
  _getZone0Meta() {
    return WORLD_MAP[0] || {
      index: 0,
      code: 'P1',
      mood: 'prologue',
      wayshrineId: 'ws_p1',
    };
  }

  _getRealJourney() {
    const ss = this.engine.saveSystem;
    if (!ss) return null;
    if (typeof ss.getRealJourney === 'function') return ss.getRealJourney();
    if (typeof ss.getActiveJourney === 'function') return ss.getActiveJourney();
    return ss._journey || null;
  }

  _sanitizePersistedSaveOnBoot() {
    const ss = this.engine.saveSystem;
    const journey = this._getRealJourney();
    if (!journey || typeof journey !== 'object') return;

    const meta0 = this._getZone0Meta();
    const idx = Number(journey.activeZoneIndex);
    const invalidIndex = !Number.isInteger(idx) || idx < 0 || idx >= TOTAL_ZONES;

    if (invalidIndex) {
      journey.activeZoneIndex = 0;
      journey.activeWayshrineId = meta0.wayshrineId;
      if (!Array.isArray(journey.unlockedZones) || !journey.unlockedZones.includes(0)) {
        journey.unlockedZones = [0];
      }
      if (!Array.isArray(journey.litWayshrines)) {
        journey.litWayshrines = [];
      }
      try {
        ss?.save?.();
        this.engine._syncUIJourney?.();
      } catch (_) {
        // Ignore storage restrictions
      }
    }
  }

  /**
   * Ensures `window.showcaseShot(...)` never alters `localStorage` or the saved starting zone.
   */
  _guardShowcaseShotStorage() {
    if (typeof window === 'undefined' || typeof window.showcaseShot !== 'function') return;
    const origShowcaseShot = window.showcaseShot;
    window.showcaseShot = (...args) => {
      const snapshot = new Map();
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k) snapshot.set(k, localStorage.getItem(k));
        }
      } catch (_) {
        // Ignore storage read failure
      }

      const result = origShowcaseShot(...args);

      try {
        for (const [k, v] of snapshot.entries()) {
          if (localStorage.getItem(k) !== v) {
            localStorage.setItem(k, v);
          }
        }
      } catch (_) {
        // Ignore storage restore failure
      }
      return result;
    };
    this._restoreShowcaseShot = () => {
      window.showcaseShot = origShowcaseShot;
    };
  }

  /**
   * Cleanly exits Showcase Mode, calls `SaveSystem.resetJourney()`, sets active zone strictly
   * to `0` (`P1`), syncs the Main Menu UI, and returns the fresh real journey object.
   *
   * @returns {object|null}
   */
  _resetRealSaveToZone0() {
    const ss = this.engine.saveSystem;
    if (!ss) return null;

    ss.exitShowcaseMode?.();
    if (typeof ss.resetJourney === 'function') {
      ss.resetJourney();
    }
    if (typeof ss.setActiveZone === 'function') {
      ss.setActiveZone(0);
    }

    const journey = this._getRealJourney();
    if (journey) {
      const meta0 = this._getZone0Meta();
      journey.activeZoneIndex = 0;
      journey.activeWayshrineId = meta0.wayshrineId;
      if (!Array.isArray(journey.unlockedZones) || !journey.unlockedZones.includes(0)) {
        journey.unlockedZones = [0];
      }
    }

    try {
      ss.save?.();
      this.engine._syncUIJourney?.();
    } catch (_) {
      // Ignore storage errors
    }

    return journey;
  }

  _resolveEyeHeight() {
    const raw =
      this.engine.player?.eyeHeight ??
      CONSTANTS.PHYSICS?.PLAYER_EYE_HEIGHT ??
      CONSTANTS.PHYSICS?.EYE_HEIGHT ??
      FALLBACK_EYE_HEIGHT;
    return Number.isFinite(raw) && raw > 0.5 && raw < 3.0 ? raw : FALLBACK_EYE_HEIGHT;
  }

  _resolveSavedFov() {
    const candidates = [
      this.engine.fov,
      this.engine.baseFov,
      this.engine.camera?.fov,
    ];
    for (let i = 0; i < candidates.length; i++) {
      const v = Number(candidates[i]);
      if (Number.isFinite(v) && v >= 50 && v <= 120) return v;
    }
    return 75;
  }

  _injectCinematicVisibilityStyles() {
    if (document.getElementById('vr-polish-visibility-styles')) return;
    const style = document.createElement('style');
    style.id = 'vr-polish-visibility-styles';
    style.textContent = `
      body.vr-cinematic-playing > *:not(canvas):not(#vr-cinematic-root):not(#vr-control-whisper):not(#vr-quit-modal):not(#vr-resting-curtain):not([id*="profiler"]):not([id*="diag"]) {
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      body.vr-cinematic-playing.vr-hud-fading #hud,
      body.vr-cinematic-playing.vr-hud-fading #game-hud,
      body.vr-cinematic-playing.vr-hud-fading #crosshair,
      body.vr-cinematic-playing.vr-hud-fading .hud,
      body.vr-cinematic-playing.vr-hud-fading .crosshair {
        visibility: visible !important;
        opacity: var(--vr-hud-opacity, 0) !important;
      }
      body.vr-resting-active > *:not(#vr-resting-curtain) {
        pointer-events: none !important;
      }
    `;
    document.head.appendChild(style);
    this._styleEl = style;
  }

  _installEngineHooks() {
    const engine = this.engine;
    const self = this;

    // Hook 0: Prevent async `assets.onModelsReady()` from calling `world.loadMenuShowcase()`
    // while an intro or unlocked handoff is active (prevents bounce back to Zone 3!)
    if (engine.world && typeof engine.world.loadMenuShowcase === 'function') {
      const origLoadMenuShowcase = engine.world.loadMenuShowcase.bind(engine.world);
      engine.world.loadMenuShowcase = function wrappedLoadMenuShowcase(...args) {
        if (self.cinematic.active || self._awaitingControlWhisper) {
          return;
        }
        return origLoadMenuShowcase(...args);
      };
      this._restoreLoadMenuShowcase = () => {
        engine.world.loadMenuShowcase = origLoadMenuShowcase;
      };
    }

    const runPreRenderTick = () => {
      const now = performance.now();
      const rawMs = this._lastCinematicTickMs > 0 ? now - this._lastCinematicTickMs : 16.67;
      if (rawMs < 2.0) return;
      this._lastCinematicTickMs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawMs * 0.001));

      if (this.cinematic.active) {
        this.cinematic.update(dt);
        engine.camera.updateMatrixWorld(true);

        if (engine.environment) {
          engine.environment.syncSkyPosition(engine.camera.position);
          if (this.cinematic.mode === 'outro' && engine.environment.sunLight) {
            const targetSun = 3.25;
            engine.environment.sunLight.intensity +=
              (targetSun - engine.environment.sunLight.intensity) * Math.min(1, dt * 1.4);
          }
        }
      } else if (this._awaitingControlWhisper) {
        // Hold exact settled P1 spawn view cleanly while waiting for the first click
        this.cinematic.snapCameraToAwakeningTarget();
        if (engine.environment) {
          engine.environment.syncSkyPosition(engine.camera.position);
        }
      } else if (!this._isShuttingDown) {
        this._checkHeartwoodFinaleTrigger();
      }

      // Advance post-handoff RiftHand rise smoothly over HAND_RISE_DURATION seconds
      if (this._handRiseElapsed >= 0) {
        this._handRiseElapsed += dt;
        if (this._handRiseElapsed >= HAND_RISE_DURATION) {
          this._handRiseElapsed = -1;
        }
      }
    };

    // Hook 1: PostProcessStack.render (High & Medium quality presets)
    if (engine.postProcess && typeof engine.postProcess.render === 'function') {
      const origPostRender = engine.postProcess.render.bind(engine.postProcess);
      engine.postProcess.render = function wrappedPostRender(...args) {
        runPreRenderTick();
        self._applyGunRiseOffset();
        try {
          return origPostRender(...args);
        } finally {
          self._restoreGunRiseOffset();
        }
      };
      this._restorePostRender = () => {
        engine.postProcess.render = origPostRender;
      };
    }

    // Hook 2: WebGLRenderer.render (direct Performance bypass path)
    if (engine.renderer && typeof engine.renderer.render === 'function') {
      const origGlRender = engine.renderer.render.bind(engine.renderer);
      engine.renderer.render = function wrappedGlRender(scene, camera, ...rest) {
        const isMainScene = scene === engine.scene && camera === engine.camera;
        const isGunScene = Boolean(engine.player?.gun?.scene && scene === engine.player.gun.scene);
        const isDirectMainPass = isMainScene && !engine.postProcess?.isActive?.();

        if (isDirectMainPass) {
          runPreRenderTick();
        }
        if (isGunScene && !engine.postProcess?.isActive?.()) {
          self._applyGunRiseOffset();
        }

        try {
          return origGlRender(scene, camera, ...rest);
        } finally {
          if (isGunScene && !engine.postProcess?.isActive?.()) {
            self._restoreGunRiseOffset();
          }
        }
      };
      this._restoreGlRender = () => {
        engine.renderer.render = origGlRender;
      };
    }

    // Hook 3: Keep Main Menu badge & injected buttons synced on returnToMainMenu
    if (typeof engine.returnToMainMenu === 'function') {
      const origReturn = engine.returnToMainMenu.bind(engine);
      engine.returnToMainMenu = function wrappedReturnToMenu(...args) {
        self._outroTriggeredThisRun = false;
        self._clearAwaitingControlWhisper();
        self._handoffGraceUntilMs = 0;
        self._handRiseElapsed = -1;
        const result = origReturn(...args);
        self.polishUI.ensureInjected();
        self._refreshCompletionBadge();
        return result;
      };
      this._restoreReturnToMenu = () => {
        engine.returnToMainMenu = origReturn;
      };
    }
  }

  _applyGunRiseOffset() {
    this._handOverrideActive = false;
    this._handSavedStates.length = 0;
    if (this._handRiseElapsed < 0) return;

    const gunScene = this.engine.player?.gun?.scene;
    if (!gunScene || !Array.isArray(gunScene.children)) return;

    const u = Math.max(0, Math.min(1, this._handRiseElapsed / HAND_RISE_DURATION));
    const smooth = u * u * u * (u * (u * 6 - 15) + 10);
    const rem = 1.0 - smooth;

    this._handOverrideActive = true;
    for (let i = 0; i < gunScene.children.length; i++) {
      const ch = gunScene.children[i];
      if (!ch || ch.isLight || ch.isCamera) continue;
      this._handSavedStates.push({
        obj: ch,
        py: ch.position.y,
        pz: ch.position.z,
        rx: ch.rotation.x,
      });
      ch.position.y -= rem * 0.44;
      ch.position.z += rem * 0.14;
      ch.rotation.x -= rem * 0.30;
    }
  }

  _restoreGunRiseOffset() {
    if (!this._handOverrideActive) return;
    for (let i = 0; i < this._handSavedStates.length; i++) {
      const s = this._handSavedStates[i];
      s.obj.position.y = s.py;
      s.obj.position.z = s.pz;
      s.obj.rotation.x = s.rx;
    }
    this._handSavedStates.length = 0;
    this._handOverrideActive = false;
  }

  _bindMenuInterceptors() {
    this._onDocumentClickCapture = (e) => {
      if (this.cinematic.active || this._isShuttingDown) return;
      const btn = e.target?.closest?.('button');
      if (!btn || btn.id?.startsWith('vr-')) return;

      const label = (btn.textContent || '').trim().toLowerCase();
      if (
        label === 'new journey' ||
        label === 'begin journey' ||
        label === 'start new journey'
      ) {
        const inModal = btn.closest('#vr-quit-modal, .modal, [role="dialog"]');
        if (inModal) return;

        e.preventDefault();
        e.stopImmediatePropagation();

        // Unlock Web Audio & Voice cleanly inside the real user click gesture
        this.engine._unlockAllAudio?.();
        this.playIntro({ enterPrologueAfter: true });
      }
    };

    // Track `[ESC]` presses during the intro so async PointerLock drops on ESC-skip
    // never trigger GameEngine's Pause Menu popup right on top of P1!
    this._onKeyDownCapture = (e) => {
      if (e.code === 'Escape' && this.cinematic.active) {
        this._lastIntroEscMs = performance.now();
      }
    };

    // Guard GameEngine._onPointerLockChange during active cinematics, the post-handoff
    // grace window, and the unlocked-handoff whisper state
    this._onPointerLockChangeCapture = (e) => {
      const lockedToCanvas = document.pointerLockElement === this.engine.canvas;

      if (this.cinematic.active) {
        e.stopImmediatePropagation();
        return;
      }

      if (this._awaitingControlWhisper) {
        if (lockedToCanvas) {
          e.stopImmediatePropagation();
          this._clearAwaitingControlWhisper();
          this._activateLiveGameplay();
        } else {
          e.stopImmediatePropagation();
        }
        return;
      }

      // If the browser drops PointerLock asynchronously right after an intro skip/handoff,
      // catch it silently and show the clean control whisper instead of popping up Pause!
      if (!lockedToCanvas && performance.now() < this._handoffGraceUntilMs) {
        e.stopImmediatePropagation();
        this._enterAwaitingControlWhisper();
      }
    };

    this._onKeyDownPassive = (e) => {
      if (e.code === 'Escape' && !this.cinematic.active && !this.polishUI.isResting()) {
        if (this._awaitingControlWhisper) {
          this._clearAwaitingControlWhisper();
          this._introSession = null;
          this.engine.returnToMainMenu?.();
        }
        setTimeout(() => this.polishUI.ensureInjected(), 30);
      }
    };

    document.addEventListener('click', this._onDocumentClickCapture, true);
    window.addEventListener('keydown', this._onKeyDownCapture, true);
    document.addEventListener('pointerlockchange', this._onPointerLockChangeCapture, true);
    window.addEventListener('keydown', this._onKeyDownPassive, false);
  }

  _requestCanvasPointerLock() {
    const canvas = this.engine.canvas || this.engine.renderer?.domElement;
    if (!canvas || document.pointerLockElement === canvas) return;
    if (typeof canvas.requestPointerLock !== 'function') return;
    try {
      const maybePromise = canvas.requestPointerLock();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch (_) {
      // Safe fallback when invoked outside a user gesture
    }
  }

  _getReducedMotion() {
    return Boolean(this.engine.reducedMotion);
  }

  _readSaveTelemetry() {
    const raw = this._getRealJourney() || {};
    const flags = raw.storyFlags || {};

    let journeyTimeSec = Number(raw.journeyTimeSec ?? 0);
    if (!Number.isFinite(journeyTimeSec) || journeyTimeSec < 0) journeyTimeSec = 0;

    let riftsCast = Number(raw.riftsCast ?? 0);
    if (!Number.isFinite(riftsCast) || riftsCast < 0) riftsCast = 0;

    const wsArr = raw.litWayshrines || raw.unlockedWayshrines || null;
    let wayshrinesCount = Array.isArray(wsArr) ? wsArr.length : 0;
    wayshrinesCount = Math.min(TOTAL_ZONES, Math.max(0, wayshrinesCount));

    const loreArr = raw.discoveredLore || null;
    let discoveredLoreCount = Array.isArray(loreArr) ? loreArr.length : 0;
    discoveredLoreCount = Math.min(TOTAL_LORE_ECHOES, Math.max(0, discoveredLoreCount));

    let lsComplete = false;
    try {
      lsComplete = localStorage.getItem(JOURNEY_COMPLETE_KEY) === '1';
    } catch (_) {
      lsComplete = false;
    }

    const heartwoodAwakened = Boolean(flags.heartwoodAwakened || lsComplete);

    return {
      journeyTimeSec,
      riftsCast,
      wayshrinesCount,
      discoveredLoreCount,
      heartwoodAwakened,
    };
  }

  _persistJourneyComplete() {
    try {
      localStorage.setItem(JOURNEY_COMPLETE_KEY, '1');
    } catch (_) {
      // Ignore storage failures
    }

    this.engine.saveSystem?.recordJourneyComplete?.();
    this._refreshCompletionBadge();
  }

  _refreshCompletionBadge() {
    const telemetry = this._readSaveTelemetry();
    this.polishUI.syncCompletionBadge(telemetry.heartwoodAwakened);
  }

  _checkHeartwoodFinaleTrigger() {
    if (this._outroTriggeredThisRun) return;
    const activeZone = this.engine.world?.activeZone;
    if (!activeZone || activeZone.zoneIndex !== 18) return;

    const core = activeZone.heartwoodCore;
    if (!core) return;

    const awakened = Boolean(
      core.awakened ||
      core.isAwakened ||
      core.activated ||
      core.completed ||
      core.triggered ||
      core.finaleTriggered
    );
    if (!awakened) return;

    this._outroTriggeredThisRun = true;
    this.playOutro({ preview: false });
  }

  // ===========================================================================
  // ZONE 3 INTRO STAGE -> STRICT ZONE 0 (P1) SWAP & PAUSE-FREE GAMEPLAY HANDOFF
  // ===========================================================================
  _prepareZone3IntroStage() {
    const ss = this.engine.saveSystem;
    const active = this.engine.world?.activeZone;
    if (!active || active.zoneIndex !== 3) {
      if (ss && typeof ss.enterShowcaseMode === 'function') {
        const eph = ss.enterShowcaseMode(3, { allowBreakoutTitle: false });
        this.engine.world?.loadFromZone?.(3, eph);
      }
    }

    const z3 = this.engine.world?.activeZone;
    if (z3 && z3.group) {
      z3.group.visible = true;
    }
    if (z3 && z3.origin) {
      this._stageOriginScratch.copy(z3.origin);
    } else {
      this._stageOriginScratch.set(0, 0, 0);
    }
  }

  /**
   * Loads live playable Zone 0 (`P1`) inside the warm sunlit dissolve peak (8.65s)
   * or immediately on Skip.
   */
  _revealLiveZone0(session) {
    if (!session || session.zone0Revealed) return;
    session.zone0Revealed = true;

    const engine = this.engine;
    const ss = engine.saveSystem;
    const meta0 = this._getZone0Meta();

    // Suppress Zone 0's arrival voice quote during the dissolve swap so Shot 3 stays clean
    const voice = engine.voice;
    const origSpeak = voice && typeof voice.speak === 'function' ? voice.speak : null;
    if (origSpeak) {
      voice.speak = () => {};
    }

    try {
      if (session.enterPrologueAfter) {
        const freshJourney = this._resetRealSaveToZone0();
        engine.world.loadFromZone(0, freshJourney);
      } else if (ss && typeof ss.enterShowcaseMode === 'function') {
        const ephemeral = ss.enterShowcaseMode(0, { allowBreakoutTitle: false });
        engine.world.loadFromZone(0, ephemeral);
      } else {
        engine.world.loadFromZone(0, this._getRealJourney());
      }
    } finally {
      if (origSpeak) {
        voice.speak = origSpeak;
      }
    }

    const z0 = engine.world?.activeZone;
    if (z0 && z0.group) {
      z0.group.visible = true;
      session.zone0Ref = z0;
    }

    // Query exact Zone 0 spawn position, yaw, eyeHeight, and saved FOV directly from Zone 0
    const eyeHeight = this._resolveEyeHeight();
    if (z0 && z0.spawnPos) {
      this._spawnPosScratch.copy(z0.spawnPos);
    } else {
      this._spawnPosScratch.set(0, 0.1, -2.6);
    }
    const targetYaw = Number.isFinite(z0?.spawnYaw) ? z0.spawnYaw : 0;
    const targetFov = this._resolveSavedFov();

    this._eyeScratch.set(
      this._spawnPosScratch.x,
      this._spawnPosScratch.y + eyeHeight,
      this._spawnPosScratch.z
    );

    session.targetYaw = targetYaw;
    session.targetPitch = 0;
    session.targetFov = targetFov;

    if (engine.player && typeof engine.player.setSpawn === 'function') {
      engine.player.setSpawn(this._spawnPosScratch, targetYaw);
      engine.player.pitch = 0;
      if ('_targetPitch' in engine.player) engine.player._targetPitch = 0;
    }
    if (engine._prevPlayerPos && engine.player?.position) {
      engine._prevPlayerPos.copy(engine.player.position);
    }

    this.cinematic.setAwakeningTarget(this._eyeScratch, targetYaw, 0, targetFov);

    // Apply Prologue Dawn Mist biome & crisp sun shadows cleanly behind the warm dissolve
    if (engine.environment?.skyDome) {
      engine.environment.skyDome.visible = true;
    }
    engine._applyBiomeMood?.(meta0.mood || 'prologue', true);
    engine.renderPipeline?.invalidateShadowMap?.();
    engine.environment?.update?.(
      0.016,
      0,
      this._eyeScratch,
      this._getReducedMotion(),
      engine.world?.textures || null
    );

    try {
      engine.renderer?.compile?.(engine.scene, engine.camera);
    } catch (_) {
      // Safe fallback
    }
  }

  /**
   * Holds the clean live settled Zone 0 (`P1`) frame with HUD visible (and Pause Menu
   * suppressed) while showing the subtle `"Click anywhere to take control"` whisper.
   */
  _enterAwaitingControlWhisper() {
    const engine = this.engine;
    const menuState = CONSTANTS.GAME_STATE?.MENU ?? 'MENU';
    if (typeof engine.setState === 'function') {
      engine.setState(menuState);
    } else {
      engine.state = menuState;
    }

    // Keep gameplay HUD visible and ensure neither Main Menu nor Pause Menu is shown
    engine.ui?.hidePause?.();
    engine.ui?.showHUD?.();
    engine.input?.clearTransient?.();
    this._handRiseElapsed = -1;
    this.cinematic.snapCameraToAwakeningTarget();

    this._awaitingControlWhisper = true;
    this.cinematic.showControlWhisper(() => {
      this._clearAwaitingControlWhisper();
      this._activateLiveGameplay();
      this._requestCanvasPointerLock();
    });
  }

  /**
   * Unlocks full live gameplay in Zone 0 (`P1`) with exact spawn alignment, active HUD,
   * working WASD + Mouse Look + Rift casting, and smooth `0.85s` RiftHand rise.
   */
  _activateLiveGameplay() {
    const engine = this.engine;
    const session = this._introSession;
    const targetYaw = session ? session.targetYaw : 0;

    if (engine.player && typeof engine.player.setSpawn === 'function') {
      engine.player.setSpawn(this._spawnPosScratch, targetYaw);
      engine.player.pitch = 0;
      if ('_targetPitch' in engine.player) engine.player._targetPitch = 0;
      engine.player.syncCamera?.();
    }
    if (engine._prevPlayerPos && engine.player?.position) {
      engine._prevPlayerPos.copy(engine.player.position);
    }
    this.cinematic.snapCameraToAwakeningTarget();

    // Clear any buffered ESC/pause input before flipping into GAME_STATE.PLAYING
    engine.input?.clearTransient?.();
    const playingState = CONSTANTS.GAME_STATE?.PLAYING ?? 'PLAYING';
    if (typeof engine.setState === 'function') {
      engine.setState(playingState);
    } else {
      engine.state = playingState;
    }
    engine.ui?.hidePause?.();
    engine.ui?.showHUD?.();

    // Start smooth 0.85s RiftHand rise from bottom of screen into exact native idle pose
    this._handRiseElapsed = 0;
    this._introSession = null;
  }

  _setHudCrosshairOpacity(alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    document.body.classList.add('vr-hud-fading');
    document.documentElement.style.setProperty('--vr-hud-opacity', a.toFixed(3));
  }

  _clearHudCrosshairFade() {
    document.body.classList.remove('vr-hud-fading');
    document.documentElement.style.removeProperty('--vr-hud-opacity');
  }

  _clearAwaitingControlWhisper() {
    this._awaitingControlWhisper = false;
    this.cinematic.hideControlWhisper();
  }

  _handleReturnToMenu() {
    this.polishUI.hideQuitConfirmation();
    this._clearAwaitingControlWhisper();
    this._handoffGraceUntilMs = 0;
    this.cinematic.stopImmediate();
    this._handRiseElapsed = -1;
    this._clearHudCrosshairFade();
    this._introSession = null;
    document.body.classList.remove('vr-cinematic-playing');
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    if (typeof this.engine.returnToMainMenu === 'function') {
      this.engine.returnToMainMenu();
    }
  }

  /**
   * Plays the clean 3-Shot Real-World Opening Intro Sequence (13.5s) ending directly
   * inside playable Zone 0 (`P1`).
   *
   * @param {object} [opts]
   * @param {boolean} [opts.enterPrologueAfter=false] True on New Journey (resets real save to Zone 0)
   * @param {boolean} [opts.isReplay=false] True on Main Menu `Replay Intro` (non-destructive)
   */
  playIntro(opts = {}) {
    if (this._isShuttingDown) return;

    this._clearAwaitingControlWhisper();
    this._clearHudCrosshairFade();
    this._handoffGraceUntilMs = 0;
    this._lastIntroEscMs = 0;
    this._handRiseElapsed = -1;

    const enterPrologueAfter = Boolean(opts.enterPrologueAfter);
    const isReplay = Boolean(opts.isReplay);

    // Keep GameEngine in GAME_STATE.MENU throughout the intro so player.gun stays hidden
    // and gameplay physics/inputs never run prematurely during Shots 1–2
    const menuState = CONSTANTS.GAME_STATE?.MENU ?? 'MENU';
    if (typeof this.engine.setState === 'function') {
      this.engine.setState(menuState);
    }

    const session = {
      enterPrologueAfter,
      isReplay,
      zone0Revealed: false,
      zone0Ref: null,
      targetYaw: 0,
      targetPitch: 0,
      targetFov: this._resolveSavedFov(),
    };
    this._introSession = session;

    // 1. Mount Zone 3 (C1A) sunlit ruins inside Showcase Mode for Shots 1–2
    this._prepareZone3IntroStage();

    document.body.classList.add('vr-cinematic-playing');
    this._lastCinematicTickMs = performance.now();

    // 2. Start the 3-Shot Intro BEFORE requesting PointerLock so our capture listener cleanly
    //    holds GameEngine in MENU while acquiring PointerLock inside the user click gesture
    this.cinematic.startIntro({
      reducedMotion: this._getReducedMotion(),
      stageOrigin: this._stageOriginScratch,

      onRevealZone0: () => {
        this._revealLiveZone0(session);
      },

      onHandMelt: () => {
        // Hand stays hidden until live PLAYING activates at handoff, then rises over 0.85s
      },

      onCrosshairFade: (progress01) => {
        this._setHudCrosshairOpacity(progress01);
      },

      onChromaticPulse: (strength01) => {
        const pp = this.engine.postProcess;
        if (pp && typeof pp.setChromaticBoost === 'function') {
          pp.setChromaticBoost(strength01);
        }
      },

      onComplete: (info = { skipped: false, revealed: false }) => {
        this._clearHudCrosshairFade();
        document.body.classList.remove('vr-cinematic-playing');
        this.engine.input?.clearTransient?.();

        // Guarantee Zone 0 (P1) is mounted & synced even if skipped early
        if (!session.zone0Revealed) {
          this._revealLiveZone0(session);
        }

        const now = performance.now();
        this._handoffGraceUntilMs = now + HANDOFF_PAUSE_GRACE_MS;

        // If skipped via `[ESC]`, browsers release PointerLock asynchronously right after
        // keydown — route directly to the clean control whisper so Pause never flashes!
        const skippedViaEsc = Boolean(info.skipped && (now - this._lastIntroEscMs) < 900);
        const hasLiveLock = document.pointerLockElement === this.engine.canvas;

        if (hasLiveLock && !skippedViaEsc) {
          this._activateLiveGameplay();
          return;
        }

        this._enterAwaitingControlWhisper();
      },
    });

    // Acquire PointerLock cleanly inside the real New Journey / Replay Intro button click gesture
    if (enterPrologueAfter || isReplay) {
      this._requestCanvasPointerLock();
    }
  }

  /**
   * Plays the full Grand Finale Heartwood Awakening Outro -> Journey Summary -> Scrolling Credits.
   */
  playOutro(opts = {}) {
    if (this._isShuttingDown) return;
    const isPreview = opts.preview !== false;

    this._clearAwaitingControlWhisper();
    this._clearHudCrosshairFade();
    this._handoffGraceUntilMs = 0;
    this._handRiseElapsed = -1;
    this._introSession = null;

    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    const realStats = this._readSaveTelemetry();
    if (!isPreview) {
      realStats.wayshrinesCount = Math.max(realStats.wayshrinesCount, 1);
      this._persistJourneyComplete();
    }

    const menuState = CONSTANTS.GAME_STATE?.MENU ?? 'MENU';
    if (typeof this.engine.setState === 'function') {
      this.engine.setState(menuState);
    }

    if (this.engine.saveSystem && typeof this.engine.saveSystem.enterShowcaseMode === 'function') {
      const ephemeral = this.engine.saveSystem.enterShowcaseMode(18, { allowBreakoutTitle: false });
      this.engine.world?.loadFromZone?.(18, ephemeral);
    }

    const core = this.engine.world?.activeZone?.heartwoodCore;
    if (core && core.position) {
      this._coreAnchor.copy(core.position);
    } else if (this.engine.world?.activeZone?.origin) {
      this._coreAnchor.copy(this.engine.world.activeZone.origin).add(new THREE.Vector3(0, 0, -22.0));
    } else {
      this._coreAnchor.set(0, 0, -22.0);
    }

    document.body.classList.add('vr-cinematic-playing');
    this._lastCinematicTickMs = performance.now();

    this.cinematic.startOutro(realStats, {
      anchor: this._coreAnchor,
      reducedMotion: this._getReducedMotion(),
      onComplete: () => {
        document.body.classList.remove('vr-cinematic-playing');
        if (typeof this.engine.returnToMainMenu === 'function') {
          this.engine.returnToMainMenu();
        }
        this.polishUI.ensureInjected();
        this._refreshCompletionBadge();
      },
    });
  }

  /**
   * Executes the full commercial graceful shutdown sequence across Desktop & Browser.
   */
  quitGame() {
    if (this._isShuttingDown) return;
    this._isShuttingDown = true;

    this._clearAwaitingControlWhisper();
    this._handoffGraceUntilMs = 0;
    this.cinematic.stopImmediate();
    this._handRiseElapsed = -1;
    this._clearHudCrosshairFade();
    this._introSession = null;
    document.body.classList.remove('vr-cinematic-playing');
    this.polishUI.hideQuitConfirmation();

    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    try {
      this.engine.saveSystem?.flushIfDirty?.();
      this.engine.saveSystem?.save?.();
    } catch (_) {
      // Safe fallback
    }

    this.engine.voice?.cancel?.(true);
    this.engine.audio?.cancelIntroCues?.();

    this._fadeOutAudio(() => {
      this._suspendAudioContexts();

      if (typeof window.electronAPI?.quit === 'function') {
        try {
          window.electronAPI.quit();
          return;
        } catch (_) {
          // Fall through
        }
      }
      if (typeof window.electron?.quit === 'function') {
        try {
          window.electron.quit();
          return;
        } catch (_) {
          // Fall through
        }
      }

      try {
        window.close();
      } catch (_) {
        // Expected in standard browser tabs
      }

      document.body.classList.add('vr-resting-active');
      this.polishUI.showRestingCurtain();

      setTimeout(() => {
        if (this._isShuttingDown && this.polishUI.isResting()) {
          SanctuaryPolishController.suspendRenderLoop();
        }
      }, 220);
    });
  }

  wakeFromRest() {
    this._isShuttingDown = false;
    document.body.classList.remove('vr-resting-active');
    this.polishUI.hideRestingCurtain();

    SanctuaryPolishController.resumeRenderLoop();
    this._restoreAudioAfterRest();

    if (typeof this.engine.returnToMainMenu === 'function') {
      this.engine.returnToMainMenu();
    }
    this.polishUI.ensureInjected();
    this._refreshCompletionBadge();
  }

  _fadeOutAudio(onDone) {
    if (this._fadeTimer) {
      clearInterval(this._fadeTimer);
      this._fadeTimer = null;
    }

    const audio = this.engine.audio;
    const music = this.engine.music;

    const startAudioVol = Number(audio?.masterVolume ?? audio?.volume ?? 1.0);
    const startMusicVol = Number(music?.volume ?? music?.masterVolume ?? 0.55);
    this._savedAudioVolumes = {
      audio: Number.isFinite(startAudioVol) ? startAudioVol : 1.0,
      music: Number.isFinite(startMusicVol) ? startMusicVol : 0.55,
    };

    const steps = 10;
    const stepMs = 38;
    let step = 0;

    this._fadeTimer = setInterval(() => {
      step += 1;
      const factor = Math.max(0, 1 - step / steps);
      try {
        if (typeof audio?.setMasterVolume === 'function') audio.setMasterVolume(this._savedAudioVolumes.audio * factor);
        else if (typeof audio?.setVolume === 'function') audio.setVolume(this._savedAudioVolumes.audio * factor);

        if (typeof music?.setVolume === 'function') music.setVolume(this._savedAudioVolumes.music * factor);
      } catch (_) {
        // Safe fallback
      }

      if (step >= steps) {
        clearInterval(this._fadeTimer);
        this._fadeTimer = null;
        if (typeof onDone === 'function') onDone();
      }
    }, stepMs);
  }

  _suspendAudioContexts() {
    const contexts = [
      this.engine.audio?.ctx,
      this.engine.audio?.context,
      this.engine.music?.ctx,
      this.engine.music?.context,
    ];
    for (let i = 0; i < contexts.length; i++) {
      const ctx = contexts[i];
      if (ctx && typeof ctx.suspend === 'function' && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
    }
  }

  _restoreAudioAfterRest() {
    const contexts = [
      this.engine.audio?.ctx,
      this.engine.audio?.context,
      this.engine.music?.ctx,
      this.engine.music?.context,
    ];
    for (let i = 0; i < contexts.length; i++) {
      const ctx = contexts[i];
      if (ctx && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }

    if (this._savedAudioVolumes) {
      const audio = this.engine.audio;
      const music = this.engine.music;
      try {
        if (typeof audio?.setMasterVolume === 'function') audio.setMasterVolume(this._savedAudioVolumes.audio);
        else if (typeof audio?.setVolume === 'function') audio.setVolume(this._savedAudioVolumes.audio);

        if (typeof music?.setVolume === 'function') music.setVolume(this._savedAudioVolumes.music);
      } catch (_) {
        // Safe fallback
      }
    }
  }

  dispose() {
    if (this._fadeTimer) {
      clearInterval(this._fadeTimer);
      this._fadeTimer = null;
    }
    SanctuaryPolishController.resumeRenderLoop();
    this._clearAwaitingControlWhisper();
    this._restoreGunRiseOffset();
    this._clearHudCrosshairFade();
    this._handoffGraceUntilMs = 0;
    this._handRiseElapsed = -1;
    this._introSession = null;
    document.body.classList.remove('vr-cinematic-playing', 'vr-resting-active');

    document.removeEventListener('click', this._onDocumentClickCapture, true);
    window.removeEventListener('keydown', this._onKeyDownCapture, true);
    document.removeEventListener('pointerlockchange', this._onPointerLockChangeCapture, true);
    window.removeEventListener('keydown', this._onKeyDownPassive, false);

    if (this._restoreLoadMenuShowcase) this._restoreLoadMenuShowcase();
    if (this._restorePostRender) this._restorePostRender();
    if (this._restoreGlRender) this._restoreGlRender();
    if (this._restoreReturnToMenu) this._restoreReturnToMenu();
    if (this._restoreShowcaseShot) this._restoreShowcaseShot();

    this.cinematicAudio?.dispose?.();
    this.cinematic.dispose();
    this.polishUI.dispose();

    if (this._styleEl && this._styleEl.parentNode) {
      this._styleEl.parentNode.removeChild(this._styleEl);
    }
    this._styleEl = null;
  }
}