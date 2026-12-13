// Records one trailer shot from the real game.
// Usage: node tools/trailer/cine.mjs <shot-script.js> <out-dir> [width height]
// The shot script runs in the page with `bot` (tests/bot-lib.js), `rec(true|false)`, `cam(opts)`, `say`,
// `await speak(clip)` (SYLVA appears, lip-synced to public/assets/voice/<clip>.mp3) and `mark(label)`.
// Speech and marks are logged with their frame number in <out-dir>/markers.json for the edit.
// Every 4 simulation ticks (120 Hz) = one 30 fps frame: the game clock advances exactly 1/30 s,
// the scene renders through the game's own pipeline and the canvas is grabbed synchronously.
import fs from 'node:fs';
import path from 'node:path';
import { open, root } from './harness.mjs';
import { asyncBotLib, awaitCalls } from './asyncbot.mjs';

const [script, outDir, W = 1280, H = 720] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const { page, close, errors } = await open({ width: +W, height: +H });
let saved = 0;
const markers = [];
page.on('console', m => { const r = /^\[cap\] (speak|mark|sfx) (\S+) at frame (\d+)/.exec(m.text()); if (r) markers.push({ kind: r[1], name: r[2], frame: +r[3] }); });
page.on('console', m => {
  if (m.type() !== 'debug') return;
  const t = m.text();
  if (t.startsWith('[frame]')) fs.writeFileSync(path.join(outDir, `f${String(saved++).padStart(5, '0')}.jpg`), Buffer.from(t.slice(t.indexOf(',') + 1), 'base64'));
});
await page.evaluate(() => window.__freeze());
const lib = asyncBotLib(fs.readFileSync(root + 'tests/bot-lib.js', 'utf8'));
await page.evaluate(lib);
await page.evaluate(([a, b]) => { window.__nav = a; window.__agent = b; }, [fs.readFileSync(root + 'tests/ai/nav.js', 'utf8'), fs.readFileSync(root + 'tests/ai/agent.js', 'utf8')]);
await page.evaluate(() => {
  const E = window.verdantRift, P = E.player;
  window.__frames = []; window.__recOn = false; window.__nFrames = 0;
  const c = window.__camOpts = { smooth: 0.18, yawOff: 0, pitchOff: 0 };
  let sy = null, sp = null;
  const angWrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  window.__renderFrame = () => {
    const dt = 1 / 30;
    E.environment.update(dt, E._simElapsed, P.position, false, E.textures);
    E.environment.syncRiftLights(E.world.primaryRift, E.world.secondaryRift, E._simElapsed, dt, false);
    // Cinematic camera: ease the view toward where the bot is looking instead of snapping.
    const ty = P.yaw + c.yawOff, tp = P.pitch + c.pitchOff;
    if (sy === null || c.snap) { sy = ty; sp = tp; c.snap = false; }
    sy += angWrap(ty - sy) * c.smooth; sp += (tp - sp) * c.smooth;
    const oy = P.yaw, op = P.pitch;
    P.yaw = sy; P.pitch = sp; P.syncCamera();
    // SYLVA's ghost appears while a voice clip "plays", driven by that clip's real loudness.
    if (E.sylva) {
      const sp = window.__speak, on = sp && sp.i < sp.env.length;
      if (E.player.hand?.camera) E.sylva.setAspect(E.player.hand.camera.aspect);
      E.sylva.update(dt, !!on, on ? sp.env[sp.i++] : 0);
    }
    const st = E.state; E.state = 'paused';
    E._loop(); window.__dropRaf();
    E.state = st; P.yaw = oy; P.pitch = op; P.syncCamera();
    console.debug('[frame]' + E.canvas.toDataURL('image/jpeg', 0.92)); // streamed out so the page never holds frames
    window.__nFrames++;
  };
  // Log every game sound effect fired on a recorded frame, so the edit can replay them in sync.
  const play = E.audio.play.bind(E.audio);
  E.audio.play = (name, ...a) => { if (window.__recOn) console.log('[cap] sfx ' + name + ' at frame ' + window.__nFrames); return play(name, ...a); };
  window.__speakClip = async (name) => {
    const buf = await (await fetch('./assets/voice/' + name + '.mp3')).arrayBuffer();
    const ab = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(buf);
    const d = ab.getChannelData(0), w = Math.round(ab.sampleRate / 30), env = [];
    for (let i = 0; i + w <= d.length; i += w) { let q = 0; for (let j = i; j < i + w; j++) q += d[j] * d[j]; env.push(Math.sqrt(q / w)); }
    const m = Math.max(...env) || 1;
    window.__speak = { env: env.map(e => Math.min(1, (e / m) * 1.2)), i: 0 };
    console.log('[cap] speak ' + name + ' at frame ' + window.__nFrames);
  };
  window.__onTick = async (n) => {
    window.__advance(1000 / 120, false);
    if ((n & 3) === 0 && window.__recOn) { window.__renderFrame(); await new Promise(r => window.__rST(r, 0)); }
  };
});
const body = awaitCalls(fs.readFileSync(script, 'utf8'));
if (process.env.SHOW) console.log(body);
let done = false, result;
const run = page.evaluate(`(async () => {
  const say = (...a) => console.log('[cap] ' + a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
  const rec = on => { window.__recOn = on; };
  const cam = o => Object.assign(window.__camOpts, o);
  const speak = name => window.__speakClip(name);
  const mark = label => console.log('[cap] mark ' + label + ' at frame ' + window.__nFrames);
  ${body}
})()`).then(r => { result = r; }).catch(e => { result = 'SCRIPT ERROR: ' + e.message.split('\n')[0]; }).finally(() => { done = true; });
while (!done) { await new Promise(r => setTimeout(r, 1000)); }
await new Promise(r => setTimeout(r, 3000)); // let the last console frames arrive
console.log('RESULT', JSON.stringify(result), 'frames', saved);
fs.writeFileSync(path.join(outDir, 'markers.json'), JSON.stringify(markers, null, 1));
console.log([...new Set(errors)].slice(0, 15).join('\n'));
await close(); process.exit(0);
