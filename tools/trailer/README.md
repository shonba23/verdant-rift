# Trailer tools

The trailer is recorded from the real game, one frame at a time. The cloud machines that
build it have no GPU, so the game renders slowly in software; the capture tool hides that by
virtualising the game's clock, so every frame advances the simulation by exactly 1/30 s.

| File | What it does |
|---|---|
| `harness.mjs` | Starts `vite preview` and headless Chromium (SwiftShader) with a virtual clock: `performance.now`, `Date.now`, `requestAnimationFrame`, `setTimeout` and `setInterval` only move when the capture says so. |
| `asyncbot.mjs` | Turns `tests/bot-lib.js` into an async bot that yields once per frame (reading pixels back without yielding makes the software GPU keep every frame in memory). |
| `cine.mjs` | Runs a shot script and writes `f00000.jpg`... plus `markers.json` (SYLVA's lines, sound effects and named marks, with frame numbers). |
| `shots/*.js` | The shots: SYLVA's cold open, the closing line, the portal trial (`solve-z0`), the momentum fling (`solve-z1`), the Chronos dome (`solve-z11`) and the biome montage. The solve shots are cut-downs of `tests/solves`. |
| `music.mjs` | Records the game's generative score in real time. |
| `sfx.mjs` | Replays the sound effects logged during capture through the game's audio engine, in real time, at their trailer times. |
| `cards.mjs`, `cards.json` | Renders the title, captions, subtitles and end card as transparent PNGs in the game's fonts. |
| `edit.py`, `edit.json` | The edit: segments, text cards, SYLVA's voice cues (timed from the capture markers), music ducked under the voice, sound effects. |

## Recapture after the game changes

```bash
npm run build
for s in sylva sylva-close solve-z0 solve-z1 solve-z11 montage; do
  out=/tmp/cap/$s; case $s in sylva-close) out=/tmp/cap/close;; solve-z*) out=/tmp/cap/${s#solve-};; esac
  node tools/trailer/cine.mjs tools/trailer/shots/$s.js $out
done
node tools/trailer/music.mjs gale_heartwood 75 /tmp/music.webm
python3 tools/trailer/edit.py /tmp/cap --cues /tmp/cues.json
node tools/trailer/sfx.mjs /tmp/cues.json 52 /tmp/sfx.webm
node tools/trailer/cards.mjs /tmp/cards
python3 tools/trailer/edit.py /tmp/cap /tmp/cards /tmp/music.webm site/media/trailer.mp4 /tmp/sfx.webm
```

Each shot takes 5 to 20 minutes on a 4-core machine with no GPU. Run them one at a time:
SwiftShader uses every core and about 2 GB of memory per shot. If a shot's timing changes,
adjust the frame numbers in `edit.json` (`edit.py` stops with a clear error when a segment
runs past the frames it has). The hero loop on the landing page (`site/media/trailer-loop.mp4`)
is cut from the portal, fling and Chronos frames and cropped to 3:4.
