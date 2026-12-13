# Verdant Rift fixes (12 Dec 2026)

Changed source files: js/entities/Rift.js, js/entities/ArcaneMechanics.js,
js/world/zones/Chapter2Zones.js, Chapter3Zones.js, Chapter4Zones.js, package.json.
New: vitest.config.js, tests/ (unit tests + play-test bot). dist/ is rebuilt.

The installers in release/ are still the OLD build. Rebuild them with:

    npm install
    npm run desktop:build

Run the tests with `npm test`. The bot playthrough (`npm run test:play`) also needs
`npm i -D playwright` and `npx playwright install chromium`.
