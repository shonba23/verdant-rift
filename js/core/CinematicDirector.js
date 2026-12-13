import * as THREE from 'three';
import { COLORS, TOTAL_ZONES, TOTAL_LORE_ECHOES } from './Constants.js';

/**
 * Verdant Rift v6.4 — Full 4-Act Story Intro (Big Portal Plunge + Vibrant Shaders),
 * Grand Finale Outro, Journey Summary & Rolling Credits Engine (`CinematicDirector`).
 *
 * 1. 4-ACT STORY OPENING INTRO (20.0s — Seamless Handoff into Live Zone 0 / P1):
 *    - Act 1 (0.0s – 4.5s)   THE FRACTURE:
 *      * Dramatic storm-twilight push toward the levitating 4-tier Runestone Monolith
 *        with gilded rune collars, pulsing Emerald Rift Core, and triple counter-rotating
 *        astrolabe halos beneath a 360° custom GLSL Sky-Fracture Dome.
 *      * At 1.55s, a jagged Emerald-and-Solar celestial tear rips across the storm clouds
 *        with anamorphic light streaks, rift-core starlight, and subtle micro-shake —
 *        "They tore the sky to conquer time..."
 *    - Act 2 (4.5s – 10.5s)  THE LIVING SANCTUARY & THE THREAT:
 *      * Smooth `CatmullRomCurve3` sweep around the sunlit canyon arches as a translucent
 *        Fresnel violet Chronos Dome shockwave expands (6.35s), visibly freezing 380 glowing
 *        emerald-gold bokeh spores and floating monolith shards mid-air.
 *      * At 7.85s, a shadowed Stalker Bloom snaps its petals open with a crimson-amber
 *        lock-on flare toward the camera — "...and the forest answered."
 *    - Act 3 (10.5s – 15.5s) THE BIG PORTAL PLUNGE:
 *      * A massive, full-bodied swirling Emerald-and-Solar Living Rift Portal (framed by a
 *        sculpted gilded bronze ring and radiant plasma corona) splashes open dead-center.
 *      * Camera locks onto the portal and accelerates straight INTO the glowing vortex
 *        (`48° -> 96°` FOV surge) through 220 rushing golden-emerald warp embers and soft
 *        chromatic edge warp into a warm emerald-gold-white flash —
 *        "Awaken, Echo. Mend what was broken."
 *    - Act 4 (15.35s – 20.0s) THE AWAKENING IN LIVE P1:
 *      * At the 15.35s flash peak, disposes all temporary intro VFX, restores the default
 *        sky dome, and reveals live sunlit `P1` (`Zone 0`).
 *      * Approaches `P1` spawn cleanly from slightly behind & above (never flying through
 *        the Wayshrine crystal), converging onto exact `YXZ` spawn transform & saved FOV.
 *      * Gilded metallic `VERDANT RIFT` title sweep dissolves into rising emerald-gold
 *        sparks, 2.39:1 letterbox bars retract smoothly, and `RiftHand` rises into play.
 *
 * 2. GRAND FINALE OUTRO + JOURNEY SUMMARY + SCROLLING CREDITS:
 *    - Voice-gated Heartwood Core rising orbital spiral, volumetric awakening light pillar,
 *      gilded-glass SaveSystem telemetry card, and smooth GPU-composited rolling credits.
 *
 * GPU Hygiene: Every temporary geometry, material, shader, and light is tracked in
 * `_ownedGeometries` / `_ownedMaterials` and explicitly disposed at 15.35s, exit, or skip.
 */

const INTRO_TOTAL_DURATION = 20.0;
const INTRO_ACT1_END = 4.5;
const INTRO_ACT2_END = 10.5;
const INTRO_ACT3_END = 15.5;
const INTRO_REVEAL_TIME = 15.35;
const INTRO_DISSOLVE_TIME = 17.55;
const INTRO_MELT_START = 17.80;
const INTRO_MELT_END = 19.60;
const INTRO_CROSSHAIR_START = 19.60;

const OUTRO_CAMERA_BASE_DURATION = 16.0;
const BEAT_OPENING_DELAY = 1.05;
const BEAT_BREATH_PAUSE = 0.55;
const FINAL_LINGER_SEC = 1.05;
const VOICE_WATCHDOG_EXTRA_SEC = 4.2;
const SUMMARY_AUTO_ADVANCE_SEC = 11.5;
const SKIP_HOLD_DURATION = 0.55;
const SKIP_RING_CIRCUMFERENCE = 2 * Math.PI * 14; // r = 14
const FALLING_SHARD_COUNT = 22;

const OUTRO_BEATS = Object.freeze([
  {
    voiceId: 'outro_01',
    speaker: 'SYLVA',
    minDur: 4.0,
    maxDur: 8.5,
    text: 'The three seals answer as one. Ancient roots awaken in gold.',
  },
  {
    voiceId: 'outro_02',
    speaker: 'SYLVA',
    minDur: 4.1,
    maxDur: 8.5,
    text: 'Light pours back through sunken grottos, broken aqueducts, and sky spires.',
  },
  {
    voiceId: 'outro_03',
    speaker: 'SYLVA',
    minDur: 4.2,
    maxDur: 8.8,
    text: 'The rift is healed, Weaver. Step softly into the golden dawn.',
  },
]);

// =============================================================================
// CUSTOM NaN-SAFE GLSL CINEMATIC SHADERS (HDR / sRGB Parity)
// =============================================================================

// 1. 360° Custom GLSL Animated Sky-Fracture Dome (Backlit Storm Clouds + Emerald/Solar Tear)
const INTRO_SKY_VERTEX = `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const INTRO_SKY_FRAGMENT = `
  uniform float uTime;
  uniform float uTearOpen;
  uniform float uDawnMix;
  uniform float uLinearOutput;
  varying vec3 vWorldDir;

  float safePow(float b, float e) {
    return pow(max(b, 0.0001), e);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise2D(p);
      p = m * p * 2.06 + vec2(1.9, 3.3);
      a *= 0.50;
    }
    return v;
  }

  void main() {
    vec3 dir = vWorldDir / max(length(vWorldDir), 0.0001);
    float elev = clamp(dir.y, 0.0, 1.0);

    vec3 zenithDark = mix(vec3(0.018, 0.042, 0.056), vec3(0.042, 0.088, 0.105), uDawnMix);
    vec3 horizonDark = mix(vec3(0.045, 0.095, 0.086), vec3(0.185, 0.158, 0.092), uDawnMix);
    vec3 col = mix(horizonDark, zenithDark, safePow(elev, 0.55));

    // Northern-sky celestial tear positioned cleanly in the upper canyon sky opening
    float forwardMask = smoothstep(0.08, 0.52, -dir.z);
    vec2 skyPlane = vec2(dir.x / max(-dir.z + 0.15, 0.2), (dir.y - 0.28) / max(-dir.z + 0.15, 0.2));

    float cloudMask = 0.0;
    if (dir.y > -0.05) {
      vec2 cUv = (dir.xz / (max(dir.y, 0.04) + 0.36)) * 1.15;
      float c1 = fbm(cUv + vec2(uTime * 0.020, -uTime * 0.010));
      float c2 = fbm(cUv * 1.9 - vec2(uTime * 0.025, uTime * 0.012));
      cloudMask = smoothstep(0.35, 0.78, c1 * 0.68 + c2 * 0.32) * smoothstep(-0.04, 0.16, dir.y);
    }

    float jagged =
      sin(skyPlane.x * 7.2 + uTime * 1.6) * 0.045 +
      sin(skyPlane.x * 16.0 - uTime * 3.8) * 0.019 +
      cos(skyPlane.x * 30.0 + uTime * 6.2) * 0.008;
    float tearCurve = -0.16 * skyPlane.x + jagged;
    float tearDist = abs(skyPlane.y - tearCurve);

    float tearHalfSpan = max(0.02, 0.86 * uTearOpen);
    float spanFalloff = smoothstep(tearHalfSpan, tearHalfSpan * 0.10, abs(skyPlane.x));
    float tearWeight = spanFalloff * forwardMask * uTearOpen;

    float coreLine = exp(-safePow(tearDist / max(0.016 * uTearOpen, 0.003), 2.0)) * tearWeight;
    float innerHalo = exp(-safePow(tearDist / max(0.095, 0.01), 2.0)) * tearWeight;
    float cloudBacklight = exp(-safePow(tearDist / 0.38, 2.0)) * forwardMask * uTearOpen;

    float starCell = hash21(floor(skyPlane * 68.0));
    float starTwinkle = smoothstep(0.962, 1.0, starCell) * (0.55 + 0.45 * sin(uTime * 5.2 + starCell * 42.0));
    float riftStars = starTwinkle * smoothstep(0.07, 0.0, tearDist) * tearWeight;

    float centerDistX = abs(skyPlane.x);
    float centerDistY = abs(skyPlane.y - tearCurve * 0.5);
    float anamorphic =
      exp(-centerDistY * 42.0) *
      exp(-centerDistX * 1.25) *
      forwardMask *
      uTearOpen *
      (0.86 + 0.14 * sin(uTime * 9.5));

    vec3 emerald = vec3(0.18, 0.98, 0.60);
    vec3 solar = vec3(1.0, 0.76, 0.25);
    vec3 whiteHot = vec3(0.98, 1.0, 0.94);

    vec3 cloudShadow = mix(vec3(0.014, 0.026, 0.032), vec3(0.036, 0.052, 0.048), uDawnMix);
    vec3 rimColor = mix(emerald, solar, 0.52 + 0.38 * sin(skyPlane.x * 3.4 - uTime * 1.4));
    vec3 litCloud = mix(cloudShadow, rimColor * 0.68, cloudBacklight * (1.0 - cloudMask * 0.48));
    col = mix(col, litCloud, cloudMask * 0.88);

    float pulse = 0.92 + 0.08 * sin(uTime * 11.0 + skyPlane.x * 5.0);
    col += mix(solar, emerald, 0.55) * innerHalo * 0.92 * pulse;
    col += mix(emerald, whiteHot, 0.72) * coreLine * 1.65 * pulse;
    col += mix(emerald, solar, 0.45) * anamorphic * 0.68;
    col += whiteHot * riftStars * 1.50;

    float sunGlow = exp(-safePow(length(skyPlane - vec2(0.16, -0.04)) * 1.35, 2.0)) * forwardMask;
    col += vec3(0.95, 0.68, 0.26) * sunGlow * (0.16 + uDawnMix * 0.48);

    float lowerMist = smoothstep(0.06, -0.22, dir.y);
    col = mix(col, horizonDark * 0.58, lowerMist);
    col = clamp(col, vec3(0.0), vec3(1.75));

    gl_FragColor = vec4(col, 1.0);
    if (uLinearOutput < 0.5) {
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  }
`;

// 2. Soft Glowing Bokeh Spores (freezes smoothly during Act 2 Chronos Dome!)
const BOKEH_SPORE_VERTEX = `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uHeight;
  uniform float uSwirl;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vColorMix;
  varying float vSoftness;

  void main() {
    float cycle = fract((position.y + uTime * aSpeed + aPhase * uHeight) / max(uHeight, 0.1));
    float y = cycle * uHeight;
    float angle = uTime * uSwirl * (0.38 + aPhase * 0.62) + aPhase * 6.28318;
    float c = cos(angle);
    float s = sin(angle);
    vec3 p = vec3(
      position.x * c - position.z * s,
      y,
      position.x * s + position.z * c
    );

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float dist = max(-mvPos.z, 1.2);
    float ptSize = clamp(aSize * uPixelRatio * (24.0 / dist), 2.0, 28.0);
    gl_PointSize = ptSize;

    float edgeFade = smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.80, 1.0, cycle));
    float nearFade = smoothstep(1.2, 4.0, dist);
    float twinkle = 0.68 + 0.32 * sin(uTime * 2.6 + aPhase * 21.0);
    vAlpha = edgeFade * nearFade * twinkle;
    vColorMix = aPhase;
    vSoftness = clamp(ptSize / 24.0, 0.18, 1.0);
  }
`;

const BOKEH_SPORE_FRAGMENT = `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vColorMix;
  varying float vSoftness;

  void main() {
    vec2 uv = (gl_PointCoord - 0.5) * 2.0;
    float r = length(uv);
    if (r > 1.0) discard;

    float disc = smoothstep(1.0, 0.18 + vSoftness * 0.35, r);
    float core = exp(-r * r * (4.2 - vSoftness * 1.6));
    float profile = mix(core, disc * 0.60 + core * 0.55, vSoftness);

    vec3 col = mix(uColorA, uColorB, vColorMix) * 1.55;
    gl_FragColor = vec4(col, profile * vAlpha * uOpacity * 0.88);
  }
`;

// 3. Act 2 Fresnel Translucent Violet Chronos Dome Shockwave Shader
const CHRONOS_VERTEX = `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CHRONOS_FRAGMENT = `
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(max(1.0 - ndotv, 0.0001), 2.55);
    float bands = 0.5 + 0.5 * sin(vLocalPos.y * 16.0 - uTime * 4.0 + sin(vLocalPos.x * 7.0));
    float ripple = smoothstep(0.62, 1.0, bands) * 0.34;

    vec3 violet = vec3(0.62, 0.32, 1.0);
    vec3 ice = vec3(0.86, 0.78, 1.0);
    vec3 col = mix(violet, ice, fresnel * 0.72 + ripple) * (1.28 + fresnel * 1.25);

    float alpha = clamp((fresnel * 0.76 + ripple * 0.24 + 0.05) * uOpacity, 0.0, 0.86);
    gl_FragColor = vec4(col, alpha);
  }
`;

// 4. Act 3 BIG LIVING EMERALD-AND-SOLAR RIFT PORTAL SHADER (Full-Bodied Swirling Vortex!)
const BIG_PORTAL_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BIG_PORTAL_FRAGMENT = `
  uniform float uTime;
  uniform float uOpen;
  varying vec2 vUv;

  float safePow(float b, float e) {
    return pow(max(b, 0.0001), e);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    // Iconic vertical portal oval proportions
    vec2 oval = vec2(p.x * 1.18, p.y * 0.90);
    float r = length(oval);
    if (r > 1.0) discard;

    float ang = atan(oval.y, oval.x);

    // Rich layered logarithmic spiral arms swirling inward toward a radiant sunlit center
    float swirlA = sin(ang * 5.0 - r * 12.5 + uTime * 6.8) * 0.5 + 0.5;
    float swirlB = cos(ang * 3.0 + r * 8.5 - uTime * 4.9) * 0.5 + 0.5;
    float swirlC = sin(ang * 8.0 - safePow(r, 0.7) * 16.0 + uTime * 9.2) * 0.5 + 0.5;

    float rim = exp(-safePow(abs(r - 0.82) * 7.2, 2.0));
    float outerCorona = exp(-safePow(abs(r - 0.84) * 3.4, 2.0));
    float centerSingularity = exp(-r * r * 3.8);

    vec3 deepEmerald = vec3(0.04, 0.28, 0.22);
    vec3 emerald = vec3(0.16, 1.0, 0.58);
    vec3 solar = vec3(1.0, 0.78, 0.26);
    vec3 sunlitCore = vec3(1.0, 0.99, 0.92);

    // Full luminous portal interior (never shows bricks behind it!)
    vec3 col = mix(deepEmerald, emerald, swirlA * 0.72 + swirlC * 0.28);
    col = mix(col, solar, swirlB * (0.45 + r * 0.42));
    col = mix(col, sunlitCore, centerSingularity * 0.88 + rim * 0.65);
    col += mix(emerald, solar, swirlA) * outerCorona * 0.95;
    col *= (1.35 + rim * 1.55) * clamp(uOpen, 0.0, 1.25);

    float alpha = smoothstep(1.0, 0.72, r) * clamp(uOpen, 0.0, 1.0);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// 5. Act 3 Radial Luminous Emerald-Gold Warp Embers rushing past the lens into the Big Portal
const WARP_EMBER_VERTEX = `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vMix;

  void main() {
    float zCycle = fract(aPhase + uTime * aSpeed * (0.55 + uIntensity * 1.65));
    float twist = zCycle * 2.8 + uTime * 1.5;
    float c = cos(twist);
    float s = sin(twist);
    vec3 p = vec3(
      position.x * c - position.y * s,
      position.x * s + position.y * c,
      -4.0 + zCycle * 20.0
    );
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float dist = max(-mvPos.z, 0.8);
    gl_PointSize = clamp(aSize * uPixelRatio * (19.0 / dist), 1.8, 24.0);

    float fade = smoothstep(0.0, 0.16, zCycle) * (1.0 - smoothstep(0.84, 1.0, zCycle));
    vAlpha = fade * uIntensity;
    vMix = aPhase;
  }
`;

const WARP_EMBER_FRAGMENT = `
  varying float vAlpha;
  varying float vMix;

  void main() {
    vec2 uv = (gl_PointCoord - 0.5) * 2.0;
    float r = length(uv);
    if (r > 1.0) discard;
    float glow = exp(-r * r * 4.8);
    vec3 col = mix(vec3(0.24, 1.0, 0.64), vec3(1.0, 0.84, 0.36), vMix) * 1.9;
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

// 6. Volumetric Emerald-Gold Awakening Pillar Shader (Grand Finale Outro)
const PILLAR_VERTEX = `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PILLAR_FRAGMENT = `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColorCore;
  uniform vec3 uColorEdge;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    float edgeSoft = pow(max(ndotv, 0.0001), 1.75);
    float vertFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.66, 1.0, vUv.y));
    float ribbon = 0.78 + 0.22 * sin(vUv.y * 16.0 - uTime * 3.6 + sin(vUv.x * 12.566));
    vec3 col = mix(uColorEdge, uColorCore, edgeSoft) * (1.32 * ribbon * uIntensity);
    float alpha = edgeSoft * vertFade * 0.58 * clamp(uIntensity, 0.0, 1.25);
    gl_FragColor = vec4(col, alpha);
  }
`;

function formatJourneyTime(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(rem).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function smoothstep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function smootherstep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function elasticOut01(t) {
  const x = Math.max(0, Math.min(1, t));
  if (x === 0 || x === 1) return x;
  return Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}

function shortestAngleDelta(fromRad, toRad) {
  let d = (toRad - fromRad) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class CinematicDirector {
  /**
   * @param {object} deps
   * @param {THREE.Scene} deps.scene
   * @param {THREE.PerspectiveCamera} deps.camera
   * @param {import('./EnvironmentDirector.js').EnvironmentDirector} deps.environment
   * @param {import('./AudioManager.js').AudioManager} deps.audio
   * @param {import('./MusicManager.js').MusicManager} deps.music
   * @param {import('./VoiceManager.js').VoiceManager} deps.voice
   * @param {import('./RenderPipeline.js').RenderPipeline} deps.renderPipeline
   */
  constructor(deps) {
    this.scene = deps.scene;
    this.camera = deps.camera;
    this.environment = deps.environment;
    this.audio = deps.audio;
    this.music = deps.music;
    this.voice = deps.voice;
    this.renderPipeline = deps.renderPipeline;

    this.active = false;
    this.mode = null; // 'intro' | 'outro' | null
    this.phase = null; // 'play' | 'fade_out' | 'orbit' | 'summary' | 'credits'
    this._elapsed = 0;
    this._phaseElapsed = 0;
    this._fadeAlpha = 0;
    this._reducedMotion = false;
    this._savedFov = null;
    this._savedSkyVisible = null;

    // Seamless one-take lifecycle callbacks
    this._onComplete = null;
    this._onRevealZone0 = null;
    this._onHandMelt = null;
    this._onCrosshairFade = null;
    this._onChromaticPulse = null;
    this._whisperClickHandler = null;

    // 4-Act Story Intro milestone state
    this._actFlags = {
      act1Audio: false,
      act1Line: false,
      act1Crack: false,
      act2Audio: false,
      act2Line: false,
      act2Freeze: false,
      act2Bloom: false,
      act3Audio: false,
      act3Line: false,
      act4Revealed: false,
      act4TitleAudio: false,
      act4Dissolve: false,
      act4MeltStarted: false,
      act4CrosshairStarted: false,
    };
    this._shakeIntensity = 0;
    this._sporeSimTime = 0;

    // Smooth CatmullRomCurve3 cinema rails for Acts 1–2
    this._camRail12 = null;
    this._lookRail12 = null;

    // Exact Act 4 convergence state (`YXZ` Euler parity — stays behind/above P1 Wayshrine!)
    this._awakeningStartPos = new THREE.Vector3(0.45, 2.85, -1.75);
    this._awakeningTargetPos = new THREE.Vector3(0, 1.75, -2.6);
    this._awakeningStartYaw = -0.05;
    this._awakeningTargetYaw = 0;
    this._awakeningStartPitch = -0.08;
    this._awakeningTargetPitch = 0;
    this._awakeningTargetFov = 75;

    // Voice-Gated Beat Sequencer State (for Grand Finale Outro)
    this._beats = [];
    this._beatIdx = -1;
    this._beatState = 'idle';
    this._beatTimer = 0;
    this._voiceEverStartedForBeat = false;
    this._voiceFinishedTime = -1;

    // Skip & Fast-Forward input state
    this._skipHeld = false;
    this._skipHoldTimer = 0;
    this._fastForwardHeld = false;
    this._creditsScrollY = 0;
    this._creditsTotalTravel = 1200;

    // Temporary 3D cinematic setpiece tracking (strictly disposed at 15.35s, exit, or skip)
    this._setpieceGroup = null;
    this._ownedGeometries = [];
    this._ownedMaterials = [];

    // Act 1–3 Intro VFX handles
    this._introSkyDome = null;
    this._introSkyMat = null;
    this._monolithShards = [];
    this._monolithRings = [];
    this._monolithCore = null;
    this._monolithLightA = null;
    this._monolithLightB = null;
    this._chronosDomeMesh = null;
    this._chronosDomeMat = null;
    this._fallingShards = [];
    this._bloomGroup = null;
    this._bloomPetals = [];
    this._bloomEyeMat = null;
    this._bloomLight = null;
    this._bigPortalGroup = null;
    this._bigPortalMat = null;
    this._bigPortalRingA = null;
    this._bigPortalRingB = null;
    this._bigPortalLight = null;
    this._warpEmberMat = null;

    // Outro prop handles
    this._outroPillarMat = null;
    this._outroRings = [];
    this._outroLight = null;
    this._sporeMat = null;

    // Pre-allocated scratch vectors (zero per-frame heap allocations)
    this._anchor = new THREE.Vector3(0, 0, 0);
    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._pA = new THREE.Vector3();
    this._pB = new THREE.Vector3();

    // DOM & style elements
    this._styleEl = null;
    this._root = null;
    this._whisperEl = null;
    this._els = {};
    this._waveBars = [];

    this._injectStyles();
    this._buildOverlayDOM();
    this._bindEvents();
  }

  /**
   * Configures the exact playable Zone 0 (`P1`) spawn transform & saved FOV that Act 4
   * glides into using `camera.rotation.order = 'YXZ'`.
   * Starts gently BEHIND and ABOVE spawn so the camera never clips through the Wayshrine crystal.
   */
  setAwakeningTarget(eyePos, yaw = 0, pitch = 0, targetFov = null) {
    if (!eyePos) return;

    const safeYaw = Number.isFinite(yaw) ? yaw : 0;
    const safePitch = Number.isFinite(pitch) ? pitch : 0;
    const safeFov = Number.isFinite(targetFov) && targetFov > 30 && targetFov < 130
      ? targetFov
      : (this._savedFov || this.camera.fov || 75);

    this._awakeningTargetPos.copy(eyePos);
    this._awakeningTargetYaw = safeYaw;
    this._awakeningTargetPitch = safePitch;
    this._awakeningTargetFov = safeFov;
    this._savedFov = safeFov;

    const fwdX = -Math.sin(safeYaw);
    const fwdZ = -Math.cos(safeYaw);
    const rightX = Math.cos(safeYaw);
    const rightZ = -Math.sin(safeYaw);
    const motion = this._reducedMotion ? 0.35 : 1.0;

    // Smoothly crane down & forward from behind/above spawn -> zero Wayshrine clipping!
    this._awakeningStartPos.set(
      eyePos.x - fwdX * (0.85 * motion) + rightX * (0.45 * motion),
      eyePos.y + 1.15 * motion,
      eyePos.z - fwdZ * (0.85 * motion) + rightZ * (0.45 * motion)
    );
    this._awakeningStartYaw = safeYaw + 0.05 * motion;
    this._awakeningStartPitch = safePitch - 0.08 * motion;
  }

  snapCameraToAwakeningTarget() {
    if (!this.camera) return;
    this.camera.rotation.order = 'YXZ';
    this.camera.position.copy(this._awakeningTargetPos);
    this.camera.rotation.set(
      this._awakeningTargetPitch,
      this._awakeningTargetYaw,
      0,
      'YXZ'
    );
    if (Math.abs(this.camera.fov - this._awakeningTargetFov) > 0.001) {
      this.camera.fov = this._awakeningTargetFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld(true);
  }

  showControlWhisper(onTakeControl) {
    this.hideControlWhisper();
    if (!this._whisperEl) return;

    this._whisperClickHandler = (e) => {
      if (e.target && e.target.closest && e.target.closest('#vr-quit-modal, #vr-resting-curtain')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const cb = onTakeControl;
      this.hideControlWhisper();
      if (typeof cb === 'function') cb();
    };

    this._whisperEl.classList.add('is-visible');
    this._whisperEl.setAttribute('aria-hidden', 'false');
    document.addEventListener('pointerdown', this._whisperClickHandler, true);
  }

  hideControlWhisper() {
    if (this._whisperClickHandler) {
      document.removeEventListener('pointerdown', this._whisperClickHandler, true);
      this._whisperClickHandler = null;
    }
    if (this._whisperEl) {
      this._whisperEl.classList.remove('is-visible');
      this._whisperEl.setAttribute('aria-hidden', 'true');
    }
  }

  _injectStyles() {
    if (document.getElementById('vr-cinematic-styles')) return;
    const style = document.createElement('style');
    style.id = 'vr-cinematic-styles';
    style.textContent = `
      #vr-cinematic-root {
        position: fixed;
        inset: 0;
        z-index: 8600;
        pointer-events: none;
        display: none;
        overflow: hidden;
        font-family: 'Cinzel', 'Georgia', serif;
        color: #f4f7ec;
        user-select: none;
      }
      #vr-cinematic-root.is-active {
        display: block;
        pointer-events: auto;
      }
      #vr-cinematic-root.is-handoff {
        pointer-events: none;
      }
      .vr-cin-atmosphere {
        position: absolute;
        inset: 0;
        background:
          radial-gradient(ellipse at 50% 48%, transparent 50%, rgba(2, 8, 5, 0.56) 100%);
        pointer-events: none;
        z-index: 2;
        transition: opacity 1.1s ease;
      }
      #vr-cinematic-root.is-handoff .vr-cin-atmosphere {
        opacity: 0;
      }
      /* 2.39:1 Widescreen Cinema Letterbox Bars (GPU transform-only slide) */
      .vr-cin-bar {
        position: absolute;
        left: 0;
        right: 0;
        height: 10.8vh;
        min-height: 48px;
        max-height: 94px;
        background: #020503;
        will-change: transform;
        transition: transform 1.6s cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 5;
      }
      .vr-cin-bar.top {
        top: 0;
        border-bottom: 1px solid rgba(232, 206, 134, 0.14);
        transform: translate3d(0, -100%, 0);
      }
      .vr-cin-bar.bottom {
        bottom: 0;
        border-top: 1px solid rgba(232, 206, 134, 0.14);
        transform: translate3d(0, 100%, 0);
      }
      #vr-cinematic-root.bars-visible .vr-cin-bar {
        transform: translate3d(0, 0, 0);
      }
      /* Warm Sunlit Emerald-Gold Portal Impact Flash */
      .vr-cin-flash {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 50% 50%, #ffffff 0%, #d8ffea 42%, #52ffa8 100%);
        opacity: 0;
        z-index: 10;
        pointer-events: none;
      }
      /* Radial Chromatic Warp Edge Overlay during Big Portal Plunge */
      .vr-cin-warp {
        position: absolute;
        inset: -4%;
        background:
          radial-gradient(circle at 50% 50%, transparent 44%, rgba(44, 255, 162, 0.24) 76%, rgba(255, 206, 76, 0.36) 100%);
        opacity: 0;
        z-index: 3;
        pointer-events: none;
        mix-blend-mode: screen;
      }
      .vr-cin-fade {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 50% 45%, #0a1811 0%, #020503 82%);
        opacity: 0;
        z-index: 11;
        pointer-events: none;
      }
      /* Prestige Wide-Tracked Film Captions */
      .vr-cin-beat-line {
        position: absolute;
        left: 50%;
        bottom: 15.2vh;
        transform: translate3d(-50%, 6px, 0);
        width: min(780px, 86vw);
        text-align: center;
        font-family: 'Cinzel', 'Georgia', serif;
        font-size: clamp(16px, 1.75vw, 24px);
        font-weight: 500;
        letter-spacing: 0.20em;
        line-height: 1.52;
        color: #f6eed9;
        text-shadow: 0 2px 20px rgba(0, 0, 0, 0.88), 0 0 18px rgba(96, 255, 174, 0.22);
        opacity: 0;
        filter: blur(5px);
        transition:
          opacity 0.78s ease,
          filter 0.85s cubic-bezier(0.22, 1, 0.36, 1),
          transform 0.85s cubic-bezier(0.22, 1, 0.36, 1),
          letter-spacing 3.6s ease-out;
        z-index: 7;
        pointer-events: none;
      }
      .vr-cin-beat-line.visible {
        opacity: 0.98;
        filter: blur(0px);
        transform: translate3d(-50%, 0, 0);
        letter-spacing: 0.25em;
      }
      /* Act 4 Gilded Metallic VERDANT RIFT Title + Sheen Sweep + Rising Emerald-Gold Sparks */
      .vr-title-slam {
        position: absolute;
        top: 44%;
        left: 50%;
        transform: translate3d(-50%, -50%, 0) scale(1.05);
        text-align: center;
        opacity: 0;
        filter: blur(7px);
        z-index: 8;
        pointer-events: none;
        transition:
          opacity 0.85s ease,
          transform 1.35s cubic-bezier(0.16, 1, 0.3, 1),
          filter 0.95s ease;
      }
      .vr-title-slam.visible {
        opacity: 1;
        filter: blur(0px);
        transform: translate3d(-50%, -50%, 0) scale(1.0);
      }
      .vr-title-slam.dissolve {
        opacity: 0;
        filter: blur(7px);
        transform: translate3d(-50%, -55%, 0) scale(1.03);
        transition: opacity 1.05s ease, transform 1.15s ease, filter 1.05s ease;
      }
      .vr-title-slam-kicker {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 10.5px;
        font-weight: 600;
        letter-spacing: 0.46em;
        text-transform: uppercase;
        color: #8df5be;
        margin-bottom: 13px;
        text-shadow: 0 2px 14px rgba(0, 0, 0, 0.8);
      }
      .vr-title-slam-word {
        position: relative;
        display: inline-block;
        font-size: clamp(34px, 4.8vw, 62px);
        font-weight: 600;
        letter-spacing: 0.30em;
        color: transparent;
        background: linear-gradient(
          112deg,
          #c9a659 0%,
          #f2dfa6 28%,
          #fffdf2 46%,
          #a0ffd0 56%,
          #d4b366 78%,
          #b39145 100%
        );
        background-size: 260% 100%;
        background-position: 100% 0;
        -webkit-background-clip: text;
        background-clip: text;
        filter: drop-shadow(0 5px 24px rgba(0, 0, 0, 0.72));
        transition: background-position 2.0s cubic-bezier(0.22, 1, 0.36, 1), letter-spacing 2.6s ease-out;
      }
      .vr-title-slam.visible .vr-title-slam-word {
        background-position: 0% 0;
        letter-spacing: 0.36em;
      }
      .vr-title-slam-ornament {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
        margin: 14px auto 0;
        width: min(350px, 58vw);
        opacity: 0;
        transform: scaleX(0.4);
        transition: opacity 0.85s ease 0.12s, transform 1.2s cubic-bezier(0.22, 1, 0.36, 1) 0.1s;
      }
      .vr-title-slam.visible .vr-title-slam-ornament {
        opacity: 0.94;
        transform: scaleX(1);
      }
      .vr-title-slam-line {
        flex: 1;
        height: 1px;
        background: linear-gradient(90deg, transparent, rgba(242, 214, 142, 0.84), rgba(106, 255, 182, 0.72), transparent);
      }
      .vr-title-slam-diamond {
        width: 5px;
        height: 5px;
        transform: rotate(45deg);
        background: #f5e2a8;
        box-shadow: 0 0 8px rgba(245, 226, 168, 0.6);
      }
      .vr-title-sparks {
        position: absolute;
        inset: -24px -36px;
        pointer-events: none;
        overflow: visible;
      }
      .vr-title-sparks i {
        position: absolute;
        left: var(--sx, 50%);
        top: var(--sy, 50%);
        width: var(--sz, 4px);
        height: var(--sz, 4px);
        border-radius: 50%;
        background: radial-gradient(circle, #fffbe2 0%, var(--sc, #74ffb8) 65%, transparent 100%);
        box-shadow: 0 0 10px var(--sc, #74ffb8);
        opacity: 0;
        transform: translate3d(0, 0, 0) scale(0.4);
        will-change: transform, opacity;
      }
      .vr-title-slam.dissolve .vr-title-sparks i {
        animation: vrSparkRise 1.15s cubic-bezier(0.16, 1, 0.3, 1) var(--sd, 0s) forwards;
      }
      @keyframes vrSparkRise {
        0%   { opacity: 0;   transform: translate3d(0, 0, 0) scale(0.5); }
        22%  { opacity: 0.95; }
        100% { opacity: 0;   transform: translate3d(var(--dx, 14px), var(--dy, -92px), 0) scale(1.25); }
      }
      #vr-control-whisper {
        position: fixed;
        left: 50%;
        bottom: 34px;
        transform: translate(-50%, 8px);
        z-index: 8550;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 9px 20px;
        border-radius: 999px;
        background: rgba(6, 15, 11, 0.72);
        border: 1px solid rgba(232, 206, 134, 0.38);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48);
        backdrop-filter: blur(8px);
        color: #f6eed4;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.38s ease, transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #vr-control-whisper.is-visible {
        opacity: 1;
        transform: translate(-50%, 0);
      }
      #vr-control-whisper::before {
        content: '';
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #6effb4;
        box-shadow: 0 0 10px #6effb4;
      }
      /* Outro Title Card & Voice-Waveform Caption Bar */
      .vr-cin-title-card {
        position: absolute;
        top: 15vh;
        left: 50%;
        transform: translate(-50%, 10px);
        text-align: center;
        opacity: 0;
        transition: opacity 1.15s ease, transform 1.25s cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 6;
        pointer-events: none;
      }
      .vr-cin-title-card.visible {
        opacity: 1;
        transform: translate(-50%, 0);
      }
      .vr-cin-eyebrow {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.38em;
        text-transform: uppercase;
        color: #8df2bd;
        margin-bottom: 10px;
      }
      .vr-cin-heading {
        font-size: clamp(28px, 4.1vw, 52px);
        letter-spacing: 0.24em;
        font-weight: 600;
        color: #fbf2d4;
        text-shadow: 0 4px 24px rgba(0, 0, 0, 0.78);
      }
      .vr-cin-caption {
        position: absolute;
        left: 50%;
        bottom: 13.5vh;
        transform: translate(-50%, 12px);
        width: min(740px, 86vw);
        padding: 15px 28px 17px;
        border-radius: 12px;
        background: linear-gradient(160deg, rgba(6, 15, 11, 0.80), rgba(4, 10, 8, 0.86));
        border: 1px solid rgba(164, 240, 196, 0.22);
        box-shadow: 0 20px 48px rgba(0, 0, 0, 0.62);
        backdrop-filter: blur(12px);
        text-align: center;
        opacity: 0;
        transition: opacity 0.5s ease, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 7;
        pointer-events: none;
      }
      .vr-cin-caption.visible {
        opacity: 1;
        transform: translate(-50%, 0);
      }
      .vr-cin-speaker-row {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin-bottom: 7px;
      }
      .vr-cin-speaker {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 10.5px;
        letter-spacing: 0.32em;
        color: #74f5b0;
        font-weight: 700;
      }
      .vr-cin-wave {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        height: 14px;
      }
      .vr-cin-wave i {
        display: block;
        width: 2.5px;
        height: 12px;
        border-radius: 2px;
        background: linear-gradient(180deg, #f8e4a0, #55f2a2);
        transform: scaleY(0.2);
        transform-origin: center;
        will-change: transform;
      }
      .vr-cin-text {
        font-family: 'Georgia', serif;
        font-size: clamp(16px, 1.6vw, 20px);
        line-height: 1.52;
        color: #f6f8ef;
      }
      .vr-cin-skip {
        position: absolute;
        right: 26px;
        bottom: 20px;
        z-index: 12;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 7px 15px 7px 10px;
        border-radius: 999px;
        background: rgba(8, 17, 13, 0.72);
        border: 1px solid rgba(226, 204, 140, 0.28);
        color: #e2ebe0;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11.5px;
        letter-spacing: 0.08em;
        cursor: pointer;
        backdrop-filter: blur(8px);
        transition: opacity 0.45s ease, background 0.2s ease, border-color 0.2s ease;
      }
      #vr-cinematic-root.is-handoff .vr-cin-skip {
        opacity: 0;
        pointer-events: none;
      }
      .vr-cin-skip:hover {
        background: rgba(20, 44, 32, 0.90);
        border-color: rgba(124, 255, 184, 0.55);
      }
      .vr-cin-ring {
        width: 24px;
        height: 24px;
        transform: rotate(-90deg);
      }
      .vr-cin-ring-bg {
        fill: none;
        stroke: rgba(255, 255, 255, 0.16);
        stroke-width: 2.5;
      }
      .vr-cin-ring-fg {
        fill: none;
        stroke: #6ff7b2;
        stroke-width: 2.8;
        stroke-linecap: round;
        stroke-dasharray: ${SKIP_RING_CIRCUMFERENCE.toFixed(2)};
        stroke-dashoffset: ${SKIP_RING_CIRCUMFERENCE.toFixed(2)};
      }
      /* --- JOURNEY SUMMARY GILDED GLASS CARD --- */
      .vr-summary-wrap {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(circle at 50% 42%, rgba(16, 36, 25, 0.56), rgba(4, 9, 7, 0.82));
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.85s ease;
        z-index: 8;
      }
      .vr-summary-wrap.visible {
        opacity: 1;
        pointer-events: auto;
      }
      .vr-summary-card {
        width: min(560px, 90vw);
        padding: 34px 36px 30px;
        border-radius: 16px;
        background: linear-gradient(160deg, rgba(11, 24, 18, 0.90), rgba(7, 15, 12, 0.94));
        border: 1px solid rgba(232, 206, 134, 0.44);
        box-shadow: 0 28px 72px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 244, 204, 0.18);
        backdrop-filter: blur(16px);
        text-align: center;
      }
      .vr-summary-emblem {
        display: inline-block;
        padding: 4px 14px;
        border-radius: 999px;
        border: 1px solid rgba(232, 206, 134, 0.55);
        background: rgba(232, 206, 134, 0.12);
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.28em;
        color: #f4df9b;
        margin-bottom: 12px;
      }
      .vr-summary-title {
        font-size: clamp(24px, 3vw, 32px);
        letter-spacing: 0.18em;
        color: #fbf4dc;
        margin: 0 0 6px;
      }
      .vr-summary-sub {
        font-family: 'Georgia', serif;
        font-size: 14px;
        color: #a9c7b6;
        margin: 0 0 24px;
      }
      .vr-stats-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
        margin-bottom: 26px;
      }
      .vr-stat-tile {
        padding: 14px 14px 12px;
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.035);
        border: 1px solid rgba(154, 236, 190, 0.16);
      }
      .vr-stat-label {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 10px;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: #93b7a3;
        margin-bottom: 6px;
      }
      .vr-stat-val {
        font-size: 24px;
        font-weight: 700;
        letter-spacing: 0.06em;
        color: #f9ecc4;
      }
      .vr-summary-actions {
        display: flex;
        justify-content: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .vr-cin-btn {
        padding: 11px 22px;
        border-radius: 8px;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        cursor: pointer;
        transition: all 0.2s ease;
      }
      .vr-cin-btn.primary {
        background: linear-gradient(135deg, #279c64, #1b734a);
        border: 1px solid rgba(145, 255, 198, 0.55);
        color: #f4fff8;
      }
      .vr-cin-btn.secondary {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(232, 206, 134, 0.34);
        color: #e6dfd0;
      }
      /* --- SCROLLING AAA CREDITS --- */
      .vr-credits-wrap {
        position: absolute;
        inset: 0;
        background: linear-gradient(180deg, rgba(4, 10, 8, 0.88), rgba(4, 10, 8, 0.78), rgba(4, 10, 8, 0.92));
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.8s ease;
        z-index: 9;
        overflow: hidden;
      }
      .vr-credits-wrap.visible {
        opacity: 1;
        pointer-events: auto;
      }
      .vr-credits-mask {
        position: absolute;
        inset: 10.8vh 0;
        overflow: hidden;
        -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%);
        mask-image: linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%);
      }
      .vr-credits-track {
        width: min(640px, 88vw);
        margin: 0 auto;
        text-align: center;
        will-change: transform;
        padding-bottom: 120px;
      }
      .vr-cred-logo {
        font-size: clamp(30px, 4vw, 44px);
        letter-spacing: 0.32em;
        color: #f8ecc7;
        margin-bottom: 10px;
      }
      .vr-cred-tagline {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11px;
        letter-spacing: 0.34em;
        color: #79e8b0;
        text-transform: uppercase;
        margin-bottom: 64px;
      }
      .vr-cred-block { margin-bottom: 48px; }
      .vr-cred-role {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11px;
        letter-spacing: 0.28em;
        text-transform: uppercase;
        color: #d7be7c;
        margin-bottom: 8px;
      }
      .vr-cred-name { font-size: 22px; letter-spacing: 0.10em; color: #f4f7ec; margin-bottom: 4px; }
      .vr-cred-detail { font-family: system-ui, -apple-system, sans-serif; font-size: 13px; color: #9cb9a9; line-height: 1.6; }
      .vr-cred-dedication {
        margin-top: 84px;
        padding-top: 32px;
        border-top: 1px solid rgba(232, 206, 134, 0.26);
        font-family: 'Georgia', serif;
        font-style: italic;
        font-size: 18px;
        color: #f4e8c4;
      }
      .vr-credits-hint {
        position: absolute;
        left: 26px;
        bottom: 24px;
        z-index: 12;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: rgba(214, 232, 220, 0.72);
        display: none;
      }
      .vr-credits-hint.visible { display: block; }
    `;
    document.head.appendChild(style);
    this._styleEl = style;
  }

  _buildSparkMarkup() {
    let html = '';
    for (let i = 0; i < 18; i++) {
      const sx = (8 + (i / 17) * 84).toFixed(1);
      const sy = (34 + ((i * 29) % 36)).toFixed(1);
      const sz = (3 + (i % 3) * 1.5).toFixed(1);
      const dx = (((i % 2 === 0 ? 1 : -1) * (10 + (i * 7) % 34))).toFixed(0);
      const dy = (-64 - ((i * 19) % 72)).toFixed(0);
      const sd = ((i % 6) * 0.045).toFixed(3);
      const sc = i % 2 === 0 ? '#6effb6' : '#ffe285';
      html += `<i style="--sx:${sx}%;--sy:${sy}%;--sz:${sz}px;--dx:${dx}px;--dy:${dy}px;--sd:${sd}s;--sc:${sc}"></i>`;
    }
    return html;
  }

  _buildOverlayDOM() {
    const root = document.createElement('div');
    root.id = 'vr-cinematic-root';
    root.setAttribute('aria-hidden', 'true');

    root.innerHTML = `
      <div class="vr-cin-atmosphere"></div>
      <div class="vr-cin-warp" data-el="warp"></div>
      <div class="vr-cin-bar top"></div>
      <div class="vr-cin-bar bottom"></div>

      <div class="vr-cin-beat-line" data-el="beatLine"></div>

      <div class="vr-title-slam" data-el="titleSlam">
        <div class="vr-title-slam-kicker">PROLOGUE · THE INITIATION SANCTUM</div>
        <div class="vr-title-slam-word">VERDANT RIFT</div>
        <div class="vr-title-slam-ornament" aria-hidden="true">
          <span class="vr-title-slam-line"></span>
          <span class="vr-title-slam-diamond"></span>
          <span class="vr-title-slam-line"></span>
        </div>
        <div class="vr-title-sparks" aria-hidden="true">${this._buildSparkMarkup()}</div>
      </div>

      <div class="vr-cin-title-card" data-el="titleCard">
        <div class="vr-cin-eyebrow" data-el="eyebrow">CHAPTER VIII · HEARTWOOD CROWN</div>
        <div class="vr-cin-heading" data-el="heading">THE GOLDEN DAWN</div>
      </div>

      <div class="vr-cin-caption" data-el="caption">
        <div class="vr-cin-speaker-row">
          <div class="vr-cin-speaker" data-el="speaker">SYLVA</div>
          <div class="vr-cin-wave" data-el="wave" aria-hidden="true">
            <i></i><i></i><i></i><i></i><i></i><i></i><i></i>
          </div>
        </div>
        <div class="vr-cin-text" data-el="captionText"></div>
      </div>

      <div class="vr-summary-wrap" data-el="summaryWrap">
        <div class="vr-summary-card">
          <div class="vr-summary-emblem">JOURNEY COMPLETE</div>
          <h2 class="vr-summary-title">HEARTWOOD AWAKENED</h2>
          <p class="vr-summary-sub">The nine sanctuaries breathe again beneath the golden canopy.</p>
          <div class="vr-stats-grid">
            <div class="vr-stat-tile">
              <div class="vr-stat-label">Journey Time</div>
              <div class="vr-stat-val" data-el="statTime">00:00</div>
            </div>
            <div class="vr-stat-tile">
              <div class="vr-stat-label">Rifts Woven</div>
              <div class="vr-stat-val" data-el="statRifts">0</div>
            </div>
            <div class="vr-stat-tile">
              <div class="vr-stat-label">Wayshrines Awakened</div>
              <div class="vr-stat-val" data-el="statWayshrines">0 / ${TOTAL_ZONES}</div>
            </div>
            <div class="vr-stat-tile">
              <div class="vr-stat-label">Memory Echoes</div>
              <div class="vr-stat-val" data-el="statLore">0 / ${TOTAL_LORE_ECHOES}</div>
            </div>
          </div>
          <div class="vr-summary-actions">
            <button type="button" class="vr-cin-btn primary" data-el="btnCredits">View Credits</button>
            <button type="button" class="vr-cin-btn secondary" data-el="btnSummaryMenu">Return to Main Menu</button>
          </div>
        </div>
      </div>

      <div class="vr-credits-wrap" data-el="creditsWrap">
        <div class="vr-credits-mask">
          <div class="vr-credits-track" data-el="creditsTrack">
            <div class="vr-cred-logo">VERDANT RIFT</div>
            <div class="vr-cred-tagline">A First-Person Spatial Puzzle Odyssey</div>
            <div class="vr-cred-block">
              <div class="vr-cred-role">Created, Directed & Engineered By</div>
              <div class="vr-cred-name">Shon Bashonik</div>
              <div class="vr-cred-detail">Game Direction · Engine Architecture · Level Design</div>
            </div>
            <div class="vr-cred-block">
              <div class="vr-cred-role">Core Engine & Graphics Pipeline</div>
              <div class="vr-cred-name">WebGL2 Linear-HDR Architecture</div>
              <div class="vr-cred-detail">
                Oblique-Clipped Live Portal Rendering · Single-Pass Texel-Snapped Shadows<br>
                Linear-HDR Perceptual FXAA & Bloom Stack · 120 Hz Deterministic Physics
              </div>
            </div>
            <div class="vr-cred-block">
              <div class="vr-cred-role">Sanctuary Campaign & Puzzle Craft</div>
              <div class="vr-cred-name">19 Handcrafted Spatial Trials</div>
              <div class="vr-cred-detail">
                Prologue · The Stillness Causeway · The Whispering Conservatory<br>
                The Sunbeam Aqueducts · The Sunken Crystal Grottos · The Chronos Observatory<br>
                The Sunken Spire · The Gale Sanctum · Heart of the Canopy
              </div>
            </div>
            <div class="vr-cred-block">
              <div class="vr-cred-role">Audio, Synthesis & Voice of SYLVA</div>
              <div class="vr-cred-name">Sanctuary Spirit Voice & Procedural Soundscape</div>
              <div class="vr-cred-detail">Adaptive Biome Stems · Spatial Resonance Foley · SYLVA Spoken Dialogue</div>
            </div>
            <div class="vr-cred-block">
              <div class="vr-cred-role">Rift Gauntlet Model</div>
              <div class="vr-cred-name">Hand model made with Meshy</div>
              <div class="vr-cred-detail">meshy.ai · CC BY 4.0</div>
            </div>
            <div class="vr-cred-block">
              <div class="vr-cred-role">Technology Stack</div>
              <div class="vr-cred-name">Three.js · Vite · Electron</div>
              <div class="vr-cred-detail">Built for 60 FPS Commercial Desktop & Web Performance</div>
            </div>
            <div class="vr-cred-dedication">
              “Space folds only for those who pause to see its seams.<br>
              Thank you for weaving the Verdant Rift.”
            </div>
          </div>
        </div>
      </div>

      <div class="vr-credits-hint" data-el="creditsHint">Hold [Space] to Speed Up</div>

      <button type="button" class="vr-cin-skip" data-el="skipBtn">
        <svg class="vr-cin-ring" viewBox="0 0 34 34" aria-hidden="true">
          <circle class="vr-cin-ring-bg" cx="17" cy="17" r="14"></circle>
          <circle class="vr-cin-ring-fg" data-el="skipRing" cx="17" cy="17" r="14"></circle>
        </svg>
        <span data-el="skipLabel">Hold [Space] or [ESC] to Skip</span>
      </button>

      <div class="vr-cin-flash" data-el="flash"></div>
      <div class="vr-cin-fade" data-el="fade"></div>
    `;

    document.body.appendChild(root);
    this._root = root;

    const whisper = document.createElement('div');
    whisper.id = 'vr-control-whisper';
    whisper.setAttribute('aria-hidden', 'true');
    whisper.textContent = 'Click anywhere to take control';
    document.body.appendChild(whisper);
    this._whisperEl = whisper;

    const nodes = root.querySelectorAll('[data-el]');
    for (let i = 0; i < nodes.length; i++) {
      this._els[nodes[i].getAttribute('data-el')] = nodes[i];
    }
    this._waveBars = Array.from(root.querySelectorAll('.vr-cin-wave i'));
  }

  _bindEvents() {
    this._onSkipClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.active) return;
      this.audio?.play?.('ui_click');
      this.skip();
    };

    this._onBtnCredits = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.active || this.mode !== 'outro') return;
      this.audio?.play?.('ui_click');
      this._enterCreditsPhase();
    };

    this._onBtnSummaryMenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.active || this.mode !== 'outro') return;
      this.audio?.play?.('ui_click');
      this._beginFadeOut();
    };

    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (this.phase === 'credits' || this.phase === 'summary') {
          this.skip();
        } else {
          this._skipHeld = true;
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (this.phase === 'credits') {
          this._fastForwardHeld = true;
        } else if (this.phase === 'summary') {
          this._enterCreditsPhase();
        } else {
          this._skipHeld = true;
        }
      }
    };

    this._onKeyUp = (e) => {
      if (!this.active) return;
      if (e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this._skipHeld = false;
        if (e.code === 'Space') {
          this._fastForwardHeld = false;
        }
      }
    };

    this._els.skipBtn.addEventListener('click', this._onSkipClick);
    this._els.btnCredits.addEventListener('click', this._onBtnCredits);
    this._els.btnSummaryMenu.addEventListener('click', this._onBtnSummaryMenu);
    window.addEventListener('keydown', this._onKeyDown, true);
    window.addEventListener('keyup', this._onKeyUp, true);
  }

  _restoreDefaultSky() {
    if (this.environment?.skyDome && this._savedSkyVisible !== null) {
      this.environment.skyDome.visible = this._savedSkyVisible;
      this._savedSkyVisible = null;
    }
  }

  // ===========================================================================
  // PUBLIC LAUNCHERS
  // ===========================================================================
  startIntro(opts = {}) {
    this._teardownActiveSequence();
    this.hideControlWhisper();

    this.active = true;
    this.mode = 'intro';
    this.phase = 'play';
    this._elapsed = 0;
    this._phaseElapsed = 0;
    this._fadeAlpha = 1.0;
    this._shakeIntensity = 0;
    this._sporeSimTime = 0;
    this._skipHeld = false;
    this._skipHoldTimer = 0;
    this._fastForwardHeld = false;
    this._reducedMotion = Boolean(opts.reducedMotion);

    this._onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : null;
    this._onRevealZone0 = typeof opts.onRevealZone0 === 'function' ? opts.onRevealZone0 : null;
    this._onHandMelt = typeof opts.onHandMelt === 'function' ? opts.onHandMelt : null;
    this._onCrosshairFade = typeof opts.onCrosshairFade === 'function' ? opts.onCrosshairFade : null;
    this._onChromaticPulse = typeof opts.onChromaticPulse === 'function' ? opts.onChromaticPulse : null;
    this._savedFov = this.camera.fov;
    this._awakeningTargetFov = this.camera.fov;

    if (opts.stageOrigin) this._anchor.copy(opts.stageOrigin);
    else this._anchor.set(0, 0, 0);

    for (const k in this._actFlags) this._actFlags[k] = false;

    this._buildStoryIntroRails(this._anchor);
    this._buildStoryIntroSetpiece(this._anchor);

    if (this.environment?.skyDome) {
      this._savedSkyVisible = this.environment.skyDome.visible;
      this.environment.skyDome.visible = false;
    }

    this._els.skipLabel.textContent = 'Hold [Space] or [ESC] to Skip';
    this._els.beatLine.textContent = '';
    this._els.beatLine.classList.remove('visible');
    this._els.titleSlam.classList.remove('visible', 'dissolve');
    this._els.titleCard.classList.remove('visible');
    this._els.caption.classList.remove('visible');
    this._els.summaryWrap.classList.remove('visible');
    this._els.creditsWrap.classList.remove('visible');
    this._els.creditsHint.classList.remove('visible');
    this._setSkipRingProgress(0);
    this._setFadeOpacity(1.0);
    this._setFlashOpacity(0);
    this._setWarpOpacity(0);

    this._root.classList.remove('is-handoff');
    this._root.classList.add('is-active', 'bars-visible');
    this._root.setAttribute('aria-hidden', 'false');

    // Deep atmospheric storm-twilight mood for Act 1 so the glowing Sky Tear & Monolith pop
    this.environment?.setMood?.('chapter5', true);
    this.music?.setTrack?.('chapter5');

    this._update4ActIntroCamera(0, 0);
  }

  startOutro(stats = {}, opts = {}) {
    this._teardownActiveSequence();
    this.hideControlWhisper();

    this.active = true;
    this.mode = 'outro';
    this.phase = 'orbit';
    this._elapsed = 0;
    this._phaseElapsed = 0;
    this._fadeAlpha = 0.85;
    this._skipHeld = false;
    this._skipHoldTimer = 0;
    this._fastForwardHeld = false;
    this._reducedMotion = Boolean(opts.reducedMotion);
    this._onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : null;
    this._savedFov = this.camera.fov;

    if (opts.anchor) this._anchor.copy(opts.anchor);
    else this._anchor.set(0, 0, -22.0);

    const timeStr = formatJourneyTime(stats.journeyTimeSec || 0);
    const riftsStr = Number(stats.riftsCast || 0).toLocaleString();
    const wsCount = Math.max(0, Math.min(TOTAL_ZONES, Number(stats.wayshrinesCount || 0)));
    const loreCount = Math.max(0, Math.min(TOTAL_LORE_ECHOES, Number(stats.discoveredLoreCount || 0)));

    this._els.statTime.textContent = timeStr;
    this._els.statRifts.textContent = riftsStr;
    this._els.statWayshrines.textContent = `${wsCount} / ${TOTAL_ZONES}`;
    this._els.statLore.textContent = `${loreCount} / ${TOTAL_LORE_ECHOES}`;

    this._buildOutroSetpiece(this._anchor);
    this._beginBeatSequence(OUTRO_BEATS);

    this._els.eyebrow.textContent = 'CHAPTER VIII · HEARTWOOD CROWN';
    this._els.heading.textContent = 'THE GOLDEN DAWN';
    this._els.skipLabel.textContent = 'Hold [Space] or [ESC] to Skip';
    this._els.beatLine.classList.remove('visible');
    this._els.titleSlam.classList.remove('visible', 'dissolve');
    this._els.summaryWrap.classList.remove('visible');
    this._els.creditsWrap.classList.remove('visible');
    this._els.creditsHint.classList.remove('visible');
    this._els.titleCard.classList.remove('visible');
    this._setSkipRingProgress(0);
    this._setFadeOpacity(0.85);
    this._setFlashOpacity(0);
    this._setWarpOpacity(0);

    this._root.classList.remove('is-handoff');
    this._root.classList.add('is-active', 'bars-visible');
    this._root.setAttribute('aria-hidden', 'false');

    this.environment?.setMood?.('chapter8', false);
    this.audio?.play?.('heartwood');

    this._updateOutroCamera(0);
  }

  skip() {
    if (!this.active || this.phase === 'fade_out') return;
    this._skipHeld = false;
    this._skipHoldTimer = 0;
    this._setSkipRingProgress(0);
    this.voice?.cancel?.(true);
    this.audio?.cancelIntroCues?.();

    if (this.mode === 'intro') {
      const wasRevealed = Boolean(this._actFlags.act4Revealed);
      this._finishSequence({ skipped: true, revealed: wasRevealed });
      return;
    }

    if (this.mode === 'outro' && this.phase === 'orbit') {
      this._enterSummaryPhase();
      return;
    }
    this._beginFadeOut();
  }

  stopImmediate() {
    this.voice?.cancel?.(false);
    this.audio?.cancelIntroCues?.();
    this.hideControlWhisper();
    this._teardownActiveSequence();
    this._onComplete = null;
  }

  _beginFadeOut() {
    if (this.phase === 'fade_out') return;
    this.phase = 'fade_out';
    this._phaseElapsed = 0;
    this._els.caption.classList.remove('visible');
    this._els.titleCard.classList.remove('visible');
    this._els.summaryWrap.classList.remove('visible');
    this._els.creditsWrap.classList.remove('visible');
    this._els.creditsHint.classList.remove('visible');
  }

  _enterSummaryPhase() {
    this.phase = 'summary';
    this._phaseElapsed = 0;
    this._els.caption.classList.remove('visible');
    this._els.titleCard.classList.remove('visible');
    this._els.summaryWrap.classList.add('visible');
    this._els.skipLabel.textContent = 'Skip to Menu [ESC]';
    this._setSkipRingProgress(0);
    this.audio?.play?.('wayshrine');
  }

  _enterCreditsPhase() {
    this.phase = 'credits';
    this._phaseElapsed = 0;
    this._els.summaryWrap.classList.remove('visible');
    this._els.creditsWrap.classList.add('visible');
    this._els.creditsHint.classList.add('visible');
    this._els.skipLabel.textContent = 'Skip Credits [ESC]';
    this._setSkipRingProgress(0);

    const viewH = Math.max(360, window.innerHeight * 0.78);
    const trackH = this._els.creditsTrack ? this._els.creditsTrack.scrollHeight : 1400;
    this._creditsScrollY = viewH + 30;
    this._creditsTotalTravel = viewH + trackH + 120;
    this._els.creditsTrack.style.transform = `translate3d(0, ${this._creditsScrollY.toFixed(1)}px, 0)`;
  }

  // ===========================================================================
  // 4-ACT STORY INTRO RAILS & VIBRANT PORTAL / MONOLITH / CHRONOS SETPIECE
  // ===========================================================================
  _buildStoryIntroRails(stageOrigin) {
    const ox = stageOrigin.x;
    const oy = stageOrigin.y;
    const oz = stageOrigin.z;

    // Sweeping cinema dolly rail framing the open sky tear, levitating Monolith,
    // Chronos Dome freeze, and Stalker Bloom, ending dead-center facing the Big Portal!
    this._camRail12 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox - 4.8, oy + 6.4, oz - 3.6),
      new THREE.Vector3(ox - 2.2, oy + 7.6, oz - 8.8),
      new THREE.Vector3(ox + 2.6, oy + 7.2, oz - 12.4),
      new THREE.Vector3(ox + 4.4, oy + 6.2, oz - 15.2),
      new THREE.Vector3(ox + 0.0, oy + 6.4, oz - 10.6),
    ], false, 'centripetal', 0.5);

    this._lookRail12 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox + 0.0, oy + 10.8, oz - 28.0),
      new THREE.Vector3(ox + 0.0, oy + 11.4, oz - 29.0),
      new THREE.Vector3(ox + 0.0, oy + 7.6,  oz - 24.5),
      new THREE.Vector3(ox + 3.6, oy + 6.4,  oz - 24.0),
      new THREE.Vector3(ox + 0.0, oy + 6.4,  oz - 23.0),
    ], false, 'centripetal', 0.5);
  }

  _buildBokehSporeCloud(count, radius, height, swirl, colorAHex, colorBHex) {
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    let seed = 41927;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * radius;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = rand() * height;
      positions[i * 3 + 2] = Math.sin(ang) * r;
      phases[i] = rand();
      speeds[i] = 0.42 + rand() * 1.25;
      sizes[i] = rand() < 0.22 ? (11.0 + rand() * 9.0) : (4.5 + rand() * 6.0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: height },
        uSwirl: { value: swirl },
        uPixelRatio: { value: this.renderPipeline?.renderer?.getPixelRatio?.() || 1 },
        uColorA: { value: new THREE.Color(colorAHex) },
        uColorB: { value: new THREE.Color(colorBHex) },
        uOpacity: { value: 0.92 },
      },
      vertexShader: BOKEH_SPORE_VERTEX,
      fragmentShader: BOKEH_SPORE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this._ownedGeometries.push(geo);
    this._ownedMaterials.push(mat);
    this._sporeMat = mat;

    return new THREE.Points(geo, mat);
  }

  _buildStoryIntroSetpiece(stageOrigin) {
    const group = new THREE.Group();
    group.position.copy(stageOrigin);

    const isLin = this.environment?.skyMat?.uniforms?.uLinearOutput?.value ?? 0.0;

    // 1. 360° Custom GLSL Sky-Fracture Dome (Emerald & Solar Celestial Tear + Backlit Clouds)
    const skyGeo = new THREE.SphereGeometry(180, 32, 18);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTearOpen: { value: 0 },
        uDawnMix: { value: 0 },
        uLinearOutput: { value: isLin },
      },
      vertexShader: INTRO_SKY_VERTEX,
      fragmentShader: INTRO_SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this._ownedGeometries.push(skyGeo);
    this._ownedMaterials.push(skyMat);
    this._introSkyMat = skyMat;

    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.frustumCulled = false;
    this.scene.add(skyDome);
    this._introSkyDome = skyDome;

    // Shared sculptural materials
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x1e2c24,
      roughness: 0.66,
      metalness: 0.28,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6c470,
      roughness: 0.25,
      metalness: 0.88,
      emissive: 0x45320e,
      emissiveIntensity: 0.78,
    });
    const emeraldGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(COLORS.RIFT_A || 0x34ffa0).multiplyScalar(1.85),
      toneMapped: false,
    });
    const solarGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(COLORS.RIFT_B || 0xffcc44).multiplyScalar(1.75),
      toneMapped: false,
    });
    const bloomPetalMat = new THREE.MeshStandardMaterial({
      color: 0x241628,
      roughness: 0.52,
      metalness: 0.32,
      emissive: 0x4a0b18,
      emissiveIntensity: 0.5,
    });
    const bloomEyeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff3824).multiplyScalar(0.2),
      toneMapped: false,
    });
    this._ownedMaterials.push(stoneMat, goldMat, emeraldGlowMat, solarGlowMat, bloomPetalMat, bloomEyeMat);
    this._bloomEyeMat = bloomEyeMat;

    // 2. Heroic 4-Tier Shattered Runestone Monolith + Gilded Collars + Triple Astrolabe Halos
    const monolithGroup = new THREE.Group();
    monolithGroup.position.set(0, 7.8, -26.0);

    const shardSpecs = [
      { y: -2.6, h: 2.1, rTop: 0.96, rBot: 1.24, phase: 0.0, collar: true },
      { y: -0.4, h: 1.6, rTop: 0.80, rBot: 0.92, phase: 1.5, collar: true },
      { y: 1.7,  h: 1.7, rTop: 0.66, rBot: 0.78, phase: 3.1, collar: true },
      { y: 3.8,  h: 1.9, rTop: 0.10, rBot: 0.62, phase: 4.6, collar: false },
    ];
    for (let i = 0; i < shardSpecs.length; i++) {
      const sp = shardSpecs[i];
      const holder = new THREE.Group();
      holder.position.set(0, sp.y, 0);

      const geo = new THREE.CylinderGeometry(sp.rTop, sp.rBot, sp.h, 6);
      this._ownedGeometries.push(geo);
      const mesh = new THREE.Mesh(geo, stoneMat);
      mesh.rotation.y = i * 0.42;
      holder.add(mesh);

      if (sp.collar) {
        const cGeo = new THREE.TorusGeometry(sp.rTop * 1.04, 0.048, 8, 6);
        cGeo.rotateX(Math.PI * 0.5);
        this._ownedGeometries.push(cGeo);
        const collar = new THREE.Mesh(cGeo, goldMat);
        collar.position.y = sp.h * 0.45;
        collar.rotation.y = i * 0.42;
        holder.add(collar);
      }

      monolithGroup.add(holder);
      this._monolithShards.push({ mesh: holder, baseY: sp.y, phase: sp.phase });
    }

    // Central pulsing Emerald Rift Core + Triple Astrolabe Halos
    const coreGeo = new THREE.OctahedronGeometry(0.68, 0);
    const coreWireGeo = new THREE.OctahedronGeometry(0.95, 0);
    this._ownedGeometries.push(coreGeo, coreWireGeo);
    const coreHolder = new THREE.Group();
    coreHolder.position.set(0, 0.55, 0);
    coreHolder.add(new THREE.Mesh(coreGeo, emeraldGlowMat));
    const coreShell = new THREE.Mesh(coreWireGeo, goldMat);
    coreShell.scale.setScalar(0.84);
    coreHolder.add(coreShell);
    monolithGroup.add(coreHolder);
    this._monolithCore = coreHolder;

    const rGeoA = new THREE.TorusGeometry(2.35, 0.06, 10, 56);
    const rGeoB = new THREE.TorusGeometry(3.10, 0.042, 8, 56);
    const rGeoC = new THREE.TorusGeometry(3.85, 0.032, 8, 56);
    this._ownedGeometries.push(rGeoA, rGeoB, rGeoC);

    const ringA = new THREE.Mesh(rGeoA, goldMat);
    ringA.position.set(0, 0.55, 0);
    ringA.rotation.set(0.54, 0.22, 0.16);
    const ringB = new THREE.Mesh(rGeoB, solarGlowMat);
    ringB.position.set(0, 0.55, 0);
    ringB.rotation.set(-0.68, -0.35, 0.42);
    const ringC = new THREE.Mesh(rGeoC, emeraldGlowMat);
    ringC.position.set(0, 0.55, 0);
    ringC.rotation.set(1.10, 0.48, -0.30);
    monolithGroup.add(ringA, ringB, ringC);
    this._monolithRings.push(ringA, ringB, ringC);

    const lightA = new THREE.PointLight(0x4effac, 12.0, 32, 1.3);
    lightA.position.set(-2.5, 1.2, 3.2);
    const lightB = new THREE.PointLight(0xffcf60, 10.5, 32, 1.3);
    lightB.position.set(2.8, 0.4, 2.8);
    monolithGroup.add(lightA, lightB);
    this._monolithLightA = lightA;
    this._monolithLightB = lightB;

    group.add(monolithGroup);

    // 3. Act 2 Translucent Fresnel Violet Chronos Dome + Falling Rune Shards (Freeze at 6.35s!)
    const domeGeo = new THREE.SphereGeometry(1.0, 32, 20);
    const domeMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      vertexShader: CHRONOS_VERTEX,
      fragmentShader: CHRONOS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this._ownedGeometries.push(domeGeo);
    this._ownedMaterials.push(domeMat);
    this._chronosDomeMat = domeMat;

    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    domeMesh.position.set(0, 6.2, -23.5);
    domeMesh.scale.setScalar(0.01);
    group.add(domeMesh);
    this._chronosDomeMesh = domeMesh;

    const debrisGeo = new THREE.DodecahedronGeometry(0.24, 0);
    this._ownedGeometries.push(debrisGeo);
    let seed = 8821;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < FALLING_SHARD_COUNT; i++) {
      const m = new THREE.Mesh(debrisGeo, stoneMat);
      const x = (rand() - 0.5) * 12.0;
      const startY = 7.5 + rand() * 7.0;
      const z = -18.5 - rand() * 9.0;
      m.position.set(x, startY, z);
      m.scale.setScalar(0.55 + rand() * 0.95);
      m.rotation.set(rand() * 6, rand() * 6, rand() * 6);
      group.add(m);
      this._fallingShards.push({
        mesh: m,
        y: startY,
        vy: 1.8 + rand() * 2.2,
        rx: (rand() - 0.5) * 2.4,
        ry: (rand() - 0.5) * 2.4,
      });
    }

    // 4. Act 2 Shadowed Stalker Bloom (snaps petals open & flares crimson-amber at 7.85s!)
    const bloomGroup = new THREE.Group();
    bloomGroup.position.set(5.4, 6.4, -22.8);
    const eyeGeo = new THREE.SphereGeometry(0.44, 12, 10);
    const petalGeo = new THREE.ConeGeometry(0.38, 1.65, 4);
    petalGeo.translate(0, 0.80, 0);
    this._ownedGeometries.push(eyeGeo, petalGeo);

    bloomGroup.add(new THREE.Mesh(eyeGeo, bloomEyeMat));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.z = ang;
      const petal = new THREE.Mesh(petalGeo, bloomPetalMat);
      petal.rotation.x = 0.20;
      pivot.add(petal);
      bloomGroup.add(pivot);
      this._bloomPetals.push(petal);
    }
    const bloomLight = new THREE.PointLight(0xff3020, 0, 22, 1.4);
    bloomLight.position.set(0, 0, 1.4);
    bloomGroup.add(bloomLight);
    group.add(bloomGroup);
    this._bloomGroup = bloomGroup;
    this._bloomLight = bloomLight;

    // 5. Act 3 MASSIVE LIVING EMERALD-AND-SOLAR RIFT PORTAL + Gilded Frame + 220 Warp Embers
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0, 6.4, -22.2);

    const portalGeo = new THREE.PlaneGeometry(8.8, 11.2);
    const portalMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
      vertexShader: BIG_PORTAL_VERTEX,
      fragmentShader: BIG_PORTAL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const portalRingGeoA = new THREE.TorusGeometry(3.85, 0.14, 12, 64);
    const portalRingGeoB = new THREE.TorusGeometry(4.30, 0.055, 8, 64);
    this._ownedGeometries.push(portalGeo, portalRingGeoA, portalRingGeoB);
    this._ownedMaterials.push(portalMat);
    this._bigPortalMat = portalMat;

    portalGroup.add(new THREE.Mesh(portalGeo, portalMat));

    const pRingA = new THREE.Mesh(portalRingGeoA, goldMat);
    pRingA.scale.set(0.84, 1.14, 1.0);
    const pRingB = new THREE.Mesh(portalRingGeoB, emeraldGlowMat);
    pRingB.scale.set(0.84, 1.14, 1.0);
    portalGroup.add(pRingA, pRingB);
    this._bigPortalRingA = pRingA;
    this._bigPortalRingB = pRingB;

    // 220 Rushing Emerald-Gold Warp Embers spiraling out of the Big Portal toward the lens
    const emberCount = 220;
    const ePos = new Float32Array(emberCount * 3);
    const ePhase = new Float32Array(emberCount);
    const eSpeed = new Float32Array(emberCount);
    const eSize = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 1.4 + rand() * 3.6;
      ePos[i * 3] = Math.cos(ang) * rad;
      ePos[i * 3 + 1] = Math.sin(ang) * rad;
      ePos[i * 3 + 2] = 0;
      ePhase[i] = rand();
      eSpeed[i] = 0.65 + rand() * 1.15;
      eSize[i] = 5.0 + rand() * 8.0;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(ePhase, 1));
    emberGeo.setAttribute('aSpeed', new THREE.BufferAttribute(eSpeed, 1));
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(eSize, 1));

    const emberMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uPixelRatio: { value: this.renderPipeline?.renderer?.getPixelRatio?.() || 1 },
      },
      vertexShader: WARP_EMBER_VERTEX,
      fragmentShader: WARP_EMBER_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._ownedGeometries.push(emberGeo);
    this._ownedMaterials.push(emberMat);
    this._warpEmberMat = emberMat;
    portalGroup.add(new THREE.Points(emberGeo, emberMat));

    const portalLight = new THREE.PointLight(0x52ffae, 0, 44, 1.25);
    portalLight.position.set(0, 0, 3.2);
    portalGroup.add(portalLight);
    portalGroup.scale.setScalar(0.001);
    portalGroup.visible = false;
    group.add(portalGroup);
    this._bigPortalGroup = portalGroup;
    this._bigPortalLight = portalLight;

    // 6. 380 Glowing Bokeh Sanctuary Spores drifting across the canyon (freeze in Chronos!)
    const spores = this._buildBokehSporeCloud(380, 15.0, 16.0, 0.16, 0x6dffb4, 0xffe28c);
    spores.position.set(0, 0.6, -20.5);
    group.add(spores);

    this.scene.add(group);
    this._setpieceGroup = group;
  }

  _buildOutroSetpiece(anchor) {
    const group = new THREE.Group();
    group.position.copy(anchor);

    const pillarGeo = new THREE.CylinderGeometry(2.35, 3.6, 36.0, 24, 1, true);
    pillarGeo.translate(0, 18.0, 0);
    const pillarMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.2 },
        uColorCore: { value: new THREE.Color(0xfff1b5) },
        uColorEdge: { value: new THREE.Color(0x2eff98) },
      },
      vertexShader: PILLAR_VERTEX,
      fragmentShader: PILLAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this._ownedGeometries.push(pillarGeo);
    this._ownedMaterials.push(pillarMat);
    this._outroPillarMat = pillarMat;

    group.add(new THREE.Mesh(pillarGeo, pillarMat));

    const ringGeo = new THREE.TorusGeometry(3.2, 0.085, 10, 48);
    ringGeo.rotateX(Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffe999).multiplyScalar(1.65),
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._ownedGeometries.push(ringGeo);
    this._ownedMaterials.push(ringMat);

    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(ringGeo, ringMat);
      rMesh.position.y = i * 6.0;
      group.add(rMesh);
      this._outroRings.push({ mesh: rMesh, phase: i / 3 });
    }

    const outroLight = new THREE.PointLight(0xffdf88, 12.0, 42.0, 1.3);
    outroLight.position.set(0, 6.0, 0);
    group.add(outroLight);
    this._outroLight = outroLight;

    const spores = this._buildBokehSporeCloud(360, 13.0, 24.0, 0.32, 0x52ffa8, 0xffe480);
    spores.position.set(0, 0.4, 0);
    group.add(spores);

    this.scene.add(group);
    this._setpieceGroup = group;
  }

  _showBeatLine(voiceId, text) {
    this._els.beatLine.textContent = text;
    this._els.beatLine.classList.add('visible');
    try {
      this.voice?.speak?.(voiceId, text, { silentSubtitles: true, withChime: false });
    } catch (_) {
      // Safe fallback
    }
  }

  _hideBeatLine() {
    this._els.beatLine.classList.remove('visible');
  }

  _update4ActIntroEvents(t, dt) {
    const f = this._actFlags;

    // --- ACT 1 (0.0s – 4.5s): THE FRACTURE ---
    if (!f.act1Audio && t >= 0.05) {
      f.act1Audio = true;
      this.audio?.playIntroFracture?.();
    }
    if (!f.act1Line && t >= 0.55) {
      f.act1Line = true;
      this._showBeatLine('intro_01', 'They tore the sky to conquer time...');
    }
    if (!f.act1Crack && t >= 1.55) {
      f.act1Crack = true;
      this._shakeIntensity = 0.20;
    }

    // --- ACT 2 (4.5s – 10.5s): THE LIVING SANCTUARY & CHRONOS FREEZE ---
    if (!f.act2Audio && t >= INTRO_ACT1_END) {
      f.act2Audio = true;
      this._hideBeatLine();
      this.environment?.setMood?.('chapter1', false);
      this.audio?.playIntroTimeFreeze?.();
    }
    if (!f.act2Line && t >= 5.10) {
      f.act2Line = true;
      this._showBeatLine('intro_02', '...and the forest answered.');
    }
    if (!f.act2Freeze && t >= 6.35) {
      f.act2Freeze = true;
      this._shakeIntensity = 0.12;
    }
    if (!f.act2Bloom && t >= 7.85) {
      f.act2Bloom = true;
      this._shakeIntensity = 0.10;
    }

    // --- ACT 3 (10.5s – 15.5s): THE BIG PORTAL PLUNGE ---
    if (!f.act3Audio && t >= INTRO_ACT2_END) {
      f.act3Audio = true;
      this._hideBeatLine();
      this.audio?.playIntroRiftPlunge?.();
      this._shakeIntensity = 0.18;
    }
    if (!f.act3Line && t >= 10.85) {
      f.act3Line = true;
      this._showBeatLine('intro_03', 'Awaken, Echo. Mend what was broken.');
    }
    if (t >= 14.30) {
      this._hideBeatLine();
    }

    // --- BEAT 3 FLASH PEAK (15.35s): DISPOSE TEMP INTRO PROPS & REVEAL LIVE P1 ---
    if (!f.act4Revealed && t >= INTRO_REVEAL_TIME) {
      f.act4Revealed = true;
      this._shakeIntensity = 0;
      this._disposeSetpiece();
      this._restoreDefaultSky();
      this._setWarpOpacity(0);
      if (this._onChromaticPulse) this._onChromaticPulse(0);
      this.environment?.setMood?.('prologue', true);
      if (this._onRevealZone0) this._onRevealZone0();
    }

    // --- ACT 4 (15.5s – 20.0s): THE AWAKENING IN LIVE P1 ---
    if (!f.act4TitleAudio && t >= 15.55) {
      f.act4TitleAudio = true;
      this.audio?.playIntroTitleReveal?.();
      this._els.titleSlam.classList.add('visible');
    }
    if (!f.act4Dissolve && t >= INTRO_DISSOLVE_TIME) {
      f.act4Dissolve = true;
      this._els.titleSlam.classList.add('dissolve');
    }

    if (t >= INTRO_MELT_START) {
      if (!f.act4MeltStarted) {
        f.act4MeltStarted = true;
        this._root.classList.remove('bars-visible');
        this._root.classList.add('is-handoff');
      }
      if (this._onHandMelt) {
        const meltP = smootherstep01((t - INTRO_MELT_START) / (INTRO_MELT_END - INTRO_MELT_START));
        this._onHandMelt(meltP);
      }
    }

    if (t >= INTRO_CROSSHAIR_START) {
      if (!f.act4CrosshairStarted) f.act4CrosshairStarted = true;
      if (this._onCrosshairFade) {
        const crossP = smoothstep01((t - INTRO_CROSSHAIR_START) / (INTRO_TOTAL_DURATION - INTRO_CROSSHAIR_START));
        this._onCrosshairFade(crossP);
      }
    }

    // --- ANIMATE ACT 1–3 VIBRANT SETPIECE & BIG PORTAL ---
    if (this._setpieceGroup) {
      const freezeFactor = (t >= 6.35 && t < 10.5)
        ? Math.max(0.015, 1.0 - smoothstep01((t - 6.35) / 0.32) * 0.985)
        : 1.0;

      this._sporeSimTime += dt * freezeFactor * (this._reducedMotion ? 0.45 : 1.0);
      if (this._sporeMat) this._sporeMat.uniforms.uTime.value = this._sporeSimTime;

      // Sync custom 360° Sky-Fracture Dome HDR/sRGB output, celestial tear & dawn mix
      if (this._introSkyMat) {
        const isLin = this.environment?.skyMat?.uniforms?.uLinearOutput?.value ?? 0.0;
        const tearOpen = t >= 1.55 ? smoothstep01((t - 1.55) / 0.62) : 0.0;
        const dawnMix = t >= 4.5 ? smoothstep01((t - 4.5) / 5.5) * 0.68 : 0.0;
        this._introSkyMat.uniforms.uTime.value = t;
        this._introSkyMat.uniforms.uTearOpen.value = tearOpen;
        this._introSkyMat.uniforms.uDawnMix.value = dawnMix;
        this._introSkyMat.uniforms.uLinearOutput.value = isLin;
      }

      // Levitating Monolith shards, pulsing core & counter-rotating astrolabe rings
      for (let i = 0; i < this._monolithShards.length; i++) {
        const sh = this._monolithShards[i];
        sh.mesh.position.y = sh.baseY + Math.sin(this._sporeSimTime * 0.95 + sh.phase) * 0.22;
        sh.mesh.rotation.y += dt * freezeFactor * (i % 2 === 0 ? 0.14 : -0.10);
      }
      if (this._monolithCore) {
        this._monolithCore.rotation.y += dt * freezeFactor * 1.1;
        this._monolithCore.rotation.x += dt * freezeFactor * 0.5;
        this._monolithCore.scale.setScalar(1.0 + Math.sin(this._sporeSimTime * 3.2) * 0.10);
      }
      if (this._monolithRings.length >= 3) {
        this._monolithRings[0].rotation.z += dt * freezeFactor * 0.36;
        this._monolithRings[1].rotation.x -= dt * freezeFactor * 0.28;
        this._monolithRings[1].rotation.y += dt * freezeFactor * 0.22;
        this._monolithRings[2].rotation.y -= dt * freezeFactor * 0.38;
      }
      if (this._monolithLightA) this._monolithLightA.intensity = 11.0 + Math.sin(t * 2.8) * 2.2;
      if (this._monolithLightB) this._monolithLightB.intensity = 9.5 + Math.cos(t * 2.3) * 1.8;

      // Act 2 Fresnel Violet Chronos Dome Shockwave + Falling Shards freeze mid-air!
      if (this._chronosDomeMesh && this._chronosDomeMat && t >= 6.35 && t < 11.0) {
        const expK = smootherstep01(Math.min(1, (t - 6.35) / 1.2));
        const fadeK = t > 9.7 ? 1.0 - smoothstep01((t - 9.7) / 0.8) : 1.0;
        this._chronosDomeMesh.scale.setScalar(0.5 + expK * 11.8);
        this._chronosDomeMat.uniforms.uTime.value = t;
        this._chronosDomeMat.uniforms.uOpacity.value = (0.78 - expK * 0.22) * fadeK;
      }
      if (t >= 4.2 && t < 11.2) {
        for (let i = 0; i < this._fallingShards.length; i++) {
          const sh = this._fallingShards[i];
          sh.y -= sh.vy * dt * freezeFactor;
          if (sh.y < 1.5) sh.y = 14.0;
          sh.mesh.position.y = sh.y;
          sh.mesh.rotation.x += sh.rx * dt * freezeFactor;
          sh.mesh.rotation.y += sh.ry * dt * freezeFactor;
        }
      }

      // Act 2 Stalker Bloom petals snap open & flare crimson-amber
      if (this._bloomGroup && t >= 7.85 && t < 11.2) {
        const openK = elasticOut01(Math.min(1, (t - 7.85) / 0.48));
        const fadeOut = t > 10.2 ? 1.0 - smoothstep01((t - 10.2) / 0.8) : 1.0;
        const flare = (0.85 + 0.15 * Math.sin(t * 18.0)) * fadeOut;
        this._bloomGroup.lookAt(this.camera.position);
        for (let i = 0; i < this._bloomPetals.length; i++) {
          this._bloomPetals[i].rotation.x = 0.20 + openK * 1.15;
        }
        this._bloomEyeMat.color.setRGB(2.6 * openK * flare, 0.48 * openK * flare, 0.16 * openK * fadeOut);
        this._bloomLight.intensity = 16.0 * openK * flare;
      }

      // Act 3 MASSIVE LIVING EMERALD-AND-SOLAR RIFT PORTAL + Rushing Warp Embers!
      if (this._bigPortalGroup && this._bigPortalMat && t >= INTRO_ACT2_END) {
        this._bigPortalGroup.visible = true;
        const u3 = (t - INTRO_ACT2_END) / (INTRO_ACT3_END - INTRO_ACT2_END);
        const splash = elasticOut01(Math.min(1, (t - INTRO_ACT2_END) / 0.65));
        this._bigPortalGroup.scale.setScalar(Math.max(0.001, splash * (1.0 + u3 * 0.45)));

        this._bigPortalMat.uniforms.uTime.value = t;
        this._bigPortalMat.uniforms.uOpen.value = splash;
        if (this._bigPortalRingA) this._bigPortalRingA.rotation.z += dt * (0.45 + u3 * 1.4);
        if (this._bigPortalRingB) this._bigPortalRingB.rotation.z -= dt * (0.65 + u3 * 1.8);
        this._bigPortalLight.intensity = 20.0 * splash * (1.0 + u3 * 0.9);

        const warpStrength = smoothstep01((u3 - 0.16) / 0.72);
        if (this._warpEmberMat) {
          this._warpEmberMat.uniforms.uTime.value = t;
          this._warpEmberMat.uniforms.uIntensity.value = warpStrength;
        }
        this._setWarpOpacity(warpStrength * 0.78);
        if (this._onChromaticPulse) this._onChromaticPulse(warpStrength);
      }
    }

    // --- OPENING FADE & EMERALD-GOLD PORTAL FLASH ---
    if (t < 0.80) {
      this._setFadeOpacity(1.0 - smoothstep01(t / 0.80));
    } else {
      this._setFadeOpacity(0);
    }

    if (t >= 14.80 && t <= 16.32) {
      const flashIn = smoothstep01((t - 14.80) / 0.42);
      const flashOut = 1.0 - smoothstep01((t - 15.58) / 0.74);
      this._setFlashOpacity(Math.min(flashIn, flashOut));
    } else {
      this._setFlashOpacity(0);
    }
  }

  _update4ActIntroCamera(t, dt) {
    const motion = this._reducedMotion ? 0.25 : 1.0;
    const targetFovFinal = this._awakeningTargetFov || this._savedFov || 75;

    // --- ACT 4 (15.35s – 20.0s): WAYSHRINE-SAFE YXZ ARRIVAL INSIDE LIVE P1 ---
    if (t >= INTRO_REVEAL_TIME) {
      const u = Math.max(0, Math.min(1, (t - INTRO_ACT3_END) / (INTRO_TOTAL_DURATION - INTRO_ACT3_END)));
      const k = smootherstep01(u);

      this.camera.rotation.order = 'YXZ';
      this.camera.position.lerpVectors(this._awakeningStartPos, this._awakeningTargetPos, k);

      const yawDelta = shortestAngleDelta(this._awakeningStartYaw, this._awakeningTargetYaw);
      const curYaw = this._awakeningStartYaw + yawDelta * k;
      const curPitch = this._awakeningStartPitch + (this._awakeningTargetPitch - this._awakeningStartPitch) * k;

      this.camera.rotation.set(curPitch, curYaw, 0, 'YXZ');

      const curFov = (targetFovFinal - 8.0) + k * 8.0;
      if (Math.abs(this.camera.fov - curFov) > 0.01) {
        this.camera.fov = curFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // --- ACTS 1–2 (0.0s – 10.5s): SMOOTH CINEMA RAIL FRAMING SKY TEAR, MONOLITH & CHRONOS ---
    const ox = this._anchor.x;
    const oy = this._anchor.y;
    const oz = this._anchor.z;
    let targetFov = 48.0;
    let rollBank = 0;

    if (t < INTRO_ACT2_END && this._camRail12 && this._lookRail12) {
      const u12 = smootherstep01(t / INTRO_ACT2_END);
      this._camRail12.getPoint(u12, this._camPos);
      this._lookRail12.getPoint(u12, this._camLook);

      targetFov = t < INTRO_ACT1_END
        ? 50.0 - smootherstep01(t / INTRO_ACT1_END) * 4.0
        : 46.0 + smootherstep01((t - INTRO_ACT1_END) / (INTRO_ACT2_END - INTRO_ACT1_END)) * 4.0;

      this._camPos.x += Math.sin(t * 0.52) * 0.08 * motion;
      this._camPos.y += Math.cos(t * 0.41 + 0.7) * 0.06 * motion;
      rollBank = Math.sin(u12 * Math.PI * 1.5) * 0.014 * motion;
    } else {
      // --- ACT 3 (10.5s – 15.35s): ACCELERATE STRAIGHT INTO THE BIG GLOWING PORTAL! ---
      const rawK = Math.max(0, Math.min(1, (t - INTRO_ACT2_END) / (INTRO_ACT3_END - INTRO_ACT2_END)));
      const plungeK = rawK * rawK * (2.3 - 1.3 * rawK);
      this._pA.set(ox + 0.0, oy + 6.4, oz - 10.6);
      this._pB.set(ox + 0.0, oy + 6.4, oz - 21.8);
      this._camPos.lerpVectors(this._pA, this._pB, Math.min(1, plungeK));
      this._camLook.set(ox + 0.0, oy + 6.4, oz - 28.0);

      targetFov = 50.0 + Math.min(1, plungeK) * 46.0; // Dramatic 50° -> 96° portal plunge!
      rollBank = Math.sin(rawK * Math.PI * 2.0) * 0.035 * rawK * motion;
    }

    if (this._shakeIntensity > 0.001) {
      const s = this._shakeIntensity * motion;
      this._camPos.x += Math.sin(t * 54.0) * s;
      this._camPos.y += Math.cos(t * 63.0) * s * 0.75;
      this._shakeIntensity = Math.max(0, this._shakeIntensity - dt * 0.62);
    }

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
    if (Math.abs(rollBank) > 0.0001) {
      this.camera.rotateZ(rollBank);
    }

    if (this._introSkyDome) {
      this._introSkyDome.position.copy(this.camera.position);
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  // ===========================================================================
  // OUTRO VOICE-GATED SEQUENCER & CAMERA
  // ===========================================================================
  _beginBeatSequence(beats) {
    this._beats = beats || [];
    this._beatIdx = -1;
    this._beatState = this._beats.length > 0 ? 'pre_delay' : 'done';
    this._beatTimer = 0;
    this._voiceEverStartedForBeat = false;
    this._voiceFinishedTime = -1;
    this._els.caption.classList.remove('visible');
  }

  _updateBeatSequencer(dt) {
    if (this._beatState === 'done') return true;
    this._beatTimer += dt;

    if (this._beatState === 'pre_delay') {
      if (this._beatTimer >= BEAT_OPENING_DELAY) this._startNextBeat();
      return false;
    }

    if (this._beatState === 'speaking') {
      const beat = this._beats[this._beatIdx];
      const speakingNow = Boolean(this.voice && this.voice.isSpeaking);
      const voiceEnabled = Boolean(this.voice && this.voice.enabled && this.voice.volume > 0.01);

      if (speakingNow) {
        this._voiceEverStartedForBeat = true;
        this._voiceFinishedTime = -1;
      } else if (this._voiceEverStartedForBeat && this._voiceFinishedTime < 0) {
        this._voiceFinishedTime = this._beatTimer;
      }

      const voiceFinishedCleanly =
        this._voiceEverStartedForBeat &&
        !speakingNow &&
        this._voiceFinishedTime >= 0 &&
        (this._beatTimer - this._voiceFinishedTime) >= 0.32 &&
        this._beatTimer >= 2.2;

      const silentDurationMet =
        (!voiceEnabled || (!this._voiceEverStartedForBeat && this._beatTimer >= 1.35)) &&
        this._beatTimer >= beat.minDur;

      const watchdogReached = this._beatTimer >= (beat.maxDur + VOICE_WATCHDOG_EXTRA_SEC);

      if (voiceFinishedCleanly || silentDurationMet || watchdogReached) {
        this._els.caption.classList.remove('visible');
        const isLastBeat = this._beatIdx >= this._beats.length - 1;
        this._beatState = isLastBeat ? 'linger' : 'breath';
        this._beatTimer = 0;
      }
      return false;
    }

    if (this._beatState === 'breath') {
      if (this._beatTimer >= BEAT_BREATH_PAUSE) this._startNextBeat();
      return false;
    }

    if (this._beatState === 'linger') {
      if (this._beatTimer >= FINAL_LINGER_SEC) {
        this._beatState = 'done';
        return true;
      }
      return false;
    }
    return false;
  }

  _startNextBeat() {
    this._beatIdx += 1;
    if (this._beatIdx >= this._beats.length) {
      this._beatState = 'linger';
      this._beatTimer = 0;
      return;
    }

    const beat = this._beats[this._beatIdx];
    this._beatState = 'speaking';
    this._beatTimer = 0;
    this._voiceEverStartedForBeat = false;
    this._voiceFinishedTime = -1;

    this._els.speaker.textContent = beat.speaker;
    this._els.captionText.textContent = beat.text;
    this._els.caption.classList.add('visible');

    try {
      this.voice?.speak?.(beat.voiceId, beat.text, { silentSubtitles: true });
    } catch (_) {
      // Safe fallback
    }
  }

  _updateWaveformBars(t) {
    if (this._waveBars.length === 0) return;
    const amp = this.voice?.getAmplitude ? this.voice.getAmplitude() : 0;
    const activeLevel = this._beatState === 'speaking' ? Math.max(0.14, amp) : 0.08;

    for (let i = 0; i < this._waveBars.length; i++) {
      const centerWeight = 1.0 - Math.abs(i - 3) * 0.18;
      const flutter = 0.62 + 0.38 * Math.sin(t * 14.5 + i * 1.15);
      const scaleY = Math.max(0.14, Math.min(1.0, activeLevel * centerWeight * flutter * 1.45));
      this._waveBars[i].style.transform = `scaleY(${scaleY.toFixed(3)})`;
    }
  }

  _updateOutroCamera(t) {
    const speedScale = this._reducedMotion ? 0.45 : 1.0;
    const progress = smootherstep01(Math.min(1.0, t / OUTRO_CAMERA_BASE_DURATION));

    const angle = -0.35 + t * 0.23 * speedScale;
    const radius = 9.4 + progress * 5.6;
    const height = 2.6 + progress * 11.6 + Math.sin(t * 0.45) * 0.35 * speedScale;

    this._camPos.set(
      this._anchor.x + Math.sin(angle) * radius,
      this._anchor.y + height,
      this._anchor.z + Math.cos(angle) * radius
    );
    this._camLook.set(
      this._anchor.x,
      this._anchor.y + 2.4 + progress * 5.8,
      this._anchor.z
    );

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);

    const targetFov = 50 - progress * 6.0;
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _setSkipRingProgress(ratio) {
    const r = Math.max(0, Math.min(1, ratio));
    if (this._els.skipRing) {
      this._els.skipRing.style.strokeDashoffset = (SKIP_RING_CIRCUMFERENCE * (1 - r)).toFixed(2);
    }
  }

  _setFadeOpacity(alpha) {
    this._fadeAlpha = Math.max(0, Math.min(1, alpha));
    if (this._els.fade) this._els.fade.style.opacity = this._fadeAlpha.toFixed(3);
  }

  _setFlashOpacity(alpha) {
    if (this._els.flash) {
      this._els.flash.style.opacity = Math.max(0, Math.min(1, alpha)).toFixed(3);
    }
  }

  _setWarpOpacity(alpha) {
    if (this._els.warp) {
      this._els.warp.style.opacity = Math.max(0, Math.min(1, alpha)).toFixed(3);
    }
  }

  /**
   * Advances the active 3D cinematic, seamless handoff choreography, and credits scroll.
   * Zero per-frame heap allocations; delta strictly clamped <= 0.05s.
   */
  update(dt) {
    if (!this.active) return;

    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    this._elapsed += safeDt;
    this._phaseElapsed += safeDt;

    if (this.mode === 'intro') {
      const t = this._elapsed;

      if (this.phase === 'play') {
        if (this._skipHeld) {
          this._skipHoldTimer += safeDt;
          this._setSkipRingProgress(this._skipHoldTimer / SKIP_HOLD_DURATION);
          if (this._skipHoldTimer >= SKIP_HOLD_DURATION) {
            this.skip();
            return;
          }
        } else if (this._skipHoldTimer > 0) {
          this._skipHoldTimer = Math.max(0, this._skipHoldTimer - safeDt * 2.2);
          this._setSkipRingProgress(this._skipHoldTimer / SKIP_HOLD_DURATION);
        }

        this._update4ActIntroEvents(t, safeDt);
        this._update4ActIntroCamera(t, safeDt);

        if (t >= INTRO_TOTAL_DURATION) {
          this.snapCameraToAwakeningTarget();
          if (this._onHandMelt) this._onHandMelt(1.0);
          if (this._onCrosshairFade) this._onCrosshairFade(1.0);
          this._finishSequence({ skipped: false, revealed: true });
        }
      }
      return;
    }

    if (this.mode === 'outro') {
      const t = this._elapsed;
      if (this._sporeMat) {
        this._sporeMat.uniforms.uTime.value = t * (this._reducedMotion ? 0.45 : 1.0);
      }
      this._updateOutroCamera(t);
      this._updateWaveformBars(t);

      if (this._outroPillarMat) {
        this._outroPillarMat.uniforms.uTime.value = t;
        const surge = smoothstep01(Math.min(1, t / 3.2));
        this._outroPillarMat.uniforms.uIntensity.value = 0.25 + surge * 1.05;
      }
      for (let i = 0; i < this._outroRings.length; i++) {
        const r = this._outroRings[i];
        const cyc = (t * 0.22 + r.phase) % 1.0;
        r.mesh.position.y = 0.8 + cyc * 24.0;
        const sc = 0.85 + cyc * 1.45;
        r.mesh.scale.set(sc, 1.0, sc);
      }
      if (this._outroLight) {
        this._outroLight.intensity = 10.5 + Math.sin(t * 2.2) * 2.4;
      }

      if (this.phase === 'orbit') {
        if (this._skipHeld) {
          this._skipHoldTimer += safeDt;
          this._setSkipRingProgress(this._skipHoldTimer / SKIP_HOLD_DURATION);
          if (this._skipHoldTimer >= SKIP_HOLD_DURATION) {
            this.skip();
            return;
          }
        } else if (this._skipHoldTimer > 0) {
          this._skipHoldTimer = Math.max(0, this._skipHoldTimer - safeDt * 2.2);
          this._setSkipRingProgress(this._skipHoldTimer / SKIP_HOLD_DURATION);
        }

        if (t < 1.1) this._setFadeOpacity(0.85 * (1.0 - smoothstep01(t / 1.1)));
        else this._setFadeOpacity(0);

        if (t >= 0.85 && t <= 5.0) this._els.titleCard.classList.add('visible');
        else this._els.titleCard.classList.remove('visible');

        const allBeatsComplete = this._updateBeatSequencer(safeDt);
        if (allBeatsComplete) this._enterSummaryPhase();
      } else if (this.phase === 'summary') {
        this._setFadeOpacity(0);
        if (this._phaseElapsed >= SUMMARY_AUTO_ADVANCE_SEC) this._enterCreditsPhase();
      } else if (this.phase === 'credits') {
        this._setFadeOpacity(0);
        const speedPxPerSec = this._fastForwardHeld ? 245 : 68;
        this._creditsScrollY -= speedPxPerSec * safeDt;
        this._els.creditsTrack.style.transform = `translate3d(0, ${this._creditsScrollY.toFixed(1)}px, 0)`;

        if (this._creditsScrollY <= -(this._creditsTotalTravel - window.innerHeight * 0.78)) {
          this._beginFadeOut();
        }
      } else if (this.phase === 'fade_out') {
        const k = Math.min(1, this._phaseElapsed / 0.65);
        this._setFadeOpacity(smoothstep01(k));
        if (k >= 1) this._finishSequence({ skipped: false, revealed: false });
      }
    }
  }

  _finishSequence(info = { skipped: false, revealed: false }) {
    const cb = this._onComplete;
    this._teardownActiveSequence();
    this._onComplete = null;
    if (typeof cb === 'function') {
      cb(info);
    }
  }

  _disposeSetpiece() {
    if (this._introSkyDome) {
      this.scene.remove(this._introSkyDome);
      this._introSkyDome = null;
    }
    if (this._setpieceGroup) {
      this.scene.remove(this._setpieceGroup);
      this._setpieceGroup = null;
    }
    for (let i = 0; i < this._ownedGeometries.length; i++) {
      this._ownedGeometries[i].dispose();
    }
    for (let i = 0; i < this._ownedMaterials.length; i++) {
      this._ownedMaterials[i].dispose();
    }
    this._ownedGeometries.length = 0;
    this._ownedMaterials.length = 0;
    this._monolithShards.length = 0;
    this._monolithRings.length = 0;
    this._fallingShards.length = 0;
    this._bloomPetals.length = 0;
    this._outroRings.length = 0;

    this._introSkyMat = null;
    this._monolithCore = null;
    this._monolithLightA = null;
    this._monolithLightB = null;
    this._chronosDomeMesh = null;
    this._chronosDomeMat = null;
    this._bloomGroup = null;
    this._bloomEyeMat = null;
    this._bloomLight = null;
    this._bigPortalGroup = null;
    this._bigPortalMat = null;
    this._bigPortalRingA = null;
    this._bigPortalRingB = null;
    this._bigPortalLight = null;
    this._warpEmberMat = null;
    this._outroPillarMat = null;
    this._outroLight = null;
    this._sporeMat = null;
  }

  _teardownActiveSequence() {
    this.active = false;
    this.mode = null;
    this.phase = null;
    this._skipHeld = false;
    this._skipHoldTimer = 0;
    this._fastForwardHeld = false;
    this._shakeIntensity = 0;
    this._beatState = 'idle';
    this._beatIdx = -1;
    this._camRail12 = null;
    this._lookRail12 = null;

    this._onRevealZone0 = null;
    this._onHandMelt = null;
    this._onCrosshairFade = null;
    if (this._onChromaticPulse) {
      this._onChromaticPulse(0);
      this._onChromaticPulse = null;
    }

    this._restoreDefaultSky();

    if (this._savedFov !== null && this.camera) {
      if (Math.abs(this.camera.fov - this._savedFov) > 0.001) {
        this.camera.fov = this._savedFov;
        this.camera.updateProjectionMatrix();
      }
      this._savedFov = null;
    }

    this._disposeSetpiece();

    if (this._root) {
      this._root.classList.remove('is-active', 'bars-visible', 'is-handoff');
      this._root.setAttribute('aria-hidden', 'true');
      this._els.beatLine.classList.remove('visible');
      this._els.titleSlam.classList.remove('visible', 'dissolve');
      this._els.caption.classList.remove('visible');
      this._els.titleCard.classList.remove('visible');
      this._els.summaryWrap.classList.remove('visible');
      this._els.creditsWrap.classList.remove('visible');
      this._els.creditsHint.classList.remove('visible');
      this._setFadeOpacity(0);
      this._setFlashOpacity(0);
      this._setWarpOpacity(0);
    }
  }

  dispose() {
    this.stopImmediate();
    if (this._els.skipBtn) this._els.skipBtn.removeEventListener('click', this._onSkipClick);
    if (this._els.btnCredits) this._els.btnCredits.removeEventListener('click', this._onBtnCredits);
    if (this._els.btnSummaryMenu) this._els.btnSummaryMenu.removeEventListener('click', this._onBtnSummaryMenu);
    window.removeEventListener('keydown', this._onKeyDown, true);
    window.removeEventListener('keyup', this._onKeyUp, true);

    if (this._root && this._root.parentNode) this._root.parentNode.removeChild(this._root);
    if (this._whisperEl && this._whisperEl.parentNode) this._whisperEl.parentNode.removeChild(this._whisperEl);
    if (this._styleEl && this._styleEl.parentNode) this._styleEl.parentNode.removeChild(this._styleEl);
    this._root = null;
    this._whisperEl = null;
    this._styleEl = null;
    this._els = {};
    this._waveBars.length = 0;
  }
}