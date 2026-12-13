// Plays the trailer's sound-effect cues through the game's own audio engine in real time and records them.
// Usage: node tools/trailer/sfx.mjs <cues.json> <seconds> <out.webm>
// cues.json: [{ "t": 12.3, "sfx": "rift_primary" } | { "t": 8, "cue": "playIntroTitleReveal" }, ...]
import fs from 'node:fs';
import { open } from './harness.mjs';
const [cuesFile, secs, out] = process.argv.slice(2);
const cues = JSON.parse(fs.readFileSync(cuesFile, 'utf8'));
const { page, close, errors } = await open({ width: 320, height: 180, quality: 'performance' });
const b64 = await page.evaluate(async ([cues, secs]) => {
  const E = window.verdantRift;
  E._unlockAllAudio();
  E.music.setVolume?.(0); E.music.setPaused?.(true);
  const ctx = E.audio.ctx; await ctx.resume();
  const dest = ctx.createMediaStreamDestination();
  // Tap everything that reaches the speakers.
  const conn = AudioNode.prototype.connect;
  conn.call(E.audio.masterGain, dest);
  const cine = E.polish?.cinematicAudio || E.audio._cinematicAudio;
  cine?._ensureGraph?.();
  const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
  const chunks = []; rec.ondataavailable = e => chunks.push(e.data);
  rec.start(1000);
  const t0 = performance.now();
  for (const c of cues) setTimeout(() => { if (c.sfx) E.audio.play(c.sfx); else if (c.cue) cine?.[c.cue]?.(); }, c.t * 1000);
  await new Promise(r => setTimeout(r, secs * 1000));
  rec.stop(); await new Promise(r => rec.onstop = r);
  const buf = await new Blob(chunks).arrayBuffer();
  let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
}, [cues, +secs]);
fs.writeFileSync(out, Buffer.from(b64, 'base64'));
console.log('wrote', out, errors.slice(0, 5));
await close(); process.exit(0);
