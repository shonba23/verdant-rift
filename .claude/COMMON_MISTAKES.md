# Common mistakes

- Changing any line SYLVA speaks without re-rendering its MP3 makes `npm test` fail
  (`tests/unit/sylva-voice.test.js`). See `tools/voice/README.md`.
- Editing `dist/` does nothing: it is a build output and is gitignored. Edit `js/`, `css/`, `index.html`.
- Touching package.json on main starts a Windows release build. Avoid unless shon asks.
- Unit tests run in jsdom with no WebGL. Code that runs at build time of a zone must not need a GL context.
- Sanctuary floor tiles, wall panels, archways and torches are visual only: no colliders
  (`tests/unit/sanctuary-architecture.test.js`).
- Every level's wayshrine must be out of reach of all Stalker Blooms (`tests/unit/safe-spawn.test.js`).
- The cloud container has no WebGL2 in its browser, so gameplay cannot be screenshotted there.
