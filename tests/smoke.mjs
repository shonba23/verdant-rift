// Boots the built game in headless Chromium and reports console errors / page exceptions.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
const port = 8123;
const srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + (e.stack || e.message).split('\n').slice(0,3).join(' | ')));
page.on('console', m => { if (['error','warning'].includes(m.type())) errors.push(m.type().toUpperCase() + ': ' + m.text().slice(0, 300)); });
await page.goto(`http://localhost:${port}/`);
await page.waitForTimeout(8000);
await page.screenshot({ path: '/tmp/vr-menu.png' });
const script = process.argv[2];
if (script) {
  const out = await page.evaluate(script).catch(e => 'EVAL ERROR: ' + e.message);
  console.log('RESULT:', typeof out === 'string' ? out : JSON.stringify(out, null, 1).slice(0, 6000));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: '/tmp/vr-after.png' });
}
console.log('--- errors/warnings (' + errors.length + ') ---');
console.log([...new Set(errors)].slice(0, 60).join('\n'));
await browser.close(); srv.kill();
