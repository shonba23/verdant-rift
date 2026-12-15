import * as THREE from 'three';
import {
  PHYSICS,
  GAME_STATE,
  RIFT_COLOR,
  QUALITY_PRESETS,
  PORTAL_RESOLUTIONS,
  STORAGE_KEYS,
  COMFORT_DEFAULTS,
  COLORBLIND_PALETTES,
  getActivePalette,
  WORLD_MAP,
  TOTAL_ZONES,
} from './Constants.js';
import { RenderPipeline } from './RenderPipeline.js';
import { PostProcessStack } from './PostProcessStack.js';
import { EnvironmentDirector } from './EnvironmentDirector.js';
import { SaveSystem } from './SaveSystem.js';
import { DiagnosticsProfiler } from './DiagnosticsProfiler.js';
import { InputManager } from './InputManager.js';
import { AudioManager } from './AudioManager.js';
import { MusicManager } from './MusicManager.js';
import { VoiceManager } from './VoiceManager.js';
import { AssetManager } from './AssetManager.js';
import { TextureFactory } from './TextureFactory.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { PlayerController } from '../player/PlayerController.js';
import { SylvaSpirit } from '../entities/SylvaSpirit.js';
import { WorldStreamer } from '../world/WorldStreamer.js';
import { UIManager } from '../ui/UIManager.js';

/**
 * Deterministic fixed-timestep physics constants:
 *  - 120 Hz simulation cadence ensures identical jump arcs, momentum flings, and
 *    Chronos 0.25x trajectories across 60 Hz, 120 Hz, 144 Hz, and 240 Hz monitors.
 *  - MAX_ACCUMULATOR_DT & MAX_SUBSTEPS_PER_FRAME prevent spiral-of-death lockups on tab wake.
 */
const FIXED_DT = 1 / 120;
const MAX_ACCUMULATOR_DT = 0.05;
const MAX_SUBSTEPS_PER_FRAME = 6;

const VALID_STATE_TRANSITIONS = Object.freeze({
  [GAME_STATE.MENU]: [GAME_STATE.PLAYING],
  [GAME_STATE.PLAYING]: [GAME_STATE.PAUSED, GAME_STATE.MENU, GAME_STATE.VICTORY],
  [GAME_STATE.PAUSED]: [GAME_STATE.PLAYING, GAME_STATE.MENU],
  [GAME_STATE.VICTORY]: [GAME_STATE.MENU, GAME_STATE.PLAYING],
});

const SHOWCASE_CONFIGS = Object.freeze({
  1: {
    zoneIndex: 2,
    pos: [0, 0.1, -24.2],
    yaw: 0.0,
    pitch: 0.04,
    label: 'Shot 1 — The Great Seal Breakout -> Chapter I Overlook',
  },
  2: {
    zoneIndex: 1,
    pos: [-1.4, 0.1, -3.2],
    yaw: -0.26,
    pitch: -0.06,
    label: 'Shot 2 — Live See-Through Rift & 11.4m Momentum Fling',
  },
  3: {
    zoneIndex: 12,
    pos: [-3.8, 0.1, -20.8],
    yaw: -1.18,
    pitch: -0.02,
    label: 'Shot 3 — Chronos Observatory (Freeze Time + Stalker Bloom + Prism)',
  },
});

/**
 * Lightweight zero-dependency synchronous Event Bus for decoupled engine lifecycle notifications.
 */
class EngineEventBus {
  constructor() {
    this._listeners = new Map();
  }

  on(event, handler) {
    if (typeof handler !== 'function') return () => {};
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(handler);
    return () => this.off(event, handler);
  }

  off(event, handler) {
    const set = this._listeners.get(event);
    if (set) set.delete(handler);
  }

  emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set || set.size === 0) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[VERDANT RIFT EventBus] Listener error on "${event}":`, err);
      }
    }
  }

  clear() {
    this._listeners.clear();
  }
}

/**
 * Verdant Rift v6.4 — Modular AAA Engine Orchestrator (`GameEngine`).
 *
 * Coordinates:
 *  - `RenderPipeline`      : WebGL2 capability probe, single-pass shadow cadence, DPI-synced Rift RTs.
 *  - `PostProcessStack`    : HDR MSAA/FXAA EffectComposer, depth-only ViewmodelPass, Bloom >= 1.05,
 *                            pre-output CinematicGradePass, and final single-tonemap OutputPass.
 *  - `EnvironmentDirector` : Procedural sky dome, PMREM IBL, dynamic Rift lights & biome moods.
 *  - `SaveSystem`          : Atomic v1->v2->v3 save persistence & non-destructive showcase isolation.
 *  - `DiagnosticsProfiler` : Hidden `F3` real-time FPS/1%-low/GPU-leak/validator telemetry HUD.
 *  - Fixed-Timestep Loop   : 120 Hz deterministic simulation accumulator with visual camera
 *                            interpolation, zero-drop high-refresh input carryover, and real-time
 *                            mouse/gimbal panning during `F10` 0.5x slow-motion capture.
 */
export class GameEngine {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.events = new EngineEventBus();

    // Load persisted display & comfort preferences
    // The game ships with one look: the Performance preset (shon's choice), levelled up in Constants.js.
    // Only the automated test harness (software GPU) may pick another preset.
    const testMode = localStorage.getItem(STORAGE_KEYS.TEST_MODE) === '1';
    this.quality = testMode ? (localStorage.getItem(STORAGE_KEYS.QUALITY) || 'performance') : 'performance';
    if (!QUALITY_PRESETS[this.quality]) this.quality = 'performance';

    const savedPortalRes = Number(localStorage.getItem(STORAGE_KEYS.PORTAL_RES));
    this.portalResolution = testMode && PORTAL_RESOLUTIONS.includes(savedPortalRes)
      ? savedPortalRes
      : QUALITY_PRESETS[this.quality].portalRes;

    const savedBloom = localStorage.getItem(STORAGE_KEYS.BLOOM_ENABLED);
    this.bloomEnabled = savedBloom === null ? COMFORT_DEFAULTS.bloomEnabled : savedBloom === '1';

    const savedFov = Number(localStorage.getItem(STORAGE_KEYS.FOV));
    this.baseFov = Number.isFinite(savedFov) &&
      savedFov >= COMFORT_DEFAULTS.minFov &&
      savedFov <= COMFORT_DEFAULTS.maxFov
      ? savedFov
      : COMFORT_DEFAULTS.fov;

    this.reducedMotion = localStorage.getItem(STORAGE_KEYS.REDUCED_MOTION) === '1';
    this.invertY = localStorage.getItem(STORAGE_KEYS.INVERT_Y) === '1';

    const savedCb = localStorage.getItem(STORAGE_KEYS.COLORBLIND_MODE) || COMFORT_DEFAULTS.colorblindMode;
    this.colorblindMode = COLORBLIND_PALETTES[savedCb] ? savedCb : COMFORT_DEFAULTS.colorblindMode;
    this.activePalette = getActivePalette(this.colorblindMode);

    // 1. Core Rendering, Scene & Atmospheric Subsystems
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      240
    );

    this.renderPipeline = new RenderPipeline(this.canvas, {
      fov: this.baseFov,
      portalResolution: this.portalResolution,
      quality: this.quality,
    });
    this.renderer = this.renderPipeline.renderer;

    this.environment = new EnvironmentDirector(this.scene, this.renderPipeline, {
      initialMood: 'prologue',
      palette: this.activePalette,
      riftLightsEnabled: QUALITY_PRESETS[this.quality].riftLights,
    });

    // 2. Persistence, Telemetry, Input, Audio & World Subsystems
    this.saveSystem = new SaveSystem();
    this.profiler = new DiagnosticsProfiler({ bindHotkey: true, startVisible: false });

    this.input = new InputManager(this.canvas);
    this.audio = new AudioManager();
    this.music = new MusicManager(this.audio);
    this.assets = new AssetManager();
    this.textures = new TextureFactory();
    this.physics = new PhysicsWorld();
    this.ui = new UIManager();
    this.voice = new VoiceManager(this.audio, this.ui);
    this.player = new PlayerController(this.camera, this.canvas);

    this.player.input = this.input;
    this._applyComfortToPlayer();

    if (typeof this.player.gun?.setEnvironment === 'function') {
      this.player.gun.setEnvironment(this.environment.getEnvironmentTexture());
    }

    // SYLVA's ghost-wizard form floats in the viewmodel layer and appears while he speaks
    this.sylva = new SylvaSpirit();
    if (this.player.hand?.scene) this.player.hand.scene.add(this.sylva.group);
    this.sylva.setReducedMotion(this.reducedMotion);

    const rawSaySylva = this.ui.saySylva.bind(this.ui);
    this.voice.setSubtitleHandler((text, dur) => rawSaySylva(text, dur));

    this.world = new WorldStreamer(
      this.scene,
      this.physics,
      this.textures,
      this.audio,
      this.player,
      this.ui,
      this.assets
    );
    this.world.input = this.input;
    this.world.voice = this.voice;
    this.world.profiler = this.profiler;
    this.world.speakLine = (lineId, fallbackText, opts) => {
      this.voice.speak(lineId, fallbackText, opts);
    };

    // 3. HDR Post-Processing Stack (built after PlayerController/RiftHand & RenderPipeline exist)
    this.postProcess = new PostProcessStack(
      this.renderPipeline,
      this.scene,
      this.camera,
      this.player.gun.scene,
      this.player.gun.camera,
      () => this.state === GAME_STATE.PLAYING || this.state === GAME_STATE.PAUSED,
      {
        enabled: this.bloomEnabled,
        quality: this.quality,
      }
    );

    // Optional external GLB hooks
    this.assets.onModelsReady(() => {
      const handGlb = this.assets.cloneModel('rift_hand');
      if (handGlb && typeof this.player.gun?.setCustomModel === 'function') {
        this.player.gun.setCustomModel(handGlb);
      }
      const wardenGlb = this.assets.cloneModel('rift_hand');
      if (wardenGlb && typeof this.world?.setPlayerGauntletModel === 'function') {
        this.world.setPlayerGauntletModel(wardenGlb);
      }
      // Sculpted Rift Warden body (one clone each for the rift echo and the first-person legs)
      if (typeof this.world?.setPlayerBodyModel === 'function' && this.assets.hasModel('rift_warden')) {
        this.world.setPlayerBodyModel(() => this.assets.cloneModel('rift_warden'));
      }
      const sylvaGlb = this.assets.cloneModel('sylva_ghost');
      if (sylvaGlb && typeof this.sylva?.setModel === 'function') {
        this.sylva.setModel(sylvaGlb);
      }
      if (this.state === GAME_STATE.MENU) {
        this.world.loadMenuShowcase();
      }
    });
    this.assets.preloadEnabled();

    // 4. Engine State Machine, Fixed-Timestep Accumulator & Trailer Capture State
    this.state = GAME_STATE.MENU;
    this._isReturningToMenu = false;
    this._disposed = false;
    this._rafId = 0;

    this.slowMoActive = false;
    this._timeScale = 1.0;
    this._simElapsed = 0;
    this._physicsAccum = 0;
    this.cleanTrailerHud = false;

    // Input edge carryover buffer for ultra-high-refresh frames where 0 fixed substeps execute
    this._carriedInput = {
      jump: false,
      interact: false,
      riftPrimary: false,
      riftSecondary: false,
      rotateWheelStep: 0,
    };

    this.clock = new THREE.Clock();

    // Pre-allocated scratch structures (zero per-frame heap allocations in _loop)
    this._prevPlayerPos = this.player.position.clone();
    this._interpPos = new THREE.Vector3();
    this._menuLookAt = new THREE.Vector3();
    this._showcasePos = new THREE.Vector3();
    this._targetSizeVec = new THREE.Vector2();

    this._audioUpdateOpts = { portalProximity: 0, palmCharge: 0 };
    this._renderRiftParams = {
      scene: this.scene,
      mainCamera: this.camera,
      primaryRift: null,
      secondaryRift: null,
      previewRing: null,
      skyDome: this.environment.skyDome,
      skyMat: this.environment.skyMat,
      useComposer: false,
      targetWidth: 0,
      targetHeight: 0,
    };

    this._postEffectState = {
      isMenu: true,
      isPlaying: false,
      reducedMotion: this.reducedMotion,
      playerSpeed: 0,
    };

    this._profilerSnap = {
      renderer: this.renderer,
      renderPipeline: this.renderPipeline,
      postProcess: this.postProcess,
      saveSystem: this.saveSystem,
      world: this.world,
      player: this.player,
      quality: this.quality,
      state: this.state,
      cleanHud: false,
      gimbalMode: false,
      timeScale: 1.0,
    };

    // Expose non-destructive showcase shot helper & diagnostics shortcut on window
    window.showcaseShot = (shotIndex) => this.showcaseShot(shotIndex);

    this._bindLifecycleEvents();
    this.setQuality(this.quality, false);
    this.setPortalResolution(this.portalResolution);
    this.setBloomEnabled(this.bloomEnabled, false);
    this.setColorblindMode(this.colorblindMode, false);
    this._wireWorldCallbacks();
    this._wireUICallbacks();
    this._syncUIJourney();

    this.world.loadMenuShowcase();
    this._applyBiomeMood('chapter1', true);
    this.environment.syncRiftLights(
      this.world.primaryRift,
      this.world.secondaryRift,
      0,
      0,
      this.reducedMotion
    );

    if (typeof this.ui.showMainMenu === 'function') {
      this.ui.showMainMenu(this.saveSystem.hasSaveProgress(), this.saveSystem.getRealJourney());
    }

    this._boundLoop = () => this._loop();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  /** Legacy-compatible getter pointing to the active journey record */
  get journey() {
    return this.saveSystem.getActiveJourney();
  }

  /**
   * Formal Game State Machine transition with transition validation and Event Bus broadcast.
   *
   * @param {string} nextState One of `GAME_STATE.*`
   * @returns {boolean} True if transition succeeded
   */
  setState(nextState) {
    if (this.state === nextState) return true;
    const allowed = VALID_STATE_TRANSITIONS[this.state];
    if (allowed && !allowed.includes(nextState)) {
      console.warn(`[VERDANT RIFT State] Unexpected transition ${this.state} -> ${nextState}`);
    }

    const prevState = this.state;
    this.state = nextState;

    if (nextState === GAME_STATE.PLAYING) {
      this._setGameplayAmbiencePaused(false);
      this._physicsAccum = 0;
      this._prevPlayerPos.copy(this.player.position);
    } else if (nextState === GAME_STATE.PAUSED) {
      this.voice.cancel(false);
      this.input.clearTransient();
      this._clearCarriedInput();
      this._setGameplayAmbiencePaused(true);
      this.saveSystem.flushIfDirty();
    } else if (nextState === GAME_STATE.MENU) {
      this.slowMoActive = false;
      this._timeScale = 1.0;
      this._physicsAccum = 0;
      this.voice.cancel(true);
      this.input.clearTransient();
      this._clearCarriedInput();
      this._setGameplayAmbiencePaused(false);
    }

    this.events.emit('stateChange', { prevState, nextState });
    return true;
  }

  _clearCarriedInput() {
    this._carriedInput.jump = false;
    this._carriedInput.interact = false;
    this._carriedInput.riftPrimary = false;
    this._carriedInput.riftSecondary = false;
    this._carriedInput.rotateWheelStep = 0;
  }

  _unlockAllAudio() {
    this.audio.unlock();
    this.music.unlock();
    this.voice.unlock();
  }

  _setAudioSuspended(suspended) {
    this.audio.setSuspended(suspended);
    this.music.setSuspended(suspended);
  }

  _setGameplayAmbiencePaused(paused) {
    this.audio.setGameplayPaused(paused);
    this.music.setPaused(paused);
  }

  _bindLifecycleEvents() {
    this._onFirstGesture = () => {
      this._unlockAllAudio();
      window.removeEventListener('pointerdown', this._onFirstGesture);
      window.removeEventListener('keydown', this._onFirstGesture);
    };
    window.addEventListener('pointerdown', this._onFirstGesture, { passive: true });
    window.addEventListener('keydown', this._onFirstGesture, { passive: true });

    this._onVisibilityChange = () => {
      if (document.hidden) {
        this.voice.cancel(false);
        this.input.clearTransient();
        this._clearCarriedInput();
        this.saveSystem.flushIfDirty();
        this._setAudioSuspended(true);
      } else {
        this.clock.getDelta();
        this._physicsAccum = 0;
        this._setAudioSuspended(false);
        this._setGameplayAmbiencePaused(this.state === GAME_STATE.PAUSED);
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    this._onPointerLockChange = () => {
      if (document.pointerLockElement === this.canvas) {
        this.setState(GAME_STATE.PLAYING);
        this.player.syncCamera();
        this.ui.showHUD();
      } else if (this.state === GAME_STATE.PLAYING && !this._isReturningToMenu) {
        this.setState(GAME_STATE.PAUSED);
        this.ui.showPause(this.saveSystem.getActiveJourney().activeZoneIndex);
      }
    };
    document.addEventListener('pointerlockchange', this._onPointerLockChange);

    this._onResize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.player.gun.onResize(w / h);
      this.renderPipeline.resize(w, h);
      this.postProcess.resize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    // Rebuild post-processing targets cleanly if the GPU driver recovers from context loss
    this._onContextRestored = () => {
      this.postProcess.rebuild();
    };
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
  }

  _requestPointerLockSafe() {
    if (!this.canvas || typeof this.canvas.requestPointerLock !== 'function') return;
    if (document.pointerLockElement === this.canvas) return;
    try {
      const maybePromise = this.canvas.requestPointerLock();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          this._onPointerLockBlocked();
        });
      }
    } catch (_) {
      this._onPointerLockBlocked();
    }
  }

  _onPointerLockBlocked() {
    if (this.state === GAME_STATE.PAUSED && typeof this.ui.showPointerLockHint === 'function') {
      this.ui.showPointerLockHint();
    }
  }

  _applyBiomeMood(moodKey, instant = false) {
    const musicTrack = this.environment.setMood(moodKey, instant);
    if (typeof this.audio.setBiomeMood === 'function') {
      this.audio.setBiomeMood(moodKey);
    }
    if (musicTrack) {
      this.music.setTrack(musicTrack);
    }
  }

  _syncUIJourney() {
    if (this.saveSystem.isShowcaseMode()) return;
    if (typeof this.ui.syncJourney === 'function') {
      this.ui.syncJourney(this.saveSystem.getRealJourney());
    }
  }

  hasSaveProgress() {
    return this.saveSystem.hasSaveProgress();
  }

  unlockAllChapters() {
    const msg = this.saveSystem.unlockAllChapters();
    this._syncUIJourney();
    return msg;
  }

  warpToZone(zoneIndex) {
    const target = this.saveSystem.ensureZoneUnlocked(zoneIndex);
    this._syncUIJourney();
    this.startAtZone(target);
    return `Warping to Zone ${target} (${WORLD_MAP[target].code} — ${WORLD_MAP[target].title}).`;
  }

  /**
   * Hidden Trailer Capture Helper (`window.showcaseShot(1 | 2 | 3)`):
   * Non-destructively stages the 3 curated vertical-slice Money Shots inside an isolated
   * ephemeral journey so real `localStorage` progress is never touched.
   */
  showcaseShot(shotNumber = 1) {
    const shot = Number(shotNumber);
    const cfg = SHOWCASE_CONFIGS[shot] || SHOWCASE_CONFIGS[1];

    this._unlockAllAudio();
    this.voice.cancel(true);
    this._setGameplayAmbiencePaused(false);
    this.profiler.clearValidationReports();

    const ephemeralJourney = this.saveSystem.enterShowcaseMode(cfg.zoneIndex, {
      allowBreakoutTitle: true,
    });

    const meta = WORLD_MAP[cfg.zoneIndex];
    this.world.loadFromZone(cfg.zoneIndex, ephemeralJourney);
    this._applyBiomeMood(meta.mood, true);

    this._showcasePos.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    this.player.setSpawn(this._showcasePos, cfg.yaw);
    this.player.pitch = cfg.pitch;
    this.player._targetPitch = cfg.pitch;
    this._prevPlayerPos.copy(this.player.position);
    this.player.syncCamera();

    if (shot === 1 && this.world.activeZone) {
      this.world.preloadNextZone(this.world.activeZone);
      const relic = this.world.activeZone.cubes[0];
      if (relic) {
        relic.position.set(-1.2, 0.1, -21.8);
        relic.velocity.set(0, 0, 0);
        if (relic.mesh) relic.mesh.position.set(-1.2, 0.52, -21.8);
      }
    }

    this.profiler.onZoneTransition(meta.code, this.renderer);
    this.environment.syncRiftLights(
      this.world.primaryRift,
      this.world.secondaryRift,
      this._simElapsed,
      0,
      this.reducedMotion
    );
    this._requestPointerLockSafe();
    return `[Showcase] ${cfg.label} ready (non-destructive; F3 profiler, F8 clean HUD, F9 gimbal, F10 0.5x slow-mo).`;
  }

  toggleSlowMo() {
    this.slowMoActive = !this.slowMoActive;
    return this.slowMoActive;
  }

  toggleCleanTrailerMode() {
    this.cleanTrailerHud = !this.cleanTrailerHud;
    if (typeof this.ui.setCleanTrailerMode === 'function') {
      this.ui.setCleanTrailerMode(this.cleanTrailerHud);
    }
    return this.cleanTrailerHud;
  }

  toggleGimbalMode() {
    if (typeof this.player.toggleGimbalMode === 'function') {
      return this.player.toggleGimbalMode();
    }
    return false;
  }

  toggleDiagnostics() {
    return this.profiler.toggle();
  }

  setQuality(level, syncPortalPreset = true) {
    const preset = this.renderPipeline.applyQualityPreset(level, this.environment.sunLight);
    this.quality = this.renderPipeline.quality;
    localStorage.setItem(STORAGE_KEYS.QUALITY, this.quality);

    this.world.particleScale = preset.particleScale;
    this.environment.setRiftLightsEnabled(preset.riftLights);
    this.postProcess.setQuality(this.quality);

    if (syncPortalPreset) {
      this.setPortalResolution(preset.portalRes);
    }

    if (typeof this.ui.setQualityDisplay === 'function') {
      this.ui.setQualityDisplay(this.quality);
    }
  }

  setBloomEnabled(enabled, persist = true) {
    this.bloomEnabled = Boolean(enabled);
    if (persist) {
      localStorage.setItem(STORAGE_KEYS.BLOOM_ENABLED, this.bloomEnabled ? '1' : '0');
    }
    this.postProcess.setEnabled(this.bloomEnabled);
    if (typeof this.ui.setBloomDisplay === 'function') {
      this.ui.setBloomDisplay(this.bloomEnabled);
    }
  }

  setPortalResolution(size) {
    const applied = this.renderPipeline.setPortalResolution(size);
    this.portalResolution = applied;
    localStorage.setItem(STORAGE_KEYS.PORTAL_RES, String(applied));
    if (typeof this.ui.setPortalResDisplay === 'function') {
      this.ui.setPortalResDisplay(applied);
    }
  }

  setFov(fov) {
    const clamped = Math.max(
      COMFORT_DEFAULTS.minFov,
      Math.min(COMFORT_DEFAULTS.maxFov, Math.round(Number(fov) || 74))
    );
    this.baseFov = clamped;
    localStorage.setItem(STORAGE_KEYS.FOV, String(clamped));
    this.camera.fov = clamped;
    this.camera.updateProjectionMatrix();
    this.renderPipeline.virtualCamera.fov = clamped;
    this.renderPipeline.virtualCamera.updateProjectionMatrix();
    this._applyComfortToPlayer();
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    localStorage.setItem(STORAGE_KEYS.REDUCED_MOTION, this.reducedMotion ? '1' : '0');
    this.sylva?.setReducedMotion(this.reducedMotion);
    if (this.reducedMotion) {
      this.postProcess.triggerChromaPulse(0, true);
    }
    this._applyComfortToPlayer();
  }

  setInvertY(enabled) {
    this.invertY = Boolean(enabled);
    localStorage.setItem(STORAGE_KEYS.INVERT_Y, this.invertY ? '1' : '0');
    this._applyComfortToPlayer();
  }

  _applyComfortToPlayer() {
    if (!this.player) return;
    if (typeof this.player.setBaseFov === 'function') this.player.setBaseFov(this.baseFov);
    else this.player.currentFov = this.baseFov;
    if (typeof this.player.setReducedMotion === 'function') this.player.setReducedMotion(this.reducedMotion);
    if (typeof this.player.setInvertY === 'function') this.player.setInvertY(this.invertY);
  }

  setColorblindMode(mode, persist = true) {
    const valid = COLORBLIND_PALETTES[mode] ? mode : COMFORT_DEFAULTS.colorblindMode;
    this.colorblindMode = valid;
    this.activePalette = getActivePalette(valid);
    if (persist) {
      localStorage.setItem(STORAGE_KEYS.COLORBLIND_MODE, valid);
    }

    this.environment.setPalette(this.activePalette);
    if (typeof this.textures.setPalette === 'function') this.textures.setPalette(this.activePalette);
    if (typeof this.world.setPalette === 'function') this.world.setPalette(this.activePalette);
    if (typeof this.player?.gun?.setPalette === 'function') this.player.gun.setPalette(this.activePalette);
    if (typeof this.ui.setColorblindDisplay === 'function') {
      this.ui.setColorblindDisplay(valid, this.activePalette);
    }
  }

  continueJourney() {
    this._unlockAllAudio();
    if (this.state === GAME_STATE.PAUSED) {
      this.resumeGame();
      return;
    }
    this.saveSystem.exitShowcaseMode();
    this.startAtZone(this.saveSystem.getRealJourney().activeZoneIndex);
  }

  startNewJourney() {
    this._unlockAllAudio();
    this.voice.cancel(true);
    this.profiler.clearValidationReports();
    this.saveSystem.resetJourney();
    this._syncUIJourney();
    this.startAtZone(0);
  }

  startAtZone(zoneIndex) {
    this._unlockAllAudio();
    this.voice.cancel(true);
    this._setGameplayAmbiencePaused(false);
    this.saveSystem.exitShowcaseMode();

    const target = Math.max(0, Math.min(TOTAL_ZONES - 1, Number(zoneIndex) || 0));
    const realJourney = this.saveSystem.getRealJourney();
    if (!realJourney.unlockedZones.includes(target)) return;

    const meta = this.saveSystem.setActiveZone(target);
    if (!meta) return;
    this._syncUIJourney();

    this.world.loadFromZone(target, realJourney);
    this._applyBiomeMood(meta.mood, true);
    this._prevPlayerPos.copy(this.player.position);
    this.player.syncCamera();
    this.environment.syncRiftLights(
      this.world.primaryRift,
      this.world.secondaryRift,
      this._simElapsed,
      0,
      this.reducedMotion
    );
    this.profiler.onZoneTransition(meta.code, this.renderer);
    this._requestPointerLockSafe();

    if (meta.voiceLineId) {
      this.voice.speak(meta.voiceLineId, this.world.activeZone?.quote || null);
    }
  }

  resumeGame() {
    this._unlockAllAudio();
    this._setGameplayAmbiencePaused(false);
    this.player.syncCamera();
    this._requestPointerLockSafe();
  }

  returnToWayshrine() {
    this._unlockAllAudio();
    this.voice.cancel(true);
    this._setGameplayAmbiencePaused(false);
    this.world.restartAtWayshrine(this.saveSystem.getActiveJourney());
    this._prevPlayerPos.copy(this.player.position);
    this.player.syncCamera();
    this.environment.syncRiftLights(
      this.world.primaryRift,
      this.world.secondaryRift,
      this._simElapsed,
      0,
      this.reducedMotion
    );
    this._requestPointerLockSafe();
  }

  returnToMainMenu() {
    this._isReturningToMenu = true;
    this.setState(GAME_STATE.MENU);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.saveSystem.flushIfDirty();
    this.saveSystem.exitShowcaseMode();

    this.world.loadMenuShowcase();
    this._applyBiomeMood('chapter1', true);
    this.environment.syncRiftLights(
      this.world.primaryRift,
      this.world.secondaryRift,
      this._simElapsed,
      0,
      this.reducedMotion
    );

    if (typeof this.ui.showMainMenu === 'function') {
      this.ui.showMainMenu(this.saveSystem.hasSaveProgress(), this.saveSystem.getRealJourney());
    }
    this._isReturningToMenu = false;
  }

  _wireWorldCallbacks() {
    this.world.onWayshrineLit = (zoneIndex, wayshrineId, isFirstIgnition) => {
      const res = this.saveSystem.recordWayshrineReached(zoneIndex, wayshrineId);
      if (!res) return;
      const { meta, enteredNewChapter, shouldShowBreakout } = res;

      this._applyBiomeMood(meta.mood, false);
      this.profiler.onZoneTransition(meta.code, this.renderer);

      if (shouldShowBreakout) {
        this.audio.play('great_seal');
        if (typeof this.ui.showBreakoutTitle === 'function') {
          this.ui.showBreakoutTitle();
        }
      } else if (isFirstIgnition) {
        this.audio.play('wayshrine');
      }

      if (typeof this.ui.showWayshrineWhisper === 'function') {
        this.ui.showWayshrineWhisper(meta, enteredNewChapter);
      }

      if (meta.voiceLineId) {
        this.voice.speak(meta.voiceLineId, this.world.activeZone?.quote || null);
      }

      this._syncUIJourney();
      this.events.emit('wayshrineLit', { zoneIndex, wayshrineId, isFirstIgnition });
    };

    this.world.onWingFlagSet = (flagKey) => {
      if (this.saveSystem.recordWingFlag(flagKey)) {
        this.audio.play('wing_seal');
        this.voice.speak('react_wing_sealed');
      }
    };

    this.world.onLoreDiscovered = (loreId) => {
      const res = this.saveSystem.recordLoreDiscovered(loreId);
      if (!res) return;
      const { echo, totalDiscovered } = res;

      this.audio.play('lore_echo');
      if (typeof this.ui.showLoreWhisper === 'function') {
        this.ui.showLoreWhisper(echo, totalDiscovered);
      }
      this.voice.speak(echo.lineId, echo.text);
      this._syncUIJourney();
    };

    this.world.onReactiveLine = (lineId, forceReplay = false) => {
      if (this.saveSystem.recordReactiveLine(lineId, forceReplay)) {
        this.voice.speak(lineId);
      }
    };

    this.world.onRiftCast = (color) => {
      this.saveSystem.recordRiftCast();
      this.environment.triggerRiftSplash(color);
    };

    this.world.onPortalTransit = (exitColor) => {
      this.audio.play('rift_warp');
      // Prevent camera interpolation streaking across folded space on transit frame
      this._prevPlayerPos.copy(this.player.position);
      if (!this.reducedMotion) {
        this.postProcess.triggerChromaPulse(1.0, false);
        if (typeof this.ui.triggerPortalWarp === 'function') {
          this.ui.triggerPortalWarp(exitColor);
        }
      }
    };

    this.world.onJourneyComplete = () => {
      const stats = this.saveSystem.recordJourneyComplete();
      this._syncUIJourney();

      this.audio.play('heartwood');
      this.voice.speak('react_heartwood_awaken');
      this.setState(GAME_STATE.VICTORY);

      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      if (typeof this.ui.showVictory === 'function') {
        this.ui.showVictory(
          stats.journeyTimeSec,
          stats.riftsCast,
          stats.discoveredLoreCount
        );
      }
    };
  }

  _wireUICallbacks() {
    this.player.onFire = (color) => {
      if (this.state === GAME_STATE.PLAYING) {
        this.player.fireRift(color, this.world);
      }
    };

    this.player.onInteract = () => {
      if (this.state === GAME_STATE.PLAYING) {
        this.player.toggleInteract(this.world);
      }
    };

    this.ui.onContinue = () => this.continueJourney();
    // UIManager calls this only after confirming any existing save can be reset.
    this.ui.onNewJourney = () => {
      if (!this.polish) return this.startNewJourney();
      if (this.polish.cinematic.active) return;
      this._unlockAllAudio();
      this.polish.playIntro({ enterPrologueAfter: true });
    };
    this.ui.onStartZone = (idx) => this.startAtZone(idx);
    this.ui.onResume = () => this.resumeGame();
    this.ui.onReturnToWayshrine = () => this.returnToWayshrine();
    this.ui.onReturnToMenu = () => this.returnToMainMenu();

    this.ui.onQualityChange = (level) => this.setQuality(level, true);
    this.ui.onPortalResChange = (res) => this.setPortalResolution(res);
    this.ui.onBloomChange = (enabled) => this.setBloomEnabled(enabled, true);
    this.ui.onVolumeChange = (vol) => {
      this._unlockAllAudio();
      this.audio.setVolume(vol);
    };
    this.ui.onMusicVolumeChange = (vol) => {
      this._unlockAllAudio();
      this.music.setVolume(vol);
    };
    this.ui.onVoiceEnabledChange = (enabled) => {
      this._unlockAllAudio();
      this.voice.setEnabled(enabled);
    };
    this.ui.onVoiceVolumeChange = (vol) => {
      this._unlockAllAudio();
      this.voice.setVolume(vol);
    };
    this.ui.onSensitivityChange = (sens) => {
      this.player.setSensitivity(sens);
    };
    this.ui.onFovChange = (fov) => this.setFov(fov);
    this.ui.onReducedMotionChange = (enabled) => this.setReducedMotion(enabled);
    this.ui.onInvertYChange = (enabled) => this.setInvertY(enabled);
    this.ui.onColorblindChange = (mode) => this.setColorblindMode(mode, true);
    this.ui.onReplayLore = (echo) => {
      if (!echo) return;
      this._unlockAllAudio();
      this.audio.play('lore_echo');
      this.voice.speak(echo.lineId, echo.text, { silentSubtitles: true });
    };
    this.ui.onUIClick = () => {
      this._unlockAllAudio();
      this.audio.play('ui_click');
    };

    if (typeof this.ui.attachInputManager === 'function') {
      this.ui.attachInputManager(this.input);
    }
  }

  _updateMenuBackdropCamera(elapsed) {
    const sway = this.reducedMotion ? 0.2 : 1.0;
    const t = elapsed * 0.14 * sway;
    const cx = Math.sin(t) * 5.2;
    const cy = 3.8 + Math.sin(t * 1.3) * 0.65;
    const cz = -3.2 + Math.cos(t * 0.8) * 2.2;
    this.camera.position.set(cx, cy, cz);
    this._menuLookAt.set(Math.sin(t * 0.45) * 2.0, 2.7, -18.0);
    this.camera.lookAt(this._menuLookAt);
  }

  /**
   * Keeps camera panning 100% latency-free on high-refresh frames (144/240Hz or 0.5x slow-mo)
   * when 0 fixed physics substeps execute on the current render frame.
   *
   * @param {number} rawDt
   */
  _applyZeroSubstepLook(rawDt) {
    const inp = this.input;
    if (!inp) return;
    const pitchSign = this.invertY ? -1 : 1;
    const dYaw = inp.lookYawDelta;
    const dPitch = inp.lookPitchDelta * pitchSign;

    if (this.player.gimbalMode) {
      this.player._targetYaw += dYaw;
      this.player._targetPitch = Math.max(
        -Math.PI * 0.485,
        Math.min(Math.PI * 0.485, this.player._targetPitch + dPitch)
      );
      const smooth = 1.0 - Math.exp(-8.5 * rawDt);
      this.player.yaw += (this.player._targetYaw - this.player.yaw) * smooth;
      this.player.pitch += (this.player._targetPitch - this.player.pitch) * smooth;
    } else if (dYaw !== 0 || dPitch !== 0) {
      this.player.yaw += dYaw;
      this.player.pitch = Math.max(
        -Math.PI * 0.485,
        Math.min(Math.PI * 0.485, this.player.pitch + dPitch)
      );
      this.player._targetYaw = this.player.yaw;
      this.player._targetPitch = this.player.pitch;
    }

    this.player.syncCamera();
  }

  /**
   * Advances simulation using a deterministic 120 Hz Fixed-Timestep Accumulator.
   * - Splits continuous look deltas cleanly across substeps so sensitivity and `F9` gimbal
   *   smoothing stay mathematically invariant regardless of frame rate or `F10` slow-mo.
   * - Consumes single-frame button presses strictly ONCE on substep 0 (or buffers them across
   *   0-substep frames on 144/240 Hz monitors so no click is ever dropped).
   * - Applies smooth render-time camera interpolation between `_prevPlayerPos` and `player.position`
   *   (snapping automatically across portal transits or Wayshrine respawns).
   *
   * @param {number} rawDt Unscaled frame delta in seconds
   * @param {number} simDt Scaled simulation delta in seconds
   */
  _stepPlayingSimulation(rawDt, simDt) {
    const tPhysStart = performance.now();

    // Merge any carried-over edge inputs from a prior 0-substep high-refresh frame
    const ci = this._carriedInput;
    if (ci.jump) this.input.jumpPressed = true;
    if (ci.interact) this.input.interactPressed = true;
    if (ci.riftPrimary) this.input.riftPrimaryPressed = true;
    if (ci.riftSecondary) this.input.riftSecondaryPressed = true;
    if (ci.rotateWheelStep !== 0) this.input.rotateWheelStep += ci.rotateWheelStep;

    this._physicsAccum = Math.min(MAX_ACCUMULATOR_DT, this._physicsAccum + simDt);

    let substeps = Math.floor(this._physicsAccum / FIXED_DT);
    if (substeps > MAX_SUBSTEPS_PER_FRAME) {
      substeps = MAX_SUBSTEPS_PER_FRAME;
      this._physicsAccum = 0;
    } else {
      this._physicsAccum -= substeps * FIXED_DT;
    }

    if (substeps === 0) {
      // Buffer edge presses for the next substep and keep camera look instant on high-Hz monitors
      ci.jump = this.input.jumpPressed;
      ci.interact = this.input.interactPressed;
      ci.riftPrimary = this.input.riftPrimaryPressed;
      ci.riftSecondary = this.input.riftSecondaryPressed;
      ci.rotateWheelStep = this.input.rotateWheelStep;

      this._applyZeroSubstepLook(rawDt);
      this.profiler.recordPhysics(0, performance.now() - tPhysStart);
    } else {
      this._clearCarriedInput();

      // Distribute continuous look deltas & unscaled rawDt evenly across substeps
      const invSub = 1 / substeps;
      const stepYaw = this.input.lookYawDelta * invSub;
      const stepPitch = this.input.lookPitchDelta * invSub;
      const stepSwayX = this.input.swayDeltaX * invSub;
      const stepSwayY = this.input.swayDeltaY * invSub;
      const stepRawDt = rawDt * invSub;

      this.input.lookYawDelta = stepYaw;
      this.input.lookPitchDelta = stepPitch;
      this.input.swayDeltaX = stepSwayX;
      this.input.swayDeltaY = stepSwayY;

      for (let s = 0; s < substeps; s++) {
        // Snapshot position right before the final substep for render-time interpolation
        if (s === substeps - 1) {
          this._prevPlayerPos.copy(this.player.position);
        }

        this.player._rawLookDt = stepRawDt;
        this._simElapsed += FIXED_DT;
        this.saveSystem.addPlaytime(FIXED_DT);
        this.world.update(FIXED_DT, this._simElapsed);

        // Edge pulses & discrete wheel notches fire strictly ONCE on substep 0
        if (s === 0 && substeps > 1) {
          this.input.jumpPressed = false;
          this.input.interactPressed = false;
          this.input.riftPrimaryPressed = false;
          this.input.riftSecondaryPressed = false;
          this.input.rotateWheelStep = 0;
        }
      }

      this.profiler.recordPhysics(substeps, performance.now() - tPhysStart);
    }

    // Smooth render-time camera interpolation (disabled across large portal/respawn jumps)
    const alpha = Math.max(0, Math.min(1, this._physicsAccum / FIXED_DT));
    const jumpDistSq = this._prevPlayerPos.distanceToSquared(this.player.position);
    if (jumpDistSq > 4.0) {
      this._prevPlayerPos.copy(this.player.position);
    } else if (jumpDistSq > 1e-8 && alpha > 0.001) {
      this._interpPos.lerpVectors(this._prevPlayerPos, this.player.position, alpha);
      const dx = this._interpPos.x - this.player.position.x;
      const dy = this._interpPos.y - this.player.position.y;
      const dz = this._interpPos.z - this.player.position.z;
      this.camera.position.x += dx;
      this.camera.position.y += dy;
      this.camera.position.z += dz;
      this.camera.updateMatrixWorld();
    }
  }

  /** SYLVA materialises while his line plays (or while his subtitle is up with voice off) */
  _updateSylva(dt) {
    if (!this.sylva) return;
    const hand = this.player.hand;
    if (hand?.camera) this.sylva.setAspect(hand.camera.aspect);
    const voiceOn = Boolean(this.voice?.enabled && this.voice.volume > 0.01);
    const speaking = Boolean(this.voice?.isSpeaking) || (!voiceOn && (this.ui?._oracleTimer || 0) > 0);
    const amp = this.voice?.getAmplitude ? this.voice.getAmplitude() : 0;
    this.sylva.update(dt, speaking, amp);
  }

  _loop() {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(this._boundLoop);

    const rawDt = Math.min(PHYSICS.MAX_DT, this.clock.getDelta());

    // Begin cumulative full-frame GPU draw-call / triangle capture when F3 profiler is open
    this.profiler.beginFrame(this.renderer);

    // Poll mouse/keyboard/gamepad with UNSCALED rawDt so look stays responsive in F10 slow-mo
    this.input.poll(rawDt, this.state === GAME_STATE.PLAYING, this.player.sensitivity);

    // Silent Trailer Capture Toggles (F8 Clean HUD, F9 Gimbal Smoothing, F10 0.5x Slow-Mo)
    if (this.input.cleanHudPressed) this.toggleCleanTrailerMode();
    if (this.input.gimbalPressed) this.toggleGimbalMode();
    if (this.input.slowMoPressed) this.toggleSlowMo();

    // Smoothly ramp simulation timeScale (0.5x in F10 Slow-Mo, 1.0x normal)
    const targetScale = this.state === GAME_STATE.PLAYING && this.slowMoActive ? 0.5 : 1.0;
    this._timeScale += (targetScale - this._timeScale) * Math.min(1, rawDt * 10.0);
    const simDt = rawDt * this._timeScale;

    if (this.input.pausePressed) {
      if (this.state === GAME_STATE.PLAYING && document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      } else if (this.state === GAME_STATE.PAUSED) {
        this.resumeGame();
      }
    }

    if (this.state === GAME_STATE.PLAYING) {
      if (this.input.dismissPressed) {
        this.voice.cancel(true);
      }
      if (typeof this.ui.setHoldResetProgress === 'function') {
        this.ui.setHoldResetProgress(this.input.holdResetProgress);
      }
      if (this.input.resetTriggered) {
        this.voice.cancel(true);
        this.world.restartAtWayshrine(this.saveSystem.getActiveJourney());
        this._prevPlayerPos.copy(this.player.position);
      }

      this._stepPlayingSimulation(rawDt, simDt);
      this.environment.update(
        simDt,
        this._simElapsed,
        this.player.position,
        this.reducedMotion,
        this.textures
      );
      this.environment.syncRiftLights(
        this.world.primaryRift,
        this.world.secondaryRift,
        this._simElapsed,
        simDt,
        this.reducedMotion
      );
      // Breeze, distant birds, and the escalating rift-proximity / palm-charge hum
      // (footsteps are already triggered by PlayerController's stride, so not passed here)
      const aOpts = this._audioUpdateOpts;
      const pr = this.world.primaryRift;
      const sr = this.world.secondaryRift;
      aOpts.portalProximity = Math.max(pr ? pr._proximity || 0 : 0, sr ? sr._proximity || 0 : 0);
      aOpts.palmCharge = this.player.hand ? this.player.hand._channelBlend || 0 : 0;
      this.audio.update(simDt, aOpts);
      this.ui.update(rawDt, this.saveSystem.getActiveJourney().journeyTimeSec, this.world);
      this._updateSylva(rawDt);
    } else if (this.state === GAME_STATE.MENU) {
      this._simElapsed += simDt;
      this.profiler.recordPhysics(0, 0);
      this._updateMenuBackdropCamera(this._simElapsed);
      this.world.updateAmbient(simDt, this._simElapsed);
      this.environment.update(
        simDt,
        this._simElapsed,
        this.camera.position,
        this.reducedMotion,
        this.textures
      );
      this.environment.syncRiftLights(
        this.world.primaryRift,
        this.world.secondaryRift,
        this._simElapsed,
        simDt,
        this.reducedMotion
      );
    } else {
      this.profiler.recordPhysics(0, 0);
    }

    // Render live perspective-correct Rift RenderTargets with exact DPI uResolution sync
    const useComposer = this.postProcess.isActive();
    if (useComposer) {
      this.postProcess.getTargetSize(this._targetSizeVec);
    } else {
      this.renderer.getDrawingBufferSize(this._targetSizeVec);
    }

    const rParams = this._renderRiftParams;
    rParams.primaryRift = this.world.primaryRift;
    rParams.secondaryRift = this.world.secondaryRift;
    rParams.previewRing = this.world.previewRing;
    rParams.useComposer = useComposer;
    rParams.targetWidth = this._targetSizeVec.x;
    rParams.targetHeight = this._targetSizeVec.y;
    this.renderPipeline.renderRifts(rParams);

    this.environment.syncSkyPosition(this.camera.position);

    // Main Scene + Viewmodel + Post-Processing (or clean direct bypass on Performance / Bloom Off)
    if (useComposer) {
      const pState = this._postEffectState;
      pState.isMenu = this.state === GAME_STATE.MENU;
      pState.isPlaying = this.state === GAME_STATE.PLAYING;
      pState.reducedMotion = this.reducedMotion;
      pState.playerSpeed = this.player.velocity.length();

      this.postProcess.updateEffects(rawDt, pState);
      this.environment.setSkyLinearOutput(true);
      this.postProcess.render();
      this.environment.setSkyLinearOutput(false);
    } else {
      this.environment.setSkyLinearOutput(false);
      const drawHand = this.state === GAME_STATE.PLAYING || this.state === GAME_STATE.PAUSED;
      this.renderPipeline.renderDirectBypass(this.scene, this.camera, this.player.gun, drawHand);
    }

    // Update F3 Diagnostics Profiler snapshot (zero allocations)
    const snap = this._profilerSnap;
    snap.quality = this.quality;
    snap.state = this.state;
    snap.cleanHud = this.cleanTrailerHud;
    snap.gimbalMode = Boolean(this.player.gimbalMode);
    snap.timeScale = this._timeScale;
    this.profiler.endFrame(rawDt, snap);
  }

  /**
   * Releases all subsystems, DOM listeners, animation frames, and GPU resources cleanly.
   */
  dispose() {
    this._disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);

    this.saveSystem.flushIfDirty();

    window.removeEventListener('pointerdown', this._onFirstGesture);
    window.removeEventListener('keydown', this._onFirstGesture);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);

    this.events.clear();
    this.profiler.dispose();
    this.postProcess.dispose();
    this.environment.dispose();
    this.renderPipeline.dispose();
  }
}