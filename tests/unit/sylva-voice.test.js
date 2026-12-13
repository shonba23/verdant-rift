// SYLVA's recorded voice: every spoken line has a clip whose recorded words match the game text,
// and VoiceManager only plays a clip when the words match.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import '../../js/world/zones/PrologueZones.js';
import '../../js/world/zones/Chapter1Zones.js';
import '../../js/world/zones/Chapter2Zones.js';
import '../../js/world/zones/Chapter3Zones.js';
import '../../js/world/zones/Chapter4Zones.js';
import '../../js/world/zones/Chapter5Zones.js';
import '../../js/world/zones/Chapter6Zones.js';
import '../../js/world/zones/Chapter7Zones.js';
import '../../js/world/zones/Chapter8Zones.js';
import { ZoneBuilder } from '../../js/world/ZoneBuilder.js';
import { VOICE_SCRIPT, WORLD_MAP } from '../../js/core/Constants.js';
import { VoiceManager } from '../../js/core/VoiceManager.js';

const root = path.resolve(__dirname, '../..');
const voiceDir = path.join(root, 'public/assets/voice');
const manifest = JSON.parse(readFileSync(path.join(voiceDir, 'manifest.json'), 'utf8'));
const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function gameLines() {
  const lines = {};
  for (const meta of WORLD_MAP) {
    lines[meta.voiceLineId] = ZoneBuilder._registry.get(meta.index)?.quote || VOICE_SCRIPT[meta.voiceLineId].text;
  }
  for (const [id, e] of Object.entries(VOICE_SCRIPT)) if (!id.startsWith('zone_')) lines[id] = e.text;
  const cine = readFileSync(path.join(root, 'js/core/CinematicDirector.js'), 'utf8');
  for (const m of cine.matchAll(/_showBeatLine\('([a-z0-9_]+)',\s*'([^']+)'\)/g)) lines[m[1]] = m[2];
  for (const m of cine.matchAll(/voiceId:\s*'([a-z0-9_]+)'[\s\S]*?text:\s*'([^']+)'/g)) lines[m[1]] = m[2];
  return lines;
}

describe('SYLVA recorded voice clips', () => {
  const lines = gameLines();

  it('covers every line SYLVA speaks, with the same words as on screen', () => {
    const stale = [];
    for (const [id, text] of Object.entries(lines)) {
      const clip = manifest.clips[id];
      expect(clip, `missing clip for ${id} (run tools/voice)`).toBeTruthy();
      expect(existsSync(path.join(voiceDir, `${id}.mp3`)), `${id}.mp3`).toBe(true);
      if (norm(clip.text) !== norm(text)) stale.push(id);
    }
    expect(stale, 'line text changed: re-render these clips with tools/voice').toEqual([]);
    expect(Object.keys(lines).length).toBeGreaterThanOrEqual(51);
  });

  it('plays a clip only when the words match', () => {
    for (const [id, meta] of Object.entries(manifest.clips)) VoiceManager.registerStudioLine(id, 'mp3', meta);
    const vm = new VoiceManager(null, null);
    for (const [id, meta] of Object.entries(manifest.clips)) vm._clipTextIndex.set(norm(meta.text), id);

    expect(vm._findClip('zone_0', lines.zone_0)?.id).toBe('zone_0');
    expect(vm._findClip('zone_0', 'Some brand new words for this zone.')).toBeNull();
    expect(vm._findClip(null, `SYLVA: ${lines.outro_03}`)?.id).toBe('outro_03');
    expect(vm.hasRecordedLine('react_wing_sealed')).toBe(true);
  });
});
