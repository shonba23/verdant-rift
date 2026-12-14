# Verdant Rift fixes (12 Dec 2026)

Changed source files: js/entities/Rift.js, js/entities/ArcaneMechanics.js,
js/world/zones/Chapter2Zones.js, Chapter3Zones.js, Chapter4Zones.js, package.json.
New: vitest.config.js, tests/ (unit tests + play-test bot). dist/ is rebuilt.

The installers in release/ are still the OLD build. Rebuild them with:

    npm install
    npm run desktop:build

Run the tests with `npm test`. The bot playthrough (`npm run test:play`) also needs
`npm i -D playwright` and `npx playwright install chromium`.

# Levels 13 to 19 (13-14 Dec 2026)

Every level now has a bot solve (tests/solves/z0.js to z18.js), so the bot plays
the whole game from Level 1 to the Heartwood Core.

Fixed (each with a failing unit test first where the bug was in shared code):
- Physics: a diagonal lift sliding into the player's head (Level 13 Observatory)
  pushed them down through the floor and out of the map. The solver now ignores
  deep overlaps with moving shuttles in the vertical pass and never makes a
  sideways correction larger than 1 m.
- Physics: grazing a ledge corner (Level 15 cloister balcony) could shove the
  player 12 m sideways out of the map. Same fix.
- Wind streams: a stream routed through rifts that crossed its own first leg
  (Level 16) looped the player forever; streams now prefer the downstream leg.
  Sideways streams that end at a wall let go of the rider 1.2 m before the wall
  instead of pinning them there (vertical geysers still carry you to the top).
- Level 16: the east gatehouse cover pillar is deeper, so the east Bloom can't see
  the wind-stream landing spot past it.
- Level 18: new cover pillar in the gatehouse, so the west Bloom no longer watches
  the whole west obelisk relic run.

Bot runs use the full Chromium build (`channel: 'chromium'`); the headless shell
ran out of native memory on long levels (a harness problem, not a game leak).
