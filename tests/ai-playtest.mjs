// AI playtester runner: node tests/ai-playtest.mjs [levels e.g. 13-19 or 1,4,7] [--budget=600]
// Each level gets a fresh browser. Writes tests/ai/reports/level-N.json and .png.
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const arg = process.argv[2] || '1-19';
const budget = +(process.argv.find(a => a.startsWith('--budget='))?.split('=')[1] || 600);
const levels = arg.split(',').flatMap(p => { const [a, b] = p.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; });
const outDir = root + 'tests/ai/reports/'; fs.mkdirSync(outDir, { recursive: true });
const port = 8180 + Math.floor(Math.random() * 50);
const srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', detached: true });
const stopSrv = () => { try { process.kill(-srv.pid); } catch {} };
process.on('exit', stopSrv);
await new Promise(r => setTimeout(r, 2500));
const libs = ['tests/bot-lib.js', 'tests/ai/nav.js', 'tests/ai/agent.js'].map(f => fs.readFileSync(root + f, 'utf8'));
for (const L of levels) {
  const browser = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); await page.route('**/favicon.ico', r => r.fulfill({ status: 204, body: '' }));
  await page.addInitScript(() => { localStorage.setItem('verdant_rift_test_mode', '1'); localStorage.setItem('verdant_rift_quality', 'performance'); localStorage.setItem('verdant_rift_bloom_enabled', '0'); localStorage.setItem('verdant_rift_portal_res', '256'); });
  const errors = [];
  page.on('pageerror', e => errors.push((e.stack || e.message).split('\n').slice(0, 3).join(' | ')));
  page.on('console', m => { const t = m.text(); if (m.type() === 'error') errors.push(t.slice(0, 300)); if (t.startsWith('[bot] AI') || t.startsWith('[bot] DEATH')) console.log('L' + L + ' ' + t.slice(6)); });
  let rep;
  const t0 = Date.now();
  try {
    await page.goto(`http://localhost:${port}/`);
    await page.waitForFunction(() => window.verdantRift, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    for (const s of libs) await page.evaluate(s);
    rep = await page.evaluate(`window.ai.play(${L - 1}, ${budget}, 1500)`);
    await page.evaluate(() => { const E = window.verdantRift; E.renderer?.render?.(E.scene, E.camera); }).catch(() => {});
    await page.screenshot({ path: outDir + 'level-' + L + '.png' }).catch(() => {});
  } catch (e) { rep = { level: L, solved: false, error: 'runner: ' + e.message.split('\n')[0] }; }
  rep.wallSec = Math.round((Date.now() - t0) / 1000);
  rep.pageErrors = [...new Set(errors)].slice(0, 10);
  fs.writeFileSync(outDir + 'level-' + L + '.json', JSON.stringify(rep, null, 1));
  console.log(`== Level ${L}: ${rep.solved ? 'SOLVED' : 'NOT SOLVED'} in ${rep.time}s game time, deaths ${rep.deaths?.length ?? '?'}, damage ${rep.damage}, wall ${rep.wallSec}s ${rep.stuck ? 'stuck: ' + JSON.stringify(rep.stuck) : ''}`);
  await browser.close();
}
stopSrv(); process.exit(0);
