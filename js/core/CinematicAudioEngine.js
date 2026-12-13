/**
 * Verdant Rift v6.4 — Warm Cinema Web Audio Cue Engine (`CinematicAudioEngine`).
 *
 * Non-destructively attaches dedicated 4-Act Story Intro synthesis cues onto `AudioManager`,
 * engineered for clean cinema bass punch without Electron Desktop harshness or clipping:
 *  - Zero sawtooth/square oscillators and zero unfiltered white-noise hiss.
 *  - Dual-bus mastering topology:
 *      * `_subBus`: Clean 36–66 Hz sine sub-bass drops bypass the reverb tank so impacts
 *        hit tight and punchy without muddying the cathedral tail.
 *      * `_cueBus -> _warmFilter (3.0 kHz LP) -> Dry + Stereo Cathedral Convolver`: Warm
 *        sine/triangle pads, chimes, and filtered pink canopy air.
 *      * Both buses sum into a gentle DynamicsCompressor limiter (`-14 dB`, `6:1`) with
 *        conservative headroom so stacked music + SYLVA voice + cues stay clean on Electron.
 *
 * Exact 20.0s 4-Act Intro Cue Sync:
 *  - `playIntroFracture()`    — Act 1 (0.05s): Brooding D2 drone -> Sky Tear crystalline
 *    crack & tight 62->36 Hz sub-boom right at `+1.50s` (`t = 1.55s`).
 *  - `playIntroTimeFreeze()`  — Act 2 (4.50s): Rising D Lydian swell -> reverse-shimmer air
 *    suction -> Chronos Dome time-stop thump & glass fifths at `+1.85s` (`t = 6.35s`) ->
 *    warm low-passed Stalker Bloom pulse & crimson targeting ping at `+3.35s` (`t = 7.85s`).
 *  - `playIntroRiftPlunge()`  — Act 3 (10.50s): Big Portal splash-open -> warm sine/triangle
 *    Shepard-style octave riser -> tight dimensional sub-drop & liquid warp at `+4.10s` ->
 *    clean ~0.45s breath of silence right before Act 4's title reveal.
 *  - `playIntroTitleReveal()` — Act 4 (15.55s): Lush Dmaj9 sanctuary chord bloom -> golden
 *    harp-chime cascade -> airy `RiftHand` ignition lift at `+2.25s` (`t = 17.80s`).
 *  - `cancelIntroCues()`      — Click-free 25 ms fade-out & total node/timer cleanup.
 *
 * Audio Hygiene:
 *  - Reuses pre-generated stereo pink noise & cathedral IR buffers (zero runtime allocations).
 *  - Clamps all exponential ramps strictly >= 0.0001 (prevents WebAudio RangeErrors).
 */

const MIN_GAIN = 0.0001;

export class CinematicAudioEngine {
  /**
   * Attaches the cinematic audio methods directly onto an existing `AudioManager` instance.
   * Safe to call multiple times (idempotent).
   *
   * @param {object} audioManager Live `AudioManager` instance from `GameEngine`
   * @returns {CinematicAudioEngine|null}
   */
  static attach(audioManager) {
    if (!audioManager) return null;
    if (audioManager._cinematicAudio instanceof CinematicAudioEngine) {
      return audioManager._cinematicAudio;
    }

    const engine = new CinematicAudioEngine(audioManager);
    audioManager._cinematicAudio = engine;

    audioManager.playIntroFracture = () => engine.playIntroFracture();
    audioManager.playIntroTimeFreeze = () => engine.playIntroTimeFreeze();
    audioManager.playIntroRiftPlunge = () => engine.playIntroRiftPlunge();
    audioManager.playIntroTitleReveal = () => engine.playIntroTitleReveal();
    audioManager.cancelIntroCues = () => engine.cancelIntroCues();

    return engine;
  }

  /**
   * @param {object} audioManager
   */
  constructor(audioManager) {
    this.audio = audioManager;
    this._ctx = null;
    this._masterGate = null;
    this._cueBus = null;
    this._subBus = null;
    this._warmFilter = null;
    this._dryGain = null;
    this._wetGain = null;
    this._convolver = null;
    this._compressor = null;

    this._pinkNoiseBuf = null;

    this._activeSources = [];
    this._activeTimers = [];
    this._cueToken = 0;
  }

  /**
   * Resolves and unlocks the shared Web Audio context & builds the dual-bus
   * (tight dry sub-bass + warm cathedral reverb) mastering graph on first use.
   *
   * @returns {AudioContext|null}
   */
  _ensureGraph() {
    if (!this.audio) return null;

    if (!this.audio.ctx) {
      try {
        if (typeof this.audio.unlock === 'function') this.audio.unlock();
        else if (typeof this.audio.init === 'function') this.audio.init();
      } catch (_) {
        // Ignore if awaiting user gesture
      }
    }

    const ctx = this.audio.ctx || this.audio.context || null;
    if (!ctx) return null;

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }

    if (this._ctx === ctx && this._masterGate) {
      this._syncVolume();
      return ctx;
    }

    this._ctx = ctx;

    // Master gate enables instant click-free 25 ms fade-out across BOTH melodic and sub buses
    this._masterGate = ctx.createGain();
    this._masterGate.gain.value = 0.64;

    // 1. Melodic & Air Bus -> 3.0 kHz warm low-pass -> Dry + Stereo Cathedral Convolver
    this._cueBus = ctx.createGain();
    this._cueBus.gain.value = 1.0;

    this._warmFilter = ctx.createBiquadFilter();
    this._warmFilter.type = 'lowpass';
    this._warmFilter.frequency.value = 3000;
    this._warmFilter.Q.value = 0.65;

    this._dryGain = ctx.createGain();
    this._dryGain.gain.value = 0.78;

    this._wetGain = ctx.createGain();
    this._wetGain.gain.value = 0.44;

    this._convolver = ctx.createConvolver();
    this._convolver.buffer = this._createSanctuaryImpulse(ctx, 2.55);

    // 2. Tight Dry Sub-Bass Bus (bypasses Convolver so 36–64 Hz punches never muddy)
    this._subBus = ctx.createGain();
    this._subBus.gain.value = 0.92;

    // 3. Soft Mastering Limiter prevents clipping in Electron / Chromium audio mixers
    this._compressor = ctx.createDynamicsCompressor();
    this._compressor.threshold.value = -14;
    this._compressor.knee.value = 18;
    this._compressor.ratio.value = 6.0;
    this._compressor.attack.value = 0.006;
    this._compressor.release.value = 0.20;

    this._cueBus.connect(this._warmFilter);
    this._warmFilter.connect(this._dryGain);
    this._warmFilter.connect(this._convolver);
    this._convolver.connect(this._wetGain);

    this._dryGain.connect(this._masterGate);
    this._wetGain.connect(this._masterGate);
    this._subBus.connect(this._masterGate);
    this._masterGate.connect(this._compressor);

    const targetNode = this.audio.masterGain || this.audio.masterBus || ctx.destination;
    this._compressor.connect(targetNode);

    this._pinkNoiseBuf = this._createPinkNoiseBuffer(ctx, 4.2);

    this._syncVolume();
    return ctx;
  }

  _getMasterScale() {
    const raw = Number(this.audio?.masterVolume ?? this.audio?.sfxVolume ?? this.audio?.volume ?? 0.85);
    if (!Number.isFinite(raw)) return 0.85;
    return Math.max(0.0, Math.min(1.0, raw));
  }

  _syncVolume() {
    if (!this._ctx || !this._masterGate) return;
    const now = this._ctx.currentTime;
    // Balanced cinema headroom leaving room for SYLVA voice & biome stems
    const vol = Math.max(MIN_GAIN, this._getMasterScale() * 0.64);
    this._masterGate.gain.cancelScheduledValues(now);
    this._masterGate.gain.setValueAtTime(vol, now);
  }

  /**
   * Synthesizes a smooth stereo ancient-stone impulse response (2.55s warm decay).
   */
  _createSanctuaryImpulse(ctx, durationSec) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1.0 - t, 2.8);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.80 + white * 0.20;
        data[i] = lp * env * 0.52;
      }
    }
    return impulse;
  }

  _createPinkNoiseBuffer(ctx, durationSec) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.028;
        b1 = 0.985 * b1 + w * 0.030;
        b2 = 0.950 * b2 + w * 0.042;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.014) * 1.8));
      }
    }
    return buf;
  }

  _trackSource(node, stopTime) {
    this._activeSources.push(node);
    node.onended = () => {
      const idx = this._activeSources.indexOf(node);
      if (idx !== -1) this._activeSources.splice(idx, 1);
    };
    if (typeof stopTime === 'number') {
      try {
        node.stop(stopTime);
      } catch (_) {
        // Ignore if already scheduled
      }
    }
    return node;
  }

  _scheduleOsc(ctx, {
    type = 'sine',
    freqStart,
    freqEnd = null,
    freqEndTime = null,
    startTime,
    dur,
    attack = 0.06,
    peak = 0.12,
    filterType = null,
    filterFreq = null,
    filterEndFreq = null,
    filterQ = 0.9,
    destination = null,
  }) {
    const osc = ctx.createOscillator();
    // Strictly pure sine or warm triangle — never harsh sawtooth/square waves
    osc.type = type === 'triangle' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(Math.max(24, freqStart), startTime);
    if (freqEnd !== null) {
      const targetT = freqEndTime !== null ? freqEndTime : startTime + dur;
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(24, freqEnd),
        Math.max(startTime + 0.015, targetT)
      );
    }

    const env = ctx.createGain();
    const safePeak = Math.max(MIN_GAIN * 2, peak);
    const atkEnd = Math.min(startTime + dur * 0.65, startTime + Math.max(0.008, attack));
    env.gain.setValueAtTime(MIN_GAIN, startTime);
    env.gain.linearRampToValueAtTime(safePeak, atkEnd);
    env.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + Math.max(0.03, dur));

    const out = destination || this._cueBus;
    if (filterFreq !== null) {
      const flt = ctx.createBiquadFilter();
      flt.type = filterType || 'lowpass';
      flt.Q.value = filterQ;
      flt.frequency.setValueAtTime(Math.max(35, filterFreq), startTime);
      if (filterEndFreq !== null) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(35, filterEndFreq), startTime + dur);
      }
      osc.connect(flt);
      flt.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(out);
    osc.start(startTime);
    this._trackSource(osc, startTime + dur + 0.08);
    return osc;
  }

  _scheduleAirSweep(ctx, {
    startTime,
    dur,
    attack = 0.4,
    peak = 0.07,
    filterType = 'bandpass',
    freqStart = 260,
    freqEnd = 900,
    Q = 1.6,
    destination = null,
  }) {
    if (!this._pinkNoiseBuf) return null;

    const src = ctx.createBufferSource();
    src.buffer = this._pinkNoiseBuf;
    src.loop = true;

    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = Q;
    flt.frequency.setValueAtTime(Math.max(50, freqStart), startTime);
    flt.frequency.exponentialRampToValueAtTime(Math.max(50, freqEnd), startTime + Math.max(0.03, dur));

    const env = ctx.createGain();
    const safePeak = Math.max(MIN_GAIN * 2, peak);
    const atkEnd = Math.min(startTime + dur * 0.72, startTime + Math.max(0.008, attack));
    env.gain.setValueAtTime(MIN_GAIN, startTime);
    env.gain.linearRampToValueAtTime(safePeak, atkEnd);
    env.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + Math.max(0.03, dur));

    src.connect(flt);
    flt.connect(env);
    env.connect(destination || this._cueBus);

    src.start(startTime);
    this._trackSource(src, startTime + dur + 0.08);
    return src;
  }

  // ===========================================================================
  // ACT 1 (0.05s – 4.5s) — THE FRACTURE: Brooding Drone -> Sky Tear & Clean Sub-Boom
  // ===========================================================================
  playIntroFracture() {
    const ctx = this._ensureGraph();
    if (!ctx) return;

    const t0 = ctx.currentTime + 0.02;

    // 1. Deep brooding D2/A1 twilight sub-drone building into the Sky Tear
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 55.0,
      freqEnd: 48.99,
      startTime: t0,
      dur: 4.45,
      attack: 0.75,
      peak: 0.22,
      destination: this._subBus,
    });
    this._scheduleOsc(ctx, {
      type: 'triangle',
      freqStart: 73.42,
      freqEnd: 110.0,
      startTime: t0,
      dur: 4.3,
      attack: 0.9,
      peak: 0.085,
      filterFreq: 160,
      filterEndFreq: 420,
    });

    // Dark wind-abyss swell leading straight into the Sky Tear at +1.50s (t = 1.55s)
    this._scheduleAirSweep(ctx, {
      startTime: t0,
      dur: 1.55,
      attack: 1.05,
      peak: 0.095,
      freqStart: 180,
      freqEnd: 880,
      Q: 2.0,
    });

    // 2. SKY TEAR IMPACT (+1.50s): tight sine sub-boom + shimmering crystalline shard chimes
    const crackT = t0 + 1.50;

    // Tight, clean chest-hitting sub-bass drop (62 Hz -> 36 Hz on dry sub bus)
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 62.0,
      freqEnd: 36.0,
      freqEndTime: crackT + 0.78,
      startTime: crackT,
      dur: 1.85,
      attack: 0.012,
      peak: 0.42,
      destination: this._subBus,
    });
    // Warm mid-bass body punch (110 Hz -> 55 Hz low-passed triangle)
    this._scheduleOsc(ctx, {
      type: 'triangle',
      freqStart: 110.0,
      freqEnd: 55.0,
      freqEndTime: crackT + 0.36,
      startTime: crackT,
      dur: 0.85,
      attack: 0.01,
      peak: 0.16,
      filterFreq: 340,
      filterEndFreq: 95,
      destination: this._subBus,
    });

    // Soft filtered pink-air crack burst (crisp but never harsh/metallic)
    this._scheduleAirSweep(ctx, {
      startTime: crackT,
      dur: 0.42,
      attack: 0.01,
      peak: 0.14,
      freqStart: 1600,
      freqEnd: 520,
      Q: 1.8,
    });

    // 4 staggered crystalline emerald-gold chimes echoing into cathedral reverb
    const shardFreqs = [587.33, 880.0, 1174.66, 1760.0];
    for (let i = 0; i < shardFreqs.length; i++) {
      this._scheduleOsc(ctx, {
        type: 'sine',
        freqStart: shardFreqs[i],
        freqEnd: shardFreqs[i] * 0.992,
        startTime: crackT + i * 0.04,
        dur: 2.1 - i * 0.20,
        attack: 0.014,
        peak: 0.056 - i * 0.009,
      });
    }

    // Warm resonant D3 harmonic bed sustaining over the fractured monolith
    this._scheduleOsc(ctx, {
      type: 'triangle',
      freqStart: 146.83,
      freqEnd: 146.83,
      startTime: crackT + 0.08,
      dur: 2.75,
      attack: 0.24,
      peak: 0.075,
      filterFreq: 680,
      filterEndFreq: 240,
    });
  }

  // ===========================================================================
  // ACT 2 (4.50s – 10.5s) — THE LIVING SANCTUARY: Swell -> Chronos Freeze -> Bloom
  // ===========================================================================
  playIntroTimeFreeze() {
    const ctx = this._ensureGraph();
    if (!ctx) return;

    const t0 = ctx.currentTime + 0.02;

    // 1. Rising Ethereal D Lydian Sanctuary Swell (0.0s -> 1.85s)
    const swellNotes = [146.83, 220.0, 293.66, 369.99];
    for (let i = 0; i < swellNotes.length; i++) {
      this._scheduleOsc(ctx, {
        type: i < 2 ? 'triangle' : 'sine',
        freqStart: swellNotes[i],
        freqEnd: swellNotes[i] * 1.003,
        startTime: t0,
        dur: 2.05,
        attack: 1.15,
        peak: 0.068,
        filterFreq: 380,
        filterEndFreq: 1750,
      });
    }

    // 2. CHRONOS DOME FREEZE (+1.85s -> t = 6.35s): smooth reverse-air suction -> deep time-stop thump
    const suctionT = t0 + 1.25;
    const freezeT = t0 + 1.85;

    this._scheduleAirSweep(ctx, {
      startTime: suctionT,
      dur: 0.58,
      attack: 0.48,
      peak: 0.13,
      freqStart: 220,
      freqEnd: 1950,
      Q: 3.2,
    });
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 392.0,
      freqEnd: 880.0,
      startTime: suctionT,
      dur: 0.58,
      attack: 0.46,
      peak: 0.065,
    });

    // Clean deep damped Chronos time-stop thump on dry sub bus
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 58.0,
      freqEnd: 39.0,
      freqEndTime: freezeT + 0.55,
      startTime: freezeT,
      dur: 1.45,
      attack: 0.014,
      peak: 0.36,
      destination: this._subBus,
    });

    // Suspended crystalline violet fifths hanging in frozen air
    const chronosGlass = [440.0, 659.25, 987.77];
    for (let i = 0; i < chronosGlass.length; i++) {
      this._scheduleOsc(ctx, {
        type: 'sine',
        freqStart: chronosGlass[i],
        freqEnd: chronosGlass[i] * 0.996,
        startTime: freezeT + i * 0.045,
        dur: 2.45,
        attack: 0.03,
        peak: 0.052 - i * 0.008,
      });
    }

    // 3. STALKER BLOOM PETAL SNAP & WARM LOW-END LOCK-ON (+3.35s -> t = 7.85s)
    const bloomT = t0 + 3.35;

    // Soft organic petal-snap whoosh
    this._scheduleAirSweep(ctx, {
      startTime: bloomT,
      dur: 0.18,
      attack: 0.01,
      peak: 0.12,
      freqStart: 1200,
      freqEnd: 380,
      Q: 2.4,
    });

    // Warm dark tension swell (low-passed detuned triangles — tense without any sawtooth buzz!)
    this._scheduleOsc(ctx, {
      type: 'triangle',
      freqStart: 116.54,
      freqEnd: 110.0,
      startTime: bloomT + 0.04,
      dur: 2.15,
      attack: 0.20,
      peak: 0.10,
      filterFreq: 300,
      filterEndFreq: 680,
      filterQ: 1.8,
    });
    this._scheduleOsc(ctx, {
      type: 'triangle',
      freqStart: 123.47,
      freqEnd: 118.0,
      startTime: bloomT + 0.04,
      dur: 2.15,
      attack: 0.22,
      peak: 0.085,
      filterFreq: 340,
      filterEndFreq: 740,
      filterQ: 1.8,
    });

    // Clean twin crimson targeting chimes
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 932.33,
      freqEnd: 1108.73,
      startTime: bloomT + 0.24,
      dur: 0.42,
      attack: 0.015,
      peak: 0.052,
    });
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 1108.73,
      freqEnd: 1318.51,
      startTime: bloomT + 0.60,
      dur: 0.52,
      attack: 0.015,
      peak: 0.058,
    });
  }

  // ===========================================================================
  // ACT 3 (10.50s – 15.5s) — THE BIG PORTAL PLUNGE: Warm Riser -> Sub-Drop -> Silence Breath
  // ===========================================================================
  playIntroRiftPlunge() {
    const ctx = this._ensureGraph();
    if (!ctx) return;

    const t0 = ctx.currentTime + 0.02;

    // 1. Living Big Portal Splash-Open Swell (+0.0s)
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 56.0,
      freqEnd: 110.0,
      freqEndTime: t0 + 0.45,
      startTime: t0,
      dur: 0.72,
      attack: 0.02,
      peak: 0.28,
      destination: this._subBus,
    });
    this._scheduleAirSweep(ctx, {
      startTime: t0,
      dur: 0.52,
      attack: 0.02,
      peak: 0.13,
      freqStart: 420,
      freqEnd: 1650,
      Q: 2.0,
    });

    // 2. SMOOTH HARMONIC OCTAVE RISER (+0.20s -> +4.10s) — zero harsh sawtooth buzz!
    // Cuts cleanly after the +4.12s impact drop to leave a ~0.45s breath before Act 4's title chord!
    const riseStart = t0 + 0.20;
    const riseDur = 3.92;
    const impactT = t0 + 4.12;

    const shepardBases = [73.42, 146.83, 293.66, 587.33]; // D2, D3, D4, D5 rising 1 octave
    for (let i = 0; i < shepardBases.length; i++) {
      const f = shepardBases[i];
      this._scheduleOsc(ctx, {
        type: i === 1 ? 'triangle' : 'sine',
        freqStart: f,
        freqEnd: f * 2.0,
        startTime: riseStart,
        dur: riseDur,
        attack: riseDur * 0.74,
        peak: i === 0 ? 0.18 : i === 1 ? 0.085 : 0.062 - i * 0.008,
        filterFreq: i === 1 ? 360 : null,
        filterEndFreq: i === 1 ? 1500 : null,
        destination: i === 0 ? this._subBus : this._cueBus,
      });
    }

    // Accelerating smooth pink-air vortex wind rush
    this._scheduleAirSweep(ctx, {
      startTime: riseStart,
      dur: riseDur,
      attack: riseDur * 0.76,
      peak: 0.16,
      freqStart: 240,
      freqEnd: 2100,
      Q: 2.6,
    });

    // 3. CLEAN DIMENSIONAL BASS-DROP & WARP WHOOSH (+4.12s -> gates cleanly at +4.56s!)
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 64.0,
      freqEnd: 34.0,
      freqEndTime: impactT + 0.36,
      startTime: impactT,
      dur: 0.46,
      attack: 0.008,
      peak: 0.48,
      destination: this._subBus,
    });
    this._scheduleAirSweep(ctx, {
      startTime: impactT,
      dur: 0.40,
      attack: 0.01,
      peak: 0.18,
      filterType: 'lowpass',
      freqStart: 1800,
      freqEnd: 140,
      Q: 1.6,
      destination: this._subBus,
    });

    // Pure crystalline flash-chime right as the silence breath opens
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 1174.66,
      freqEnd: 1760.0,
      startTime: impactT + 0.02,
      dur: 0.30,
      attack: 0.008,
      peak: 0.068,
      destination: this._subBus,
    });
  }

  // ===========================================================================
  // ACT 4 (15.55s – 20.0s) — THE AWAKENING: Lush Dmaj9 Title Bloom + RiftHand Lift
  // ===========================================================================
  playIntroTitleReveal() {
    const ctx = this._ensureGraph();
    if (!ctx) return;

    const t0 = ctx.currentTime + 0.02;

    // 1. Warm grounding D2 (73.42 Hz) tonic resolution on dry sub bus
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 73.42,
      freqEnd: 73.42,
      startTime: t0,
      dur: 4.35,
      attack: 0.22,
      peak: 0.26,
      destination: this._subBus,
    });

    // 2. Lush, serene Dmaj9 sanctuary pad blooming into cathedral reverb
    const chord = [
      { f: 146.83, type: 'triangle', peak: 0.072 }, // D3
      { f: 220.00, type: 'triangle', peak: 0.062 }, // A3
      { f: 329.63, type: 'sine',     peak: 0.060 }, // E4 (9th)
      { f: 369.99, type: 'sine',     peak: 0.060 }, // F#4 (major 3rd)
      { f: 554.37, type: 'sine',     peak: 0.044 }, // C#5 (maj7)
      { f: 880.00, type: 'sine',     peak: 0.030 }, // A5 (halo)
    ];

    for (let i = 0; i < chord.length; i++) {
      const voice = chord[i];
      this._scheduleOsc(ctx, {
        type: voice.type,
        freqStart: voice.f * 0.998,
        freqEnd: voice.f,
        freqEndTime: t0 + 0.55,
        startTime: t0 + i * 0.05,
        dur: 4.4 - i * 0.10,
        attack: 0.38 + i * 0.06,
        peak: voice.peak,
        filterFreq: 1650,
        filterEndFreq: 680,
      });
    }

    // 3. Cascading golden harp-chime shimmer across the metallic title sweep
    const chimes = [587.33, 739.99, 880.00, 1108.73, 1318.51];
    for (let i = 0; i < chimes.length; i++) {
      this._scheduleOsc(ctx, {
        type: 'sine',
        freqStart: chimes[i],
        startTime: t0 + 0.20 + i * 0.16,
        dur: 2.15,
        attack: 0.018,
        peak: 0.046 - i * 0.004,
      });
    }

    // 4. Soft airy harmonic lift (+2.25s -> t = 17.80s as RiftHand rises cleanly into P1)
    const handT = t0 + 2.25;
    this._scheduleOsc(ctx, {
      type: 'sine',
      freqStart: 293.66,
      freqEnd: 587.33,
      freqEndTime: handT + 0.72,
      startTime: handT,
      dur: 1.65,
      attack: 0.24,
      peak: 0.058,
    });
    this._scheduleAirSweep(ctx, {
      startTime: handT,
      dur: 1.25,
      attack: 0.28,
      peak: 0.052,
      freqStart: 340,
      freqEnd: 1220,
      Q: 1.8,
    });
  }

  /**
   * Immediately silences all running cinematic intro cues without audio clicks/pops
   * and releases every scheduled node & timer (used on Skip, Quit, or sequence end).
   */
  cancelIntroCues() {
    this._cueToken += 1;

    for (let i = 0; i < this._activeTimers.length; i++) {
      clearTimeout(this._activeTimers[i]);
    }
    this._activeTimers.length = 0;

    const ctx = this._ctx;
    if (this._masterGate && ctx) {
      const now = ctx.currentTime;
      this._masterGate.gain.cancelScheduledValues(now);
      this._masterGate.gain.setTargetAtTime(MIN_GAIN, now, 0.012);
    }

    const stopAt = ctx ? ctx.currentTime + 0.04 : 0;
    for (let i = 0; i < this._activeSources.length; i++) {
      const node = this._activeSources[i];
      try {
        node.onended = null;
        node.stop(stopAt);
      } catch (_) {
        // Ignore already-stopped nodes
      }
    }
    this._activeSources.length = 0;
  }

  dispose() {
    this.cancelIntroCues();
    if (this._masterGate) {
      try {
        this._cueBus?.disconnect();
        this._subBus?.disconnect();
        this._warmFilter?.disconnect();
        this._dryGain?.disconnect();
        this._wetGain?.disconnect();
        this._convolver?.disconnect();
        this._masterGate.disconnect();
        this._compressor?.disconnect();
      } catch (_) {
        // Ignore disconnect errors during teardown
      }
    }
    this._masterGate = null;
    this._cueBus = null;
    this._subBus = null;
    this._warmFilter = null;
    this._dryGain = null;
    this._wetGain = null;
    this._convolver = null;
    this._compressor = null;
    this._pinkNoiseBuf = null;
    this._ctx = null;
  }
}