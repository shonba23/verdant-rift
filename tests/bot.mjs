// Usage: node tests/bot.mjs <solve-script.js>   (script body runs in page with `bot` in scope, may be async, returns a value)
// Needs Playwright: `npm i -D playwright && npx playwright install chromium`. Uses full Chromium (channel 'chromium'):
// the stripped headless shell runs out of memory on long levels (Levels 12 and 17 crashed it).
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const port = 8130 + Math.floor(Math.random() * 50);
const srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', detached: true });
const stopSrv = () => { try { process.kill(-srv.pid); } catch {} };
process.on('exit', stopSrv);
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } }); await page.route('**/favicon.ico', r => r.fulfill({ status: 204, body: '' }));
await page.addInitScript(() => { localStorage.setItem('verdant_rift_test_mode', '1'); localStorage.setItem('verdant_rift_quality', 'performance'); localStorage.setItem('verdant_rift_bloom_enabled', '0'); localStorage.setItem('verdant_rift_portal_res', '256'); });
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')));
page.on('console', m => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && !t.includes('GPU stall'))) errors.push(m.type() + ': ' + t.slice(0, 300)); if (t.startsWith('[bot]')) console.log(t); });
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => window.verdantRift, null, { timeout: 30000 });
await page.waitForTimeout(1500);
await page.evaluate(fs.readFileSync(root + 'tests/bot-lib.js', 'utf8'));
await page.evaluate(([a, b]) => { window.__nav = a; window.__agent = b; }, [fs.readFileSync(root + 'tests/ai/nav.js', 'utf8'), fs.readFileSync(root + 'tests/ai/agent.js', 'utf8')]);
const body = fs.readFileSync(process.argv[2], 'utf8');
let result;
try {
  result = await page.evaluate(`(async () => { const say = (...a) => console.log('[bot] ' + a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); const sleep = ms => new Promise(r => setTimeout(r, ms)); ${body} })()`);
} catch (e) { result = 'SCRIPT ERROR: ' + e.message.split('\n')[0]; }
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
console.log('RESULT:', JSON.stringify(result));
console.log('--- page errors/warnings (' + errors.length + ') ---\n' + [...new Set(errors)].slice(0, 40).join('\n'));
await browser.close(); stopSrv();
process.exit(0);
