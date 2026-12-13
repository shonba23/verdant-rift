# VERDANT RIFT

**[▶ Play in your browser](https://shonba23.github.io/verdant-rift/play/)** · [Watch the trailer](https://shonba23.github.io/verdant-rift/) · [Windows download](https://github.com/shonba23/verdant-rift/releases)

A stylized 3D first-person puzzle expedition through an overgrown sanctuary. Weave
paired rifts onto Moonstone surfaces to walk (or fall) through space, steer prism
beams, ride Aether Currents, slow time inside Chronos Domes, and slip past Stalker
Blooms that hunt anything that moves. Three prologue trials and eight chapters lead to
the Heartwood Core, guided by SYLVA, the ghost of an old wizard.

Built from scratch in JavaScript with Three.js. Almost all art, textures and audio are
generated in code.

## Controls

| Input (keyboard/mouse · gamepad) | Action |
|---|---|
| W A S D · left stick | Move |
| Mouse · right stick | Look |
| Space · A | Jump / boost out of an Aether Current |
| Left click or Q · LT | Place the primary rift on Moonstone |
| Right click or F · RT | Place the secondary rift on Moonstone |
| E · X | Grab or place a relic/prism, read lore, uproot a Bloom from behind |
| Mouse wheel or Z / C · LB / RB | Rotate a held or placed prism |
| Hold R · hold Y | Return to the last wayshrine |
| Esc · Start | Pause |

Keys can be rebound in the Controls menu.

**Tips:** stand completely still while a Stalker Bloom's amber scan is on you, or carry
a Runic Relic to shield yourself. Inside violet Chronos Domes, everything except you
slows to a quarter speed.

Best in a desktop browser with a dedicated GPU (Chrome, Edge or Firefox). Click the
game window to capture the mouse.

## Site and trailer

The landing page lives in `site/` and is published at the root of GitHub Pages; the game
build is published under `/play/`. The trailer is captured from the game itself, one
frame at a time, by the tools in `tools/trailer/` (see its README).

## Run it locally

```bash
npm install
npm run dev          # http://localhost:8000
npm test             # unit tests (Vitest)
npm run desktop:build  # Windows installer via Electron (run on Windows)
```

SYLVA's lines are pre-recorded MP3s in `public/assets/voice/`. After changing any line
he speaks, re-render it (see `tools/voice/README.md`); `npm test` fails if a clip no
longer matches its on-screen text.

`tests/` also holds a Playwright play-test bot and an AI playtester
(`node tests/ai-playtest.mjs 1-19`) that try to solve each level on their own.

## Credits

- Game design and development: Shon Bashonik
- 3D models made with [Meshy](https://www.meshy.ai), licensed CC BY 4.0: rift gauntlet (hand),
  Runic Relic cube, Wayshrine, Lore Monolith ("Runestone Halo Monolith"), Ancient Tree
  ("Ancient Forest Titan") and the Bioluminescent Sanctuary Butterfly.
  Optimised for the game (decimated, textures resized to 1K). The Stalker Bloom and
  Resonance Prism are built in code from reference sheets.
- Voice of SYLVA: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) text-to-speech
  (Apache 2.0, voice `bm_lewis`), aged and made ghostly by `tools/voice/generate.py`
- Built with [Three.js](https://threejs.org), [Vite](https://vitejs.dev) and
  [Electron](https://www.electronjs.org)
- Fonts: Cinzel and Inter via Fontsource (SIL Open Font License)
