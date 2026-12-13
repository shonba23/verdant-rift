import * as CONSTANTS from './Constants.js';

const MIN_GAIN = 0.0001;
const VOLUME_STORAGE_KEY =
  CONSTANTS.STORAGE_KEYS?.MASTER_VOLUME ||
  CONSTANTS.STORAGE_KEYS?.SFX_VOLUME ||
  CONSTANTS.STORAGE_KEYS?.VOLUME ||
  'verdant_rift_volume';

/**
 * Verdant Rift v6.4 — Tactile Foley, Forest Ambience, Escalating Portal/Palm Hum &
 * Dimensional Sub-Bass Audio Engine (`AudioManager`).
 *
 * Dual-bus mastering topology routed into a gentle `DynamicsCompressorNode` limiter
 * (`-12 dB`, `6:1`) so stacked foley, continuous ambience, `CinematicAudioEngine`,
 * `MusicManager`, and SYLVA's voice stay clean across Desktop (Electron) & Browser:
 *  - Dedicated `voiceBus`, `musicBus`, and shared `reverbInput` buses for `VoiceManager`
 *    and `MusicManager` with smooth auto-ducking (`setVoicePresence`).
 *  - Crisp rhythmic stone footsteps (`step` / `footstep` & stride-synced `updateFootsteps`)
 *    with subtle per-step pitch/filter/heel-toe variation on flagstones.
 *  - Delicate procedural forest breeze & distant woodland bird ambience (adapts smoothly
 *    between sunlit canopy ruins and quiet starry twilight vistas).
 *  - Continuous escalating palm-charge & portal proximity shimmer hum (`updatePortalHum` /
 *    `update`).
 *  - Cinematic portal transit impact (`rift_warp` / `rift_transit` / `portal_enter`): tight
 *    dry sub-bass drop (bypasses reverb) + rushing dimensional air whoosh + resonant
 *    celestial pad/chime chord bloom.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.context = null;
    this._unlocked = false;
    this._disposed = false;
    this._ambiencePaused = false;
    this._voiceDucking = false;
    this._isTwilightMood = false;

    // Saved master/SFX volume (0..1)
    let initialVol = 0.82;
    try {
      const saved = localStorage.getItem(VOLUME_STORAGE_KEY);
      if (saved !== null) {
        const num = Number(saved);
        if (Number.isFinite(num)) {
          initialVol = num > 1.0 ? Math.max(0, Math.min(1, num / 100)) : Math.max(0, Math.min(1, num));
        }
      }
    } catch (_) {
      // Ignore storage access restrictions
    }

    this.masterVolume = initialVol;
    this.sfxVolume = initialVol;
    this.volume = initialVol;
    this._voiceVolume = 0.85;

    // Shared mixing graph nodes
    this.masterGain = null;
    this.masterBus = null;
    this._sfxBus = null;
    this._subBus = null;
    this._ambienceBus = null;
    this._voiceBus = null;
    this._musicBus = null;
    this._reverbInput = null;
    this._reverbSend = null;
    this._convolver = null;
    this._reverbReturn = null;
    this._compressor = null;

    // Cached procedural audio buffers (allocated once on unlock)
    this._pinkNoiseBuf = null;
    this._whiteNoiseBuf = null;

    // Continuous forest breeze + bird chirp timer state
    this._breezeSource = null;
    this._breezeFilter = null;
    this._breezeGain = null;
    this._birdTimer = 2.8;
    this._breezePhase = 0;

    // Continuous escalating palm-charge & portal proximity shimmer hum nodes
    this._humOscA = null;
    this._humOscB = null;
    this._humFilter = null;
    this._humGain = null;
    this._humLevel = 0;

    // Stride-synced stone footstep accumulator
    this._strideDist = 0;
    this._stepStrideLen = 2.25;
    this._stepParity = 0;
    this._lastStepMs = 0;
    this._rngSeed = 48271;
  }

  _rand() {
    this._rngSeed = (this._rngSeed * 16807) % 2147483647;
    return (this._rngSeed - 1) / 2147483646;
  }

  /**
   * Creates/unlocks the Web Audio context and builds the dual-bus mastering graph,
   * stereo cathedral reverb, forest breeze, and continuous portal/palm proximity hum.
   */
  unlock() {
    if (this._disposed || typeof window === 'undefined') return;

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.context = this.ctx;
      } catch (_) {
        return;
      }
      this._buildAudioGraph();
    }

    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(() => {});
    }
    this._unlocked = true;
  }

  init() {
    this.unlock();
  }

  _buildAudioGraph() {
    const ctx = this.ctx;
    if (!ctx) return;

    // Soft mastering compressor protects Electron & browser mixers from stacking distortion
    this._compressor = ctx.createDynamicsCompressor();
    this._compressor.threshold.value = -12;
    this._compressor.knee.value = 16;
    this._compressor.ratio.value = 6.0;
    this._compressor.attack.value = 0.005;
    this._compressor.release.value = 0.18;
    this._compressor.connect(ctx.destination);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = Math.max(MIN_GAIN, this.masterVolume);
    this.masterGain.connect(this._compressor);
    this.masterBus = this.masterGain;

    // 1. Primary SFX Bus (with gentle high-end warmth ceiling)
    this._sfxBus = ctx.createGain();
    this._sfxBus.gain.value = 0.86;
    const sfxWarmLP = ctx.createBiquadFilter();
    sfxWarmLP.type = 'lowpass';
    sfxWarmLP.frequency.value = 5400;
    sfxWarmLP.Q.value = 0.55;
    this._sfxBus.connect(sfxWarmLP);
    sfxWarmLP.connect(this.masterGain);

    // 2. Tight Dry Sub-Bass Bus (bypasses reverb for punchy dimensional drops)
    this._subBus = ctx.createGain();
    this._subBus.gain.value = 0.90;
    this._subBus.connect(this.masterGain);

    // 3. Shared Ancient Sanctuary Cathedral Reverb Bus (shared by SFX, Voice & MusicManager)
    this._reverbInput = ctx.createGain();
    this._reverbInput.gain.value = 1.0;
    this._reverbSend = ctx.createGain();
    this._reverbSend.gain.value = 0.36;
    this._convolver = ctx.createConvolver();
    this._convolver.buffer = this._createSanctuaryIR(ctx, 2.35);
    this._reverbReturn = ctx.createGain();
    this._reverbReturn.gain.value = 0.52;

    this._sfxBus.connect(this._reverbSend);
    this._reverbSend.connect(this._reverbInput);
    this._reverbInput.connect(this._convolver);
    this._convolver.connect(this._reverbReturn);
    this._reverbReturn.connect(this.masterGain);

    // 4. Dedicated Voice Bus for VoiceManager (routes dry + subtle cathedral air)
    this._voiceBus = ctx.createGain();
    this._voiceBus.gain.value = this._voiceVolume;
    const voiceVerbSend = ctx.createGain();
    voiceVerbSend.gain.value = 0.24;
    this._voiceBus.connect(this.masterGain);
    this._voiceBus.connect(voiceVerbSend);
    voiceVerbSend.connect(this._reverbInput);

    // 5. Dedicated Music Bus for MusicManager (ducks gently while SYLVA speaks)
    this._musicBus = ctx.createGain();
    this._musicBus.gain.value = 1.0;
    this._musicBus.connect(this.masterGain);

    // 6. Forest Breeze & Bird Ambience Bus (ducks cleanly on pause or SYLVA dialogue)
    this._ambienceBus = ctx.createGain();
    this._ambienceBus.gain.value = this._ambiencePaused ? MIN_GAIN : 0.42;
    this._ambienceBus.connect(this.masterGain);

    // Pre-generate reusable noise buffers (zero runtime heap allocations)
    this._pinkNoiseBuf = this._createPinkNoiseBuffer(ctx, 4.0);
    this._whiteNoiseBuf = this._createWhiteNoiseBuffer(ctx, 1.2);

    this._startContinuousAmbience();
    this._startContinuousPortalHum();
  }

  _createSanctuaryIR(ctx, durationSec) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const ir = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const decay = Math.pow(1.0 - t, 2.75);
        const w = Math.random() * 2 - 1;
        lp = lp * 0.78 + w * 0.22;
        data[i] = lp * decay * 0.48;
      }
    }
    return ir;
  }

  _createPinkNoiseBuffer(ctx, durationSec) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.028;
        b1 = 0.985 * b1 + w * 0.030;
        b2 = 0.950 * b2 + w * 0.042;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.014) * 1.8));
      }
    }
    return buf;
  }

  _createWhiteNoiseBuffer(ctx, durationSec) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(1, len, rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _startContinuousAmbience() {
    const ctx = this.ctx;
    if (!ctx || !this._pinkNoiseBuf || !this._ambienceBus) return;

    const src = ctx.createBufferSource();
    src.buffer = this._pinkNoiseBuf;
    src.loop = true;

    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 340;
    flt.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.value = 0.055;

    src.connect(flt);
    flt.connect(gain);
    gain.connect(this._ambienceBus);
    src.start();

    this._breezeSource = src;
    this._breezeFilter = flt;
    this._breezeGain = gain;
  }

  _startContinuousPortalHum() {
    const ctx = this.ctx;
    if (!ctx || !this._sfxBus) return;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 146.83;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 220.25;

    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.35;

    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 320;
    flt.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.value = MIN_GAIN;

    oscA.connect(flt);
    oscB.connect(oscBGain);
    oscBGain.connect(flt);
    flt.connect(gain);
    gain.connect(this._sfxBus);

    oscA.start();
    oscB.start();

    this._humOscA = oscA;
    this._humOscB = oscB;
    this._humFilter = flt;
    this._humGain = gain;
  }

  // ===========================================================================
  // BUS ACCESSORS, VOLUME, PAUSE, MOOD & VOICE/MUSIC MANAGER INTEGRATION API
  // ===========================================================================
  getVoiceBus() {
    return this._voiceBus;
  }

  getMusicBus() {
    return this._musicBus;
  }

  getReverbInput() {
    return this._reverbInput;
  }

  setVoiceBusVolume(vol) {
    this._voiceVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    if (this._voiceBus && this.ctx) {
      const now = this.ctx.currentTime;
      this._voiceBus.gain.cancelScheduledValues(now);
      this._voiceBus.gain.setTargetAtTime(Math.max(MIN_GAIN, this._voiceVolume), now, 0.03);
    }
  }

  setVoicePresence(isSpeaking) {
    this._voiceDucking = Boolean(isSpeaking);
    this._syncAmbienceGain();
    if (this._musicBus && this.ctx) {
      const now = this.ctx.currentTime;
      this._musicBus.gain.cancelScheduledValues(now);
      this._musicBus.gain.setTargetAtTime(this._voiceDucking ? 0.58 : 1.0, now, 0.16);
    }
  }

  setVolume(vol) {
    const clamped = Math.max(0, Math.min(1, Number(vol) || 0));
    this.masterVolume = clamped;
    this.sfxVolume = clamped;
    this.volume = clamped;

    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch (_) {
      // Ignore storage quota errors
    }

    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(Math.max(MIN_GAIN, clamped), now, 0.025);
    }
  }

  setMasterVolume(vol) {
    this.setVolume(vol);
  }

  setBiomeMood(moodKey) {
    const k = typeof moodKey === 'string' ? moodKey.toLowerCase() : '';
    this._isTwilightMood =
      k.includes('chapter4') ||
      k.includes('chapter5') ||
      k.includes('chapter6') ||
      k.includes('chapter7') ||
      k.includes('chapter8') ||
      k.includes('observatory') ||
      k.includes('gale') ||
      k.includes('finale');
    this._syncAmbienceGain();
  }

  setGameplayPaused(paused) {
    this.setAmbiencePaused(paused);
  }

  setAmbiencePaused(paused) {
    this._ambiencePaused = Boolean(paused);
    this._syncAmbienceGain();
    if (this._ambiencePaused) {
      this.updatePortalHum(0, 0);
    }
  }

  setPaused(paused) {
    this.setAmbiencePaused(paused);
  }

  setSuspended(suspended) {
    if (!this.ctx) return;
    if (suspended && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!suspended && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _syncAmbienceGain() {
    if (!this._ambienceBus || !this.ctx) return;
    const now = this.ctx.currentTime;
    const target = this._ambiencePaused
      ? MIN_GAIN
      : (this._voiceDucking ? 0.16 : 0.42);
    this._ambienceBus.gain.cancelScheduledValues(now);
    this._ambienceBus.gain.setTargetAtTime(target, now, 0.14);
  }

  // ===========================================================================
  // CONTINUOUS UPDATE: STRIDE FOOTSTEPS, BIRD AMBIENCE & ESCALATING PORTAL HUM
  // ===========================================================================

  updateFootsteps(dt, horizSpeed, grounded) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    if (!grounded || horizSpeed < 0.75) {
      this._strideDist = Math.min(this._strideDist, this._stepStrideLen * 0.72);
      return;
    }

    this._strideDist += horizSpeed * safeDt;
    if (this._strideDist >= this._stepStrideLen) {
      this._strideDist -= this._stepStrideLen;
      this.play('footstep');
    }
  }

  updatePortalHum(proximity01 = 0, charge01 = 0) {
    if (!this._humGain || !this.ctx) return;
    const p = Math.max(0, Math.min(1, Number(proximity01) || 0));
    const c = Math.max(0, Math.min(1, Number(charge01) || 0));
    const level = this._ambiencePaused ? 0 : Math.min(1, Math.max(p, c * 0.85));
    this._humLevel = level;

    const now = this.ctx.currentTime;
    const targetGain = level > 0.015 ? (0.012 + level * level * 0.095) : MIN_GAIN;
    const baseFreq = 146.83 * (1.0 + level * 0.24 + c * 0.14);
    const filterHz = 280 + level * 1450 + c * 520;

    this._humGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this._humOscA.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this._humOscB.frequency.setTargetAtTime(baseFreq * 1.502, now, 0.08);
    this._humFilter.frequency.setTargetAtTime(filterHz, now, 0.08);
  }

  setProximityHum(proximity01, charge01 = 0) {
    this.updatePortalHum(proximity01, charge01);
  }

  update(dt, opts = null) {
    if (!this._unlocked || !this.ctx || this.ctx.state !== 'running') return;
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));

    if (opts && typeof opts === 'object') {
      if (typeof opts.speed === 'number' && typeof opts.grounded === 'boolean') {
        this.updateFootsteps(safeDt, opts.speed, opts.grounded);
      }
      if (opts.portalProximity !== undefined || opts.palmCharge !== undefined) {
        this.updatePortalHum(opts.portalProximity || 0, opts.palmCharge || 0);
      }
    }

    if (this._ambiencePaused) return;

    this._breezePhase += safeDt;
    if (this._breezeFilter && this._breezeGain) {
      const sway = 0.5 + 0.5 * Math.sin(this._breezePhase * 0.32);
      const baseHz = this._isTwilightMood ? 210 : 320;
      const now = this.ctx.currentTime;
      this._breezeFilter.frequency.setTargetAtTime(baseHz + sway * 190, now, 0.25);
      this._breezeGain.gain.setTargetAtTime(0.038 + sway * 0.032, now, 0.25);
    }

    if (!this._isTwilightMood) {
      this._birdTimer -= safeDt;
      if (this._birdTimer <= 0) {
        this._birdTimer = 4.5 + this._rand() * 7.5;
        if (!this._voiceDucking) {
          this._playDistantForestBird();
        }
      }
    }
  }

  // ===========================================================================
  // PROCEDURAL SYNTHESIS HELPERS (Zero Sawtooth Buzz, Clamped Exponential Ramps)
  // ===========================================================================
  _tone(type, fStart, fEnd, dur, peak, {
    delay = 0,
    attack = 0.01,
    filterHz = null,
    filterEndHz = null,
    filterQ = 1.0,
    bus = null,
  } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;

    const t0 = ctx.currentTime + Math.max(0, delay);
    const osc = ctx.createOscillator();
    osc.type = type === 'triangle' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(Math.max(24, fStart), t0);
    if (fEnd !== null && fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t0 + Math.max(0.015, dur));
    }

    const env = ctx.createGain();
    const safePeak = Math.max(MIN_GAIN * 2, peak);
    const atkEnd = t0 + Math.min(dur * 0.55, Math.max(0.004, attack));
    env.gain.setValueAtTime(MIN_GAIN, t0);
    env.gain.linearRampToValueAtTime(safePeak, atkEnd);
    env.gain.exponentialRampToValueAtTime(MIN_GAIN, t0 + Math.max(0.025, dur));

    const out = bus || this._sfxBus;
    if (filterHz !== null) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.Q.value = filterQ;
      flt.frequency.setValueAtTime(Math.max(40, filterHz), t0);
      if (filterEndHz !== null) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(40, filterEndHz), t0 + dur);
      }
      osc.connect(flt);
      flt.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noiseBurst(dur, peak, {
    delay = 0,
    attack = 0.006,
    filterType = 'bandpass',
    freqStart = 800,
    freqEnd = 400,
    Q = 1.6,
    usePink = true,
    bus = null,
  } = {}) {
    const ctx = this.ctx;
    const buf = usePink ? this._pinkNoiseBuf : this._whiteNoiseBuf;
    if (!ctx || !buf) return;

    const t0 = ctx.currentTime + Math.max(0, delay);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = Q;
    flt.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd !== null && freqEnd !== freqStart) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + Math.max(0.015, dur));
    }

    const env = ctx.createGain();
    const safePeak = Math.max(MIN_GAIN * 2, peak);
    const atkEnd = t0 + Math.min(dur * 0.5, Math.max(0.003, attack));
    env.gain.setValueAtTime(MIN_GAIN, t0);
    env.gain.linearRampToValueAtTime(safePeak, atkEnd);
    env.gain.exponentialRampToValueAtTime(MIN_GAIN, t0 + Math.max(0.02, dur));

    src.connect(flt);
    flt.connect(env);
    env.connect(bus || this._sfxBus);

    src.start(t0, this._rand() * Math.max(0.1, buf.duration - 0.3));
    src.stop(t0 + dur + 0.05);
  }

  _playDistantForestBird() {
    const notes = this._rand() < 0.5 ? 2 : 3;
    const base = 2150 + this._rand() * 750;
    for (let i = 0; i < notes; i++) {
      const fA = base * (1.0 + i * 0.09);
      const fB = fA * (this._rand() < 0.5 ? 1.18 : 0.86);
      this._tone('sine', fA, fB, 0.11 + this._rand() * 0.05, 0.018, {
        delay: i * 0.14,
        attack: 0.018,
        bus: this._ambienceBus,
      });
    }
  }

  _playStoneFootstep() {
    const nowMs = performance.now();
    if (nowMs - this._lastStepMs < 165) return;
    this._lastStepMs = nowMs;

    this._stepParity = 1 - this._stepParity;
    const pitchJitter = 0.88 + this._rand() * 0.24 + (this._stepParity ? 0.04 : -0.04);

    this._noiseBurst(0.055, 0.11, {
      attack: 0.003,
      filterType: 'bandpass',
      freqStart: 1350 * pitchJitter,
      freqEnd: 620 * pitchJitter,
      Q: 2.4,
      usePink: false,
    });
    this._tone('sine', 128 * pitchJitter, 62 * pitchJitter, 0.075, 0.12, {
      attack: 0.004,
      bus: this._subBus,
    });
  }

  _playRiftTransit() {
    this._tone('sine', 68, 34, 0.58, 0.44, {
      attack: 0.008,
      bus: this._subBus,
    });
    this._tone('triangle', 124, 54, 0.34, 0.16, {
      attack: 0.008,
      filterHz: 380,
      filterEndHz: 110,
      bus: this._subBus,
    });

    this._noiseBurst(0.52, 0.22, {
      attack: 0.025,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 2100,
      Q: 1.8,
      usePink: true,
    });
    this._noiseBurst(0.46, 0.16, {
      delay: 0.09,
      attack: 0.02,
      filterType: 'lowpass',
      freqStart: 1750,
      freqEnd: 220,
      Q: 1.2,
      usePink: true,
    });

    const chord = this._isTwilightMood
      ? [220.0, 329.63, 493.88, 659.25, 987.77]
      : [293.66, 440.0, 587.33, 739.99];
    for (let i = 0; i < chord.length; i++) {
      this._tone(i < 2 ? 'triangle' : 'sine', chord[i], chord[i] * 1.003, 1.35 + i * 0.18, 0.055 - i * 0.007, {
        delay: 0.06 + i * 0.045,
        attack: 0.08,
        filterHz: 1900,
        filterEndHz: 750,
      });
    }
  }

  // ===========================================================================
  // PUBLIC ONE-SHOT SFX DISPATCHER
  // ===========================================================================
  play(name) {
    if (this._disposed || this.masterVolume <= 0.002) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    switch (name) {
      case 'footstep':
      case 'step':
        this._playStoneFootstep();
        break;

      case 'jump':
        this._tone('sine', 135, 240, 0.13, 0.10, { attack: 0.008 });
        this._noiseBurst(0.09, 0.06, { freqStart: 500, freqEnd: 1100, Q: 1.5 });
        break;

      case 'land':
        this._tone('sine', 96, 42, 0.14, 0.24, { attack: 0.004, bus: this._subBus });
        this._noiseBurst(0.09, 0.14, { filterType: 'lowpass', freqStart: 780, freqEnd: 200, Q: 1.1 });
        break;

      case 'rift_primary':
      case 'rift_secondary':
      case 'rift_cast':
      case 'rift_open':
      case 'rift_a':
      case 'rift_b':
      case 'portal_open':
      case 'portal_shoot': {
        const isSecondary = name === 'rift_secondary' || name === 'rift_b';
        const root = isSecondary ? 329.63 : 293.66;
        this._tone('sine', 82, 46, 0.24, 0.24, { attack: 0.006, bus: this._subBus });
        this._tone('triangle', root * 0.75, root * 1.5, 0.28, 0.11, { attack: 0.01, filterHz: 1800, filterEndHz: 620 });
        this._tone('sine', root * 2.0, root * 3.0, 0.34, 0.07, { delay: 0.02, attack: 0.01 });
        this._noiseBurst(0.24, 0.13, { freqStart: 600, freqEnd: 2200, Q: 2.2 });
        break;
      }

      case 'rift_warp':
      case 'rift_transit':
      case 'portal_enter':
      case 'teleport':
        this._playRiftTransit();
        break;

      case 'rift_fail':
      case 'rift_fizzle':
      case 'portal_fizzle':
      case 'veil_fizzle':
      case 'fizzle':
        this._tone('triangle', 320, 115, 0.26, 0.10, { attack: 0.008, filterHz: 950, filterEndHz: 240 });
        this._noiseBurst(0.24, 0.12, { freqStart: 1400, freqEnd: 320, Q: 2.4 });
        break;

      case 'prism_rotate': {
        const pitch = 0.94 + this._rand() * 0.12;
        this._tone('sine', 784 * pitch, 1046.5 * pitch, 0.16, 0.07, { attack: 0.006 });
        this._tone('sine', 1568 * pitch, 1568 * pitch, 0.20, 0.035, { delay: 0.015, attack: 0.006 });
        this._noiseBurst(0.05, 0.045, { freqStart: 1800, freqEnd: 900, Q: 2.8, usePink: false });
        break;
      }

      case 'pedestal_on':
      case 'prism_align':
        this._tone('sine', 110, 74, 0.22, 0.24, { attack: 0.008, bus: this._subBus });
        this._tone('sine', 440, 587.33, 0.38, 0.09, { delay: 0.02, attack: 0.012 });
        this._tone('sine', 880, 880, 0.48, 0.055, { delay: 0.06, attack: 0.012 });
        break;

      case 'pedestal_off':
        this._tone('sine', 96, 62, 0.18, 0.18, { attack: 0.008, bus: this._subBus });
        this._tone('sine', 440, 293.66, 0.26, 0.075, { attack: 0.01 });
        break;

      case 'gate_open':
        this._tone('sine', 64, 48, 0.65, 0.26, { attack: 0.04, bus: this._subBus });
        this._noiseBurst(0.62, 0.14, { attack: 0.05, filterType: 'lowpass', freqStart: 420, freqEnd: 160, Q: 1.2 });
        this._tone('sine', 369.99, 554.37, 0.55, 0.06, { delay: 0.08, attack: 0.04 });
        break;

      case 'gate_seal':
        this._tone('sine', 72, 38, 0.42, 0.28, { attack: 0.012, bus: this._subBus });
        this._noiseBurst(0.36, 0.16, { attack: 0.015, filterType: 'lowpass', freqStart: 560, freqEnd: 130, Q: 1.4 });
        break;

      case 'great_seal':
      case 'heartwood':
      case 'wing_seal': {
        this._tone('sine', 73.42, 36.71, 1.45, 0.36, { attack: 0.02, bus: this._subBus });
        const notes = [293.66, 440.0, 554.37, 739.99, 1174.66];
        for (let i = 0; i < notes.length; i++) {
          this._tone('sine', notes[i], notes[i] * 1.002, 1.8 - i * 0.12, 0.07 - i * 0.008, {
            delay: i * 0.085,
            attack: 0.03,
          });
        }
        break;
      }

      case 'wayshrine':
      case 'lore_echo':
      case 'chime':
      case 'lore':
      case 'echo': {
        const notes = name === 'wayshrine' ? [440, 587.33, 880, 1174.66] : [587.33, 880, 1108.73];
        for (let i = 0; i < notes.length; i++) {
          this._tone('sine', notes[i], notes[i], 0.95, 0.065 - i * 0.01, {
            delay: i * 0.075,
            attack: 0.015,
          });
        }
        break;
      }

      case 'windstone':
      case 'aether_ride':
        this._tone('sine', 160, 520, 0.36, 0.16, { attack: 0.015 });
        this._noiseBurst(0.42, 0.18, { attack: 0.02, freqStart: 380, freqEnd: 2400, Q: 1.5 });
        break;

      case 'pickup':
      case 'grab':
        this._tone('sine', 260, 440, 0.14, 0.09, { attack: 0.01 });
        this._tone('sine', 520, 660, 0.16, 0.055, { delay: 0.02, attack: 0.01 });
        break;

      case 'drop':
      case 'throw':
        this._tone('sine', 340, 190, 0.12, 0.085, { attack: 0.008 });
        break;

      case 'chronos_on':
      case 'chronos_enter':
        this._tone('sine', 66, 38, 0.55, 0.30, { attack: 0.012, bus: this._subBus });
        this._tone('sine', 659.25, 440, 0.65, 0.065, { attack: 0.02 });
        break;

      case 'chronos_off':
      case 'chronos_exit':
        this._tone('sine', 329.63, 587.33, 0.32, 0.065, { attack: 0.015 });
        break;

      case 'turret_alert':
      case 'bloom_alert':
        this._tone('sine', 880, 1108.73, 0.16, 0.075, { attack: 0.008 });
        this._tone('sine', 1108.73, 1318.51, 0.18, 0.075, { delay: 0.12, attack: 0.008 });
        break;

      case 'turret_fire':
      case 'bloom_shot':
        this._tone('triangle', 460, 140, 0.12, 0.11, { attack: 0.004, filterHz: 1600, filterEndHz: 320 });
        break;

      case 'turret_down':
      case 'bloom_down':
        this._tone('triangle', 380, 95, 0.45, 0.12, { attack: 0.01, filterHz: 920, filterEndHz: 180 });
        break;

      case 'damage':
      case 'death':
        this._tone('sine', 95, 36, 0.35, 0.32, { attack: 0.006, bus: this._subBus });
        this._noiseBurst(0.22, 0.16, { filterType: 'lowpass', freqStart: 700, freqEnd: 140, Q: 1.4 });
        break;

      case 'ui_hover':
        this._tone('sine', 660, 740, 0.06, 0.032, { attack: 0.006 });
        break;

      case 'ui_click':
      default:
        this._tone('sine', 520, 780, 0.085, 0.06, { attack: 0.005 });
        this._tone('sine', 1040, 1040, 0.09, 0.03, { delay: 0.015, attack: 0.005 });
        break;
    }
  }

  dispose() {
    this._disposed = true;
    try {
      this._breezeSource?.stop();
      this._humOscA?.stop();
      this._humOscB?.stop();
      this._breezeSource?.disconnect();
      this._breezeFilter?.disconnect();
      this._breezeGain?.disconnect();
      this._humOscA?.disconnect();
      this._humOscB?.disconnect();
      this._humFilter?.disconnect();
      this._humGain?.disconnect();
      this._sfxBus?.disconnect();
      this._subBus?.disconnect();
      this._ambienceBus?.disconnect();
      this._voiceBus?.disconnect();
      this._musicBus?.disconnect();
      this._reverbInput?.disconnect();
      this._reverbSend?.disconnect();
      this._convolver?.disconnect();
      this._reverbReturn?.disconnect();
      this.masterGain?.disconnect();
      this._compressor?.disconnect();
      if (this.ctx && typeof this.ctx.close === 'function' && this.ctx.state !== 'closed') {
        this.ctx.close().catch(() => {});
      }
    } catch (_) {
      // Safe teardown
    }
    this._breezeSource = null;
    this._humOscA = null;
    this._humOscB = null;
    this._pinkNoiseBuf = null;
    this._whiteNoiseBuf = null;
    this.ctx = null;
    this.context = null;
  }
}