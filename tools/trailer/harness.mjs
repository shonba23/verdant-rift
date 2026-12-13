// Deterministic frame-stepped capture harness for VERDANT RIFT.
// Virtualises time (performance.now, Date.now, rAF, setTimeout/setInterval) so the game advances
// exactly 1/FPS per captured frame no matter how slowly the software GPU renders.
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const root = fileURLToPath(new URL('../..', import.meta.url));

export async function open({ width = 1280, height = 720, quality = 'high' } = {}) {
  const port = 8200 + Math.floor(Math.random() * 50);
  const srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', detached: true });
  const stop = () => { try { process.kill(-srv.pid); } catch {} };
  process.on('exit', stop);
  await new Promise(r => setTimeout(r, 2500));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height } });
  await page.addInitScript((q) => {
    localStorage.setItem('verdant_rift_test_mode', '1'); localStorage.setItem('verdant_rift_quality', q);
    let vt = 0, live = true; const t0 = Date.now();
    const rNow = performance.now.bind(performance), rDate = Date.now, rST = setTimeout, rCT = clearTimeout;
    performance.now = () => live ? rNow() : vt;
    Date.now = () => t0 + (live ? rNow() : vt);
    const raf = window.requestAnimationFrame.bind(window);
    let cbs = [];
    window.requestAnimationFrame = cb => { if (live) return raf(cb); cbs.push(cb); return cbs.length; };
    const timers = new Map(); let tid = 1e6;
    const origSI = setInterval, origCI = clearInterval;
    window.setTimeout = (fn, ms = 0, ...a) => { if (live) return rST(fn, ms, ...a); const id = ++tid; timers.set(id, { at: vt + ms, fn, a }); return id; };
    window.clearTimeout = id => { timers.has(id) ? timers.delete(id) : rCT(id); };
    window.setInterval = (fn, ms = 0, ...a) => { if (live) return origSI(fn, ms, ...a); const id = ++tid; timers.set(id, { at: vt + ms, fn, a, every: Math.max(1, ms) }); return id; };
    window.clearInterval = id => { timers.has(id) ? timers.delete(id) : origCI(id); };
    window.__freeze = () => { vt = rNow(); live = false; };
    // Advance the virtual clock, firing due timers. Timers created while firing wait for the
    // next advance, so a setTimeout(0) polling loop cannot spin forever.
    window.__advance = (ms, flushRaf = true) => {
      const end = vt + ms;
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at);
      for (const [id, t] of due) {
        if (!timers.has(id)) continue;
        vt = Math.max(vt, t.at);
        if (t.every) t.at = Math.max(t.at + t.every, end + 0.001); else timers.delete(id);
        try { if (typeof t.fn === 'function') t.fn(...t.a); } catch (e) { console.error(String(e)); }
      }
      vt = end;
      if (flushRaf) { const list = cbs; cbs = []; for (const cb of list) cb(vt); }
    };
    window.__dropRaf = () => { cbs = []; };
    window.__rST = rST;
  }, quality);
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); if (m.text().startsWith('[cap]')) console.log(m.text()); });
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => window.verdantRift, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { browser, page, errors, close: async () => { await browser.close(); stop(); } };
}
