// Plays the built game: clicks New Journey, walks, and reports state + errors.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
const port = 8124;
const srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const VW = Number(process.env.VW || 640), VH = Number(process.env.VH || 360);
const page = await browser.newPage({ viewport: { width: VW, height: VH } });
await page.addInitScript(() => { if (!sessionStorage.__init) { sessionStorage.__init = 1; localStorage.setItem('verdant_rift_test_mode', '1'); localStorage.setItem('verdant_rift_quality', 'performance'); localStorage.setItem('verdant_rift_bloom_enabled', '0'); localStorage.setItem('verdant_rift_portal_res', '256'); } });
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + (e.stack || e.message).split('\n').slice(0,4).join(' | ')));
page.on('console', m => { if (['error','warning'].includes(m.type()) && !m.text().includes('GPU stall')) errors.push(m.type().toUpperCase() + ': ' + m.text().slice(0, 300)); });
await page.goto(`http://localhost:${port}/`);
await page.waitForTimeout(5000);
const st = () => page.evaluate(() => { const e = window.verdantRift; return { state: e.state, lock: !!document.pointerLockElement, zone: e.saveSystem.getActiveJourney().activeZoneIndex, pos: e.player.position.toArray().map(v => +v.toFixed(2)), cine: document.body.className, visible: [...document.querySelectorAll('[id]')].filter(el => el.offsetParent && getComputedStyle(el).opacity !== '0' && el.children.length < 40 && /menu|overlay|hud|pause|modal|curtain|cinematic|hint|panel/i.test(el.id)).map(el => el.id) }; });
const steps = JSON.parse(process.argv[2] || '[]');
for (const s of steps) {
  if (s.click) { const r = await page.evaluate(sel => { const b = document.querySelector(sel); if (!b) return null; const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, s.click); if (r) await page.mouse.click(r[0], r[1]); else errors.push('NO ELEMENT ' + s.click); }
  if (s.textclick) await (page.getByText(s.textclick, { exact: false }).first()).click({ timeout: 5000 }).catch(e => errors.push('CLICK FAIL ' + s.textclick + ': ' + e.message.split('\n')[0]));
  if (s.eval) console.log('EVAL', s.eval.slice(0,60), '=>', JSON.stringify(await page.evaluate(s.eval).catch(e => 'ERR ' + e.message)).slice(0, 1500));
  if (s.hold) { await page.keyboard.down(s.hold); await page.waitForTimeout(s.ms || 1500); await page.keyboard.up(s.hold); }
  if (s.key) await page.keyboard.press(s.key);
  if (s.mouse) { await page.mouse.click(VW/2, VH/2, { button: s.mouse }); }
  if (s.wait) await page.waitForTimeout(s.wait);
  if (s.shot) await page.screenshot({ path: `/tmp/${s.shot}.png` });
  console.log('STEP', JSON.stringify(s).slice(0, 80), '->', JSON.stringify(await st()));
}
console.log('--- errors/warnings (' + errors.length + ') ---');
console.log([...new Set(errors)].slice(0, 60).join('\n'));
await browser.close(); srv.kill();
