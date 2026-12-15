import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveSystem } from '../../js/core/SaveSystem.js';
import { STORAGE_KEYS, WORLD_MAP } from '../../js/core/Constants.js';

const primary = STORAGE_KEYS.JOURNEY_SAVE;
const backup = primary + '_bak';

describe('journey persistence', () => {
  beforeEach(() => localStorage.clear());

  it.each(['{"version":', '{}', '[]', '{"version":3,"unlockedZones":[]}'])(
    'restores progress without replacing a healthy backup with %s', corrupt => {
      const save = new SaveSystem();
      save.unlockAllChapters();
      const good = localStorage.getItem(primary);
      localStorage.setItem(backup, good);
      localStorage.setItem(primary, corrupt);
      const recovered = new SaveSystem();
      expect(recovered.metrics.recoveredFromBackup).toBe(true);
      expect(recovered.getRealJourney().unlockedZones).toHaveLength(WORLD_MAP.length);
      expect(localStorage.getItem(backup)).toBe(good);
      expect(new SaveSystem().hasSaveProgress()).toBe(true);
    }
  );

  it('rotates the last valid save and keeps showcase actions isolated', () => {
    const save = new SaveSystem();
    save.save();
    const first = localStorage.getItem(primary);
    save.unlockAllChapters();
    const second = localStorage.getItem(primary);
    expect(second).not.toBe(first);
    expect(localStorage.getItem(backup)).toBe(first);
    save.enterShowcaseMode(3);
    save.addPlaytime(1);
    save.recordRiftCast();
    save.recordDeath();
    expect(save.importSaveString(first)).toBe(false);
    expect(save.save()).toBe(false);
    save.exitShowcaseMode();
    save.flushIfDirty();
    expect(localStorage.getItem(primary)).toBe(second);
    expect(localStorage.getItem(backup)).toBe(first);
  });

  it('rejects unrelated imports without resetting progress', () => {
    const save = new SaveSystem();
    save.unlockAllChapters();
    const original = save.exportSaveString();
    for (const invalid of ['[]', '{}', '{"version":99,"unlockedZones":[0]}']) {
      expect(save.importSaveString(invalid)).toBe(false);
      expect(save.exportSaveString()).toBe(original);
    }
  });

  it('retains the current journey if importing fails to write', () => {
    const save = new SaveSystem();
    const fresh = save.exportSaveString();
    save.unlockAllChapters();
    const original = save.exportSaveString();
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    try {
      expect(save.importSaveString(fresh)).toBe(false);
      expect(save.exportSaveString()).toBe(original);
    } finally {
      write.mockRestore();
    }
  });

  it.each([[1, 11, 17], [2, 9, 13]])('migrates a v%i journey once', (version, from, to) => {
    localStorage.setItem(STORAGE_KEYS['LEGACY_JOURNEY_SAVE_V' + version],
      JSON.stringify({ version, activeZoneIndex: from, unlockedZones: [0, from] }));
    const save = new SaveSystem();
    expect(save.metrics.migratedFrom).toBe(version);
    expect(new SaveSystem().getRealJourney().activeZoneIndex).toBe(to);
  });
});

it('keeps all checkpoints and the Heartwood ending across reloads', () => {
  localStorage.clear();
  for (const zone of WORLD_MAP) {
    const save = new SaveSystem();
    save.recordWayshrineReached(zone.index, zone.wayshrineId);
    const restored = new SaveSystem().getRealJourney();
    expect(restored.activeZoneIndex).toBe(zone.index);
    expect(restored.activeWayshrineId).toBe(zone.wayshrineId);
    expect(restored.litWayshrines).toHaveLength(zone.index + 1);
  }
  new SaveSystem().recordJourneyComplete();
  const finished = new SaveSystem().getRealJourney();
  expect(finished.completedZones).toEqual(WORLD_MAP.map(zone => zone.index));
  expect(finished.storyFlags.heartwoodAwakened).toBe(true);
});
