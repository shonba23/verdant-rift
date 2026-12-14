# VERDANT RIFT

3D first-person puzzle game. Plain JS + Three.js 0.164, Vite, Electron for Windows.
Owner: shon (GitHub shonba23). Live: https://shonba23.github.io/verdant-rift/ (game at /play/).

## Rules (shon's)
- Merge every change to `main` right away. Pushing to main deploys GitHub Pages.
- Do NOT edit `version` in package.json and do not run a Windows release unless shon asks.
  Any push to main that touches package.json triggers `.github/workflows/release.yml`.
- Do NOT re-record the trailer (`site/media/trailer*.mp4`, `tools/trailer/`) unless shon asks.
- Game runs on the Performance preset only. The gauntlet is a RIGHT hand (HAND_SIDE in RiftHand.js). SYLVA is an old ghost wizard, he/him.

## Commands
- `npm test` (Vitest, `tests/unit/`). Run one file: `npx vitest run tests/unit/<name>.test.js`
- `npm run dev` (port 8000), `npm run build` (writes `dist/`)

## Save tokens
- Read `.claude/ARCHITECTURE_MAP.md` to find the right file before searching.
- Many source files are 40-140 KB (ZoneBuilder, CinematicDirector, ArcaneMechanics, RiftHand).
  Grep for the symbol, then read only that line range. Never read them whole.
- Skip: `dist/`, `release/`, `node_modules/`, `package-lock.json`, `*.glb`, `*.mp3`, `*.mp4`, images.
- Gotchas: `.claude/COMMON_MISTAKES.md`. Commands and tests: `.claude/QUICK_START.md`.
