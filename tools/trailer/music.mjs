// Records the game's own generative score in real time (audio runs at wall-clock speed even
// though the software renderer is slow). Usage: node tools/trailer/music.mjs <trackId> <seconds> <out.webm>
// trackIds: sanctum_dawn, canopy_mystery, crystal_grotto, chronos_dusk, gale_heartwood
import fs from 'node:fs';
import { open } from './harness.mjs';
const [track = 'gale_heartwood', secs = '70', out = '/tmp/music.webm'] = process.argv.slice(2);
const { page, close, errors } = await open({ width: 320, height: 180, quality: 'performance' });
const b64 = await page.evaluate(async ([track, secs]) => {
  const E = window.verdantRift;
  E._unlockAllAudio();
  const M = E.music; M.unlock?.(); M.setVolume?.(1);
  const ctx = E.audio.ctx; await ctx.resume();
  const dest = ctx.createMediaStreamDestination();
  M._outGain.connect(dest);
  M._currentTrackId = null; M.setTrack(track);
  const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
  const chunks = []; rec.ondataavailable = e => chunks.push(e.data);
  rec.start(1000);
  await new Promise(r => setTimeout(r, secs * 1000));
  rec.stop(); await new Promise(r => rec.onstop = r);
  const buf = await new Blob(chunks).arrayBuffer();
  let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
}, [track, +secs]);
fs.writeFileSync(out, Buffer.from(b64, 'base64'));
console.log('wrote', out, errors.slice(0, 5));
await close(); process.exit(0);
