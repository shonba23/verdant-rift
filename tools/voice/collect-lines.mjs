// Collects every line SYLVA speaks (exact on-screen text) into tools/voice/lines.json.
// Run with: node tools/voice/collect-lines.mjs   (needs a DOM-less import of the game modules)
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

globalThis.localStorage ??= { getItem: () => null, setItem: () => {} };
const { VOICE_SCRIPT, WORLD_MAP } = await import(path.join(root, 'js/core/Constants.js'));
const { ZoneBuilder } = await import(path.join(root, 'js/world/ZoneBuilder.js'));
for (const f of ['PrologueZones', ...Array.from({ length: 8 }, (_, i) => `Chapter${i + 1}Zones`)]) {
  await import(path.join(root, `js/world/zones/${f}.js`));
}

const lines = {};
const add = (id, text) => {
  const clean = String(text || '').replace(/^SYLVA:\s*/i, '').trim();
  if (clean) lines[id] = clean;
};

// Zone arrival lines: the game speaks the zone's own quote (falls back to VOICE_SCRIPT text).
for (const meta of WORLD_MAP) {
  const spec = ZoneBuilder._registry.get(meta.index);
  add(meta.voiceLineId, spec?.quote || VOICE_SCRIPT[meta.voiceLineId]?.text);
}
for (const [id, entry] of Object.entries(VOICE_SCRIPT)) {
  if (!id.startsWith('zone_')) add(id, entry.text);
}

// Cinematic beats (intro + outro) are spoken with literal text in CinematicDirector.js.
const cine = readFileSync(path.join(root, 'js/core/CinematicDirector.js'), 'utf8');
for (const m of cine.matchAll(/_showBeatLine\('([a-z0-9_]+)',\s*'([^']+)'\)/g)) add(m[1], m[2]);
for (const m of cine.matchAll(/voiceId:\s*'([a-z0-9_]+)'[\s\S]*?text:\s*'([^']+)'/g)) add(m[1], m[2]);

writeFileSync(path.join(here, 'lines.json'), JSON.stringify(lines, null, 2) + '\n');
console.log(`${Object.keys(lines).length} lines`);
