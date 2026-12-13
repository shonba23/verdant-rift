"""Renders SYLVA's voice clips: an old ghost wizard.

Voice: Kokoro-82M TTS (Apache-2.0), British male voice "bm_lewis".
Effect chain (all offline, so the game needs no network or TTS at runtime):
  1. slow, deep read  -> resample down ~2.4 semitones (deeper chest and formants, slower pace)
  2. aged tremor      -> irregular 4-7 Hz pitch quaver and slight amplitude waver
  3. ghost doubles    -> two faint detuned copies a few ms behind (spectral shimmer)
  4. whisper layer    -> breathy noise copy of the voice (STFT magnitude, random phase)
  5. cathedral reverb -> 3.6 s stereo tail, dark and pre-delayed
Output: public/assets/voice/<lineId>.mp3 plus manifest.json (text + duration per clip).

Usage (from repo root):
  node tools/voice/collect-lines.mjs
  python tools/voice/generate.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin [ids...]
Model files: https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
"""
import argparse, json, os, re, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'voice')

VOICE = 'bm_lewis'
SPEED = 0.96          # Kokoro speed before the pitch drop
PITCH = 0.87          # resample factor: ~-2.4 semitones, pace becomes SPEED*PITCH ~ 0.84
SR = 24000

ORDINALS = {'I': 'the first', 'II': 'the second', 'III': 'the third'}


def spoken_text(text):
    t = text.strip()
    # "Weaver Archive II: ..." -> "Weaver Archive, the second. ..."
    t = re.sub(r'^([A-Z][\w ]+?) (I{1,3}):\s*', lambda m: f'{m.group(1)}, {ORDINALS[m.group(2)]}. ', t)
    t = t.replace('—', ', ').replace('…', '...')
    t = re.sub(r'^\.\.\.\s*', '', t)
    t = re.sub(r'\s+', ' ', t)
    return t


def mod_delay(x, base, depth, lfo):
    """Fractional delay line; delay = base + depth*lfo (samples)."""
    n = np.arange(len(x), dtype=np.float64)
    idx = n - (base + depth * lfo)
    idx = np.clip(idx, 0, len(x) - 1)
    i0 = np.floor(idx).astype(np.int64)
    i1 = np.minimum(i0 + 1, len(x) - 1)
    f = idx - i0
    return x[i0] * (1 - f) + x[i1] * f


def smooth_noise(n, rate_hz, rng):
    """Band-limited random wobble in [-1, 1] changing at roughly rate_hz."""
    pts = max(4, int(n / SR * rate_hz) + 4)
    knots = rng.uniform(-1, 1, pts)
    return np.interp(np.linspace(0, pts - 3, n), np.arange(pts), knots)


def whisper(x, rng):
    f, t, Z = signal.stft(x, SR, nperseg=512)
    ph = np.exp(1j * rng.uniform(0, 2 * np.pi, Z.shape))
    _, w = signal.istft(np.abs(Z) * ph, SR, nperseg=512)
    w = w[: len(x)]
    b, a = signal.butter(2, [1400, 9000], 'bandpass', fs=SR)
    return signal.lfilter(b, a, w)


def reverb_ir(rng, seconds=3.6, predelay=0.045):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    irs = []
    for _ in range(2):
        noise = rng.standard_normal(n)
        env = np.exp(-6.9 * t / seconds)            # -60 dB at the end
        # darken over time: progressively low-passed copies blended by time
        b, a = signal.butter(1, 1800, fs=SR)
        dark = signal.lfilter(b, a, noise)
        mix = np.clip(t / 1.2, 0, 1)
        ir = (noise * (1 - mix) + dark * 2.2 * mix) * env
        ir = np.concatenate([np.zeros(int(predelay * SR)), ir])
        irs.append(ir / np.sqrt(np.sum(ir ** 2)))
    return irs


def process(dry, rng):
    # 1. pitch/formant drop by resampling (played back at the same rate)
    x = signal.resample_poly(dry, 100, int(round(100 * PITCH)))
    x = x / (np.max(np.abs(x)) + 1e-9)
    n = len(x)
    tt = np.arange(n) / SR

    # 2. aged tremor: irregular quaver ~ +/-1.1 % pitch, slight loudness waver
    rate = 5.3 + 0.9 * smooth_noise(n, 0.7, rng)
    phase = 2 * np.pi * np.cumsum(rate) / SR
    lfo = np.sin(phase) * (0.65 + 0.35 * smooth_noise(n, 1.3, rng))
    depth = 0.011 * SR / (2 * np.pi * 5.3)
    voice = mod_delay(x, depth + 2, depth, lfo)
    voice *= 1 + 0.07 * np.sin(phase + 0.8)

    # tone: warm chest, soften harshness
    b, a = signal.butter(2, 70, 'highpass', fs=SR)
    voice = signal.lfilter(b, a, voice)
    b, a = signal.butter(2, 6500, fs=SR)
    voice = signal.lfilter(b, a, voice)

    # 3. ghost doubles: faint detuned copies that drift
    d1 = mod_delay(voice, 0.017 * SR, 0.004 * SR, np.sin(2 * np.pi * 0.31 * tt))
    d2 = mod_delay(voice, 0.031 * SR, 0.006 * SR, np.sin(2 * np.pi * 0.23 * tt + 2.1))

    # 4. breathy whisper layer
    wh = whisper(voice, rng)
    wh = wh / (np.max(np.abs(wh)) + 1e-9)

    core = voice + 0.22 * d1 + 0.18 * d2 + 0.16 * wh

    # 5. stereo cathedral reverb (wet high-passed so the low end stays clear)
    irL, irR = reverb_ir(rng)
    tail = len(irL)
    padded = np.concatenate([core, np.zeros(tail)])
    b, a = signal.butter(2, 260, 'highpass', fs=SR)
    send = signal.lfilter(b, a, padded)
    wetL = signal.fftconvolve(send, irL)[: len(padded)]
    wetR = signal.fftconvolve(send, irR)[: len(padded)]
    dryp = padded
    wet_gain = 0.42
    L = dryp + wet_gain * wetL + 0.10 * np.roll(dryp, int(0.009 * SR))
    R = dryp + wet_gain * wetR + 0.10 * np.roll(dryp, int(0.013 * SR))
    out = np.stack([L, R], axis=1)

    # trim the tail 1.5 s after the voice ends, with a fade
    env = np.abs(dryp)
    loud = np.nonzero(env > 0.02 * env.max())[0]
    end = min(len(out), (loud[-1] if len(loud) else n) + int(1.5 * SR))
    out = out[:end]
    fade = int(0.9 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    # short fade-in
    fi = int(0.01 * SR)
    out[:fi] *= np.linspace(0, 1, fi)[:, None]
    return out / (np.max(np.abs(out)) + 1e-9) * 0.89


def encode(wav_path, mp3_path):
    subprocess.run([
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', wav_path,
        '-af', 'loudnorm=I=-17:TP=-1.5:LRA=11,aresample=24000',
        '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '64k', mp3_path,
    ], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True)
    ap.add_argument('--voices', required=True)
    ap.add_argument('ids', nargs='*')
    args = ap.parse_args()

    from kokoro_onnx import Kokoro
    k = Kokoro(args.model, args.voices)
    lines = json.load(open(os.path.join(HERE, 'lines.json'), encoding='utf8'))
    os.makedirs(OUT, exist_ok=True)
    man_path = os.path.join(OUT, 'manifest.json')
    manifest = json.load(open(man_path, encoding='utf8')) if os.path.exists(man_path) else {}
    manifest.setdefault('voice', f'Kokoro-82M {VOICE}, old ghost wizard chain')
    clips = manifest.setdefault('clips', {})

    ids = args.ids or list(lines)
    for lid in ids:
        text = lines[lid]
        say = spoken_text(text)
        dry, sr = k.create(say, voice=VOICE, speed=SPEED, lang='en-gb')
        assert sr == SR, sr
        rng = np.random.default_rng(sum(map(ord, lid)) * 7919)
        out = process(np.asarray(dry, dtype=np.float64), rng)
        with tempfile.TemporaryDirectory() as td:
            wav = os.path.join(td, 'x.wav')
            sf.write(wav, out.astype(np.float32), SR)
            encode(wav, os.path.join(OUT, f'{lid}.mp3'))
        clips[lid] = {'text': text, 'duration': round(len(out) / SR, 2)}
        print(f'{lid:24s} {len(out) / SR:5.1f}s  {say[:60]}', flush=True)

    manifest['clips'] = dict(sorted(clips.items()))
    with open(man_path, 'w', encoding='utf8') as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write('\n')


if __name__ == '__main__':
    main()
