import {
  CHAPTERS,
  WORLD_MAP,
  LORE_ECHOES,
  TOTAL_ZONES,
  TOTAL_LORE_ECHOES,
  STORAGE_KEYS,
  COMFORT_DEFAULTS,
  DEFAULT_KEYBINDS,
  RIFT_COLOR,
} from '../core/Constants.js';
import { InputManager } from '../core/InputManager.js';

const HOLD_RING_CIRCUMFERENCE = 169.65; // 2 * PI * 27 (matches index.html SVG r="27")

const KEYBIND_LABELS = Object.freeze({
  moveForward: 'Move Forward',
  moveBackward: 'Move Backward',
  moveLeft: 'Strafe Left',
  moveRight: 'Strafe Right',
  jump: 'Jump / Aether Boost',
  interact: 'Interact / Grasp / Strike',
  riftPrimary: 'Cast Primary Rift',
  riftSecondary: 'Cast Secondary Rift',
  rotateLeft: 'Rotate Prism Left',
  rotateRight: 'Rotate Prism Right',
  resetHold: 'Hold Wayshrine Reset',
  dismissOracle: 'Dismiss SYLVA Whisper',
});

/**
 * Verdant Rift v6.3.0 — Commercial Multi-Screen UI, Accessibility, Keybind Remapper,
 * Interactive Lore Codex, Bloom Toggle & Hidden Clean Trailer Capture Mode (`F8`).
 */
export class UIManager {
  constructor() {
    this._cacheElements();

    // Callbacks wired by GameEngine
    this.onContinue = null;
    this.onNewJourney = null;
    this.onStartZone = null;
    this.onResume = null;
    this.onReturnToWayshrine = null;
    this.onReturnToMenu = null;
    this.onQualityChange = null;
    this.onPortalResChange = null;
    this.onBloomChange = null;
    this.onVolumeChange = null;
    this.onMusicVolumeChange = null;
    this.onVoiceEnabledChange = null;
    this.onVoiceVolumeChange = null;
    this.onSensitivityChange = null;
    this.onFovChange = null;
    this.onReducedMotionChange = null;
    this.onInvertYChange = null;
    this.onColorblindChange = null;
    this.onReplayLore = null;
    this.onUIClick = null;

    this.input = null;
    this._journey = null;
    this._hasSave = false;
    this._selectedChapterId = 0;
    this._settingsReturnScreen = 'main';
    this._activeCodexEcho = null;
    this._listeningAction = null;
    this._lastVictoryRecord = '';
    this.cleanTrailerMode = false;

    // HUD Transient Timers & Diff Cache (eliminates per-frame DOM reflows)
    this._oracleTimer = 0;
    this._isVoiceSpeaking = false;
    this._regionTimer = 0;
    this._breakoutTimer = 0;
    this._wayshrineTimer = 0;
    this._loreTimer = 0;
    this._warpTimeout = null;
    this._lastBloomAlert = 'none';
    this._lastInteractText = '';
    this._lastInteractVisible = false;
    this._lastPrimaryLit = false;
    this._lastSecondaryLit = false;
    this._lastCanCast = false;
    this._lastHpVisible = false;
    this._lastHoldProgress = -1;
    this._lastChronosOpacity = -1;
    this._lastSpeedOpacity = -1;

    const savedSub = localStorage.getItem(STORAGE_KEYS.SUBTITLES);
    this.subtitlesEnabled = savedSub === null ? true : savedSub === '1';

    this._initPreferenceControls();
    this._bindEvents();
  }

  _cacheElements() {
    const $ = (id) => document.getElementById(id);

    // HUD & Diegetic Screen Overlays
    this.elHud = $('hud');
    this.elDamageVignette = $('damage-vignette');
    this.elChronosVignette = $('chronos-vignette');
    this.elSpeedLines = $('speed-lines');
    this.elPortalWarp = $('portal-warp');
    this.elRegionBanner = $('region-banner');
    this.elBannerEyebrow = $('banner-eyebrow');
    this.elBannerTitle = $('banner-title');
    this.elBreakoutTitle = $('breakout-title');
    this.elWayshrineWhisper = $('wayshrine-whisper');
    this.elWhisperSub = $('whisper-sub');
    this.elLoreWhisper = $('lore-whisper');
    this.elLoreWhisperCount = $('lore-whisper-count');
    this.elLoreWhisperTitle = $('lore-whisper-title');
    this.elBloomWarning = $('bloom-warning');
    this.elHpWrap = $('hp-wrap');
    this.elHpFill = $('hp-fill');
    this.elCrosshair = $('crosshair');
    this.elHoldResetArc = $('hold-reset-arc');
    this.elHoldResetLabel = $('hold-reset-label');
    this.elXhairGreen = $('xhair-green');
    this.elXhairYellow = $('xhair-yellow');
    this.elInteractPrompt = $('interact-prompt');
    this.elOracleBox = $('oracle-box');
    this.elVoiceWave = $('voice-wave');
    this.elOracleText = $('oracle-text');

    // Menu Root & Screens
    this.elMenuRoot = $('menu-root');
    this.screens = {
      main: $('screen-main'),
      chapters: $('screen-chapters'),
      settings: $('screen-settings'),
      controls: $('screen-controls'),
      pause: $('screen-pause'),
      victory: $('screen-victory'),
    };

    // Main Menu
    this.btnContinue = $('btn-continue');
    this.elContinueMeta = $('continue-meta');
    this.btnNewJourney = $('btn-new-journey');
    this.btnOpenChapters = $('btn-open-chapters');
    this.elNavProgressMeta = $('nav-progress-meta');
    this.btnOpenSettings = $('btn-open-settings');
    this.btnOpenControls = $('btn-open-controls');

    // Chapters Atlas & Lore Codex
    this.elWayshrineCounter = $('wayshrine-counter');
    this.elLoreCounter = $('lore-counter');
    this.elChapterTabs = $('chapter-tabs');
    this.elChapterSummaryLabel = $('chapter-summary-label');
    this.elChapterSummaryName = $('chapter-summary-name');
    this.elWayshrineGrid = $('wayshrine-grid');
    this.elCodexDrawer = $('lore-codex-drawer');
    this.elCodexEyebrow = $('codex-eyebrow');
    this.elCodexTitle = $('codex-title');
    this.elCodexText = $('codex-text');
    this.btnCodexReplay = $('btn-codex-replay');
    this.btnCodexClose = $('btn-codex-close');

    // Settings
    this.btnSettingsBack = $('btn-settings-back');
    this.qualityBtns = Array.from(document.querySelectorAll('.quality-btn'));
    this.bloomBtns = Array.from(document.querySelectorAll('.bloom-btn'));
    this.portalResBtns = Array.from(document.querySelectorAll('.portal-res-btn'));
    this.comfortBtns = Array.from(document.querySelectorAll('.comfort-btn'));
    this.invertYBtns = Array.from(document.querySelectorAll('.invert-y-btn'));
    this.cbBtns = Array.from(document.querySelectorAll('.cb-btn'));
    this.voiceBtns = Array.from(document.querySelectorAll('.voice-btn'));
    this.subBtns = Array.from(document.querySelectorAll('.sub-btn'));

    this.sliderFov = $('slider-fov');
    this.valFov = $('val-fov');
    this.sliderVolume = $('slider-volume');
    this.valVolume = $('val-volume');
    this.sliderMusicVol = $('slider-music-vol');
    this.valMusicVol = $('val-music-vol');
    this.sliderVoiceVol = $('slider-voice-vol');
    this.valVoiceVol = $('val-voice-vol');
    this.sliderSens = $('slider-sens');
    this.valSens = $('val-sens');
    this.btnResetKeybinds = $('btn-reset-keybinds');
    this.elKeybindList = $('keybind-list');

    // Dynamic Controls Screen Labels
    this.ctrlKbds = {
      move: $('ctrl-kbd-move'),
      jump: $('ctrl-kbd-jump'),
      primary: $('ctrl-kbd-primary'),
      secondary: $('ctrl-kbd-secondary'),
      interact: $('ctrl-kbd-interact'),
      rotate: $('ctrl-kbd-rotate'),
      reset: $('ctrl-kbd-reset'),
      dismiss: $('ctrl-kbd-dismiss'),
      tipInteract: $('ctrl-tip-interact'),
    };

    // Pause
    this.elPauseEyebrow = $('pause-chapter-eyebrow');
    this.elPauseZoneTitle = $('pause-zone-title');
    this.elPauseWayshrineSub = $('pause-wayshrine-sub');
    this.elPointerLockHint = $('pointer-lock-hint');
    this.btnResume = $('btn-resume');
    this.btnReturnWayshrine = $('btn-return-wayshrine');
    this.btnPauseSettings = $('btn-pause-settings');
    this.btnMainMenu = $('btn-main-menu');

    // Victory & Confirm Modal
    this.elVictoryStats = $('victory-stats');
    this.btnVictoryShare = $('btn-victory-share');
    this.btnVictoryChapters = $('btn-victory-chapters');
    this.btnVictoryMenu = $('btn-victory-menu');

    this.elModalConfirm = $('modal-confirm');
    this.btnConfirmCancel = $('btn-confirm-cancel');
    this.btnConfirmAccept = $('btn-confirm-accept');
  }

  _initPreferenceControls() {
    const vol = localStorage.getItem(STORAGE_KEYS.VOLUME);
    const volPct = vol !== null ? Math.max(0, Math.min(100, Number(vol))) : 80;
    if (this.sliderVolume) this.sliderVolume.value = String(volPct);
    if (this.valVolume) this.valVolume.textContent = `${volPct}%`;

    const mus = localStorage.getItem(STORAGE_KEYS.MUSIC_VOLUME);
    const musPct = mus !== null ? Math.max(0, Math.min(100, Number(mus))) : 62;
    if (this.sliderMusicVol) this.sliderMusicVol.value = String(musPct);
    if (this.valMusicVol) this.valMusicVol.textContent = `${musPct}%`;

    const bloomSaved = localStorage.getItem(STORAGE_KEYS.BLOOM_ENABLED);
    const bloomOn = bloomSaved === null ? COMFORT_DEFAULTS.bloomEnabled : bloomSaved === '1';
    this._setActiveGroup(this.bloomBtns, 'bloom', bloomOn ? 'on' : 'off');

    const voiceOn = localStorage.getItem(STORAGE_KEYS.VOICE_ENABLED);
    this._setActiveGroup(this.voiceBtns, 'voice', voiceOn === '0' ? 'off' : 'on');

    const vVol = localStorage.getItem(STORAGE_KEYS.VOICE_VOLUME);
    const vVolPct = vVol !== null ? Math.max(0, Math.min(100, Number(vVol))) : 88;
    if (this.sliderVoiceVol) this.sliderVoiceVol.value = String(vVolPct);
    if (this.valVoiceVol) this.valVoiceVol.textContent = `${vVolPct}%`;

    const sens = localStorage.getItem(STORAGE_KEYS.SENSITIVITY);
    const sensPct = sens !== null ? Math.max(40, Math.min(200, Number(sens))) : 100;
    if (this.sliderSens) this.sliderSens.value = String(sensPct);
    if (this.valSens) this.valSens.textContent = `${(sensPct / 100).toFixed(1)}x`;

    const fov = localStorage.getItem(STORAGE_KEYS.FOV);
    const fovDeg = fov !== null
      ? Math.max(COMFORT_DEFAULTS.minFov, Math.min(COMFORT_DEFAULTS.maxFov, Number(fov)))
      : COMFORT_DEFAULTS.fov;
    if (this.sliderFov) this.sliderFov.value = String(fovDeg);
    if (this.valFov) this.valFov.textContent = `${fovDeg}\u00B0`;

    const reduced = localStorage.getItem(STORAGE_KEYS.REDUCED_MOTION) === '1';
    this._setActiveGroup(this.comfortBtns, 'comfort', reduced ? 'on' : 'off');
    document.body.classList.toggle('reduced-motion', reduced);

    const invertY = localStorage.getItem(STORAGE_KEYS.INVERT_Y) === '1';
    this._setActiveGroup(this.invertYBtns, 'inverty', invertY ? 'on' : 'off');

    this._setActiveGroup(this.subBtns, 'sub', this.subtitlesEnabled ? 'on' : 'off');
  }

  _setActiveGroup(buttons, dataKey, value) {
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset[dataKey] === String(value));
    }
  }

  _clickSfx() {
    if (typeof this.onUIClick === 'function') this.onUIClick();
  }

  _showScreen(screenKey) {
    if (this.input) {
      this.input.cancelKeyCapture();
      this._listeningAction = null;
    }
    this.elMenuRoot.classList.remove('hidden');
    for (const [key, el] of Object.entries(this.screens)) {
      if (!el) continue;
      const isTarget = key === screenKey;
      el.classList.toggle('hidden', !isTarget);
      el.classList.toggle('active', isTarget);
    }
  }

  _bindEvents() {
    this.btnContinue?.addEventListener('click', () => {
      this._clickSfx();
      if (typeof this.onContinue === 'function') this.onContinue();
    });

    this.btnNewJourney?.addEventListener('click', () => {
      this._clickSfx();
      if (this._hasSave) {
        this.elModalConfirm?.classList.remove('hidden');
      } else if (typeof this.onNewJourney === 'function') {
        this.onNewJourney();
      }
    });

    this.btnConfirmCancel?.addEventListener('click', () => {
      this._clickSfx();
      this.elModalConfirm?.classList.add('hidden');
    });

    this.btnConfirmAccept?.addEventListener('click', () => {
      this._clickSfx();
      this.elModalConfirm?.classList.add('hidden');
      if (typeof this.onNewJourney === 'function') this.onNewJourney();
    });

    this.btnOpenChapters?.addEventListener('click', () => {
      this._clickSfx();
      this._openChaptersAtlas();
    });

    this.btnOpenSettings?.addEventListener('click', () => {
      this._clickSfx();
      this._settingsReturnScreen = 'main';
      this._renderKeybindList();
      this._showScreen('settings');
    });

    this.btnOpenControls?.addEventListener('click', () => {
      this._clickSfx();
      this._syncControlsScreen();
      this._showScreen('controls');
    });

    document.querySelectorAll('.btn-back[data-back]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        this.closeLoreCodex();
        this._showScreen(btn.dataset.back || 'main');
      });
    });

    this.btnSettingsBack?.addEventListener('click', () => {
      this._clickSfx();
      this._showScreen(this._settingsReturnScreen || 'main');
    });

    this.btnCodexClose?.addEventListener('click', () => {
      this._clickSfx();
      this.closeLoreCodex();
    });

    this.btnCodexReplay?.addEventListener('click', () => {
      this._clickSfx();
      if (this._activeCodexEcho && typeof this.onReplayLore === 'function') {
        this.onReplayLore(this._activeCodexEcho);
      }
    });

    this.qualityBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        const q = btn.dataset.quality;
        this.setQualityDisplay(q);
        if (typeof this.onQualityChange === 'function') this.onQualityChange(q);
      });
    });

    this.bloomBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        const enabled = btn.dataset.bloom === 'on';
        this.setBloomDisplay(enabled);
        if (typeof this.onBloomChange === 'function') this.onBloomChange(enabled);
      });
    });

    this.portalResBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        const res = Number(btn.dataset.res);
        this.setPortalResDisplay(res);
        if (typeof this.onPortalResChange === 'function') this.onPortalResChange(res);
      });
    });

    this.sliderFov?.addEventListener('input', () => {
      const fov = Number(this.sliderFov.value);
      if (this.valFov) this.valFov.textContent = `${fov}\u00B0`;
      if (typeof this.onFovChange === 'function') this.onFovChange(fov);
    });

    this.comfortBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        const enabled = btn.dataset.comfort === 'on';
        this._setActiveGroup(this.comfortBtns, 'comfort', enabled ? 'on' : 'off');
        document.body.classList.toggle('reduced-motion', enabled);
        if (typeof this.onReducedMotionChange === 'function') this.onReducedMotionChange(enabled);
      });
    });

    this.invertYBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        const enabled = btn.dataset.inverty === 'on';
        this._setActiveGroup(this.invertYBtns, 'inverty', enabled ? 'on' : 'off');
        if (typeof this.onInvertYChange === 'function') this.onInvertYChange(enabled);
      });
    });

    this.cbBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        const mode = btn.dataset.cb || 'default';
        if (typeof this.onColorblindChange === 'function') this.onColorblindChange(mode);
      });
    });

    this.sliderVolume?.addEventListener('input', () => {
      const pct = Number(this.sliderVolume.value);
      localStorage.setItem(STORAGE_KEYS.VOLUME, String(pct));
      if (this.valVolume) this.valVolume.textContent = `${pct}%`;
      if (typeof this.onVolumeChange === 'function') this.onVolumeChange(pct / 100);
    });

    this.sliderMusicVol?.addEventListener('input', () => {
      const pct = Number(this.sliderMusicVol.value);
      localStorage.setItem(STORAGE_KEYS.MUSIC_VOLUME, String(pct));
      if (this.valMusicVol) this.valMusicVol.textContent = `${pct}%`;
      if (typeof this.onMusicVolumeChange === 'function') this.onMusicVolumeChange(pct / 100);
    });

    this.voiceBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        const on = btn.dataset.voice === 'on';
        this._setActiveGroup(this.voiceBtns, 'voice', on ? 'on' : 'off');
        if (typeof this.onVoiceEnabledChange === 'function') this.onVoiceEnabledChange(on);
      });
    });

    this.sliderVoiceVol?.addEventListener('input', () => {
      const pct = Number(this.sliderVoiceVol.value);
      localStorage.setItem(STORAGE_KEYS.VOICE_VOLUME, String(pct));
      if (this.valVoiceVol) this.valVoiceVol.textContent = `${pct}%`;
      if (typeof this.onVoiceVolumeChange === 'function') this.onVoiceVolumeChange(pct / 100);
    });

    this.subBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._clickSfx();
        this.subtitlesEnabled = btn.dataset.sub === 'on';
        localStorage.setItem(STORAGE_KEYS.SUBTITLES, this.subtitlesEnabled ? '1' : '0');
        this._setActiveGroup(this.subBtns, 'sub', this.subtitlesEnabled ? 'on' : 'off');
        if (!this.subtitlesEnabled) this.skipSylva();
      });
    });

    this.sliderSens?.addEventListener('input', () => {
      const pct = Number(this.sliderSens.value);
      localStorage.setItem(STORAGE_KEYS.SENSITIVITY, String(pct));
      const mult = pct / 100;
      if (this.valSens) this.valSens.textContent = `${mult.toFixed(1)}x`;
      if (typeof this.onSensitivityChange === 'function') this.onSensitivityChange(mult);
    });

    this.btnResetKeybinds?.addEventListener('click', () => {
      this._clickSfx();
      if (!this.input) return;
      this.input.cancelKeyCapture();
      this._listeningAction = null;
      this.input.resetKeybinds();
      this._renderKeybindList();
      this._syncControlsScreen();
    });

    this.btnResume?.addEventListener('click', () => {
      this._clickSfx();
      if (typeof this.onResume === 'function') this.onResume();
    });

    this.btnReturnWayshrine?.addEventListener('click', () => {
      this._clickSfx();
      if (typeof this.onReturnToWayshrine === 'function') this.onReturnToWayshrine();
    });

    this.btnPauseSettings?.addEventListener('click', () => {
      this._clickSfx();
      this._settingsReturnScreen = 'pause';
      this._renderKeybindList();
      this._showScreen('settings');
    });

    this.btnMainMenu?.addEventListener('click', () => {
      this._clickSfx();
      if (typeof this.onReturnToMenu === 'function') this.onReturnToMenu();
    });

    this.btnVictoryShare?.addEventListener('click', () => {
      this._clickSfx();
      if (this._lastVictoryRecord && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(this._lastVictoryRecord).then(() => {
          const span = this.btnVictoryShare.querySelector('span');
          if (span) {
            span.textContent = 'Journey Record Copied!';
            setTimeout(() => { span.textContent = 'Copy Journey Record'; }, 2200);
          }
        }).catch(() => {});
      }
    });

    this.btnVictoryChapters?.addEventListener('click', () => {
      this._clickSfx();
      this._openChaptersAtlas();
    });

    this.btnVictoryMenu?.addEventListener('click', () => {
      this._clickSfx();
      if (typeof this.onReturnToMenu === 'function') this.onReturnToMenu();
    });
  }

  attachInputManager(inputManager) {
    this.input = inputManager;
    this._renderKeybindList();
    this._syncControlsScreen();
  }

  _syncControlsScreen() {
    if (!this.ctrlKbds) return;
    const lbl = (action) =>
      this.input
        ? this.input.getBindLabel(action)
        : InputManager.formatKeyCode(DEFAULT_KEYBINDS[action]);

    const fwd = lbl('moveForward');
    const left = lbl('moveLeft');
    const back = lbl('moveBackward');
    const right = lbl('moveRight');
    const interact = lbl('interact');

    if (this.ctrlKbds.move) this.ctrlKbds.move.textContent = `${fwd} ${left} ${back} ${right} / L-Stick`;
    if (this.ctrlKbds.jump) this.ctrlKbds.jump.textContent = `${lbl('jump')} / A`;
    if (this.ctrlKbds.primary) this.ctrlKbds.primary.textContent = `L-Click / ${lbl('riftPrimary')} / LT`;
    if (this.ctrlKbds.secondary) this.ctrlKbds.secondary.textContent = `R-Click / ${lbl('riftSecondary')} / RT`;
    if (this.ctrlKbds.interact) this.ctrlKbds.interact.textContent = `${interact} / X`;
    if (this.ctrlKbds.rotate) this.ctrlKbds.rotate.textContent = `Wheel / ${lbl('rotateLeft')}-${lbl('rotateRight')} / LB-RB`;
    if (this.ctrlKbds.reset) this.ctrlKbds.reset.textContent = `Hold ${lbl('resetHold')} / Hold Y`;
    if (this.ctrlKbds.dismiss) this.ctrlKbds.dismiss.textContent = `${lbl('dismissOracle')} / B`;
    if (this.ctrlKbds.tipInteract) this.ctrlKbds.tipInteract.textContent = interact;
  }

  _renderKeybindList() {
    if (!this.elKeybindList) return;
    this.elKeybindList.innerHTML = '';

    const binds = this.input ? this.input.getKeybinds() : DEFAULT_KEYBINDS;

    for (const [action, label] of Object.entries(KEYBIND_LABELS)) {
      const row = document.createElement('div');
      row.className = 'keybind-row';

      const lbl = document.createElement('span');
      lbl.className = 'keybind-label';
      lbl.textContent = label;

      const btn = document.createElement('button');
      btn.type = 'button';
      const isListening = this._listeningAction === action;
      btn.className = `keybind-btn${isListening ? ' listening' : ''}`;
      btn.textContent = isListening
        ? 'Press Key...'
        : InputManager.formatKeyCode(binds[action]);

      btn.addEventListener('click', () => {
        this._clickSfx();
        if (!this.input) return;
        this._listeningAction = action;
        this._renderKeybindList();
        this.input.beginKeyCapture(action, () => {
          this._listeningAction = null;
          this._renderKeybindList();
          this._syncControlsScreen();
        });
      });

      row.appendChild(lbl);
      row.appendChild(btn);
      this.elKeybindList.appendChild(row);
    }
  }

  setQualityDisplay(quality) {
    this._setActiveGroup(this.qualityBtns, 'quality', quality);
  }

  setBloomDisplay(enabled) {
    this._setActiveGroup(this.bloomBtns, 'bloom', enabled ? 'on' : 'off');
  }

  setPortalResDisplay(res) {
    this._setActiveGroup(this.portalResBtns, 'res', res);
  }

  setColorblindDisplay(mode, palette) {
    this._setActiveGroup(this.cbBtns, 'cb', mode);
    if (palette) {
      document.documentElement.style.setProperty('--rift-a', palette.riftAHex);
      document.documentElement.style.setProperty('--rift-b', palette.riftBHex);
    }
  }

  /** Toggles F8 Clean Trailer HUD Mode (hides HUD chrome while preserving diegetic VFX & Shot 1 Title) */
  setCleanTrailerMode(enabled) {
    this.cleanTrailerMode = Boolean(enabled);
    this.elHud?.classList.toggle('trailer-clean-hud', this.cleanTrailerMode);
  }

  toggleCleanTrailerMode() {
    this.setCleanTrailerMode(!this.cleanTrailerMode);
    return this.cleanTrailerMode;
  }

  syncJourney(journey) {
    this._journey = journey;
    const unlockedCount = journey?.unlockedZones?.length || 1;
    const loreCount = journey?.discoveredLore?.length || 0;
    const activeMeta = WORLD_MAP[journey?.activeZoneIndex ?? 0] || WORLD_MAP[0];

    if (this.elContinueMeta) this.elContinueMeta.textContent = activeMeta.wayshrineName;
    if (this.elNavProgressMeta) {
      this.elNavProgressMeta.textContent = `${unlockedCount} / ${TOTAL_ZONES} Wayshrines`;
    }
    if (this.elWayshrineCounter) {
      this.elWayshrineCounter.textContent = `${unlockedCount} / ${TOTAL_ZONES} Wayshrines`;
    }
    if (this.elLoreCounter) {
      this.elLoreCounter.textContent = `${loreCount} / ${TOTAL_LORE_ECHOES} Echoes`;
    }

    if (this.screens.chapters && !this.screens.chapters.classList.contains('hidden')) {
      this._renderChaptersAtlas();
    }
  }

  _openChaptersAtlas() {
    const activeZone = WORLD_MAP[this._journey?.activeZoneIndex ?? 0] || WORLD_MAP[0];
    this._selectedChapterId = activeZone.chapterId;
    this.closeLoreCodex();
    this._renderChaptersAtlas();
    this._showScreen('chapters');
  }

  _renderChaptersAtlas() {
    if (!this.elChapterTabs || !this.elWayshrineGrid) return;
    const unlocked = new Set(this._journey?.unlockedZones || [0]);
    const completed = new Set(this._journey?.completedZones || []);
    const discoveredLore = new Set(this._journey?.discoveredLore || []);

    this.elChapterTabs.innerHTML = '';
    for (let i = 0; i < CHAPTERS.length; i++) {
      const ch = CHAPTERS[i];
      const chUnlocked = ch.zones.some((z) => unlocked.has(z));
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `chapter-tab${ch.id === this._selectedChapterId ? ' active' : ''}${chUnlocked ? '' : ' locked'}`;
      tab.textContent = ch.label;
      tab.addEventListener('click', () => {
        this._clickSfx();
        this._selectedChapterId = ch.id;
        this.closeLoreCodex();
        this._renderChaptersAtlas();
      });
      this.elChapterTabs.appendChild(tab);
    }

    const chapter = CHAPTERS[this._selectedChapterId] || CHAPTERS[0];
    if (this.elChapterSummaryLabel) this.elChapterSummaryLabel.textContent = chapter.label;
    if (this.elChapterSummaryName) this.elChapterSummaryName.textContent = chapter.name;

    this.elWayshrineGrid.innerHTML = '';
    for (let i = 0; i < chapter.zones.length; i++) {
      const zIdx = chapter.zones[i];
      const meta = WORLD_MAP[zIdx];
      const isUnlocked = unlocked.has(zIdx);
      const isDone = completed.has(zIdx);
      const echo = LORE_ECHOES.find((e) => e.zoneIndex === zIdx);
      const hasEcho = Boolean(echo && discoveredLore.has(echo.id));

      const card = document.createElement('div');
      card.className = `wayshrine-card ${isUnlocked ? 'unlocked' : 'locked'}`;

      const top = document.createElement('div');
      top.className = 'ws-card-top';
      top.innerHTML = `<span>${meta.code}</span><span>${isDone ? '\u2713 CLEARED' : isUnlocked ? 'AWAKENED' : 'SEALED'}</span>`;

      const title = document.createElement('div');
      title.className = 'ws-card-title';
      title.textContent = meta.title;

      const sub = document.createElement('div');
      sub.className = 'ws-card-sub';
      sub.textContent = `Wayshrine: ${meta.wayshrineName}`;

      const actions = document.createElement('div');
      actions.className = 'ws-card-actions';

      if (isUnlocked) {
        const travelBtn = document.createElement('button');
        travelBtn.type = 'button';
        travelBtn.className = 'ws-travel-btn';
        travelBtn.textContent = 'Travel to Wayshrine';
        travelBtn.addEventListener('click', () => {
          this._clickSfx();
          this.closeLoreCodex();
          if (typeof this.onStartZone === 'function') this.onStartZone(zIdx);
        });
        actions.appendChild(travelBtn);
      }

      if (echo) {
        if (hasEcho) {
          const loreBtn = document.createElement('button');
          loreBtn.type = 'button';
          loreBtn.className = 'ws-lore-btn';
          loreBtn.textContent = `\u2605 Echo: ${echo.title}`;
          loreBtn.addEventListener('click', () => {
            this._clickSfx();
            this.openLoreCodex(echo, chapter);
          });
          actions.appendChild(loreBtn);
        } else {
          const lockedSpan = document.createElement('span');
          lockedSpan.className = 'ws-lore-locked';
          lockedSpan.textContent = 'Memory Echo undiscovered';
          actions.appendChild(lockedSpan);
        }
      }

      card.appendChild(top);
      card.appendChild(title);
      card.appendChild(sub);
      card.appendChild(actions);
      this.elWayshrineGrid.appendChild(card);
    }
  }

  openLoreCodex(echo, chapter) {
    if (!this.elCodexDrawer || !echo) return;
    this._activeCodexEcho = echo;
    const chLabel = chapter?.label || `CHAPTER ${echo.chapterId}`;
    if (this.elCodexEyebrow) this.elCodexEyebrow.textContent = `MEMORY ECHO \u00B7 ${chLabel}`;
    if (this.elCodexTitle) this.elCodexTitle.textContent = echo.title;
    if (this.elCodexText) this.elCodexText.textContent = echo.text;
    this.elCodexDrawer.classList.remove('hidden');
    this.elCodexDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  closeLoreCodex() {
    this._activeCodexEcho = null;
    this.elCodexDrawer?.classList.add('hidden');
  }

  showMainMenu(hasSave, journey) {
    this._hasSave = Boolean(hasSave);
    if (journey) this.syncJourney(journey);

    this.elHud?.classList.add('hidden');
    this.elModalConfirm?.classList.add('hidden');
    this.closeLoreCodex();
    this.btnContinue?.classList.toggle('hidden', !this._hasSave);
    this._showScreen('main');
  }

  showHUD() {
    this.elMenuRoot?.classList.add('hidden');
    this.elModalConfirm?.classList.add('hidden');
    this.elPointerLockHint?.classList.add('hidden');
    this.elHud?.classList.remove('hidden');
  }

  showPause(activeZoneIndex = 0) {
    const meta = WORLD_MAP[activeZoneIndex] || WORLD_MAP[0];
    if (this.elPauseEyebrow) this.elPauseEyebrow.textContent = `${meta.chapterLabel} \u00B7 ${meta.chapterName}`;
    if (this.elPauseZoneTitle) this.elPauseZoneTitle.textContent = meta.title;
    if (this.elPauseWayshrineSub) this.elPauseWayshrineSub.textContent = `Wayshrine: ${meta.wayshrineName}`;

    this.elHud?.classList.add('hidden');
    this.elPointerLockHint?.classList.add('hidden');
    this.setHoldResetProgress(0);
    this._settingsReturnScreen = 'pause';
    this._showScreen('pause');
  }

  showPointerLockHint() {
    this.elPointerLockHint?.classList.remove('hidden');
  }

  showVictory(journeyTimeSec = 0, riftsCast = 0, discoveredLoreCount = 0) {
    const mins = Math.floor(journeyTimeSec / 60);
    const secs = Math.floor(journeyTimeSec % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    this._lastVictoryRecord =
      `VERDANT RIFT — Heartwood Awakened | Time: ${timeStr} | Rifts Woven: ${riftsCast} | Memory Echoes: ${discoveredLoreCount}/${TOTAL_LORE_ECHOES}`;

    if (this.elVictoryStats) {
      this.elVictoryStats.innerHTML = `
        <div class="stat-card"><div class="stat-val">${timeStr}</div><div class="stat-lbl">Journey Time</div></div>
        <div class="stat-card"><div class="stat-val">${riftsCast}</div><div class="stat-lbl">Rifts Woven</div></div>
        <div class="stat-card"><div class="stat-val">${discoveredLoreCount} / ${TOTAL_LORE_ECHOES}</div><div class="stat-lbl">Memory Echoes</div></div>
      `;
    }

    this.elHud?.classList.add('hidden');
    this._showScreen('victory');
  }

  showRegionBanner(meta) {
    if (!meta || !this.elRegionBanner) return;
    if (this.elBannerEyebrow) this.elBannerEyebrow.textContent = `${meta.chapterLabel} \u00B7 ${meta.chapterName}`;
    if (this.elBannerTitle) this.elBannerTitle.textContent = meta.title;
    this.elRegionBanner.classList.remove('hidden');
    this._regionTimer = 4.2;
  }

  showBreakoutTitle() {
    if (!this.elBreakoutTitle) return;
    this.elRegionBanner?.classList.add('hidden');
    this._regionTimer = 0;
    this.elBreakoutTitle.classList.remove('hidden');
    this._breakoutTimer = 5.4;
  }

  showWayshrineWhisper(meta, enteredNewChapter = false) {
    if (!meta) return;
    if (this.elWhisperSub) this.elWhisperSub.textContent = meta.wayshrineName;
    this.elWayshrineWhisper?.classList.remove('hidden');
    this._wayshrineTimer = 3.8;
    if (enteredNewChapter && this._breakoutTimer <= 0) {
      this.showRegionBanner(meta);
    }
  }

  showLoreWhisper(echo, totalDiscovered = 1) {
    if (!echo || !this.elLoreWhisper) return;
    if (this.elLoreWhisperCount) {
      this.elLoreWhisperCount.textContent = `${totalDiscovered} / ${TOTAL_LORE_ECHOES}`;
    }
    if (this.elLoreWhisperTitle) this.elLoreWhisperTitle.textContent = echo.title;
    this.elLoreWhisper.classList.remove('hidden');
    this._loreTimer = 4.6;
  }

  triggerPortalWarp(exitColor) {
    if (!this.elPortalWarp) return;
    const isPrimary = exitColor === RIFT_COLOR.PRIMARY || exitColor === RIFT_COLOR.GREEN;
    this.elPortalWarp.classList.remove('warp-green', 'warp-yellow', 'active');
    void this.elPortalWarp.offsetWidth;
    this.elPortalWarp.classList.add(isPrimary ? 'warp-green' : 'warp-yellow', 'active');
    clearTimeout(this._warpTimeout);
    this._warpTimeout = setTimeout(() => {
      this.elPortalWarp?.classList.remove('active');
    }, 280);
  }

  saySylva(text, duration = 7.5) {
    if (!this.subtitlesEnabled || !text || !this.elOracleBox || !this.elOracleText) return;
    this.elOracleText.textContent = text;
    this.elOracleBox.classList.remove('hidden');
    this._oracleTimer = Math.max(3.5, Number(duration) || 7.5);
  }

  skipSylva() {
    this._oracleTimer = 0;
    this.elOracleBox?.classList.add('hidden');
    this.setVoiceSpeaking(false);
  }

  setVoiceSpeaking(speaking) {
    this._isVoiceSpeaking = Boolean(speaking);
    this.elVoiceWave?.classList.toggle('speaking', this._isVoiceSpeaking);
  }

  setHoldResetProgress(progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    if (Math.abs(p - this._lastHoldProgress) < 0.005) return;
    this._lastHoldProgress = p;

    const holding = p > 0.015;
    this.elCrosshair?.classList.toggle('holding-reset', holding);
    this.elHoldResetLabel?.classList.toggle('hidden', !holding);

    if (this.elHoldResetArc) {
      this.elHoldResetArc.style.strokeDashoffset = (HOLD_RING_CIRCUMFERENCE * (1 - p)).toFixed(2);
    }
  }

  update(dt, journeyTimeSec, world) {
    if (!world || !world.player) return;
    const player = world.player;

    if (this.elDamageVignette) {
      this.elDamageVignette.style.opacity = player.damageFlash > 0.01 ? player.damageFlash.toFixed(3) : '0';
    }

    // Diff-guarded Diegetic Chronos Dome Crystalline Periphery Tint
    if (this.elChronosVignette) {
      const cVal = Math.max(0, Math.min(1, Number(player.chronosBlend) || 0));
      const cTarget = player.reducedMotion ? cVal * 0.55 : cVal;
      if (Math.abs(cTarget - this._lastChronosOpacity) > 0.008) {
        this._lastChronosOpacity = cTarget;
        this.elChronosVignette.style.opacity = cTarget > 0.01 ? cTarget.toFixed(3) : '0';
      }
    }

    // Diff-guarded High-Speed Portal Fling & Aether Wind Streaks (disabled in Reduced Motion)
    if (this.elSpeedLines) {
      const sTarget = player.reducedMotion
        ? 0
        : Math.max(0, Math.min(1, Number(player.flingStreakIntensity) || 0)) * 0.85;
      if (Math.abs(sTarget - this._lastSpeedOpacity) > 0.008) {
        this._lastSpeedOpacity = sTarget;
        this.elSpeedLines.style.opacity = sTarget > 0.01 ? sTarget.toFixed(3) : '0';
      }
    }

    const showHp = player.hp < 99.5;
    if (showHp !== this._lastHpVisible) {
      this._lastHpVisible = showHp;
      this.elHpWrap?.classList.toggle('hidden', !showHp);
    }
    if (showHp && this.elHpFill) {
      this.elHpFill.style.width = `${Math.max(0, Math.min(100, player.hp)).toFixed(1)}%`;
    }

    const pLit = Boolean(world.primaryRift);
    const sLit = Boolean(world.secondaryRift);
    const canCast = Boolean(player.aimingPortalable);

    if (pLit !== this._lastPrimaryLit) {
      this._lastPrimaryLit = pLit;
      this.elXhairGreen?.classList.toggle('lit', pLit);
    }
    if (sLit !== this._lastSecondaryLit) {
      this._lastSecondaryLit = sLit;
      this.elXhairYellow?.classList.toggle('lit', sLit);
    }
    if (canCast !== this._lastCanCast) {
      this._lastCanCast = canCast;
      this.elCrosshair?.classList.toggle('can-cast', canCast);
    }

    const showInteract = Boolean(player.canInteractCube && player.interactLabel && this._lastHoldProgress <= 0.015);
    if (showInteract !== this._lastInteractVisible) {
      this._lastInteractVisible = showInteract;
      this.elInteractPrompt?.classList.toggle('hidden', !showInteract);
    }
    if (showInteract && player.interactLabel !== this._lastInteractText) {
      this._lastInteractText = player.interactLabel;
      if (this.elInteractPrompt) this.elInteractPrompt.textContent = player.interactLabel;
    }

    const bloomState = world.bloomAlertState || 'none';
    if (bloomState !== this._lastBloomAlert) {
      this._lastBloomAlert = bloomState;
      if (this.elBloomWarning) {
        if (bloomState === 'none') {
          this.elBloomWarning.classList.add('hidden');
          this.elBloomWarning.classList.remove('firing');
        } else if (bloomState === 'firing') {
          this.elBloomWarning.textContent = 'STALKER BLOOM LOCKED \u2014 FREEZE OR TAKE COVER';
          this.elBloomWarning.classList.remove('hidden');
          this.elBloomWarning.classList.add('firing');
        } else {
          this.elBloomWarning.textContent = 'STALKER BLOOM SCANNING \u2014 HOLD STILL';
          this.elBloomWarning.classList.remove('hidden', 'firing');
        }
      }
    }

    if (this._oracleTimer > 0) {
      this._oracleTimer -= dt;
      if (this._oracleTimer <= 0 && !this._isVoiceSpeaking) {
        this.elOracleBox?.classList.add('hidden');
      }
    }
    if (this._regionTimer > 0) {
      this._regionTimer -= dt;
      if (this._regionTimer <= 0) this.elRegionBanner?.classList.add('hidden');
    }
    if (this._breakoutTimer > 0) {
      this._breakoutTimer -= dt;
      if (this._breakoutTimer <= 0) this.elBreakoutTitle?.classList.add('hidden');
    }
    if (this._wayshrineTimer > 0) {
      this._wayshrineTimer -= dt;
      if (this._wayshrineTimer <= 0) this.elWayshrineWhisper?.classList.add('hidden');
    }
    if (this._loreTimer > 0) {
      this._loreTimer -= dt;
      if (this._loreTimer <= 0) this.elLoreWhisper?.classList.add('hidden');
    }
  }
}