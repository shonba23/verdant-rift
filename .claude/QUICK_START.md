# Quick start

    npm install
    npm run dev            # http://localhost:8000
    npm test               # Vitest unit tests (CI runs these before deploy)
    npm run build          # vite build -> dist/
    npm run test:play      # build, then bot solves every level (needs Playwright + Chromium)
    node tests/ai-playtest.mjs 13-19   # AI playtester on chosen levels

In the cloud container Playwright's Chromium is preinstalled; do not run `playwright install`.
