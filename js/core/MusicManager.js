import { STORAGE_KEYS } from './Constants.js';

/**
 * 5 Distinct Modal Harmonic Palettes for the Built-In Generative Ambient Score:
 * Each palette defines warm pad drone pitches, melodic arpeggio scale tones,
 * timbre character, and pacing so every chapter biome has its own musical identity.
 */
const BIOME_SCORES = Object.freeze({
  sanctum_dawn: {
    // D Lydian — serene dawn warmth (Prologue & Chapter I)
    drone: [146.83, 220.0, 293.66],
    scale: [293.66, 329.63, 369.99, 415.30, 440.0, 554.37, 587.33],
    padCutoff: 640,
    noteWave: 'sine',
    intervalMs: [2100, 3800],
    reverbSend: 0.62,
  },
  canopy_mystery: {
    // A Dorian — dappled emerald woodland harp/cello (Chapters II & III)
    drone: [110.0, 164.81, 261.63],
    scale: [220.0, 246.94, 261.63, 293.66, 329.63, 369.99, 440.0],
    padCutoff: 560,
    noteWave: 'triangle',
    intervalMs: [1900, 3400],
    reverbSend: 0.68,
  },
  crystal_grotto: {
    // F# Aeolian — resonant glass harmonica & deep cavern sub-bass (Chapter IV)
    drone: [92.5, 185.0, 277.18],
    scale: [369.99, 440.0, 493.88, 554.37, 659.25, 739.99, 880.0],
    padCutoff: 520,
    noteWave: 'sine',
    intervalMs: [2300, 4200],
    reverbSend: 0.85,
  },
  chronos_dusk: {
    // C Minor 9 — gentle ticking celestial celesta & twilight synth (Chapter V)
    drone: [130.81, 196.0, 293.66],
    scale: [261.63, 293.66, 311.13, 392.0, 466.16, 523.25, 587.33],
    padCutoff: 680,
    noteWave: 'triangle',
    intervalMs: [1350, 2200],
    reverbSend: 0.72,
  },
  gale_heartwood: {
    // E Major / Mixolydian — soaring strings & radiant finale swell (Chapters VI–VIII)
    drone: [164.81, 246.94, 329.63],
    scale: [329.63, 369.99, 415.30, 493.88, 554.37, 659.25, 739.99],
    padCutoff: 780,
    noteWave: 'sine',
    intervalMs: [1700, 3100],
    reverbSend: 0.76,
  },
});

/**
 * Verdant Rift v6.0 — Adaptive Ambient Biome Soundtrack Engine.
 * - Plays lush, meditative, biome-specific generative music routed directly into
 *   AudioManager's `musicBus` & cathedral `reverbSend`.
 * - Guardrail #3 (Zero 404 Console Spam): `STUDIO_MUSIC_MANIFEST` defaults all tracks
 *   to `false`. Drop any seamless looping `.ogg` or `.mp3` into `public/assets/music/`
 *   and flip its entry to `true` (or `'mp3'`) to automatically crossfade studio tracks.
 * - Cleanly fades silent on Pause and stops timers when backgrounded (`setSuspended`).
 */
export class MusicManager {
  /**
   * Opt-in studio music drop-in manifest (`public/assets/music/${trackId}.ogg`).
   * Flip any entry to `true` (for .ogg) or `'mp3'` once you place the file in `public/assets/music/`.
   */
  static STUDIO_MUSIC_MANIFEST = Object.freeze({
    sanctum_dawn: false,
    canopy_mystery: false,
    crystal_grotto: false,
    chronos_dusk: false,
    gale_heartwood: false,
  });

  constructor(audioManager) {
    this.audio = audioManager;

    const savedVol = localStorage.getItem(STORAGE_KEYS.MUSIC_VOLUME);
    this.volume = savedVol !== null ? Math.max(0, Math.min(1, Number(savedVol) / 100)) : 0.62;

    this._unlocked = false;
    this._paused = false;
    this._suspended = false;
    this._currentTrackId = 'sanctum_dawn';
    this._activeMode = 'none'; // 'none' | 'generative' | 'studio'

    // Master music output node feeding AudioManager.musicBus
    this._outGain = null;
    this._padFilter = null;
    this._padGain = null;
    this._padOscs = [];
    this._noteTimer = null;
    this._stepIdx = 0;

    // Optional studio buffer playback state
    this._bufferCache = new Map();
    this._activeStudioSource = null;
    this._activeStudioGain = null;
    this._loadToken = 0;
  }

  unlock() {
    if (this._unlocked) return;
    if (!this.audio?.ctx || !this.audio.getMusicBus()) return;
    this._unlocked = true;

    const ctx = this.audio.ctx;
    this._outGain = ctx.createGain();
    this._outGain.gain.value = this._effectiveGain();
    this._outGain.connect(this.audio.getMusicBus());

    this._startTrack(this._currentTrackId);
  }

  _effectiveGain() {
    if (this._paused || this._suspended || this.volume <= 0.005) return 0.0001;
    return this.volume;
  }

  _syncOutputGain(rampSec = 0.25) {
    if (!this._outGain || !this.audio?.ctx) return;
    const now = this.audio.ctx.currentTime;
    this._outGain.gain.cancelScheduledValues(now);
    this._outGain.gain.setTargetAtTime(this._effectiveGain(), now, rampSec);
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    localStorage.setItem(STORAGE_KEYS.MUSIC_VOLUME, String(Math.round(this.volume * 100)));
    this._syncOutputGain(0.08);
  }

  setPaused(paused) {
    const next = Boolean(paused);
    if (next === this._paused) return;
    this._paused = next;
    this._syncOutputGain(next ? 0.12 : 0.35);
  }

  setSuspended(suspended) {
    this._suspended = Boolean(suspended);
    this._syncOutputGain(0.08);
  }

  /** Crossfades cleanly into the target biome track (`sanctum_dawn` .. `gale_heartwood`) */
  setTrack(trackId) {
    const resolved = BIOME_SCORES[trackId] ? trackId : 'sanctum_dawn';
    if (resolved === this._currentTrackId && this._activeMode !== 'none') return;
    this._currentTrackId = resolved;

    if (!this._unlocked) return;
    this._startTrack(resolved);
  }

  _startTrack(trackId) {
    const token = ++this._loadToken;
    const manifestEntry = MusicManager.STUDIO_MUSIC_MANIFEST[trackId];

    if (manifestEntry) {
      const ext = manifestEntry === 'mp3' ? 'mp3' : 'ogg';
      this._playStudioLoop(trackId, ext, token);
    } else {
      this._stopStudioLoop();
      this._transitionGenerative(trackId);
    }
  }

  async _playStudioLoop(trackId, ext, token) {
    try {
      const ctx = this.audio.ctx;
      let buffer = this._bufferCache.get(trackId);
      if (!buffer) {
        const res = await fetch(`./assets/music/${trackId}.${ext}`);
        if (!res.ok) throw new Error('Studio music missing');
        const arr = await res.arrayBuffer();
        buffer = await ctx.decodeAudioData(arr);
        this._bufferCache.set(trackId, buffer);
      }

      if (token !== this._loadToken) return;

      this._stopGenerative();
      this._stopStudioLoop(1.1);

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.65, now + 1.4);

      src.connect(gain);
      gain.connect(this._outGain);
      src.start(now);

      this._activeStudioSource = src;
      this._activeStudioGain = gain;
      this._activeMode = 'studio';
    } catch (_) {
      if (token === this._loadToken) {
        this._transitionGenerative(trackId);
      }
    }
  }

  _stopStudioLoop(fadeSec = 0.6) {
    if (!this._activeStudioSource || !this.audio?.ctx) return;
    const oldSrc = this._activeStudioSource;
    const oldGain = this._activeStudioGain;
    this._activeStudioSource = null;
    this._activeStudioGain = null;

    const now = this.audio.ctx.currentTime;
    try {
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setTargetAtTime(0.0001, now, fadeSec * 0.3);
      oldSrc.stop(now + fadeSec + 0.15);
    } catch (_) {
      // Ignore already-stopped source
    }
  }

  _transitionGenerative(trackId) {
    const score = BIOME_SCORES[trackId] || BIOME_SCORES.sanctum_dawn;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    if (this._padOscs.length === 0) {
      // Build reusable warm stereo-detuned ambient drone bed once
      this._padFilter = ctx.createBiquadFilter();
      this._padFilter.type = 'lowpass';
      this._padFilter.frequency.value = score.padCutoff;
      this._padFilter.Q.value = 0.75;

      this._padGain = ctx.createGain();
      this._padGain.gain.setValueAtTime(0.0001, now);
      this._padGain.gain.setTargetAtTime(0.048, now, 1.1);

      this._padFilter.connect(this._padGain);
      this._padGain.connect(this._outGain);
      if (this.audio.getReverbInput()) {
        const padWet = ctx.createGain();
        padWet.gain.value = 0.45;
        this._padGain.connect(padWet);
        padWet.connect(this.audio.getReverbInput());
      }

      // Slow organic filter breathing LFO
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08;
      lfoDepth.gain.value = 140;
      lfo.connect(lfoDepth);
      lfoDepth.connect(this._padFilter.frequency);
      lfo.start();

      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.value = score.drone[i];
        osc.detune.value = (i - 1) * 4.5;
        osc.connect(this._padFilter);
        osc.start();
        this._padOscs.push(osc);
      }
    } else {
      // Smoothly glide harmonic drone & filter cutoff into the new biome's key
      this._padFilter.frequency.setTargetAtTime(score.padCutoff, now, 1.2);
      this._padGain.gain.setTargetAtTime(0.048, now, 0.8);
      for (let i = 0; i < this._padOscs.length; i++) {
        this._padOscs[i].frequency.setTargetAtTime(score.drone[i], now, 1.4);
      }
    }

    this._activeMode = 'generative';
    this._scheduleNextMotifNote();
  }

  _stopGenerative() {
    if (this._noteTimer) {
      clearTimeout(this._noteTimer);
      this._noteTimer = null;
    }
    if (this._padGain && this.audio?.ctx) {
      this._padGain.gain.setTargetAtTime(0.0001, this.audio.ctx.currentTime, 0.4);
    }
  }

  _scheduleNextMotifNote() {
    if (this._noteTimer) clearTimeout(this._noteTimer);
    const score = BIOME_SCORES[this._currentTrackId] || BIOME_SCORES.sanctum_dawn;
    const [minMs, maxMs] = score.intervalMs;
    const delay = minMs + Math.random() * (maxMs - minMs);

    this._noteTimer = setTimeout(() => {
      if (this._activeMode !== 'generative') return;
      if (
        this.audio?.ctx &&
        this.audio.ctx.state === 'running' &&
        !this._paused &&
        !this._suspended &&
        !document.hidden &&
        this.volume > 0.01
      ) {
        this._playMotifNote();
      }
      this._scheduleNextMotifNote();
    }, delay);
  }

  /** Plays a gentle, reverberant modal harp/celesta/glass note fitting the current biome */
  _playMotifNote() {
    const score = BIOME_SCORES[this._currentTrackId] || BIOME_SCORES.sanctum_dawn;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    // Gentle melodic walk across the biome's scale (avoids random atonality)
    const stepDelta = Math.random() > 0.5 ? 1 : -1;
    this._stepIdx = (this._stepIdx + stepDelta + score.scale.length) % score.scale.length;
    if (Math.random() < 0.28) {
      this._stepIdx = Math.floor(Math.random() * score.scale.length);
    }

    const freq = score.scale[this._stepIdx];
    const dur = 2.6 + Math.random() * 1.4;

    const osc = ctx.createOscillator();
    osc.type = score.noteWave;
    osc.frequency.setValueAtTime(freq, now);

    // Soft octave shimmer overtone for harp/glass warmth
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.22;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.055, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    env.connect(this._outGain);

    if (this.audio.getReverbInput()) {
      const wet = ctx.createGain();
      wet.gain.value = score.reverbSend * this.volume;
      env.connect(wet);
      wet.connect(this.audio.getReverbInput());
    }

    osc.start(now);
    overtone.start(now);
    osc.stop(now + dur + 0.05);
    overtone.stop(now + dur + 0.05);
  }
}