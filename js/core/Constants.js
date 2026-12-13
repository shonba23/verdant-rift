/**
 * Verdant Rift v6.3 — Core Physics, Colorblind Palettes, Remappable Keybinds,
 * 9-Chapter / 19-Zone World Registry, 16 Lore Echoes, Save Migration Tables & SYLVA Script.
 */
export const PHYSICS = Object.freeze({
  GRAVITY: 24.0,
  MAX_FALL_SPEED: 36.0,
  PLAYER_SPEED: 7.8,
  PLAYER_JUMP: 9.8,
  COYOTE_TIME: 0.11,
  JUMP_BUFFER: 0.12,
  PLAYER_HALF_W: 0.42,
  PLAYER_HEIGHT: 1.8,
  EYE_HEIGHT: 1.62,
  STEP_HEIGHT: 0.36,
  BRIDGE_STEP_HEIGHT: 0.46,

  RIFT_HALF_W: 0.8,
  RIFT_HALF_H: 1.2,
  RIFT_COOLDOWN: 0.24,
  RIFT_FLING_COMPENSATION: 1.06,

  BLOOM_MOTION_THRESHOLD: 0.25,
  BLOOM_FLANK_DOT_MAX: -0.35,
  CHRONOS_TIME_SCALE: 0.25,
  AETHER_STREAM_SPEED: 10.6,
  AETHER_EXIT_BOOST: 8.6,
  PRISM_SNAP_DEG: 9.0,
  PRISM_ROTATE_SPEED: 1.85,
  PRISM_WHEEL_STEP_DEG: 15.0,
  HOLD_RESET_DURATION: 1.0,
  MAX_DT: 0.05,
});

// `bloom` turns on the HDR post-process stack (bloom + warm grade + vignette). shon prefers the
// neutral, clean lighting of the direct render path, so the shipped High preset keeps it off while
// still getting full shadows, rift lights, particles and the sharpest rifts.
export const QUALITY_PRESETS = Object.freeze({
  high: { maxDpr: 1.5, shadows: true, particleScale: 1.0, riftLights: true, portalRes: 768, bloom: false },
  medium: { maxDpr: 1.2, shadows: true, particleScale: 0.65, riftLights: true, portalRes: 512, bloom: true },
  // The shipped preset (shon, 13 Dec): cheap shadows and no post-process so it runs light, levelled up
  // with rift lights, sharper pixels, more particles and 512 px rifts.
  // Cheap shadows: sun only, 1024 px map, hard-edged PCF, map refreshed every 2nd frame.
  performance: { maxDpr: 1.25, shadows: true, shadowMapSize: 1024, shadowSoft: false, shadowEvery: 2, particleScale: 0.6, riftLights: true, portalRes: 512, bloom: false },
});

export const PORTAL_RESOLUTIONS = Object.freeze([256, 512, 768]);

export const STORAGE_KEYS = Object.freeze({
  JOURNEY_SAVE: 'verdant_rift_journey_v3',
  LEGACY_JOURNEY_SAVE_V2: 'verdant_rift_journey_v2',
  LEGACY_JOURNEY_SAVE_V1: 'verdant_rift_journey_v1',
  QUALITY: 'verdant_rift_quality',
  PORTAL_RES: 'verdant_rift_portal_res',
  // Set only by tests/ and tools/ harnesses: lets them run lighter graphics on a software GPU
  TEST_MODE: 'verdant_rift_test_mode',
  BLOOM_ENABLED: 'verdant_rift_bloom_enabled',
  VOLUME: 'verdant_rift_volume',
  MUSIC_VOLUME: 'verdant_rift_music_vol',
  VOICE_ENABLED: 'verdant_rift_voice_enabled',
  VOICE_VOLUME: 'verdant_rift_voice_vol',
  SENSITIVITY: 'verdant_rift_sens',
  SUBTITLES: 'verdant_rift_subtitles',
  FOV: 'verdant_rift_fov',
  REDUCED_MOTION: 'verdant_rift_reduced_motion',
  INVERT_Y: 'verdant_rift_invert_y',
  COLORBLIND_MODE: 'verdant_rift_colorblind_mode',
  KEYBINDS: 'verdant_rift_keybinds_v1',
});

export const COMFORT_DEFAULTS = Object.freeze({
  fov: 74,
  minFov: 65,
  maxFov: 105,
  reducedMotion: false,
  invertY: false,
  bloomEnabled: true,
  colorblindMode: 'default',
});

export const DEFAULT_KEYBINDS = Object.freeze({
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'Space',
  interact: 'KeyE',
  riftPrimary: 'KeyQ',
  riftSecondary: 'KeyF',
  rotateLeft: 'KeyZ',
  rotateRight: 'KeyC',
  resetHold: 'KeyR',
  dismissOracle: 'KeyX',
});

export const RIFT_COLOR = Object.freeze({
  PRIMARY: 'green',
  SECONDARY: 'yellow',
  GREEN: 'green',
  YELLOW: 'yellow',
});

export const GAME_STATE = Object.freeze({
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  VICTORY: 'victory',
});

export const COLORBLIND_PALETTES = Object.freeze({
  default: {
    id: 'default',
    label: 'Default',
    riftA: 0x00ff7f,
    riftAHex: '#00ff7f',
    riftADeep: 0x064822,
    riftAAccent: 0xc2ffe0,
    riftB: 0xffe600,
    riftBHex: '#ffe600',
    riftBDeep: 0x5c3e00,
    riftBAccent: 0xfff8b5,
    conduitOff: 0x2f684e,
    conduitOn: 0x00ff99,
    bloomScan: 0xffe600,
    bloomFire: 0xff2e3d,
    solarBeam: 0xff2e3d,
    sunbeam: 0x45f2b0,
    chronos: 0x9b5cff,
    aether: 0x38ffbe,
    prism: 0xffd24d,
  },
  deuteranopia: {
    id: 'deuteranopia',
    label: 'Deuteranopia',
    riftA: 0x29b6f6,
    riftAHex: '#29b6f6',
    riftADeep: 0x093a59,
    riftAAccent: 0xd0f0ff,
    riftB: 0xffb300,
    riftBHex: '#ffb300',
    riftBDeep: 0x5c3600,
    riftBAccent: 0xffefc2,
    conduitOff: 0x3c4d66,
    conduitOn: 0x40c4ff,
    bloomScan: 0xffd54f,
    bloomFire: 0xd500f9,
    solarBeam: 0xff5252,
    sunbeam: 0x64b5f6,
    chronos: 0xba68c8,
    aether: 0x4dd0e1,
    prism: 0xffca28,
  },
  protanopia: {
    id: 'protanopia',
    label: 'Protanopia',
    riftA: 0x00c8ff,
    riftAHex: '#00c8ff',
    riftADeep: 0x063d54,
    riftAAccent: 0xc9f4ff,
    riftB: 0xffe042,
    riftBHex: '#ffe042',
    riftBDeep: 0x5c4700,
    riftBAccent: 0xfff6c4,
    conduitOff: 0x3a4f66,
    conduitOn: 0x26d9ff,
    bloomScan: 0xffe066,
    bloomFire: 0xff66e0,
    solarBeam: 0xff80ab,
    sunbeam: 0x4fc3f7,
    chronos: 0xb388ff,
    aether: 0x64ffda,
    prism: 0xffd740,
  },
  tritanopia: {
    id: 'tritanopia',
    label: 'Tritanopia',
    riftA: 0x00e5c3,
    riftAHex: '#00e5c3',
    riftADeep: 0x064a42,
    riftAAccent: 0xc7fff6,
    riftB: 0xff5c77,
    riftBHex: '#ff5c77',
    riftBDeep: 0x5c1120,
    riftBAccent: 0xffd1d9,
    conduitOff: 0x2d5454,
    conduitOn: 0x1de9b6,
    bloomScan: 0xffb74d,
    bloomFire: 0xff1744,
    solarBeam: 0xff4081,
    sunbeam: 0x26a69a,
    chronos: 0xff80ab,
    aether: 0x64ffda,
    prism: 0xff8a65,
  },
});

export function getActivePalette(mode = 'default') {
  return COLORBLIND_PALETTES[mode] || COLORBLIND_PALETTES.default;
}

export const FOREST_PALETTE = Object.freeze({
  SKY_ZENITH: 0xbcd4b4,
  SKY_HORIZON: 0xdfe4c4,
  SUN_COLOR: 0xfff3cc,
  FOG_COLOR: 0x394b3a,
  HEMI_SKY: 0xeaf5dc,
  HEMI_GROUND: 0x2b3e27,
  GODRAY_COLOR: 0xfff2b8,
  SPORE_COLOR: 0xffe98a,
});

export const BIOME_MOODS = Object.freeze({
  prologue: {
    skyZenith: 0x9ec0b4,
    skyHorizon: 0xd4e2d2,
    sunColor: 0xfff5dc,
    fogColor: 0x31453c,
    fogDensity: 0.0118,
    hemiSky: 0xdfeee4,
    hemiGround: 0x25382c,
    sunIntensity: 1.58,
    musicTrack: 'sanctum_dawn',
  },
  chapter1: {
    skyZenith: 0xb4d6ae,
    skyHorizon: 0xe2e8c6,
    sunColor: 0xfff4c8,
    fogColor: 0x3a4e38,
    fogDensity: 0.0102,
    hemiSky: 0xecf6de,
    hemiGround: 0x2c4226,
    sunIntensity: 1.82,
    musicTrack: 'sanctum_dawn',
  },
  chapter2: {
    skyZenith: 0x8fb89d,
    skyHorizon: 0xc9dec2,
    sunColor: 0xf4f2c4,
    fogColor: 0x2b4032,
    fogDensity: 0.0124,
    hemiSky: 0xd8edd8,
    hemiGround: 0x213624,
    sunIntensity: 1.54,
    musicTrack: 'canopy_mystery',
  },
  chapter3: {
    skyZenith: 0xc4d4a6,
    skyHorizon: 0xf2e2b2,
    sunColor: 0xffebb0,
    fogColor: 0x4a5236,
    fogDensity: 0.0096,
    hemiSky: 0xf7f2d6,
    hemiGround: 0x384225,
    sunIntensity: 1.92,
    musicTrack: 'canopy_mystery',
  },
  chapter4: {
    skyZenith: 0x162f36,
    skyHorizon: 0x2e6466,
    sunColor: 0xb8ffe6,
    fogColor: 0x13282e,
    fogDensity: 0.0148,
    hemiSky: 0x86e0d0,
    hemiGround: 0x122226,
    sunIntensity: 1.38,
    musicTrack: 'crystal_grotto',
  },
  chapter5: {
    skyZenith: 0x3b386b,
    skyHorizon: 0xd89e78,
    sunColor: 0xffd292,
    fogColor: 0x2a2640,
    fogDensity: 0.0108,
    hemiSky: 0xd8c8f0,
    hemiGround: 0x241f31,
    sunIntensity: 1.68,
    musicTrack: 'chronos_dusk',
  },
  chapter6: {
    skyZenith: 0x6f8fa0,
    skyHorizon: 0xc7c6ae,
    sunColor: 0xffe0a8,
    fogColor: 0x2b3838,
    fogDensity: 0.0112,
    hemiSky: 0xcfe2df,
    hemiGround: 0x1f2d28,
    sunIntensity: 1.62,
    musicTrack: 'gale_heartwood',
  },
  chapter7: {
    skyZenith: 0x76b2ba,
    skyHorizon: 0xddf0e4,
    sunColor: 0xfff7d6,
    fogColor: 0x365250,
    fogDensity: 0.0086,
    hemiSky: 0xe2f8f2,
    hemiGround: 0x273e38,
    sunIntensity: 1.94,
    musicTrack: 'gale_heartwood',
  },
  chapter8: {
    skyZenith: 0x9c8eb4,
    skyHorizon: 0xf6cf94,
    sunColor: 0xffd98a,
    fogColor: 0x473d33,
    fogDensity: 0.0092,
    hemiSky: 0xfce7c8,
    hemiGround: 0x343624,
    sunIntensity: 1.96,
    musicTrack: 'gale_heartwood',
  },
});

export const COLORS = Object.freeze({
  GREEN: 0x00ff7f,
  GREEN_HEX: '#00ff7f',
  YELLOW: 0xffe600,
  YELLOW_HEX: '#ffe600',
  LASER: 0xff2e3d,
  ANTLINE_OFF: 0x2f684e,
  ANTLINE_ON: 0x00ff99,
  BRIDGE: 0x45f2b0,
  FIZZLER: 0x5effd2,
  PRISM: 0xffd24d,
  CHRONOS: 0x9b5cff,
  AETHER: 0x38ffbe,
  LANTERN: 0xffe494,
});

export const CHAPTERS = Object.freeze([
  { id: 0, label: 'PROLOGUE', name: 'The Initiation Sanctum', mood: 'prologue', zones: [0, 1, 2] },
  { id: 1, label: 'CHAPTER I', name: 'The Stillness Causeway', mood: 'chapter1', zones: [3, 4] },
  { id: 2, label: 'CHAPTER II', name: 'The Whispering Conservatory', mood: 'chapter2', zones: [5, 6] },
  { id: 3, label: 'CHAPTER III', name: 'The Sunbeam Aqueducts', mood: 'chapter3', zones: [7, 8] },
  { id: 4, label: 'CHAPTER IV', name: 'The Sunken Crystal Grottos', mood: 'chapter4', zones: [9, 10] },
  { id: 5, label: 'CHAPTER V', name: 'The Chronos Observatory', mood: 'chapter5', zones: [11, 12] },
  { id: 6, label: 'CHAPTER VI', name: 'The Sunken Spire', mood: 'chapter6', zones: [13, 14] },
  { id: 7, label: 'CHAPTER VII', name: 'The Gale Sanctum', mood: 'chapter7', zones: [15, 16] },
  { id: 8, label: 'CHAPTER VIII', name: 'Heart of the Canopy', mood: 'chapter8', zones: [17, 18] },
]);

export const WORLD_MAP = Object.freeze([
  { index: 0, code: 'P1', chapterId: 0, chapterLabel: 'PROLOGUE', chapterName: 'The Initiation Sanctum', title: 'Trial I: First Spark', wayshrineId: 'p1_vestibule', wayshrineName: 'Initiation Vestibule', mood: 'prologue', voiceLineId: 'zone_0', isPrologue: true, triggersBreakout: false },
  { index: 1, code: 'P2', chapterId: 0, chapterLabel: 'PROLOGUE', chapterName: 'The Initiation Sanctum', title: 'Trial II: Law of Momentum', wayshrineId: 'p2_plunge', wayshrineName: 'The Plunge Vault', mood: 'prologue', voiceLineId: 'zone_1', isPrologue: true, triggersBreakout: false },
  { index: 2, code: 'P3', chapterId: 0, chapterLabel: 'PROLOGUE', chapterName: 'The Initiation Sanctum', title: 'Trial III: The Great Seal', wayshrineId: 'p3_seal', wayshrineName: 'Hall of the Seal', mood: 'prologue', voiceLineId: 'zone_2', isPrologue: true, triggersBreakout: false },
  { index: 3, code: 'C1A', chapterId: 1, chapterLabel: 'CHAPTER I', chapterName: 'The Stillness Causeway', title: 'The Broken Aqueduct', wayshrineId: 'c1_overlook', wayshrineName: 'Sanctuary Overlook', mood: 'chapter1', voiceLineId: 'zone_3', isPrologue: false, triggersBreakout: true },
  { index: 4, code: 'C1B', chapterId: 1, chapterLabel: 'CHAPTER I', chapterName: 'The Stillness Causeway', title: 'The Time-Veiled Cloister', wayshrineId: 'c1_bridge', wayshrineName: 'Mossbridge Gatehouse', mood: 'chapter1', voiceLineId: 'zone_4', isPrologue: false, triggersBreakout: false },
  { index: 5, code: 'C2A', chapterId: 2, chapterLabel: 'CHAPTER II', chapterName: 'The Whispering Conservatory', title: 'The Stillness Pavilion', wayshrineId: 'c2_threshold', wayshrineName: 'Conservatory Threshold', mood: 'chapter2', voiceLineId: 'zone_5', isPrologue: false, triggersBreakout: false },
  { index: 6, code: 'C2B', chapterId: 2, chapterLabel: 'CHAPTER II', chapterName: 'The Whispering Conservatory', title: 'The Watchful Courtyard', wayshrineId: 'c2_briar', wayshrineName: 'Briar Cloister', mood: 'chapter2', voiceLineId: 'zone_6', isPrologue: false, triggersBreakout: false },
  { index: 7, code: 'C3A', chapterId: 3, chapterLabel: 'CHAPTER III', chapterName: 'The Sunbeam Aqueducts', title: 'Crossing of Light', wayshrineId: 'c3_terrace', wayshrineName: 'Sunbeam Terrace', mood: 'chapter3', voiceLineId: 'zone_7', isPrologue: false, triggersBreakout: false },
  { index: 8, code: 'C3B', chapterId: 3, chapterLabel: 'CHAPTER III', chapterName: 'The Sunbeam Aqueducts', title: 'Aegis of Dawn', wayshrineId: 'c3_viaduct', wayshrineName: 'Viaduct Gatehouse', mood: 'chapter3', voiceLineId: 'zone_8', isPrologue: false, triggersBreakout: false },
  { index: 9, code: 'C4A', chapterId: 4, chapterLabel: 'CHAPTER IV', chapterName: 'The Sunken Crystal Grottos', title: 'The Prism Grotto', wayshrineId: 'c4_grotto', wayshrineName: 'Grotto Threshold', mood: 'chapter4', voiceLineId: 'zone_9', isPrologue: false, triggersBreakout: false },
  { index: 10, code: 'C4B', chapterId: 4, chapterLabel: 'CHAPTER IV', chapterName: 'The Sunken Crystal Grottos', title: 'Hall of Refracted Roots', wayshrineId: 'c4_prismhall', wayshrineName: 'Crystal Vault', mood: 'chapter4', voiceLineId: 'zone_10', isPrologue: false, triggersBreakout: false },
  { index: 11, code: 'C5A', chapterId: 5, chapterLabel: 'CHAPTER V', chapterName: 'The Chronos Observatory', title: 'The Shattered Astrolabe', wayshrineId: 'c5_astrolabe', wayshrineName: 'Astrolabe Ring', mood: 'chapter5', voiceLineId: 'zone_11', isPrologue: false, triggersBreakout: false },
  { index: 12, code: 'C5B', chapterId: 5, chapterLabel: 'CHAPTER V', chapterName: 'The Chronos Observatory', title: 'Vault of Still Time', wayshrineId: 'c5_pendulum', wayshrineName: 'Pendulum Gallery', mood: 'chapter5', voiceLineId: 'zone_12', isPrologue: false, triggersBreakout: false },
  { index: 13, code: 'C6A', chapterId: 6, chapterLabel: 'CHAPTER VI', chapterName: 'The Sunken Spire', title: 'The Ascending Shaft', wayshrineId: 'c6_base', wayshrineName: 'Spire Base', mood: 'chapter6', voiceLineId: 'zone_13', isPrologue: false, triggersBreakout: false },
  { index: 14, code: 'C6B', chapterId: 6, chapterLabel: 'CHAPTER VI', chapterName: 'The Sunken Spire', title: 'Echoes Across Floors', wayshrineId: 'c6_rampart', wayshrineName: 'Upper Rampart', mood: 'chapter6', voiceLineId: 'zone_14', isPrologue: false, triggersBreakout: false },
  { index: 15, code: 'C7A', chapterId: 7, chapterLabel: 'CHAPTER VII', chapterName: 'The Gale Sanctum', title: 'The Windward Arches', wayshrineId: 'c7_cliffside', wayshrineName: 'Windward Arch', mood: 'chapter7', voiceLineId: 'zone_15', isPrologue: false, triggersBreakout: false },
  { index: 16, code: 'C7B', chapterId: 7, chapterLabel: 'CHAPTER VII', chapterName: 'The Gale Sanctum', title: 'The Gale Spire', wayshrineId: 'c7_maelstrom', wayshrineName: 'Skyrift Bastion', mood: 'chapter7', voiceLineId: 'zone_16', isPrologue: false, triggersBreakout: false },
  { index: 17, code: 'C8A', chapterId: 8, chapterLabel: 'CHAPTER VIII', chapterName: 'Heart of the Canopy', title: 'Approach to the Heartwood', wayshrineId: 'c8_bridgehead', wayshrineName: 'Canopy Bridgehead', mood: 'chapter8', voiceLineId: 'zone_17', isPrologue: false, triggersBreakout: false },
  { index: 18, code: 'C8B', chapterId: 8, chapterLabel: 'CHAPTER VIII', chapterName: 'Heart of the Canopy', title: 'The Heartwood Crown', wayshrineId: 'c8_crown', wayshrineName: 'Heartwood Sanctum', mood: 'chapter8', voiceLineId: 'zone_18', isPrologue: false, triggersBreakout: false },
]);

export const TOTAL_ZONES = WORLD_MAP.length;

export const V2_TO_V3_ZONE_REMAP = Object.freeze({
  0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8,
  9: 13, 10: 14, 11: 9, 12: 10, 13: 11, 14: 12,
  15: 15, 16: 16, 17: 17, 18: 18,
});

export const V2_TO_V3_WAYSHRINE_REMAP = Object.freeze({
  c4_base: 'c6_base',
  c4_rampart: 'c6_rampart',
  c5_grotto: 'c4_grotto',
  c5_prismhall: 'c4_prismhall',
  c6_astrolabe: 'c5_astrolabe',
  c6_pendulum: 'c5_pendulum',
  c5_bridgehead: 'c8_bridgehead',
  c5_crown: 'c8_crown',
});

export const V2_TO_V3_LORE_REMAP = Object.freeze({
  lore_07: 'lore_11',
  lore_08: 'lore_12',
  lore_09: 'lore_07',
  lore_10: 'lore_08',
  lore_11: 'lore_09',
  lore_12: 'lore_10',
});

export const LORE_ECHOES = Object.freeze([
  { id: 'lore_01', zoneIndex: 3, chapterId: 1, title: 'First Inscription of the Causeway', lineId: 'lore_01', text: 'Weaver Archive I: We carved moonstone from fallen stars so distance would bow to our hands. Back then, the forest still knelt outside our walls.' },
  { id: 'lore_02', zoneIndex: 4, chapterId: 1, title: 'The Veil Decree', lineId: 'lore_02', text: 'Weaver Archive II: Stray rifts began bleeding seasons across courtyards. We raised Purge Veils and Chronos Domes not as locks, but as bandages against our own ambition.' },
  { id: 'lore_03', zoneIndex: 5, chapterId: 2, title: 'Genesis of the Stalker Bloom', lineId: 'lore_03', text: 'Conservatory Log I: The forest learned to weave back. Its blossoms grew lenses of living amber—hunting every restless step, sparing only stillness.' },
  { id: 'lore_04', zoneIndex: 6, chapterId: 2, title: 'A Gardener’s Confession', lineId: 'lore_04', text: 'Conservatory Log II: The Blooms were never cruel. They simply refused to let hurried footsteps trample the quiet roots healing the stone.' },
  { id: 'lore_05', zoneIndex: 7, chapterId: 3, title: 'Architecture of Sunlight', lineId: 'lore_05', text: 'Aqueduct Tablet I: When our stone arches crumbled into the mire, we spun solid walkways from noon light—bridges that vanish the moment we lose focus.' },
  { id: 'lore_06', zoneIndex: 8, chapterId: 3, title: 'The Aegis Covenant', lineId: 'lore_06', text: 'Aqueduct Tablet II: A beam of sun can sever or shelter. The wisest Weavers learned to stand behind their own light before stepping forward.' },
  { id: 'lore_07', zoneIndex: 9, chapterId: 4, title: 'Beneath the Root-Vault', lineId: 'lore_07', text: 'Grotto Etching I: Deep below the aqueducts, ancient tree roots fused with moonstone quartz. A single sunbeam split through these prisms could wake an entire cavern.' },
  { id: 'lore_08', zoneIndex: 10, chapterId: 4, title: 'The Split Refraction', lineId: 'lore_08', text: 'Grotto Etching II: The High Council argued whether to shatter the Heartwood seed. One Weaver alone refused—and hid a key of pure light in the dark.' },
  { id: 'lore_09', zoneIndex: 11, chapterId: 5, title: 'Borrowing a Heartbeat', lineId: 'lore_09', text: 'Observatory Folio I: Space was not enough. We bent the passing of seconds into violet domes, hoping to freeze the twilight before our citadel fell.' },
  { id: 'lore_10', zoneIndex: 12, chapterId: 5, title: 'The Price of Stillness', lineId: 'lore_10', text: 'Observatory Folio II: Time slowed for the stones, yet the Heartwood kept growing in silence. Even a century compressed to a breath cannot outrun life.' },
  { id: 'lore_11', zoneIndex: 13, chapterId: 6, title: 'The Sinking Crown', lineId: 'lore_11', text: 'Spire Chronicle I: We built this tower to reach the fracture above the clouds. Instead, the great roots pulled the tower downward to drink the sky.' },
  { id: 'lore_12', zoneIndex: 14, chapterId: 6, title: 'Through Two Horizons', lineId: 'lore_12', text: 'Spire Chronicle II: Look before you leap—for a rift is a mirror that remembers where you stood, and reveals where you are meant to arrive.' },
  { id: 'lore_13', zoneIndex: 15, chapterId: 7, title: 'Rivers of Sky', lineId: 'lore_13', text: 'Gale Canticle I: Above the canyon mist, the forest exhaled rivers of emerald wind. Through our rifts, those currents carried both stone and spirit.' },
  { id: 'lore_14', zoneIndex: 16, chapterId: 7, title: 'The Last Weaver’s Echo', lineId: 'lore_14', text: 'Gale Canticle II: Before the final seal closed, the lone dissenter folded their own memory into the Vestibule—waiting for hands that would mend, not rule.' },
  { id: 'lore_15', zoneIndex: 17, chapterId: 8, title: 'Threshold of the Seed', lineId: 'lore_15', text: 'Heartwood Verse I: Look at your gauntlet, Initiate. The forest did not trap you in the Sanctum—it kept you safe until the fracture was ready to heal.' },
  { id: 'lore_16', zoneIndex: 18, chapterId: 8, title: 'SYLVA’s Final Memory', lineId: 'lore_16', text: 'Heartwood Verse II: I am the voice you left behind to guide yourself home. Unite the three wings, and let the canopy breathe whole once more.' },
]);

export const TOTAL_LORE_ECHOES = LORE_ECHOES.length;

export const VOICE_SCRIPT = Object.freeze({
  zone_0: { text: 'Awaken, Initiate. Cast Emerald and Solar Rifts onto pale Moonstone—peer through folded space and step toward the sunlit arch.', duration: 8.0 },
  zone_1: { text: 'Velocity endures across every fold. Anchor one rift at the base of the deep well, the other high above, and let gravity carry you across.', duration: 8.2 },
  zone_2: { text: 'Draw the Runic Relic from the alcove and lay it upon the Sunstone. Beyond that glass sleeps the forest’s watchful craft—open the Great Seal.', duration: 8.2 },
  zone_3: { text: 'The seal yields. Behold the Stillness Causeway—step onto the Windstone, awaken the violet Chronos Dome to slow the racing shuttle, and hold still beneath the Bloom.', duration: 9.4 },
  zone_4: { text: 'Purge Veils sever wild fractures. Cross the mist first, cast back through it to draw your Relics north, and let slowed time guide you past the sentinel.', duration: 9.0 },
  zone_5: { text: 'Enter the Whispering Conservatory. Stalker Blooms hunt only motion—flank behind them from cover, freeze under their amber scan, or drop them through folded stone.', duration: 9.4 },
  zone_6: { text: 'An Elder Bloom guards the northern dais. Calm the courtyard with stillness, then bend the Solar Beam to wither its crown and wake the receiver.', duration: 8.8 },
  zone_7: { text: 'Welcome to the Sunbeam Aqueducts. Weave the golden walkway across the gorge, raise it to the obelisk for the Relic, and bridge the final chasm.', duration: 8.8 },
  zone_8: { text: 'Light can shelter as swiftly as it carries. Project a Sunbeam skyward from the floor to blind the Blooms, then cast it northward across the gorge.', duration: 9.0 },
  zone_9: { text: 'Descend beneath the roots into the Crystal Grottos. Lift the faceted Resonance Prism—rotate it gently to refract Solar Beams around stone and through live rifts.', duration: 9.4 },
  zone_10: { text: 'No sky reaches this root-vault—only light you bend yourself. Align twin Resonance Prisms across the chasm to raise the cavern lift and clear the upper sentinel.', duration: 9.2 },
  zone_11: { text: 'High above the mist turns the Chronos Observatory. Bend time across the rotating astrolabe—slow the racing stone shuttle and slip serenely past the watchful court.', duration: 9.4 },
  zone_12: { text: 'Drop your Relic through the Chronos Dome so it hangs in slowed air while you reshape your rifts beyond the Purge Veil.', duration: 8.6 },
  zone_13: { text: 'The Sunken Spire once pierced the clouds before the roots drew it earthward. Ride the vertical Aether Updraft, awaken the stone lift, and ascend to the upper rampart.', duration: 9.4 },
  zone_14: { text: 'Trust the view through your rifts. Cast over the high clerestory to scout the Bloom, then plunge into the spire well to fling across the abyss.', duration: 8.8 },
  zone_15: { text: 'Feel the breath of the Gale Sanctum. Luminous Aether Currents flow straight through linked rifts—ride their emerald wind high across the mist canyon.', duration: 9.2 },
  zone_16: { text: 'One final ridge before the Heartwood. Redirect the Aether Geyser to reach the high bastions, calm the Chronos sentinel, and refract the final beacon.', duration: 9.4 },
  zone_17: { text: 'The Heartwood awaits just beyond this chasm. You are not a stranger to these ruins—you are the Rift-Weaver Echo preserved to mend what was torn.', duration: 9.2 },
  zone_18: { text: 'Behold the Heartwood Crown. Unite all three cathedral wings—Chronos in the West, Sunbeam and Aether in the East, and Refracted Light in the North.', duration: 9.4 },
  react_bloom_freeze: { text: 'Yes—just like that. Beneath the amber beam, stillness makes you invisible to the Bloom.', duration: 5.8 },
  react_prism_first: { text: 'The crystal sings with solar fire. Rotate your Prism with the wheel or Z and C to lock cleanly onto receivers, Blooms, or open rifts.', duration: 6.8 },
  react_chronos_first: { text: 'Time bows inside the Chronos Dome while your own footsteps remain free.', duration: 5.6 },
  react_aether_first: { text: 'Ride the Aether Current freely—press Space at any moment to leap cleanly out of the stream.', duration: 6.2 },
  react_wing_sealed: { text: 'A cathedral wing resonates in harmony. Its seal will endure even if you fall.', duration: 5.6 },
  react_heartwood_ready: { text: 'All three wings sing as one. Step onto the central dais and awaken the Heartwood Core.', duration: 6.6 },
  react_heartwood_awaken: { text: 'The sky-fracture closes. The forest and the craft are whole again—welcome home, Weaver.', duration: 7.4 },
  err_mire: { text: 'The enchanted mire reclaims the careless. Returning you to the nearest Wayshrine.', duration: 4.5 },
  err_bloom_death: { text: 'Stalker Blooms strike only what moves. Hold completely still beneath their amber beam.', duration: 5.4 },
  err_veil: { text: 'The Purge Veil dispels rifts and returns Relics to their plinth. Cast around or through it.', duration: 5.2 },
  ...Object.fromEntries(LORE_ECHOES.map((e) => [e.lineId, { text: e.text, duration: 8.6 }])),
});