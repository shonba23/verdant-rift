import {
    STORAGE_KEYS,
    WORLD_MAP,
    LORE_ECHOES,
    TOTAL_ZONES,
    V2_TO_V3_ZONE_REMAP,
    V2_TO_V3_WAYSHRINE_REMAP,
    V2_TO_V3_LORE_REMAP,
  } from './Constants.js';
  
  const SCHEMA_VERSION = 3;
  const BACKUP_STORAGE_KEY = `${STORAGE_KEYS.JOURNEY_SAVE}_bak`;
  
  // Pre-computed validation lookup sets (allocated once at module load)
  const VALID_WAYSHRINE_IDS = new Set(WORLD_MAP.map((z) => z.wayshrineId));
  const VALID_LORE_IDS = new Set(LORE_ECHOES.map((e) => e.id));
  
  /**
   * Verdant Rift v6.4 — Versioned Persistence, Migration & Telemetry System (`SaveSystem`).
   *
   * Guarantees:
   *  - Seamless forward migration across v1 -> v2 -> v3 save schemas without losing player progress.
   *  - Atomic primary + backup localStorage writes with corruption auto-recovery.
   *  - Strict non-destructive Showcase Mode isolation: `showcaseShot(1|2|3)` runs against an
   *    ephemeral in-memory journey that NEVER writes to localStorage or mutates the real save.
   *  - Zero per-frame heap allocations during hot-loop playtime & cast accumulation (disk writes
   *    occur exclusively at Wayshrines, lore discoveries, pauses, zone warps, and completions).
   */
  export class SaveSystem {
    constructor() {
      this._journey = this.createDefaultJourney();
      this._showcaseJourney = null;
      this._isShowcaseMode = false;
      this._dirty = false;
  
      // Telemetry exposed to DiagnosticsProfiler (F3)
      this.metrics = {
        schemaVersion: SCHEMA_VERSION,
        migratedFrom: null,
        recoveredFromBackup: false,
        saveCount: 0,
        lastSaveMs: 0,
        lastSaveTimestamp: 0,
        showcaseIsolated: false,
      };
  
      this.load();
    }
  
    /**
     * Creates a clean v3 journey record with all required progression and telemetry fields.
     *
     * @returns {object}
     */
    createDefaultJourney() {
      return {
        version: SCHEMA_VERSION,
        activeZoneIndex: 0,
        activeWayshrineId: WORLD_MAP[0].wayshrineId,
        unlockedZones: [0],
        litWayshrines: [],
        completedZones: [],
        discoveredLore: [],
        heardReactiveLines: [],
        wingFlags: {},
        storyFlags: {
          breakoutTitleShown: false,
          heartwoodAwakened: false,
        },
        journeyTimeSec: 0,
        riftsCast: 0,
        deaths: 0,
        lastSavedAt: 0,
      };
    }
  
    /**
     * Returns the currently active journey (ephemeral showcase state if in showcase mode,
     * otherwise the player's real persisted journey). Zero allocations.
     *
     * @returns {object}
     */
    getActiveJourney() {
      return this._isShowcaseMode && this._showcaseJourney
        ? this._showcaseJourney
        : this._journey;
    }
  
    /**
     * Always returns the player's real persisted journey, regardless of showcase mode.
     *
     * @returns {object}
     */
    getRealJourney() {
      return this._journey;
    }
  
    /**
     * @returns {boolean} True while running a non-destructive `showcaseShot()` session.
     */
    isShowcaseMode() {
      return this._isShowcaseMode;
    }
  
    /**
     * Enters non-destructive Showcase Mode for trailer capture.
     * All unlocks, wayshrine triggers, and story flags mutate only `_showcaseJourney`;
     * `localStorage` is completely locked against writes until `exitShowcaseMode()` is called.
     *
     * @param {number} zoneIndex
     * @param {object} [opts]
     * @param {boolean} [opts.allowBreakoutTitle=true]
     * @returns {object} The freshly staged ephemeral showcase journey
     */
    enterShowcaseMode(zoneIndex = 0, opts = {}) {
      const safeIdx = this._clampZoneIndex(zoneIndex);
      const ephemeral = this.createDefaultJourney();
      ephemeral.unlockedZones = Array.from({ length: TOTAL_ZONES }, (_, i) => i);
      ephemeral.activeZoneIndex = safeIdx;
      ephemeral.activeWayshrineId = WORLD_MAP[safeIdx].wayshrineId;
      ephemeral.storyFlags.breakoutTitleShown = opts.allowBreakoutTitle === false;
  
      this._isShowcaseMode = true;
      this._showcaseJourney = ephemeral;
      this.metrics.showcaseIsolated = true;
      return ephemeral;
    }
  
    /**
     * Exits Showcase Mode and restores normal read/write routing to the player's real save.
     */
    exitShowcaseMode() {
      this._isShowcaseMode = false;
      this._showcaseJourney = null;
      this.metrics.showcaseIsolated = false;
    }
  
    /**
     * Checks whether the player's real journey contains saved progress beyond a fresh start.
     *
     * @returns {boolean}
     */
    hasSaveProgress() {
      const j = this._journey;
      return (
        j.litWayshrines.length > 0 ||
        j.unlockedZones.length > 1 ||
        j.completedZones.length > 0 ||
        j.discoveredLore.length > 0
      );
    }
  
    _clampZoneIndex(zoneIndex) {
      return Math.max(0, Math.min(TOTAL_ZONES - 1, Math.floor(Number(zoneIndex) || 0)));
    }
  
    _isValidZoneIndex(z) {
      return Number.isInteger(z) && z >= 0 && z < TOTAL_ZONES;
    }
  
    _migrateV1ToV2(v1) {
      const remapZone = (z) => {
        if (!Number.isInteger(z) || z < 0) return -1;
        if (z <= 10) return z;
        if (z === 11) return 17;
        if (z === 12) return 18;
        return -1;
      };
  
      const remapWayshrine = (ws) => {
        if (ws === 'c5_bridgehead') return 'c8_bridgehead';
        if (ws === 'c5_crown') return 'c8_crown';
        return ws;
      };
  
      const remapWingFlags = (flags) => {
        const out = {};
        if (!flags || typeof flags !== 'object') return out;
        for (const [k, val] of Object.entries(flags)) {
          if (!val) continue;
          const mappedKey = k.startsWith('c5b_') ? k.replace('c5b_', 'c8b_') : k;
          out[mappedKey] = true;
        }
        return out;
      };
  
      const unlocked = Array.isArray(v1.unlockedZones)
        ? [...new Set([0, ...v1.unlockedZones.map(remapZone).filter((z) => this._isValidZoneIndex(z))])].sort((a, b) => a - b)
        : [0];
      const completed = Array.isArray(v1.completedZones)
        ? [...new Set(v1.completedZones.map(remapZone).filter((z) => this._isValidZoneIndex(z)))].sort((a, b) => a - b)
        : [];
      const lit = Array.isArray(v1.litWayshrines)
        ? [...new Set(v1.litWayshrines.filter((s) => typeof s === 'string').map(remapWayshrine))]
        : [];
  
      const mappedActive = remapZone(v1.activeZoneIndex);
      const activeIdx = mappedActive >= 0 && unlocked.includes(mappedActive)
        ? mappedActive
        : unlocked[unlocked.length - 1];
  
      return {
        version: 2,
        activeZoneIndex: activeIdx,
        activeWayshrineId: remapWayshrine(v1.activeWayshrineId || WORLD_MAP[activeIdx].wayshrineId),
        unlockedZones: unlocked,
        litWayshrines: lit,
        completedZones: completed,
        discoveredLore: [],
        heardReactiveLines: [],
        wingFlags: remapWingFlags(v1.wingFlags),
        storyFlags: {
          breakoutTitleShown: Boolean(v1.storyFlags?.breakoutTitleShown),
          heartwoodAwakened: Boolean(v1.storyFlags?.heartwoodAwakened),
        },
        journeyTimeSec: Number.isFinite(v1.journeyTimeSec) ? Math.max(0, v1.journeyTimeSec) : 0,
        riftsCast: Number.isInteger(v1.riftsCast) ? Math.max(0, v1.riftsCast) : 0,
        deaths: 0,
        lastSavedAt: 0,
      };
    }
  
    _migrateV2ToV3(v2) {
      const remapZone = (z) => {
        if (!Number.isInteger(z)) return -1;
        const mapped = V2_TO_V3_ZONE_REMAP[z];
        return this._isValidZoneIndex(mapped) ? mapped : -1;
      };
      const remapWs = (ws) => V2_TO_V3_WAYSHRINE_REMAP[ws] || ws;
      const remapLore = (id) => V2_TO_V3_LORE_REMAP[id] || id;
  
      const unlocked = Array.isArray(v2.unlockedZones)
        ? [...new Set([0, ...v2.unlockedZones.map(remapZone).filter((z) => z >= 0)])].sort((a, b) => a - b)
        : [0];
      const completed = Array.isArray(v2.completedZones)
        ? [...new Set(v2.completedZones.map(remapZone).filter((z) => z >= 0))].sort((a, b) => a - b)
        : [];
      const lit = Array.isArray(v2.litWayshrines)
        ? [...new Set(v2.litWayshrines.filter((s) => typeof s === 'string').map(remapWs).filter((s) => VALID_WAYSHRINE_IDS.has(s)))]
        : [];
      const lore = Array.isArray(v2.discoveredLore)
        ? [...new Set(v2.discoveredLore.filter((s) => typeof s === 'string').map(remapLore).filter((s) => VALID_LORE_IDS.has(s)))]
        : [];
      const heard = Array.isArray(v2.heardReactiveLines)
        ? [...new Set(v2.heardReactiveLines.filter((s) => typeof s === 'string'))]
        : [];
  
      const mappedActive = remapZone(v2.activeZoneIndex);
      let activeIdx = 0;
      if (mappedActive >= 0 && unlocked.includes(mappedActive)) {
        activeIdx = mappedActive;
      } else {
        const fallbackPool = unlocked.filter((z) => z <= Math.max(0, mappedActive));
        activeIdx = fallbackPool.length > 0 ? fallbackPool[fallbackPool.length - 1] : unlocked[unlocked.length - 1];
      }
  
      const wingFlags = {};
      if (v2.wingFlags && typeof v2.wingFlags === 'object') {
        for (const [k, val] of Object.entries(v2.wingFlags)) {
          if (!val) continue;
          const mappedKey = k.startsWith('c5b_') ? k.replace('c5b_', 'c8b_') : k;
          wingFlags[mappedKey] = true;
        }
      }
  
      return {
        version: SCHEMA_VERSION,
        activeZoneIndex: activeIdx,
        activeWayshrineId: WORLD_MAP[activeIdx].wayshrineId,
        unlockedZones: unlocked,
        litWayshrines: lit,
        completedZones: completed,
        discoveredLore: lore,
        heardReactiveLines: heard,
        wingFlags,
        storyFlags: {
          breakoutTitleShown: Boolean(v2.storyFlags?.breakoutTitleShown),
          heartwoodAwakened: Boolean(v2.storyFlags?.heartwoodAwakened),
        },
        journeyTimeSec: Number.isFinite(v2.journeyTimeSec) ? Math.max(0, v2.journeyTimeSec) : 0,
        riftsCast: Number.isInteger(v2.riftsCast) ? Math.max(0, v2.riftsCast) : 0,
        deaths: Number.isInteger(v2.deaths) ? Math.max(0, v2.deaths) : 0,
        lastSavedAt: Number.isFinite(v2.lastSavedAt) ? Math.max(0, v2.lastSavedAt) : 0,
      };
    }
  
    _sanitizeJourney(data) {
      if (!data || typeof data !== 'object') {
        return this.createDefaultJourney();
      }
  
      const unlocked = Array.isArray(data.unlockedZones)
        ? [...new Set([0, ...data.unlockedZones.filter((z) => this._isValidZoneIndex(z))])].sort((a, b) => a - b)
        : [0];
      const completed = Array.isArray(data.completedZones)
        ? [...new Set(data.completedZones.filter((z) => this._isValidZoneIndex(z)))].sort((a, b) => a - b)
        : [];
      const lit = Array.isArray(data.litWayshrines)
        ? [...new Set(data.litWayshrines.filter((s) => typeof s === 'string' && VALID_WAYSHRINE_IDS.has(s)))]
        : [];
      const lore = Array.isArray(data.discoveredLore)
        ? [...new Set(data.discoveredLore.filter((s) => typeof s === 'string' && VALID_LORE_IDS.has(s)))]
        : [];
      const heard = Array.isArray(data.heardReactiveLines)
        ? [...new Set(data.heardReactiveLines.filter((s) => typeof s === 'string'))]
        : [];
  
      const activeIdx = this._isValidZoneIndex(data.activeZoneIndex) && unlocked.includes(data.activeZoneIndex)
        ? data.activeZoneIndex
        : unlocked[unlocked.length - 1];
  
      const wingFlags = {};
      if (data.wingFlags && typeof data.wingFlags === 'object') {
        for (const [k, v] of Object.entries(data.wingFlags)) {
          if (typeof k === 'string' && v) wingFlags[k] = true;
        }
      }
  
      return {
        version: SCHEMA_VERSION,
        activeZoneIndex: activeIdx,
        activeWayshrineId: WORLD_MAP[activeIdx].wayshrineId,
        unlockedZones: unlocked,
        litWayshrines: lit,
        completedZones: completed,
        discoveredLore: lore,
        heardReactiveLines: heard,
        wingFlags,
        storyFlags: {
          breakoutTitleShown: Boolean(data.storyFlags?.breakoutTitleShown),
          heartwoodAwakened: Boolean(data.storyFlags?.heartwoodAwakened),
        },
        journeyTimeSec: Number.isFinite(data.journeyTimeSec) ? Math.max(0, data.journeyTimeSec) : 0,
        riftsCast: Number.isInteger(data.riftsCast) ? Math.max(0, data.riftsCast) : 0,
        deaths: Number.isInteger(data.deaths) ? Math.max(0, data.deaths) : 0,
        lastSavedAt: Number.isFinite(data.lastSavedAt) ? Math.max(0, data.lastSavedAt) : 0,
      };
    }
  
    _isJourney(data) {
      return data && Array.isArray(data.unlockedZones) &&
        data.unlockedZones.some(index => this._isValidZoneIndex(index));
    }

    _tryParseKey(storageKey) {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return this._isJourney(parsed) ? parsed : null;
      } catch (_) {
        return null;
      }
    }
  
    /**
     * Loads the player's saved journey from `localStorage`, automatically recovering from
     * backup if the primary key is corrupted, or migrating legacy v2/v1 records forward.
     *
     * @returns {object} Loaded & sanitized v3 journey
     */
    load() {
      this.metrics.migratedFrom = null;
      this.metrics.recoveredFromBackup = false;
  
      const parsedV3 = this._tryParseKey(STORAGE_KEYS.JOURNEY_SAVE);
      if (parsedV3) {
        this._journey = this._sanitizeJourney(parsedV3);
        return this._journey;
      }
  
      // Attempt automatic recovery from atomic backup slot before falling back to legacy keys
      const parsedBak = this._tryParseKey(BACKUP_STORAGE_KEY);
      if (parsedBak) {
        this._journey = this._sanitizeJourney(parsedBak);
        this.metrics.recoveredFromBackup = true;
        this.save();
        return this._journey;
      }
  
      const parsedV2 = this._tryParseKey(STORAGE_KEYS.LEGACY_JOURNEY_SAVE_V2);
      if (parsedV2) {
        this._journey = this._sanitizeJourney(this._migrateV2ToV3(parsedV2));
        this.metrics.migratedFrom = 2;
        this.save();
        return this._journey;
      }
  
      const parsedV1 = this._tryParseKey(STORAGE_KEYS.LEGACY_JOURNEY_SAVE_V1);
      if (parsedV1) {
        this._journey = this._sanitizeJourney(this._migrateV2ToV3(this._migrateV1ToV2(parsedV1)));
        this.metrics.migratedFrom = 1;
        this.save();
        return this._journey;
      }
  
      this._journey = this.createDefaultJourney();
      return this._journey;
    }
  
    /**
     * Atomically persists the real journey to `localStorage` with a verified backup copy.
     * Strictly ignored when Showcase Mode is active so `showcaseShot()` never touches user saves.
     *
     * @returns {boolean} True if persisted cleanly
     */
    save() {
      if (this._isShowcaseMode) return false;
  
      const t0 = performance.now();
      try {
        this._journey.lastSavedAt = Date.now();
        const payload = JSON.stringify(this._journey);
        if (!payload || payload.length < 20) return false;
  
        // Snapshot previous valid primary into backup slot before writing new state
        const prevPrimary = this._tryParseKey(STORAGE_KEYS.JOURNEY_SAVE);
        if (prevPrimary) {
          try {
            localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(prevPrimary));
          } catch (_) {
            // Ignore backup quota overflow; primary write takes priority
          }
        }
  
        localStorage.setItem(STORAGE_KEYS.JOURNEY_SAVE, payload);
        this._dirty = false;
        this.metrics.saveCount += 1;
        this.metrics.lastSaveMs = performance.now() - t0;
        this.metrics.lastSaveTimestamp = this._journey.lastSavedAt;
        return true;
      } catch (_) {
        return false;
      }
    }
  
    /**
     * Resets the real journey to a fresh New Journey and persists immediately.
     *
     * @returns {object}
     */
    resetJourney() {
      this.exitShowcaseMode();
      this._journey = this.createDefaultJourney();
      this.save();
      return this._journey;
    }
  
    /**
     * Unlocks all 19 zones and Wayshrines on the real journey (developer / QA helper).
     *
     * @returns {string}
     */
    unlockAllChapters() {
      this.exitShowcaseMode();
      this._journey.unlockedZones = Array.from({ length: TOTAL_ZONES }, (_, i) => i);
      this._journey.litWayshrines = WORLD_MAP.map((z) => z.wayshrineId);
      this.save();
      return `All ${TOTAL_ZONES} zones (0..${TOTAL_ZONES - 1}) and Wayshrines unlocked.`;
    }
  
    /**
     * Ensures a zone index is unlocked on the real journey (used by `warpToZone`).
     *
     * @param {number} zoneIndex
     * @returns {number} Clamped zone index
     */
    ensureZoneUnlocked(zoneIndex) {
      this.exitShowcaseMode();
      const target = this._clampZoneIndex(zoneIndex);
      if (!this._journey.unlockedZones.includes(target)) {
        this._journey.unlockedZones.push(target);
        this._journey.unlockedZones.sort((a, b) => a - b);
        this.save();
      }
      return target;
    }
  
    /**
     * Sets the active zone and Wayshrine ID on the active journey and saves if not in showcase mode.
     *
     * @param {number} zoneIndex
     * @returns {object|null} Matching `WORLD_MAP` metadata entry
     */
    setActiveZone(zoneIndex) {
      const target = this._clampZoneIndex(zoneIndex);
      const meta = WORLD_MAP[target];
      if (!meta) return null;
  
      const j = this.getActiveJourney();
      j.activeZoneIndex = target;
      j.activeWayshrineId = meta.wayshrineId;
      this.save();
      return meta;
    }
  
    /**
     * Records reaching/igniting a Wayshrine, updates unlocked & completed zone sets,
     * evaluates chapter transitions & breakout title eligibility, and persists cleanly.
     *
     * @param {number} zoneIndex
     * @param {string} wayshrineId
     * @returns {{ meta: object, enteredNewChapter: boolean, shouldShowBreakout: boolean }|null}
     */
    recordWayshrineReached(zoneIndex, wayshrineId) {
      const meta = WORLD_MAP[zoneIndex];
      if (!meta) return null;
  
      const j = this.getActiveJourney();
      const prevChapterId = WORLD_MAP[j.activeZoneIndex]?.chapterId ?? -1;
      const enteredNewChapter = meta.chapterId !== prevChapterId || zoneIndex === 0;
  
      j.activeZoneIndex = zoneIndex;
      j.activeWayshrineId = wayshrineId || meta.wayshrineId;
  
      if (!j.unlockedZones.includes(zoneIndex)) {
        j.unlockedZones.push(zoneIndex);
        j.unlockedZones.sort((a, b) => a - b);
      }
      if (wayshrineId && !j.litWayshrines.includes(wayshrineId)) {
        j.litWayshrines.push(wayshrineId);
      }
      if (zoneIndex > 0 && !j.completedZones.includes(zoneIndex - 1)) {
        j.completedZones.push(zoneIndex - 1);
        j.completedZones.sort((a, b) => a - b);
      }
  
      const shouldShowBreakout = Boolean(meta.triggersBreakout && !j.storyFlags.breakoutTitleShown);
      if (shouldShowBreakout) {
        j.storyFlags.breakoutTitleShown = true;
      }
  
      this.save();
      return { meta, enteredNewChapter, shouldShowBreakout };
    }
  
    /**
     * Records a persistent cathedral wing completion flag (e.g., Chapter VIII Heartwood Crown).
     *
     * @param {string} flagKey
     * @returns {boolean} True if newly unlocked
     */
    recordWingFlag(flagKey) {
      if (!flagKey) return false;
      const j = this.getActiveJourney();
      if (j.wingFlags[flagKey]) return false;
      j.wingFlags[flagKey] = true;
      this.save();
      return true;
    }
  
    /**
     * Records discovery of a Memory Echo Lore Monolith.
     *
     * @param {string} loreId
     * @returns {{ echo: object, isNew: boolean, totalDiscovered: number }|null}
     */
    recordLoreDiscovered(loreId) {
      const echo = LORE_ECHOES.find((e) => e.id === loreId);
      if (!echo) return null;
  
      const j = this.getActiveJourney();
      const isNew = !j.discoveredLore.includes(loreId);
      if (isNew) {
        j.discoveredLore.push(loreId);
        this.save();
      }
      return { echo, isNew, totalDiscovered: j.discoveredLore.length };
    }
  
    /**
     * Tracks one-shot reactive SYLVA dialogue lines to avoid repeating tutorial reminders.
     *
     * @param {string} lineId
     * @param {boolean} [forceReplay=false]
     * @returns {boolean} True if the line should be spoken now
     */
    recordReactiveLine(lineId, forceReplay = false) {
      if (!lineId) return false;
      const j = this.getActiveJourney();
      if (!forceReplay && j.heardReactiveLines.includes(lineId)) {
        return false;
      }
      if (!j.heardReactiveLines.includes(lineId)) {
        j.heardReactiveLines.push(lineId);
        this.save();
      }
      return true;
    }
  
    /**
     * Marks the final Heartwood Core awakening and persists completion stats immediately.
     *
     * @returns {{ journeyTimeSec: number, riftsCast: number, discoveredLoreCount: number }}
     */
    recordJourneyComplete() {
      const j = this.getActiveJourney();
      if (!j.completedZones.includes(TOTAL_ZONES - 1)) {
        j.completedZones.push(TOTAL_ZONES - 1);
        j.completedZones.sort((a, b) => a - b);
      }
      j.storyFlags.heartwoodAwakened = true;
      this.save();
      return {
        journeyTimeSec: j.journeyTimeSec,
        riftsCast: j.riftsCast,
        discoveredLoreCount: j.discoveredLore.length,
      };
    }
  
    /**
     * Zero-allocation per-frame playtime accumulator (flushed on checkpoint / pause / menu).
     *
     * @param {number} dt Simulation delta in seconds
     */
    addPlaytime(dt) {
      if (dt > 0) {
        this.getActiveJourney().journeyTimeSec += dt;
        if (!this._isShowcaseMode) this._dirty = true;
      }
    }
  
    /**
     * Increments total Rifts woven counter without stalling the render loop on localStorage I/O.
     */
    recordRiftCast() {
      this.getActiveJourney().riftsCast += 1;
      if (!this._isShowcaseMode) this._dirty = true;
    }
  
    /**
     * Increments player respawn telemetry counter.
     */
    recordDeath() {
      const j = this.getActiveJourney();
      j.deaths = (j.deaths || 0) + 1;
      if (!this._isShowcaseMode) this._dirty = true;
    }
  
    /**
     * Persists buffered telemetry if dirty (ideal for pause/visibility-hide hooks).
     */
    flushIfDirty() {
      if (this._dirty && !this._isShowcaseMode) {
        this.save();
      }
    }
  
    /**
     * Serializes the real journey for backup or QA inspection.
     *
     * @returns {string}
     */
    exportSaveString() {
      return JSON.stringify(this._journey, null, 2);
    }
  
    /**
     * Imports and validates an external JSON save string into the real journey slot.
     *
     * @param {string} jsonStr
     * @returns {boolean}
     */
    importSaveString(jsonStr) {
      try {
        const parsed = JSON.parse(jsonStr);
        if (this._isShowcaseMode || !this._isJourney(parsed) ||
            ![1, 2, SCHEMA_VERSION].includes(parsed.version)) return false;
        const previous = this._journey;
        if (parsed.version === 1) {
          this._journey = this._sanitizeJourney(this._migrateV2ToV3(this._migrateV1ToV2(parsed)));
        } else if (parsed.version === 2) {
          this._journey = this._sanitizeJourney(this._migrateV2ToV3(parsed));
        } else {
          this._journey = this._sanitizeJourney(parsed);
        }
        if (this.save()) return true;
        this._journey = previous;
        return false;
      } catch (_) {
        return false;
      }
    }
  }