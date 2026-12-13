# SYLVA's voice

SYLVA is an old ghost wizard (he/him). All of his lines are pre-rendered MP3 clips in
`public/assets/voice/`, so the game needs no network or speech engine to voice him, in
the browser and in the desktop build.

- Voice: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), British
  male voice `bm_lewis`, run through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT).
- Effect chain (`generate.py`): ~2.4 semitones deeper and slower, an irregular old-age
  tremor, two faint drifting ghost doubles, a breathy whisper layer and a dark 3.6 s
  cathedral reverb. Loudness is normalised to about -17 LUFS.
- `manifest.json` stores the exact text and length of each clip. The game only plays a
  clip when its text matches the line on screen; otherwise it falls back to a male
  online voice (if the browser has one) or the procedural spirit synth.

## Re-rendering after a line changes

```bash
node tools/voice/collect-lines.mjs                 # writes tools/voice/lines.json
python -m venv venv && venv/bin/pip install -r tools/voice/requirements.txt
# model files from https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
venv/bin/python tools/voice/generate.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin zone_3 lore_02
```

Leave the ids off to render every line. Needs `ffmpeg` on the PATH. `npm test` checks
that every spoken line has a clip with matching words.
