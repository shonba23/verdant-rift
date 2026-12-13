import { STORAGE_KEYS, VOICE_SCRIPT } from './Constants.js';

/**
 * Open vocal formant pairs [F1, F2] (Hz) giving SYLVA's ethereal spirit-voice
 * a warm, breathy sanctuary resonance in both Desktop (Electron) and Web builds.
 */
const SPIRIT_VOWELS = Object.freeze([
  [640, 1140], // "ah" — warm open resonance
  [360, 820],  // "oo" — deep hollow sanctuary breath
  [490, 1680], // "eh" — gentle luminous inflection
  [340, 1980], // "ee" — crystalline airy overtone
  [440, 990],  // "oh" — calm ancient cadence
]);

/**
 * Musical modes mapped automatically from `lineId` prefix:
 *  - intro / outro / zone_*: D Lydian — warm, mythic wonder
 *  - lore (lore_*):          A Dorian — wistful, ancient memory
 *  - reactive (react_*):     E Pentatonic — bright, affirmative chime
 *  - warning (err_*):        D Aeolian — soft, gentle caution
 */
const SPIRIT_MODES = Object.freeze({
  arrival:  [293.66, 329.63, 369.99, 415.30, 440.00, 493.88, 554.37, 587.33],
  lore:     [261.63, 293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 523.25],
  reactive: [329.63, 369.99, 415.30, 493.88, 554.37, 659.25],
  warning:  [261.63, 293.66, 311.13, 349.23, 392.00, 440.00],
});

/**
 * SYLVA is an old ghost wizard (he/him). Every scripted line ships as a recorded clip
 * (`public/assets/voice/*.mp3`, see tools/voice/). Web Speech is only a last resort for
 * text that has no clip, and then ONLY a natural male Neural / Online voice, read slow
 * and low. Legacy SAPI5 voices ("Microsoft David Desktop", "eSpeak") are never used.
 */
const NEURAL_VOICE_PATTERNS = Object.freeze([
  /microsoft\s+(ryan|thomas|george|guy|christopher|davis|andrew|brian|eric|roger|steffan)\s+online/i,
  /google\s+uk\s+english\s+male/i,
  /daniel\s*\((enhanced|premium)\)|arthur\s*\((enhanced|premium)\)/i,
]);

/** Where the recorded SYLVA clips live (copied from public/ into the build). */
const VOICE_CLIP_DIR = './assets/voice/';

/** Same text test used when the clips were rendered: ignores case, spacing and punctuation. */
function normalizeLine(text) {
  return String(text || '')
    .replace(/^SYLVA:\s*/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Loads a file as an ArrayBuffer; falls back to XHR where fetch() refuses file:// (Electron). */
function loadArrayBuffer(url) {
  const viaXhr = () => new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest === 'undefined') {
      reject(new Error('No XMLHttpRequest'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'arraybuffer';
    xhr.onload = () => {
      // file:// answers with status 0
      if ((xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300)) && xhr.response) {
        resolve(xhr.response);
      } else {
        reject(new Error(`HTTP ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('XHR failed'));
    xhr.send();
  });
  if (typeof fetch !== 'function') return viaXhr();
  return fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .catch(() => viaXhr());
}

/**
 * Splits long text into natural sentence chunks (<= 170 chars) so Neural TTS
 * never hits Chromium's 15-second utterance stall.
 *
 * @param {string} text
 * @returns {string[]}
 */
function splitIntoSpeechChunks(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= 170) return [clean];

  const rawSentences = clean.match(/[^.!?—;]+[.!?—;]?/g) || [clean];
  const chunks = [];
  let current = '';

  for (let i = 0; i < rawSentences.length; i++) {
    const part = rawSentences[i].trim();
    if (!part) continue;
    if (!current) {
      current = part;
    } else if ((current.length + part.length + 1) <= 170) {
      current = `${current} ${part}`;
    } else {
      chunks.push(current);
      current = part;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Verdant Rift v6.4 — SYLVA Spirit Vocal-Chime & Neural Voice Engine (`VoiceManager`).
 *
 * Designed for crisp, warm audio across BOTH Desktop (Electron) and Browser builds:
 *  1. Recorded Ghost-Wizard Voice: plays `./assets/voice/${lineId}.mp3` (listed in
 *     `assets/voice/manifest.json`, rendered by tools/voice/) through `AudioManager.voiceBus`
 *     whenever the clip's recorded text matches the on-screen line.
 *  2. Neural-Only Spoken TTS: Uses `window.speechSynthesis` ONLY when a genuine
 *     Neural / Online Natural voice is installed (never harsh legacy Windows SAPI5 TTS).
 *  3. Warm WebAudio Sanctuary Spirit Voice (Default in Electron Desktop):
 *     Synthesizes an expressive, low-pass-warmed vocal formant + harmonic chime phrase
 *     inside cathedral reverb with zero harsh frequencies and zero clipping.
 */
export class VoiceManager {
  static STUDIO_VOICE_MANIFEST = Object.create(null);

  static registerStudioLine(lineId, ext = 'ogg', meta = null) {
    if (!lineId) return;
    VoiceManager.STUDIO_VOICE_MANIFEST[lineId] = ext;
    if (meta) VoiceManager.STUDIO_VOICE_META[lineId] = meta;
  }

  /** lineId -> { text, duration } for recorded clips (filled from manifest.json) */
  static STUDIO_VOICE_META = Object.create(null);

  constructor(audioManager, uiManager) {
    this.audio = audioManager;
    this.ui = uiManager;

    const savedEnabled = localStorage.getItem(STORAGE_KEYS.VOICE_ENABLED);
    this.enabled = savedEnabled === null ? true : savedEnabled === '1';

    const savedVol = localStorage.getItem(STORAGE_KEYS.VOICE_VOLUME);
    this.volume = savedVol !== null ? Math.max(0, Math.min(1, Number(savedVol) / 100)) : 0.85;

    this._unlocked = false;
    this._isSpeaking = false;
    this._playToken = 0;
    this._endTimer = null;
    this._ttsStartTimer = null;
    this._pendingUnlockSpeech = null;
    this._subtitleHandler = null;

    // Neural TTS state (only active when a genuine Neural/Online voice is detected)
    this._synth = typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis
      : null;
    this._neuralVoice = null;
    this._ttsActive = false;
    this._ttsChunkQueue = [];
    this._ttsCurrentUtterance = null;
    this._ttsWordEnergy = 0;
    this._ttsLastAmpTime = 0;

    // Reusable Web Audio nodes & zero-GC amplitude tap
    this._phraseOut = null;
    this._warmLowpass = null;
    this._analyser = null;
    this._timeDomainBuf = new Uint8Array(32);
    this._breathNoiseBuffer = null;
    this._activeSources = [];
    this._audioBufferCache = new Map();

    // Recorded clip manifest: lineId -> { text, duration }; normalized text -> lineId
    this._clipTextIndex = new Map();
    this._manifestLoaded = false;
    this._manifestPromise = this._loadClipManifest();

    this._initSpeechVoices();
  }

  _loadClipManifest() {
    const done = (manifest) => {
      const clips = manifest && manifest.clips ? manifest.clips : {};
      for (const [id, meta] of Object.entries(clips)) {
        VoiceManager.registerStudioLine(id, 'mp3', meta);
      }
      for (const [id, meta] of Object.entries(VoiceManager.STUDIO_VOICE_META)) {
        if (meta && meta.text) this._clipTextIndex.set(normalizeLine(meta.text), id);
      }
      this._manifestLoaded = true;
    };
    if (typeof window === 'undefined') {
      done(null);
      return Promise.resolve();
    }
    return loadArrayBuffer(`${VOICE_CLIP_DIR}manifest.json`)
      .then((buf) => done(JSON.parse(new TextDecoder('utf-8').decode(buf))))
      .catch(() => done(null));
  }

  /**
   * Finds the recorded clip for a line. A clip only plays when its recorded text matches
   * what is on screen, so an edited line falls back instead of saying the wrong words.
   */
  _findClip(lineId, text) {
    const norm = normalizeLine(text);
    const meta = lineId ? VoiceManager.STUDIO_VOICE_META[lineId] : null;
    if (lineId && VoiceManager.STUDIO_VOICE_MANIFEST[lineId]) {
      if (!meta || !meta.text || normalizeLine(meta.text) === norm) {
        return { id: lineId, ext: VoiceManager.STUDIO_VOICE_MANIFEST[lineId], meta };
      }
    }
    const byText = this._clipTextIndex.get(norm);
    if (byText) {
      return {
        id: byText,
        ext: VoiceManager.STUDIO_VOICE_MANIFEST[byText] || 'mp3',
        meta: VoiceManager.STUDIO_VOICE_META[byText] || null,
      };
    }
    return null;
  }

  get isSpeaking() {
    return this._isSpeaking;
  }

  getActiveVoiceName() {
    if (!this._neuralVoice) this._refreshSpeechVoices();
    return this._neuralVoice
      ? `${this._neuralVoice.name} (${this._neuralVoice.lang})`
      : 'SYLVA Spirit Synth (WebAudio fallback)';
  }

  /** True when this line will play SYLVA's recorded ghost-wizard voice */
  hasRecordedLine(lineId, text = null) {
    const entry = lineId ? VOICE_SCRIPT[lineId] : null;
    return Boolean(this._findClip(lineId, text || entry?.text || ''));
  }

  setSubtitleHandler(fn) {
    this._subtitleHandler = fn;
  }

  _initSpeechVoices() {
    if (!this._synth) return;
    this._refreshSpeechVoices();
    if (typeof this._synth.addEventListener === 'function') {
      this._synth.addEventListener('voiceschanged', () => this._refreshSpeechVoices());
    } else {
      this._synth.onvoiceschanged = () => this._refreshSpeechVoices();
    }
  }

  _refreshSpeechVoices() {
    if (!this._synth) return null;
    const voices = this._synth.getVoices();
    if (!voices || voices.length === 0) return null;

    const englishVoices = voices.filter((v) => /^en([-_]|$)/i.test(v.lang || ''));
    for (let p = 0; p < NEURAL_VOICE_PATTERNS.length; p++) {
      const rx = NEURAL_VOICE_PATTERNS[p];
      const match = englishVoices.find((v) => rx.test(v.name || ''));
      if (match) {
        this._neuralVoice = match;
        return match;
      }
    }

    // Do NOT fall back to robotic offline SAPI5 voices (Zira/David) — use warm Spirit Synth instead
    this._neuralVoice = null;
    return null;
  }

  /** Unlocks Web Audio voice graph cleanly on the player's first interaction gesture */
  unlock() {
    if (!this._neuralVoice) {
      this._refreshSpeechVoices();
    }

    if (!this._unlocked && this.audio?.ctx && this.audio.getVoiceBus()) {
      this._unlocked = true;

      const ctx = this.audio.ctx;

      // Dedicated phrase gate -> gentle 2.6 kHz warmth roll-off -> Analyser -> AudioManager.voiceBus
      this._phraseOut = ctx.createGain();
      this._phraseOut.gain.value = 1.0;

      this._warmLowpass = ctx.createBiquadFilter();
      this._warmLowpass.type = 'lowpass';
      this._warmLowpass.frequency.value = 2650;
      this._warmLowpass.Q.value = 0.65;

      this._analyser = ctx.createAnalyser();
      this._analyser.fftSize = 64;
      this._analyser.smoothingTimeConstant = 0.75;

      this._phraseOut.connect(this._warmLowpass);
      this._warmLowpass.connect(this._analyser);
      this._analyser.connect(this.audio.getVoiceBus());

      // Pre-generate a soft 0.8s pink-tinted breath noise buffer for vocal airiness
      const len = Math.floor(ctx.sampleRate * 0.8);
      this._breathNoiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = this._breathNoiseBuffer.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lp = lp * 0.90 + white * 0.10;
        ch[i] = Math.max(-1, Math.min(1, lp * 2.0));
      }

      this.audio.setVoiceBusVolume(this.volume);
    }

    if (this._unlocked && this._pendingUnlockSpeech) {
      const pending = this._pendingUnlockSpeech;
      this._pendingUnlockSpeech = null;
      this.speak(pending.lineId, pending.overrideText, pending.opts);
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    localStorage.setItem(STORAGE_KEYS.VOICE_ENABLED, this.enabled ? '1' : '0');
    if (!this.enabled) {
      this.cancel(false);
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    localStorage.setItem(STORAGE_KEYS.VOICE_VOLUME, String(Math.round(this.volume * 100)));
    if (this.audio && typeof this.audio.setVoiceBusVolume === 'function') {
      this.audio.setVoiceBusVolume(this.volume);
    }
  }

  /** Returns normalized real-time 0..1 vocal energy (zero heap allocations) */
  getAmplitude() {
    if (!this._isSpeaking) return 0;

    let busAmp = 0;
    if (this._analyser) {
      this._analyser.getByteTimeDomainData(this._timeDomainBuf);
      let sumSq = 0;
      for (let i = 0; i < this._timeDomainBuf.length; i++) {
        const v = (this._timeDomainBuf[i] - 128) / 128;
        sumSq += v * v;
      }
      busAmp = Math.min(1, Math.sqrt(sumSq / this._timeDomainBuf.length) * 4.5);
    }

    if (!this._ttsActive) return busAmp;

    const now = performance.now();
    const dt = this._ttsLastAmpTime > 0 ? Math.min(0.1, (now - this._ttsLastAmpTime) * 0.001) : 0.016;
    this._ttsLastAmpTime = now;
    this._ttsWordEnergy = Math.max(0.22, this._ttsWordEnergy - dt * 2.4);

    const t = now * 0.001;
    const cadence = 0.52 + 0.30 * Math.sin(t * 11.4) + 0.18 * Math.sin(t * 17.9 + 1.1);
    const ttsAmp = Math.min(1, this._ttsWordEnergy * cadence * Math.max(0.35, this.volume));
    return Math.max(busAmp, ttsAmp);
  }

  speak(lineId, overrideText = null, opts = {}) {
    const entry = lineId ? VOICE_SCRIPT[lineId] : null;
    const rawText = overrideText || entry?.text || '';
    if (!rawText) return;

    const cleaned = rawText.replace(/^SYLVA:\s*/i, '').trim();
    if (!cleaned) return;

    const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
    let durationSec = opts.duration || entry?.duration || Math.max(4.5, wordCount * 0.42 + 1.8);
    // SYLVA speaks slowly: keep the subtitle up for as long as his recorded line lasts
    const clipNow = this._manifestLoaded ? this._findClip(lineId, cleaned) : null;
    if (clipNow?.meta?.duration) {
      durationSec = Math.max(durationSec, clipNow.meta.duration - 0.6);
    }

    if (!opts.silentSubtitles) {
      if (this._subtitleHandler) {
        this._subtitleHandler(cleaned, durationSec);
      } else if (this.ui && typeof this.ui.saySylva === 'function') {
        this.ui.saySylva(cleaned, durationSec);
      }
    }

    if (!this.enabled || this.volume <= 0.01) {
      this.cancel(false);
      return;
    }

    if (!this._unlocked) {
      this.unlock();
      if (!this._unlocked) {
        this._pendingUnlockSpeech = { lineId, overrideText: cleaned, opts };
        return;
      }
    }

    this.cancel(false);
    const token = ++this._playToken;

    if (!this._manifestLoaded) {
      // Boot race: the first line can arrive before manifest.json. Wait, then route.
      this._manifestPromise.then(() => {
        if (token === this._playToken) this._routeSpeech(lineId, cleaned, opts, token);
      });
      return;
    }
    this._routeSpeech(lineId, cleaned, opts, token);
  }

  _routeSpeech(lineId, cleaned, opts, token) {
    // 1. Recorded ghost-wizard clip (.mp3/.ogg)
    const clip = this._findClip(lineId, cleaned);
    if (clip) {
      const ext = clip.ext === 'ogg' ? 'ogg' : 'mp3';
      this._playStudioRecording(clip.id, ext, cleaned, token);
      return;
    }

    // 2. Neural Online Voice (ONLY if a true Neural/Online voice is present — skipped in Electron)
    if (!this._neuralVoice) {
      this._refreshSpeechVoices();
    }
    if (this._synth && this._neuralVoice) {
      this._speakWithNeuralTTS(lineId || 'custom', cleaned, opts, token);
      return;
    }

    // 3. Warm Sanctuary Spirit-Voice Synthesis (clean, melodic, zero robotic TTS)
    this._playSpiritPhrase(lineId || cleaned, cleaned, token, 0.85);
  }

  speakText(text, opts = {}) {
    this.speak(null, text, opts);
  }

  _speakWithNeuralTTS(lineId, text, opts, token) {
    const synth = this._synth;
    const chunks = splitIntoSpeechChunks(text);
    if (chunks.length === 0) return;

    const key = typeof lineId === 'string' ? lineId : '';
    const profile = (key.startsWith('intro_') || key.startsWith('outro_'))
      ? { rate: opts.rate ?? 0.80, pitch: opts.pitch ?? 0.55 }
      : { rate: opts.rate ?? 0.84, pitch: opts.pitch ?? 0.6 };

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const watchdogMs = Math.max(4500, Math.ceil((wordCount / 1.9) * 1000) + 4500);

    this._ttsChunkQueue = chunks;
    this._ttsActive = true;
    this._ttsWordEnergy = 0.85;
    this._ttsLastAmpTime = performance.now();
    this._enterSpeakingState(token, watchdogMs);

    const dispatchFirstChunk = () => {
      if (token !== this._playToken) return;
      this._speakNextChunk(token, profile, lineId, text);
    };

    if (synth.speaking || synth.pending) {
      try {
        synth.cancel();
      } catch (_) {
        // Ignore browser quirk
      }
      this._ttsStartTimer = setTimeout(dispatchFirstChunk, 45);
    } else {
      dispatchFirstChunk();
    }
  }

  _speakNextChunk(token, profile, lineId, fullText) {
    if (token !== this._playToken || !this._synth) return;
    if (this._ttsChunkQueue.length === 0) {
      this._ttsActive = false;
      this._ttsCurrentUtterance = null;
      this._finishSpeaking(token);
      return;
    }

    const chunkText = this._ttsChunkQueue.shift();
    const utter = new SpeechSynthesisUtterance(chunkText);
    utter.lang = this._neuralVoice?.lang || 'en-US';
    if (this._neuralVoice) {
      utter.voice = this._neuralVoice;
    }
    utter.rate = profile.rate;
    utter.pitch = profile.pitch;
    utter.volume = Math.max(0.05, Math.min(1.0, this.volume));

    utter.onstart = () => {
      if (token !== this._playToken) return;
      this._ttsWordEnergy = 0.95;
    };

    utter.onboundary = () => {
      if (token !== this._playToken) return;
      this._ttsWordEnergy = 1.0;
    };

    utter.onend = () => {
      if (token !== this._playToken) return;
      if (this._ttsChunkQueue.length > 0) {
        this._ttsStartTimer = setTimeout(() => {
          this._speakNextChunk(token, profile, lineId, fullText);
        }, 70);
      } else {
        this._ttsActive = false;
        this._ttsCurrentUtterance = null;
        this._finishSpeaking(token);
      }
    };

    utter.onerror = (ev) => {
      if (token !== this._playToken) return;
      const errType = ev?.error || '';
      if (errType === 'interrupted' || errType === 'canceled') return;
      this._ttsActive = false;
      this._ttsCurrentUtterance = null;
      if (this._unlocked) {
        this._playSpiritPhrase(lineId, fullText, token, 0.85);
      } else {
        this._finishSpeaking(token);
      }
    };

    this._ttsCurrentUtterance = utter;

    try {
      this._synth.speak(utter);
    } catch (_) {
      this._ttsActive = false;
      this._ttsCurrentUtterance = null;
      if (this._unlocked) {
        this._playSpiritPhrase(lineId, fullText, token, 0.85);
      } else {
        this._finishSpeaking(token);
      }
    }
  }

  async _playStudioRecording(lineId, ext, fallbackText, token) {
    try {
      const ctx = this.audio.ctx;
      let buffer = this._audioBufferCache.get(lineId);
      if (!buffer) {
        const arr = await loadArrayBuffer(`${VOICE_CLIP_DIR}${lineId}.${ext}`);
        buffer = await new Promise((resolve, reject) => {
          const p = ctx.decodeAudioData(arr, resolve, reject);
          if (p && typeof p.then === 'function') p.then(resolve, reject);
        });
        this._audioBufferCache.set(lineId, buffer);
      }

      if (token !== this._playToken) return;

      this._restorePhraseGain();
      // Clips carry their own airy whisper and reverb: open the warmth filter fully
      this._setWarmth(11000);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this._phraseOut);
      this._activeSources.push(src);

      const estMs = Math.ceil(buffer.duration * 1000) + 1200;
      this._enterSpeakingState(token, estMs);

      src.onended = () => {
        const idx = this._activeSources.indexOf(src);
        if (idx !== -1) this._activeSources.splice(idx, 1);
        this._finishSpeaking(token);
      };
      src.start();
    } catch (_) {
      if (token === this._playToken) {
        this._playSpiritPhrase(lineId, fallbackText, token, 0.85);
      }
    }
  }

  _hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  _pickMode(key) {
    if (typeof key === 'string') {
      if (key.startsWith('lore_')) return SPIRIT_MODES.lore;
      if (key.startsWith('react_')) return SPIRIT_MODES.reactive;
      if (key.startsWith('err_')) return SPIRIT_MODES.warning;
    }
    return SPIRIT_MODES.arrival;
  }

  /**
   * Synthesizes a warm, expressive 3-to-5 syllable sanctuary spirit vocal-chime phrase
   * with smooth portamento, formant resonance, and zero harsh aliasing or clipping.
   */
  _playSpiritPhrase(seedKey, text, token, gainScale = 0.85) {
    const ctx = this.audio?.ctx;
    if (!ctx || !this._phraseOut) return;

    this._restorePhraseGain();
    this._setWarmth(2650);

    const mode = this._pickMode(seedKey);
    let seed = this._hashString(seedKey || text) || 1337;
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const words = text.split(/\s+/).filter(Boolean).length;
    const isShort = words <= 10;
    const syllableCount = isShort ? 3 : Math.min(5, Math.max(4, Math.round(words / 4.5)));
    const isWarning = typeof seedKey === 'string' && seedKey.startsWith('err_');

    let noteIdx = Math.floor(nextRand() * Math.max(1, mode.length - 2)) + 1;
    let cursor = ctx.currentTime + 0.04;

    for (let i = 0; i < syllableCount; i++) {
      const isFirst = i === 0;
      const isLast = i === syllableCount - 1;
      const sylDur = isLast ? 0.54 : 0.23 + nextRand() * 0.12;
      const gap = isLast ? 0 : 0.06 + nextRand() * 0.07;

      if (!isFirst) {
        const step = isWarning
          ? -1
          : nextRand() < 0.62
            ? (nextRand() < 0.55 ? 1 : -1)
            : (nextRand() < 0.5 ? 2 : -2);
        noteIdx = Math.max(0, Math.min(mode.length - 1, noteIdx + step));
      }

      const targetFreq = mode[noteIdx] * 0.5; // SYLVA is an old man: an octave lower
      const startFreq = targetFreq * (isFirst ? 0.965 : 0.985 + nextRand() * 0.025);
      const vowelA = SPIRIT_VOWELS[Math.floor(nextRand() * SPIRIT_VOWELS.length)];
      const vowelB = SPIRIT_VOWELS[Math.floor(nextRand() * SPIRIT_VOWELS.length)];

      this._scheduleSpiritSyllable(
        cursor,
        sylDur,
        startFreq,
        targetFreq,
        vowelA,
        vowelB,
        isFirst || isLast,
        gainScale
      );

      cursor += sylDur + gap;
    }

    const totalSec = Math.max(1.1, cursor - ctx.currentTime + 0.65);
    this._enterSpeakingState(token, Math.ceil(totalSec * 1000));
  }

  _scheduleSpiritSyllable(startTime, dur, fStart, fTarget, vowelA, vowelB, addChime, gainScale = 0.85) {
    const ctx = this.audio.ctx;
    const stopTime = startTime + dur + 0.06;

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(fStart, startTime);
    oscA.frequency.exponentialRampToValueAtTime(fTarget, startTime + Math.min(0.08, dur * 0.35));

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(fStart * 2.0, startTime);
    oscB.frequency.exponentialRampToValueAtTime(fTarget * 2.0, startTime + Math.min(0.08, dur * 0.35));

    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.22;

    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.value = 5.0;
    const vibDepth = ctx.createGain();
    vibDepth.gain.value = fTarget * 0.008;
    vib.connect(vibDepth);
    vibDepth.connect(oscA.frequency);

    let breathSrc = null;
    const voiceMix = ctx.createGain();
    voiceMix.gain.value = 1.0;

    oscA.connect(voiceMix);
    oscB.connect(oscBGain);
    oscBGain.connect(voiceMix);

    if (this._breathNoiseBuffer) {
      breathSrc = ctx.createBufferSource();
      breathSrc.buffer = this._breathNoiseBuffer;
      breathSrc.loop = true;
      const breathGain = ctx.createGain();
      breathGain.gain.value = 0.12;
      breathSrc.connect(breathGain);
      breathGain.connect(voiceMix);
    }

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 3.6;
    f1.frequency.setValueAtTime(vowelA[0], startTime);
    f1.frequency.exponentialRampToValueAtTime(vowelB[0], startTime + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 4.2;
    f2.frequency.setValueAtTime(vowelA[1], startTime);
    f2.frequency.exponentialRampToValueAtTime(vowelB[1], startTime + dur);

    const f2Gain = ctx.createGain();
    f2Gain.gain.value = 0.55;

    const env = ctx.createGain();
    const peak = 0.16 * gainScale;
    const attack = Math.min(0.08, dur * 0.30);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    voiceMix.connect(f1);
    voiceMix.connect(f2);
    f1.connect(env);
    f2.connect(f2Gain);
    f2Gain.connect(env);
    env.connect(this._phraseOut);

    oscA.start(startTime);
    oscB.start(startTime);
    vib.start(startTime);
    oscA.stop(stopTime);
    oscB.stop(stopTime);
    vib.stop(stopTime);
    this._activeSources.push(oscA, oscB, vib);

    if (breathSrc) {
      breathSrc.start(startTime);
      breathSrc.stop(stopTime);
      this._activeSources.push(breathSrc);
    }

    if (addChime) {
      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(fTarget * 3.0, startTime);

      const chimeEnv = ctx.createGain();
      chimeEnv.gain.setValueAtTime(0.0001, startTime);
      chimeEnv.gain.linearRampToValueAtTime(0.032 * gainScale, startTime + 0.025);
      chimeEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.min(0.56, dur * 1.45));

      chime.connect(chimeEnv);
      chimeEnv.connect(this._phraseOut);
      chime.start(startTime);
      chime.stop(startTime + Math.min(0.62, dur * 1.55));
      this._activeSources.push(chime);
    }
  }

  _setWarmth(hz) {
    if (!this._warmLowpass || !this.audio?.ctx) return;
    const now = this.audio.ctx.currentTime;
    this._warmLowpass.frequency.cancelScheduledValues(now);
    this._warmLowpass.frequency.setValueAtTime(hz, now);
  }

  _restorePhraseGain() {
    if (!this._phraseOut || !this.audio?.ctx) return;
    const now = this.audio.ctx.currentTime;
    this._phraseOut.gain.cancelScheduledValues(now);
    this._phraseOut.gain.setValueAtTime(1.0, now);
  }

  _enterSpeakingState(token, durationMs) {
    this._clearTimers();
    this._isSpeaking = true;

    if (this.audio && typeof this.audio.setVoicePresence === 'function') {
      this.audio.setVoicePresence(true);
    }
    if (this.ui && typeof this.ui.setVoiceSpeaking === 'function') {
      this.ui.setVoiceSpeaking(true);
    }

    this._endTimer = setTimeout(() => {
      this._finishSpeaking(token);
    }, durationMs);
  }

  _finishSpeaking(token) {
    if (token !== this._playToken) return;
    this._clearTimers();
    this._activeSources.length = 0;
    this._ttsActive = false;
    this._ttsCurrentUtterance = null;
    if (!this._isSpeaking) return;

    this._isSpeaking = false;
    if (this.audio && typeof this.audio.setVoicePresence === 'function') {
      this.audio.setVoicePresence(false);
    }
    if (this.ui && typeof this.ui.setVoiceSpeaking === 'function') {
      this.ui.setVoiceSpeaking(false);
    }
  }

  _clearTimers() {
    if (this._endTimer) {
      clearTimeout(this._endTimer);
      this._endTimer = null;
    }
    if (this._ttsStartTimer) {
      clearTimeout(this._ttsStartTimer);
      this._ttsStartTimer = null;
    }
  }

  /** Click-free instant silence on pause, reset, skip [X], or new priority whisper */
  cancel(alsoHideSubtitle = false) {
    this._playToken += 1;
    this._pendingUnlockSpeech = null;
    this._clearTimers();

    this._ttsChunkQueue.length = 0;
    this._ttsActive = false;
    this._ttsCurrentUtterance = null;
    this._ttsWordEnergy = 0;
    if (this._synth) {
      try {
        this._synth.cancel();
      } catch (_) {
        // Ignore browser cancel errors
      }
    }

    const ctx = this.audio?.ctx;
    if (this._phraseOut && ctx) {
      const now = ctx.currentTime;
      this._phraseOut.gain.cancelScheduledValues(now);
      this._phraseOut.gain.setTargetAtTime(0.0001, now, 0.018);
    }

    for (let i = 0; i < this._activeSources.length; i++) {
      const node = this._activeSources[i];
      try {
        node.onended = null;
        node.stop(ctx ? ctx.currentTime + 0.045 : 0);
      } catch (_) {
        // Ignore already-stopped nodes
      }
    }
    this._activeSources.length = 0;

    if (this._isSpeaking) {
      this._isSpeaking = false;
      if (this.audio && typeof this.audio.setVoicePresence === 'function') {
        this.audio.setVoicePresence(false);
      }
      if (this.ui && typeof this.ui.setVoiceSpeaking === 'function') {
        this.ui.setVoiceSpeaking(false);
      }
    }

    if (alsoHideSubtitle && this.ui && typeof this.ui.skipSylva === 'function') {
      this.ui.skipSylva();
    }
  }
}