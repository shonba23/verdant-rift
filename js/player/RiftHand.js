import * as THREE from 'three';
import { COLORS, getActivePalette } from '../core/Constants.js';
import { buildRiftVambrace, ARM_CUT_Y } from './RiftVambrace.js';
import { buildRiftGauntlet, WRIST as SHEET_WRIST, PALM as SHEET_PALM } from './RiftGauntlet.js';

const SPARK_COUNT = 28;
const MOTE_COUNT = 26;
const DEFAULT_GOLD = 0xffcf58;
const DEFAULT_EMERALD = COLORS.RIFT_A || 0x36ffa4;
const DEFAULT_SOLAR = COLORS.RIFT_B || 0xffc648;
const DAMAGE_CRIMSON = 0xff3b30;

// Pose data for public/assets/models/rift_hand.glb (measured from the mesh: wrist centre,
// wrist->fingertip axis, back-of-hand direction, palm centre; all in raw model units).
// `scale` and `mount` place it in the viewmodel rig (metres, rig-local).
// shon's Meshy "Rift Gauntlet" (15 Dec, from the Rift Gauntlet (Right Hand) sheets) is modelled
// upright (fingers +Y), back of the hand toward +Z, as a RIGHT hand (thumb on -X), with its own
// carved vambrace, so it is drawn unflipped and its forearm is kept (`ownForearm`).
// Which hand the player holds the gauntlet in. 'left' mirrors the whole viewmodel rig (see constructor).
export const HAND_SIDE = 'right';

export const CUSTOM_MODEL_FRAME = {
  wrist: [0.0, -0.03, 0.05],
  axis: [0.0, 1.0, 0.0],
  dorsal: [0.0, 0.0, 1.0],
  palm: [0.0, 0.32, -0.06],
  mirrorX: false,
  ownForearm: true,
  // [centre x, centre z, radius, top y] in model units, under the model's cuff
  sleeve: [0.06, -0.01, 0.27, -0.82],
  scale: 0.175,
  mount: [0.0, -0.006, 0.068],
  // Relaxed "ready" hand low in the right corner, fingers reaching forward-left, forearm leaving
  // the frame (the old upright pose read like a frozen wave).
  // Held out on the right like a real right hand: forearm rising from the lower-right corner,
  // fingers forward and slightly in toward the crosshair.
  idlePos: [0.34, -0.21, -0.62],
  idleRot: [0.60, 0.00, 0.85],
  channelPos: [0.31, -0.17, -0.60],
  channelRot: [0.90, -0.20, 0.70],
};

/**
 * Signature hand moves, one per action. Keyframes: [t (0..1), px, py, pz, rx, ry, rz] as
 * offsets from the current pose (metres in the viewmodel camera, radians on the YXZ rig).
 * Segments are eased with smoothstep, so each move winds up, strikes and settles back to 0.
 */
const K0 = [0, 0, 0, 0, 0, 0, 0];
const K1 = [1, 0, 0, 0, 0, 0, 0];
export const HAND_MOVES = {
  // Emerald rift: wind back, then a straight palm-out thrust that corkscrews clockwise
  castPrimary: { dur: 0.46, flash: 0, keys: [K0,
    [0.16, 0.01, -0.01, 0.05, -0.22, 0.05, 0.10],
    [0.36, -0.03, 0.03, -0.11, 0.55, -0.10, -0.55],
    [0.62, -0.02, 0.02, -0.07, 0.40, -0.06, -0.70], K1] },
  // Solar rift: cock to the right, then a whip-crack backhand sweep across to the left
  castSecondary: { dur: 0.5, flash: 0, keys: [K0,
    [0.18, 0.06, 0.01, 0.02, -0.05, -0.35, -0.45],
    [0.40, -0.09, 0.03, -0.06, 0.25, 0.55, 0.55],
    [0.66, -0.05, 0.01, -0.03, 0.15, 0.30, 0.35], K1] },
  // Failed cast: the gauntlet sputters, fingers sag, a shake it out
  fizzle: { dur: 0.62, shake: 1, keys: [K0,
    [0.2, 0.0, -0.035, 0.02, -0.35, 0.0, 0.12],
    [0.55, 0.0, -0.03, 0.015, -0.28, 0.0, 0.08], K1] },
  // Grab: lunge out, clamp, haul the relic in toward the chest
  grab: { dur: 0.48, flash: 0.35, keys: [K0,
    [0.28, -0.04, 0.04, -0.13, 0.45, -0.05, -0.15],
    [0.48, -0.04, 0.03, -0.12, 0.10, 0.10, -0.45],
    [0.78, -0.05, 0.0, 0.04, -0.15, 0.15, -0.30], K1] },
  // Release: palm-push forward and spread, letting go
  release: { dur: 0.44, keys: [K0,
    [0.3, -0.02, 0.03, -0.1, 0.7, 0.0, 0.15],
    [0.6, 0.0, 0.01, -0.04, 0.35, 0.0, 0.1], K1] },
  // Jump: the hand sweeps up and back like it is pulling the body into the air
  jump: { dur: 0.5, keys: [K0,
    [0.25, 0.0, 0.06, 0.03, -0.35, 0.0, 0.2],
    [0.6, 0.0, 0.035, 0.0, -0.15, 0.0, 0.1], K1] },
  // Landing: slams down, braces, bounces back
  land: { dur: 0.42, keys: [K0,
    [0.18, 0.02, -0.075, -0.01, -0.4, 0.0, 0.22],
    [0.5, 0.0, 0.015, 0.0, 0.1, 0.0, -0.05], K1] },
  // Interact: a crisp two-beat tap, like touching a rune into place
  interact: { dur: 0.42, flash: 0.3, keys: [K0,
    [0.18, -0.01, 0.01, -0.07, 0.3, 0.0, 0.0],
    [0.34, 0.0, 0.0, -0.01, 0.05, 0.0, 0.0],
    [0.52, -0.01, 0.01, -0.06, 0.25, 0.0, 0.0], K1] },
  // Prism step: a key-turn of the wrist (sign = direction)
  prismStep: { dur: 0.34, signed: true, keys: [K0,
    [0.4, 0.0, 0.01, -0.02, 0.1, 0.2, 0.7],
    [0.7, 0.0, 0.005, -0.01, 0.05, 0.1, 0.35], K1] },
  // Rift travel: draw the hand in to the heart, then fling it open as space folds
  transit: { dur: 0.7, flash: 0.6, keys: [K0,
    [0.3, -0.13, 0.03, 0.07, -0.2, 0.3, -0.7],
    [0.55, 0.05, 0.03, -0.06, 0.6, -0.25, 0.45], K1] },
  // Hurt: flinch back and away, shaking
  damage: { dur: 0.5, shake: 0.7, keys: [K0,
    [0.15, 0.05, -0.03, 0.07, -0.4, -0.2, -0.35],
    [0.5, 0.02, -0.01, 0.03, -0.15, -0.08, -0.15], K1] },
  // Stalker Bloom blast: knocked wide out of frame, slow recovery
  bloomStrike: { dur: 0.85, shake: 1, keys: [K0,
    [0.12, 0.14, -0.1, 0.06, -0.5, -0.45, -0.9],
    [0.45, 0.08, -0.06, 0.03, -0.3, -0.25, -0.5], K1] },
  // Idle fidgets (played after a few seconds of standing still)
  idleInspect: { dur: 2.2, keys: [K0,
    [0.3, -0.06, 0.04, 0.03, 0.2, -0.55, -1.0],
    [0.7, -0.06, 0.045, 0.03, 0.25, -0.65, -1.1], K1] },
  idleFlex: { dur: 1.1, keys: [K0,
    [0.25, 0.0, 0.0, 0.0, 0.1, 0.0, 0.4],
    [0.5, 0.0, 0.0, 0.0, -0.05, 0.0, -0.35],
    [0.75, 0.0, 0.0, 0.0, 0.05, 0.0, 0.2], K1] },
  idleSpark: { dur: 0.9, flash: 0.45, keys: [K0,
    [0.25, 0.0, -0.01, 0.02, -0.2, 0.0, 0.0],
    [0.42, 0.0, 0.04, -0.03, 0.45, 0.0, -0.15], K1] },
};
const IDLE_FIDGETS = ['idleInspect', 'idleFlex', 'idleSpark'];

function smooth01(x) { return x * x * (3 - 2 * x); }

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Creates a tapered, beveled armor plate geometry along -Z (length = 1, centered in X/Y)
 * so finger phalanges and dorsal hand plates read as forged obsidian steel, not raw boxes.
 */
function createTaperedPlateGeo(wBack, wFront, hBack, hFront, length = 1.0) {
  const geo = new THREE.BoxGeometry(1, 1, length, 1, 1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // t = 0 at back (+length/2), t = 1 at tip (-length/2)
    const t = 0.5 - z / length;
    const w = wBack + (wFront - wBack) * t;
    const h = hBack + (hFront - hBack) * t;
    // Slight dorsal arch along top edge
    const arch = y > 0 ? Math.sin(t * Math.PI) * h * 0.14 : 0;
    pos.setXYZ(i, x * w, y * h + arch, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Verdant Rift v6.4 — Sculpted Obsidian & Gold Arcane Gauntlet (`RiftHand`).
 *
 * Designed to match the dark-steel/obsidian reference silhouette:
 *  - Tapered matte-metallic obsidian vambrace, dorsal hand plate, and overlapping
 *    beveled finger & thumb armor plates over a dark leather under-glove.
 *  - Intricate HDR-emissive golden arcane sigil etched directly into the dorsal hand plate.
 *  - 3D tilted floating golden rune-inscribed band orbiting the wrist cuff.
 *  - Clean unobstructed idle pose; golden arcane cast flare & spark stream ignite on cast/hold.
 *  - Full parity with `RenderPipeline`, `PostProcessStack`, `GameEngine`, `PlayerController`.
 */
export class RiftHand {
  constructor(aspect = (typeof window !== 'undefined' ? window.innerWidth / Math.max(1, window.innerHeight) : 16 / 9)) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, Math.max(0.2, aspect || 1.777), 0.05, 12.0);
    this.camera.position.set(0, 0, 0);

    this._ownedGeos = [];
    this._ownedMats = [];
    this._ownedTex = [];

    // Animation & state machine scalars (zero per-frame allocations)
    this._elapsed = 0;
    this._walkPhase = 0;
    this._bobBlend = 0;
    this._recoil = 0;
    this._castFlash = 0;
    this._fizzleShake = 0;
    this._jumpKick = 0;
    this._landDip = 0;
    this._damageKick = 0;
    this._bloomKick = 0;
    this._transitPulse = 0;
    this._prismTwist = 0;
    this._interactPulse = 0;
    this._channelBlend = 0;
    // Movement-reactive motion (fed by PlayerController's named-field update)
    this._stridePhase = null;
    this._stepJolt = 0;
    this._stepSide = 1;
    this._swayX = 0;
    this._swayY = 0;
    this._swayVX = 0;
    this._swayVY = 0;
    this._strafeLean = 0;
    this._fallLift = 0;
    this._pushBack = 0;
    this._aetherBlend = 0;
    this._stillTime = 0;
    this._idleFlare = 0;
    // Active signature moves (small fixed pool, no per-frame allocation)
    this._moves = [];
    this._moveOut = [0, 0, 0, 0, 0, 0];
    this._moveShake = 0;
    this._nextFidget = 4.0;
    this._fidgetIndex = 0;
    this.lastMove = null;
    this._isHolding = false;
    this._isChanneling = false;
    this._aimValid = false;
    this._reducedMotion = false;
    this._customModelAttached = false;
    this._lastPalette = getActivePalette('default');
    this.activeColorHex = this._lastPalette?.riftA ?? DEFAULT_EMERALD;

    // Scratch colors
    this._goldColor = new THREE.Color(DEFAULT_GOLD);
    this._damageColor = new THREE.Color(DAMAGE_CRIMSON);
    this._accentColor = new THREE.Color(this.activeColorHex);
    this._targetAccent = new THREE.Color(this.activeColorHex);
    this._tmpColor = new THREE.Color();
    // Charge colour: the gauntlet glows in the colour of the rift it is about to cast
    this._chargeColor = new THREE.Color(this.activeColorHex);
    this._targetCharge = new THREE.Color(this.activeColorHex);
    this._chargeKey = 'primary';
    this._chargeSwap = 0;
    this._tmpColor2 = new THREE.Color();
    this._white = new THREE.Color(0xffffff);

    // Hero lower-right resting pose showing dorsal obsidian armor, gold sigil & tilted wrist rune band
    this._idlePos = new THREE.Vector3(0.25, -0.20, -0.46);
    this._idleRot = new THREE.Euler(0.30, -0.42, 0.34, 'YXZ');

    // Raised casting / holding pose
    this._channelPos = new THREE.Vector3(0.22, -0.15, -0.44);
    this._channelRot = new THREE.Euler(0.46, -0.52, 0.42, 'YXZ');

    this.rig = new THREE.Group();
    this.group = this.rig;
    this.proceduralPivot = new THREE.Group();
    this.handPivot = new THREE.Group();
    this._fingerPivots = [];
    this._thumbPivot = null;
    this._wristBandGroup = null;
    this._wristBandMesh = null;
    this._castOrb = null;
    this._castRing = null;
    this._sparkPoints = null;
    this._sparkPosAttr = null;
    this._sparkData = [];
    this._moteData = [];
    this._motePoints = null;
    this._motePosAttr = null;
    this._wristLight = null;
    this._dorsalMat = null;

    this._setupLighting();
    this._buildTextures();
    this._buildGauntletMesh();
    this._buildWristRuneBand();
    this._buildCastVFX();

    this.rig.position.copy(this._idlePos);
    this.rig.rotation.copy(this._idleRot);
    // Handedness: the whole rig (poses, signature moves, VFX, wrist light) is authored as a right
    // hand on the right of the screen. Mirroring it across X turns it into a LEFT hand held on the
    // left (shon, 13 Dec). Set HAND_SIDE to 'right' to go back.
    this.handSide = new THREE.Group();
    this.handSide.name = 'RiftHandSide';
    this.handSide.scale.x = HAND_SIDE === 'left' ? -1 : 1;
    this.handSide.add(this.rig);
    if (this._wristLight) this.handSide.add(this._wristLight);
    this.scene.add(this.handSide);
  }

  _trackGeo(g) {
    this._ownedGeos.push(g);
    return g;
  }

  _trackMat(m) {
    this._ownedMats.push(m);
    return m;
  }

  _trackTex(t) {
    this._ownedTex.push(t);
    return t;
  }

  _setupLighting() {
    // Soft forest-sky top fill + warm specular key + subtle rim so obsidian bevels gleam
    const hemi = new THREE.HemisphereLight(0xd2e4d8, 0x161d19, 0.95);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.1);
    key.position.set(1.4, 2.4, 1.5);
    const rim = new THREE.DirectionalLight(0x88d4b8, 1.1);
    rim.position.set(-2.2, 1.0, -0.8);
    const wristLight = new THREE.PointLight(DEFAULT_GOLD, 1.15, 1.8, 1.8);
    wristLight.position.set(0.24, -0.22, -0.34);

    this.scene.add(hemi, key, rim, wristLight);
    this._wristLight = wristLight;
  }

  // ===========================================================================
  // PROCEDURAL TEXTURES (Dorsal Gold Arcane Sigil + 3D Wrist Rune Band)
  // ===========================================================================
  _buildTextures() {
    this._dorsalMaps = this._createDorsalSigilTextures();
    this._wristBandTex = this._createWristBandTexture(512, 96);
    this._sparkTex = this._createSoftSparkTexture(64);
    // Opaque-black-background copy of the rune strip, wrapping, for the GLB ring's emissive map
    this._customRingTex = this._trackTex(this._wristBandTex.clone());
    this._customRingTex.wrapS = THREE.RepeatWrapping;
    this._customRingTex.needsUpdate = true;
  }

  _createDorsalSigilTextures() {
    const size = 512;
    const colC = makeCanvas(size, size);
    const bumpC = makeCanvas(size, size);
    const emiC = makeCanvas(size, size);

    const cCtx = colC.getContext('2d');
    const bCtx = bumpC.getContext('2d');
    const eCtx = emiC.getContext('2d');

    // Forged matte charcoal-obsidian steel with subtle brushed patina
    const bg = cCtx.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0, '#25292e');
    bg.addColorStop(0.5, '#181b1f');
    bg.addColorStop(1, '#23272c');
    cCtx.fillStyle = bg;
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#888888';
    bCtx.fillRect(0, 0, size, size);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    // Subtle forged armor plate seams & rivets
    cCtx.strokeStyle = '#0c0e11';
    cCtx.lineWidth = 4;
    bCtx.strokeStyle = '#2a2a2a';
    bCtx.lineWidth = 5;
    for (const ctx of [cCtx, bCtx]) {
      ctx.beginPath();
      ctx.moveTo(96, 36); ctx.lineTo(132, size - 36);
      ctx.moveTo(size - 96, 36); ctx.lineTo(size - 132, size - 36);
      ctx.stroke();
    }

    // Intricate golden arcane sigil & vertical rune columns (matching reference)
    const drawSigil = (ctx, color, lw) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const cx = size * 0.5;
      const cy = size * 0.48;

      // Central spear-axis running from knuckles down to wrist arrow
      ctx.beginPath();
      ctx.moveTo(cx, 72);
      ctx.lineTo(cx, 438);
      ctx.stroke();

      // Wrist spearhead tip
      ctx.beginPath();
      ctx.moveTo(cx - 16, 412);
      ctx.lineTo(cx, 444);
      ctx.lineTo(cx + 16, 412);
      ctx.stroke();

      // Interlocking central arcane rings & crescent
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy - 18, 38, Math.PI * 0.15, Math.PI * 1.85);
      ctx.stroke();

      // Inner triangular alchemy crest
      ctx.beginPath();
      ctx.moveTo(cx, cy - 78);
      ctx.lineTo(cx + 52, cy + 16);
      ctx.lineTo(cx - 52, cy + 16);
      ctx.closePath();
      ctx.stroke();

      // Horizontal arcane crossbars below the ring
      ctx.beginPath();
      ctx.moveTo(cx - 46, cy + 44); ctx.lineTo(cx + 46, cy + 44);
      ctx.moveTo(cx - 32, cy + 68); ctx.lineTo(cx + 32, cy + 68);
      ctx.moveTo(cx - 22, cy + 92); ctx.lineTo(cx + 22, cy + 92);
      ctx.stroke();

      // Delicate side rune columns flanking the central crest
      const sideGlyphs = [
        [cx - 118, 130], [cx - 110, 188], [cx - 104, 248], [cx - 98, 306],
        [cx + 118, 130], [cx + 110, 188], [cx + 104, 248], [cx + 98, 306],
      ];
      for (let i = 0; i < sideGlyphs.length; i++) {
        const [gx, gy] = sideGlyphs[i];
        ctx.beginPath();
        if (i % 3 === 0) {
          ctx.moveTo(gx - 12, gy - 14); ctx.lineTo(gx + 10, gy); ctx.lineTo(gx - 10, gy + 14);
          ctx.moveTo(gx, gy - 16); ctx.lineTo(gx, gy + 16);
        } else if (i % 3 === 1) {
          ctx.moveTo(gx - 10, gy - 12); ctx.lineTo(gx + 12, gy - 12);
          ctx.moveTo(gx, gy - 12); ctx.lineTo(gx - 8, gy + 14);
          ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 12, gy + 12);
        } else {
          ctx.moveTo(gx, gy - 14); ctx.lineTo(gx + 10, gy); ctx.lineTo(gx, gy + 14); ctx.lineTo(gx - 10, gy);
          ctx.closePath();
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    drawSigil(bCtx, '#242424', 10);
    drawSigil(cCtx, '#ffe285', 6.5);
    eCtx.shadowColor = '#ffb92e';
    eCtx.shadowBlur = 16;
    drawSigil(eCtx, '#ffffff', 7.0);
    eCtx.shadowBlur = 0;
    drawSigil(eCtx, '#ffffff', 3.6);

    const map = this._trackTex(new THREE.CanvasTexture(colC));
    map.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = this._trackTex(new THREE.CanvasTexture(bumpC));
    bumpMap.colorSpace = THREE.NoColorSpace;
    const emissiveMap = this._trackTex(new THREE.CanvasTexture(emiC));
    emissiveMap.colorSpace = THREE.SRGBColorSpace;

    return { map, bumpMap, emissiveMap };
  }

  /**
   * Wide wrap-around glowing golden rune strip for the 3D tilted wrist halo band.
   */
  _createWristBandTexture(w, h) {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    // Subtle warm golden aura band
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0.0, 'rgba(255, 200, 75, 0.0)');
    vGrad.addColorStop(0.14, 'rgba(255, 214, 102, 0.85)');
    vGrad.addColorStop(0.5, 'rgba(255, 195, 68, 0.24)');
    vGrad.addColorStop(0.86, 'rgba(255, 214, 102, 0.85)');
    vGrad.addColorStop(1.0, 'rgba(255, 200, 75, 0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);

    // Crisp luminous top & bottom rim lines
    ctx.shadowColor = '#ffb728';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#fff5cc';
    ctx.fillRect(0, h * 0.14, w, 4);
    ctx.fillRect(0, h * 0.86 - 4, w, 4);

    // Ancient rune glyphs spaced cleanly around the full 360° circumference
    ctx.strokeStyle = '#fff7d6';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const count = 18;
    const step = w / count;
    const cy = h * 0.5;
    for (let i = 0; i < count; i++) {
      const x = i * step + step * 0.5;
      const g = i % 6;
      ctx.beginPath();
      if (g === 0) {
        ctx.moveTo(x - 6, cy - 16); ctx.lineTo(x + 7, cy - 4); ctx.lineTo(x - 6, cy + 16);
        ctx.moveTo(x - 6, cy - 16); ctx.lineTo(x - 6, cy + 16);
      } else if (g === 1) {
        ctx.moveTo(x, cy - 17); ctx.lineTo(x, cy + 17);
        ctx.moveTo(x - 8, cy - 6); ctx.lineTo(x + 8, cy - 14);
        ctx.moveTo(x - 7, cy + 8); ctx.lineTo(x + 7, cy + 2);
      } else if (g === 2) {
        ctx.moveTo(x, cy - 16); ctx.lineTo(x + 8, cy); ctx.lineTo(x, cy + 16); ctx.lineTo(x - 8, cy);
        ctx.closePath();
      } else if (g === 3) {
        ctx.moveTo(x - 7, cy + 16); ctx.lineTo(x, cy - 16); ctx.lineTo(x + 7, cy + 16);
        ctx.moveTo(x - 5, cy + 3); ctx.lineTo(x + 5, cy + 3);
      } else if (g === 4) {
        ctx.moveTo(x - 7, cy - 15); ctx.lineTo(x + 7, cy - 15);
        ctx.moveTo(x, cy - 15); ctx.lineTo(x, cy + 16);
        ctx.moveTo(x - 6, cy + 2); ctx.lineTo(x + 6, cy + 14);
      } else {
        ctx.moveTo(x - 6, cy - 15); ctx.lineTo(x - 6, cy + 15);
        ctx.moveTo(x + 6, cy - 15); ctx.lineTo(x + 6, cy + 15);
        ctx.moveTo(x - 6, cy); ctx.lineTo(x + 6, cy - 8);
      }
      ctx.stroke();
    }

    const tex = this._trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  /** Concentric golden rune circle (outer ring, glyph band, hexagram, inner ring). */
  _createPalmCircleTexture(size) {
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.translate(size / 2, size / 2);
    const R = size * 0.46;
    const stroke = (lw, fn) => {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 196, 70, 0.9)';
      ctx.shadowColor = '#ffb22e';
      ctx.shadowBlur = 8;
      ctx.lineWidth = lw;
      fn();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 250, 225, 0.95)';
      ctx.lineWidth = Math.max(1, lw * 0.4);
      fn();
      ctx.restore();
    };
    const circle = (r) => () => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); };
    stroke(3.2, circle(R));
    stroke(1.8, circle(R * 0.86));
    stroke(2.4, circle(R * 0.5));
    stroke(1.6, circle(R * 0.2));
    // Hexagram
    stroke(1.8, () => {
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 3; i++) {
          const a = (i / 3) * Math.PI * 2 + k * Math.PI / 3 - Math.PI / 2;
          const x = Math.cos(a) * R * 0.84, y = Math.sin(a) * R * 0.84;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    });
    // Glyph band between the two outer rings
    stroke(1.6, () => {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.translate(0, -R * 0.93);
        ctx.beginPath();
        const t = i % 4;
        if (t === 0) { ctx.moveTo(-3, -3); ctx.lineTo(3, 3); ctx.moveTo(3, -3); ctx.lineTo(-3, 3); }
        else if (t === 1) { ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.moveTo(-3, -1); ctx.lineTo(3, -1); }
        else if (t === 2) { ctx.arc(0, 0, 2.6, 0, Math.PI * 1.5); }
        else { ctx.moveTo(-3, 3); ctx.lineTo(0, -3); ctx.lineTo(3, 3); }
        ctx.stroke();
        ctx.restore();
      }
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createSoftSparkTexture(size) {
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const half = size * 0.5;
    const g = ctx.createRadialGradient(half, half, 1, half, half, half);
    g.addColorStop(0, 'rgba(255, 254, 240, 1.0)');
    g.addColorStop(0.30, 'rgba(255, 218, 108, 0.92)');
    g.addColorStop(0.68, 'rgba(255, 172, 38, 0.32)');
    g.addColorStop(1, 'rgba(255, 145, 18, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const tex = this._trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ===========================================================================
  // 1. SCULPTED OBSIDIAN GAUNTLET GEOMETRY (Tapered Plates + Leather Under-Glove)
  // ===========================================================================
  _buildGauntletMesh() {
    // Matte-metallic obsidian steel with sharp specular edge highlights
    const obsidianSteelMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0x20242a,
      roughness: 0.34,
      metalness: 0.72,
    }));

    // Dorsal hand plate with glowing gold arcane sigil
    const dorsalSigilMat = this._trackMat(new THREE.MeshStandardMaterial({
      map: this._dorsalMaps.map,
      bumpMap: this._dorsalMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.36,
      metalness: 0.68,
      emissive: new THREE.Color(DEFAULT_GOLD),
      emissiveMap: this._dorsalMaps.emissiveMap,
      emissiveIntensity: 1.85,
    }));
    this._dorsalMat = dorsalSigilMat;

    // Dark matte leather under-glove visible at joints & palm
    const leatherMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0x111215,
      roughness: 0.88,
      metalness: 0.08,
    }));

    // Antique dark-bronze wrist collar accent
    const bronzeCollarMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0x5c4b32,
      roughness: 0.42,
      metalness: 0.78,
    }));

    this.rig.add(this.proceduralPivot);
    this.proceduralPivot.add(this.handPivot);

    // --- Tapered Forearm Vambrace (extends cleanly off bottom-right edge) ---
    const vambraceGeo = this._trackGeo(new THREE.CylinderGeometry(0.044, 0.058, 0.36, 12));
    vambraceGeo.rotateX(Math.PI * 0.5);
    const vambrace = new THREE.Mesh(vambraceGeo, obsidianSteelMat);
    vambrace.position.set(0.0, -0.012, 0.21);
    this.handPivot.add(vambrace);

    const forePlateGeo = this._trackGeo(createTaperedPlateGeo(0.072, 0.062, 0.022, 0.018, 0.24));
    const forePlate = new THREE.Mesh(forePlateGeo, obsidianSteelMat);
    forePlate.position.set(0.0, 0.032, 0.19);
    this.handPivot.add(forePlate);

    // Sculpted bronze wrist cuff collar
    const collarGeo = this._trackGeo(new THREE.CylinderGeometry(0.049, 0.052, 0.032, 16));
    collarGeo.rotateX(Math.PI * 0.5);
    const collar = new THREE.Mesh(collarGeo, bronzeCollarMat);
    collar.position.set(0.0, -0.004, 0.052);
    this.handPivot.add(collar);

    // --- Anatomical Palm Core (matte leather under-glove) ---
    const palmCoreGeo = this._trackGeo(createTaperedPlateGeo(0.078, 0.094, 0.036, 0.030, 0.118));
    const palmCore = new THREE.Mesh(palmCoreGeo, leatherMat);
    palmCore.position.set(0.0, -0.002, -0.026);
    this.handPivot.add(palmCore);

    // --- Sculpted Obsidian Dorsal Armor Plate with Glowing Gold Arcane Sigil ---
    const dorsalGeo = this._trackGeo(createTaperedPlateGeo(0.080, 0.098, 0.018, 0.016, 0.114));
    const dorsalPlate = new THREE.Mesh(dorsalGeo, dorsalSigilMat);
    dorsalPlate.position.set(0.0, 0.019, -0.024);
    this.handPivot.add(dorsalPlate);

    // --- 4 Articulated Tapered Obsidian Fingers (3 phalanges each, natural curved poise) ---
    const fingerSpecs = [
      { x: -0.035, y: 0.009, z: -0.082, l1: 0.046, l2: 0.032, l3: 0.024, w: 0.018, spread:  0.07, curl: 0.24 }, // Index
      { x: -0.012, y: 0.012, z: -0.086, l1: 0.052, l2: 0.036, l3: 0.026, w: 0.019, spread:  0.01, curl: 0.30 }, // Middle
      { x:  0.012, y: 0.010, z: -0.083, l1: 0.048, l2: 0.033, l3: 0.024, w: 0.018, spread: -0.04, curl: 0.36 }, // Ring
      { x:  0.034, y: 0.006, z: -0.076, l1: 0.039, l2: 0.027, l3: 0.020, w: 0.015, spread: -0.10, curl: 0.42 }, // Pinky
    ];

    const jointGeo = this._trackGeo(new THREE.SphereGeometry(0.0095, 8, 6));
    const tipGeo = this._trackGeo(new THREE.ConeGeometry(0.0078, 1.0, 8));
    tipGeo.rotateX(-Math.PI * 0.5);

    for (let i = 0; i < fingerSpecs.length; i++) {
      const fs = fingerSpecs[i];
      const basePivot = new THREE.Group();
      basePivot.position.set(fs.x, fs.y, fs.z);
      basePivot.rotation.set(-fs.curl, fs.spread, 0);

      // Knuckle guard
      const knuckle = new THREE.Mesh(jointGeo, obsidianSteelMat);
      knuckle.scale.set(1.15, 0.95, 1.0);
      basePivot.add(knuckle);

      // Proximal phalanx (leather under-cylinder + overlapping tapered obsidian plate)
      const p1Geo = this._trackGeo(createTaperedPlateGeo(fs.w, fs.w * 0.86, fs.w * 0.88, fs.w * 0.78, fs.l1));
      const p1 = new THREE.Mesh(p1Geo, obsidianSteelMat);
      p1.position.set(0, 0.001, -fs.l1 * 0.5);
      basePivot.add(p1);

      const midPivot = new THREE.Group();
      midPivot.position.set(0, 0, -fs.l1);
      midPivot.rotation.x = -fs.curl * 1.15;

      const j2 = new THREE.Mesh(jointGeo, leatherMat);
      j2.scale.setScalar(0.82);
      midPivot.add(j2);

      const p2Geo = this._trackGeo(createTaperedPlateGeo(fs.w * 0.84, fs.w * 0.72, fs.w * 0.76, fs.w * 0.66, fs.l2));
      const p2 = new THREE.Mesh(p2Geo, obsidianSteelMat);
      p2.position.set(0, 0.001, -fs.l2 * 0.5);
      midPivot.add(p2);

      const tipPivot = new THREE.Group();
      tipPivot.position.set(0, 0, -fs.l2);
      tipPivot.rotation.x = -fs.curl * 0.85;

      const tip = new THREE.Mesh(tipGeo, leatherMat);
      tip.scale.set(fs.w * 46, fs.w * 42, fs.l3);
      tip.position.z = -fs.l3 * 0.45;
      tipPivot.add(tip);

      midPivot.add(tipPivot);
      basePivot.add(midPivot);
      this.handPivot.add(basePivot);

      this._fingerPivots.push({
        base: basePivot,
        mid: midPivot,
        tip: tipPivot,
        restCurl: fs.curl,
        spread: fs.spread,
      });
    }

    // --- Articulated Curved Obsidian Thumb (left side of right hand, matching reference) ---
    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(-0.048, -0.006, -0.018);
    thumbPivot.rotation.set(-0.18, 0.68, 0.28);

    const t1Geo = this._trackGeo(createTaperedPlateGeo(0.022, 0.018, 0.019, 0.016, 0.046));
    const t1 = new THREE.Mesh(t1Geo, obsidianSteelMat);
    t1.position.z = -0.023;
    thumbPivot.add(t1);

    const tMid = new THREE.Group();
    tMid.position.set(0, 0, -0.046);
    tMid.rotation.set(-0.28, -0.14, 0);

    const t2Geo = this._trackGeo(createTaperedPlateGeo(0.017, 0.012, 0.015, 0.011, 0.036));
    const t2 = new THREE.Mesh(t2Geo, leatherMat);
    t2.position.z = -0.018;
    tMid.add(t2);

    thumbPivot.add(tMid);
    this.handPivot.add(thumbPivot);
    this._thumbPivot = thumbPivot;
  }

  // ===========================================================================
  // 2. 3D TILTED FLOATING GOLDEN RUNE BAND AROUND WRIST (Matches Reference!)
  // ===========================================================================
  _buildWristRuneBand() {
    const bandGroup = new THREE.Group();
    bandGroup.position.set(0.0, -0.006, 0.068);
    // Iconic diagonal tilt around the obsidian wrist cuff
    bandGroup.rotation.set(0.32, -0.16, 0.24);

    // Open-ended 3D cylinder band so runes wrap cleanly around the wrist in true 3D
    const bandGeo = this._trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.034, 48, 1, true));
    bandGeo.rotateX(Math.PI * 0.5);

    const bandMat = this._trackMat(new THREE.MeshBasicMaterial({
      map: this._wristBandTex,
      color: new THREE.Color(DEFAULT_GOLD).multiplyScalar(1.75),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));

    const bandMesh = new THREE.Mesh(bandGeo, bandMat);
    bandGroup.add(bandMesh);

    this.rig.add(bandGroup);
    this._wristBandGroup = bandGroup;
    this._wristBandMesh = bandMesh;
  }

  // ===========================================================================
  // 3. CLEAN CAST / CHANNELING VFX (Hidden at Idle, Ignites Only When Casting/Holding)
  // ===========================================================================
  _buildCastVFX() {
    const orbGeo = this._trackGeo(new THREE.SphereGeometry(0.022, 14, 12));
    const orbMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfff4c8).multiplyScalar(2.0),
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
    }));
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(-0.022, -0.018, -0.14);
    this.rig.add(orb);
    this._castOrb = orb;

    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.055, 0.0026, 8, 36));
    const ringMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: new THREE.Color(DEFAULT_GOLD).multiplyScalar(1.75),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(-0.022, -0.018, -0.145);
    this.rig.add(ring);
    this._castRing = ring;

    // Razor-sharp rotating golden arcane magic circle hovering off the palm (hidden at idle)
    const circleTex = this._trackTex(this._createPalmCircleTexture(256));
    const circleMat = this._trackMat(new THREE.MeshBasicMaterial({
      map: circleTex,
      color: new THREE.Color(DEFAULT_GOLD).multiplyScalar(2.2),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    const circleHolder = new THREE.Group();
    circleHolder.position.set(-0.022, -0.018, -0.15);
    const circle = new THREE.Mesh(this._trackGeo(new THREE.PlaneGeometry(0.17, 0.17)), circleMat);
    circleHolder.add(circle);
    circleHolder.visible = false;
    this.rig.add(circleHolder);
    this._palmCircle = circleHolder;
    this._palmCircleDisc = circle;

    // Pooled forward spark stream on cast/hold
    const positions = new Float32Array(SPARK_COUNT * 3);
    for (let i = 0; i < SPARK_COUNT; i++) {
      this._sparkData.push({
        age: i / SPARK_COUNT,
        life: 0.42 + (i % 6) * 0.07,
        angle: (i * 2.39996) % (Math.PI * 2),
        radius: 0.014 + (i % 5) * 0.009,
      });
    }
    const sGeo = this._trackGeo(new THREE.BufferGeometry());
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    sGeo.setAttribute('position', posAttr);

    const sMat = this._trackMat(new THREE.PointsMaterial({
      map: this._sparkTex,
      color: new THREE.Color(DEFAULT_GOLD).multiplyScalar(1.8),
      size: 0.030,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    }));
    const pts = new THREE.Points(sGeo, sMat);
    pts.frustumCulled = false;
    pts.position.set(-0.022, -0.018, -0.14);
    this.rig.add(pts);

    this._sparkPoints = pts;
    this._sparkPosAttr = posAttr;
  }

  // ===========================================================================
  // PUBLIC API (Full Parity with RenderPipeline, GameEngine & PlayerController)
  // ===========================================================================
  render(renderer) {
    if (!renderer) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = prevAutoClear;
  }

  /**
   * Where the palm (cast orb) sits on screen, in normalized device coords of the viewmodel camera.
   * PlayerController uses it to start rift shots from the gauntlet instead of the eye.
   * @param {THREE.Vector2} out
   * @returns {boolean} false when there is no palm to aim from
   */
  getPalmNDC(out) {
    const palm = this._castOrb;
    if (!palm || !out) return false;
    this.scene.updateMatrixWorld();
    this.camera.updateMatrixWorld();
    palm.getWorldPosition(this._palmTmp || (this._palmTmp = new THREE.Vector3()));
    this._palmTmp.project(this.camera);
    if (!Number.isFinite(this._palmTmp.x) || !Number.isFinite(this._palmTmp.y)) return false;
    out.set(
      Math.max(-1, Math.min(1, this._palmTmp.x)),
      Math.max(-1, Math.min(1, this._palmTmp.y))
    );
    return true;
  }

  onResize(aspect) {
    if (!Number.isFinite(aspect) || aspect <= 0.1) return;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setEnvironment(envTexture) {
    this.scene.environment = envTexture || null;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = envTexture ? 0.72 : 1.0;
    }
  }

  setReducedMotion(enabled) {
    this._reducedMotion = Boolean(enabled);
  }

  /**
   * Mounts a sculpted GLB gauntlet (public/assets/models/rift_hand.glb) in place of the
   * procedural hand. The shipped Meshy-made gauntlet carries two primitives:
   *   - `RiftHand_Armor`: hand + cuff, TEXCOORD_0 maps the dorsal plate to the gold sigil
   *     (every other vertex sits at uv -1, which clamps to black = no glow).
   *   - `RiftHand_Ring`:  the floating wrist ring, uv.x wraps around it for scrolling runes.
   * The model is authored in its own space; `CUSTOM_MODEL_FRAME` describes it (wrist centre,
   * wrist->fingers axis, back-of-hand direction) so we can pose it exactly like the
   * procedural rig: fingers toward -Z, back of the hand toward +Y, wrist at the band.
   * Any other GLB still works: unknown materials just get the obsidian treatment.
   */
  setCustomModel(glbRoot) {
    if (!glbRoot || this._sheetGauntlet) return;
    const meshes = [];
    glbRoot.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
    if (meshes.length === 0) return;

    const F = CUSTOM_MODEL_FRAME;
    const axis = new THREE.Vector3().fromArray(F.axis).normalize();
    const dorsal = new THREE.Vector3().fromArray(F.dorsal).normalize();
    const zM = axis.clone().negate();
    const xM = new THREE.Vector3().crossVectors(dorsal, zM).normalize();
    const basis = new THREE.Matrix4().makeBasis(xM, dorsal, zM).transpose();

    const pivot = new THREE.Group();
    pivot.name = 'RiftHandCustomModel';
    const inner = new THREE.Group();
    inner.quaternion.setFromRotationMatrix(basis);
    inner.scale.setScalar(F.scale);
    // Wrist centre of the model lands where the procedural wrist band sits
    const wrist = new THREE.Vector3().fromArray(F.wrist);
    const off = wrist.clone().applyMatrix4(basis).multiplyScalar(F.scale);
    inner.position.set(F.mount[0] - off.x, F.mount[1] - off.y, F.mount[2] - off.z);
    pivot.add(inner);

    // Keep the sculpt's own painted textures (obsidian plates, bronze vambrace, azure core); the
    // glowing veins painted into the base colour become the charge-coloured emissive (see shader).
    const srcMat = Array.isArray(meshes[0].material) ? meshes[0].material[0] : meshes[0].material;
    const texturedSource = Boolean(srcMat?.map);
    this._customTextured = texturedSource;
    const armorMat = this._trackMat(texturedSource
      ? new THREE.MeshStandardMaterial({
        map: srcMat.map,
        normalMap: srcMat.normalMap || null,
        roughnessMap: srcMat.roughnessMap || null,
        metalnessMap: srcMat.metalnessMap || null,
        roughness: 1.0,
        metalness: 1.0,
        emissive: new THREE.Color(DEFAULT_GOLD),
        emissiveIntensity: 2.2,
        side: THREE.DoubleSide,
      })
      : new THREE.MeshStandardMaterial({
        color: 0x16191e,
        roughness: 0.34,
        metalness: 0.82,
        emissive: new THREE.Color(DEFAULT_GOLD),
        emissiveMap: this._dorsalMaps.emissiveMap,
        emissiveIntensity: 2.2,
        bumpMap: this._dorsalMaps.bumpMap,
        bumpScale: 0.6,
      }));
    const ringMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0xc99a3c,
      roughness: 0.26,
      metalness: 1.0,
      emissive: new THREE.Color(DEFAULT_GOLD),
      emissiveMap: this._customRingTex,
      emissiveIntensity: 1.3,
    }));
    this._customArmorMat = armorMat;
    // Rim aura: a fresnel glow along the gauntlet's silhouette in the charge colour, so the whole
    // hand reads as alive with magic, not only the sigil.
    this._rimUniforms = {
      uRimColor: { value: new THREE.Color(DEFAULT_GOLD) },
      uRimStrength: { value: 1.2 },
    };
    armorMat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimColor = this._rimUniforms.uRimColor;
      shader.uniforms.uRimStrength = this._rimUniforms.uRimStrength;
      // Textured sculpt: light only the painted glowing veins (saturated cyan/blue texels) with the
      // charge colour, so the gauntlet's core pulses in the colour of the rift it is about to cast.
      const veinGlow = texturedSource ? [
        'vec4 veinTex = texture2D( map, vMapUv );',
        'float vein = smoothstep( 0.10, 0.42, veinTex.b - max( veinTex.r, veinTex.g * 0.55 ) * 0.75 ) * smoothstep( 0.25, 0.6, veinTex.b );',
        'totalEmissiveRadiance = emissive * vein * 0.3;',
      ].join('\n') : '';
      // The sculpt's own short forearm is clipped below the wrist; the sheet's vambrace
      // (RiftVambrace.js) takes its place.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vArmY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvArmY = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;\nvarying float vArmY;`)
        .replace('#include <clipping_planes_fragment>', F.ownForearm ? '#include <clipping_planes_fragment>' : `#include <clipping_planes_fragment>\nif ( vArmY < ${ARM_CUT_Y.toFixed(4)} ) discard;`)
        .replace('#include <emissivemap_fragment>', [
          '#include <emissivemap_fragment>',
          veinGlow,
          'float vRim = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);',
          `totalEmissiveRadiance += uRimColor * pow(vRim, 4.0) * uRimStrength * ${texturedSource ? '0.08' : '1.0'};`,
        ].join('\n'));
    };
    armorMat.customProgramCacheKey = () => (texturedSource ? 'riftHandRimVeins' : 'riftHandRim') + (F.ownForearm ? '' : 'Arm');
    this._customRingMat = ringMat;

    for (let i = 0; i < meshes.length; i++) {
      const src = meshes[i];
      const name = (Array.isArray(src.material) ? src.material[0]?.name : src.material?.name) || '';
      const isRing = /ring/i.test(name);
      const m = new THREE.Mesh(src.geometry, isRing ? ringMat : armorMat);
      m.frustumCulled = false;
      if (F.mirrorX) m.scale.x = -1;
      inner.add(m);
      if (isRing) this._customRingMesh = m;
    }
    // Forearm from the Rift Hand sheet: verdigris bronze vambrace + sleeve, same model space
    // (built in the flipped hand's space, so it follows the hand's mirroring)
    if (!F.ownForearm) {
      const vambrace = buildRiftVambrace({
        geo: (g) => this._trackGeo(g),
        mat: (m) => this._trackMat(m),
        tex: (t) => this._trackTex(t),
      });
      if (!F.mirrorX) vambrace.scale.x = -1;
      inner.add(vambrace);
    } else if (F.sleeve) {
      // A dark sleeve from inside the model's own cuff on out of frame, so the arm never ends in
      // mid-air during the bigger moves.
      const [cx, cz, r, yTop] = F.sleeve;
      const sleeveGeo = this._trackGeo(new THREE.CylinderGeometry(r, r * 1.2, 2.6, 16, 1, true));
      sleeveGeo.translate(cx, yTop - 1.3, cz);
      const sleeve = new THREE.Mesh(sleeveGeo, this._trackMat(new THREE.MeshStandardMaterial({
        color: 0x1c1916, roughness: 0.92, metalness: 0.0,
      })));
      sleeve.frustumCulled = false;
      inner.add(sleeve);
    }

    // Palm centre (model space) drives where the cast orb, magic circle and sparks ignite
    const palm = new THREE.Vector3().fromArray(F.palm).applyMatrix4(basis).multiplyScalar(F.scale).add(inner.position);
    for (const o of [this._castOrb, this._castRing, this._sparkPoints]) {
      if (o) o.position.copy(palm);
    }
    if (this._palmCircle) {
      this._palmCircle.position.copy(palm);
      this._palmCircle.position.y -= 0.035;
      this._palmCircle.rotation.set(-Math.PI * 0.5, 0, 0);
    }
    // Sparks stream off the palm (rig -Y) instead of along the fingers
    if (this._sparkPoints) this._sparkPoints.rotation.set(-Math.PI * 0.5, 0, 0);
    if (this._castOrb) this._castOrb.position.y -= 0.03;

    // Hero framing for the sculpted gauntlet: back of the hand toward the camera, fingers
    // raised up-left, wrist ring low in the lower-right corner (matches the reference shot).
    this._idlePos.fromArray(F.idlePos);
    this._idleRot.set(F.idleRot[0], F.idleRot[1], F.idleRot[2], 'YXZ');
    this._channelPos.fromArray(F.channelPos);
    this._channelRot.set(F.channelRot[0], F.channelRot[1], F.channelRot[2], 'YXZ');

    if (this._customPivot) this.rig.remove(this._customPivot);
    this._customPivot = pivot;
    this._customModelAttached = true;
    this.proceduralPivot.visible = false;
    // Keep the living magic on the sculpted gauntlet: the glowing rune band floats just outside
    // the model's gold ring (same wrist centre, ring axis = rig Z), and motes orbit the hand.
    if (this._wristBandGroup) {
      this._wristBandGroup.visible = true;
      this._wristBandGroup.position.fromArray(F.mount);
      this._wristBandGroup.scale.set(1.15, 1.15, 0.62);
    }
    this._buildIdleMotes(pivot, F.mount);
    this.rig.add(pivot);
  }

  /**
   * Swaps in the Rift Gauntlet (Right Hand) from shon's 15 Dec sheets (RiftGauntlet.js): verdigris
   * bronze fingers, glowing diamond knuckle runes, crystal core, leather palm, carved stone
   * vambrace. Same place on screen and same poses as the sculpted GLB it replaces; its fingers
   * and thumb are real pivots, so the idle curl / cast splay animation drives them.
   */
  useSheetGauntlet() {
    const built = buildRiftGauntlet({
      geo: (g) => this._trackGeo(g),
      mat: (m) => this._trackMat(m),
      tex: (t) => this._trackTex(t),
    });
    const F = CUSTOM_MODEL_FRAME;
    const pivot = new THREE.Group();
    pivot.name = 'RiftHandSheetGauntlet';
    pivot.add(built.group);
    // Wrist lands where the sculpted gauntlet's wrist sat
    // (a touch larger than modelled, to fill the frame like the sculpt did)
    const k = 1.15;
    built.group.scale.setScalar(k);
    built.group.position.set(F.mount[0] - SHEET_WRIST[0] * k, F.mount[1] - SHEET_WRIST[1] * k, F.mount[2] - SHEET_WRIST[2] * k);

    this._fingerPivots = built.fingerPivots;
    this._thumbPivot = built.thumbPivot;
    this._sheetGlowMat = built.glowMat;
    this._sheetCrystalMat = built.crystalMat;
    this._customArmorMat = null;
    this._customRingMat = null;
    this._rimUniforms = null;
    this._customTextured = true;

    const palm = new THREE.Vector3().fromArray(SHEET_PALM).multiplyScalar(k).add(built.group.position);
    for (const o of [this._castOrb, this._castRing, this._sparkPoints]) {
      if (o) o.position.copy(palm);
    }
    if (this._palmCircle) {
      this._palmCircle.position.copy(palm);
      this._palmCircle.position.y -= 0.035;
      this._palmCircle.rotation.set(-Math.PI * 0.5, 0, 0);
    }
    if (this._sparkPoints) this._sparkPoints.rotation.set(-Math.PI * 0.5, 0, 0);
    if (this._castOrb) this._castOrb.position.y -= 0.03;

    this._idlePos.fromArray(F.idlePos);
    this._idleRot.set(F.idleRot[0], F.idleRot[1], F.idleRot[2], 'YXZ');
    this._channelPos.fromArray(F.channelPos);
    this._channelRot.set(F.channelRot[0], F.channelRot[1], F.channelRot[2], 'YXZ');

    if (this._customPivot) this.rig.remove(this._customPivot);
    this._customPivot = pivot;
    this._customModelAttached = true;
    this._sheetGauntlet = true;
    this.proceduralPivot.visible = false;
    if (this._wristBandGroup) {
      this._wristBandGroup.visible = true;
      this._wristBandGroup.position.fromArray(F.mount);
      this._wristBandGroup.scale.set(1.15, 1.15, 0.62);
    }
    this._buildIdleMotes(pivot, F.mount);
    this.rig.add(pivot);
  }

  /** Gold/accent motes that spiral around the gauntlet from wrist to fingertips, idle included. */
  _buildIdleMotes(parent, mount) {
    if (this._motePoints) {
      this._motePoints.parent?.remove(this._motePoints);
      this._motePoints = null;
    }
    this._moteData.length = 0;
    const positions = new Float32Array(MOTE_COUNT * 3);
    const colors = new Float32Array(MOTE_COUNT * 3);
    const gold = new THREE.Color(DEFAULT_GOLD);
    const pale = new THREE.Color(0xfff4c8);
    for (let i = 0; i < MOTE_COUNT; i++) {
      this._moteData.push({
        t: (i * 0.618034) % 1,
        speed: 0.10 + (i % 7) * 0.018,
        angle: (i * 2.39996) % (Math.PI * 2),
        spin: (i % 2 ? 1 : -1) * (0.9 + (i % 5) * 0.22),
        radius: 0.075 + (i % 6) * 0.011,
        flicker: i * 1.7,
      });
      const c = (i % 3 === 0) ? pale : gold;
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    const geo = this._trackGeo(new THREE.BufferGeometry());
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = this._trackMat(new THREE.PointsMaterial({
      map: this._sparkTex,
      vertexColors: true,
      size: 0.022,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    }));
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.position.fromArray(mount);
    parent.add(pts);
    this._motePoints = pts;
    this._motePosAttr = posAttr;
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    if (typeof palette.riftA === 'number') {
      this.activeColorHex = palette.riftA;
      this._targetAccent.setHex(palette.riftA);
    }
  }

  setHolding(isHolding) {
    this._isHolding = Boolean(isHolding);
  }

  setChanneling(isChanneling) {
    this._isChanneling = Boolean(isChanneling);
  }

  setAimingPortalable(isValid) {
    this._aimValid = Boolean(isValid);
  }

  /** Starts a signature move; a repeat of the same move restarts it. */
  playMove(name, sign = 1, power = 1) {
    const def = HAND_MOVES[name];
    if (!def) return;
    this.lastMove = name;
    let slot = this._moves.find((m) => m.name === name);
    if (!slot) {
      if (this._moves.length >= 4) this._moves.shift();
      slot = { name, def, t: 0, sign: 1, power: 1 };
      this._moves.push(slot);
    }
    slot.t = 0;
    slot.sign = sign >= 0 ? 1 : -1;
    slot.power = power;
    if (def.flash) this._castFlash = Math.max(this._castFlash, def.flash);
    // Any real action resets the idle fidget clock
    if (!name.startsWith('idle')) { this._stillTime = 0; this._nextFidget = 4.0; }
  }

  _sampleMoves(dt) {
    const out = this._moveOut;
    out.fill(0);
    this._moveShake = 0;
    for (let i = this._moves.length - 1; i >= 0; i--) {
      const m = this._moves[i];
      m.t += dt / m.def.dur;
      if (m.t >= 1) { this._moves.splice(i, 1); continue; }
      const keys = m.def.keys;
      let k = 1;
      while (k < keys.length - 1 && keys[k][0] < m.t) k++;
      const a = keys[k - 1];
      const b = keys[k];
      const f = smooth01(Math.min(1, Math.max(0, (m.t - a[0]) / Math.max(1e-4, b[0] - a[0]))));
      const g = m.power * (m.def.signed ? m.sign : 1);
      for (let j = 0; j < 6; j++) out[j] += (a[j + 1] + (b[j + 1] - a[j + 1]) * f) * (j >= 3 && m.def.signed ? g : m.power);
      if (m.def.shake) this._moveShake = Math.max(this._moveShake, m.def.shake * (1 - m.t) * m.power);
    }
  }

  /**
   * Which rift the next cast will make ('green'/'yellow' or palette keys). The whole gauntlet
   * (sigil, ring, rune band, motes, palm charge, light) shifts to that rift's colour.
   */
  setChargeColor(colorKey) {
    const key = RiftHand._isSecondary(colorKey) ? 'secondary' : 'primary';
    const pal = this._lastPalette || getActivePalette('default');
    const hex = key === 'secondary' ? (pal.riftB || DEFAULT_SOLAR) : (pal.riftA || DEFAULT_EMERALD);
    if (key !== this._chargeKey) this._chargeSwap = 1; // little flare when the colour changes
    this._chargeKey = key;
    this._targetCharge.setHex(hex);
  }

  static _isSecondary(colorKey) {
    return colorKey === 'secondary' || colorKey === 'yellow' || colorKey === 'orange' || colorKey === 'B' || colorKey === 'solar';
  }

  triggerCast(colorKey = 'primary') {
    this._castFlash = 1.0;
    this._resolveAccent(colorKey);
    // The cast itself always flashes in its own colour
    this._chargeColor.copy(this._targetAccent);
    this.playMove(RiftHand._isSecondary(colorKey) ? 'castSecondary' : 'castPrimary');
  }

  triggerFire(colorKey) {
    this.triggerCast(colorKey);
  }

  fire(colorKey) {
    this.triggerCast(colorKey);
  }

  triggerFizzle() {
    this._fizzleShake = 1.0;
    this.playMove('fizzle');
  }

  triggerGrab() {
    this._isHolding = true;
    this._interactPulse = 0.85;
    this.playMove('grab');
  }

  triggerRelease() {
    this._isHolding = false;
    this.playMove('release');
  }

  triggerJump() {
    this._jumpKick = 1.0;
    this.playMove('jump');
  }

  /** Footfall: tiny downward jolt, nudged toward the planted foot. */
  triggerStep(side = 1) {
    this._stepJolt = 1.0;
    this._stepSide = side >= 0 ? 1 : -1;
  }

  triggerLand(impact = 0.7) {
    const clamped = Math.max(0.2, Math.min(1.5, Number(impact) || 0.7));
    this._landDip = Math.max(this._landDip, clamped);
    this.playMove('land', 1, 0.55 + clamped * 0.3);
  }

  triggerInteractPulse() {
    this._interactPulse = 1.0;
    this._castFlash = Math.max(this._castFlash, 0.45);
    this.playMove('interact');
  }

  triggerPrismRotate(totalRotDelta = 0, isDiscreteStep = false) {
    const d = Number(totalRotDelta) || 0;
    const step = isDiscreteStep ? (d >= 0 ? 0.38 : -0.38) : Math.max(-0.45, Math.min(0.45, d * 1.2));
    this._prismTwist = Math.max(-0.5, Math.min(0.5, this._prismTwist + step));
    if (isDiscreteStep) {
      this._interactPulse = Math.max(this._interactPulse, 0.35);
      this.playMove('prismStep', d >= 0 ? 1 : -1);
    }
  }

  triggerTransit(colorKey = 'primary') {
    this._resolveAccent(colorKey);
    this._transitPulse = 1.0;
    this._castFlash = Math.max(this._castFlash, 0.85);
    this.playMove('transit');
  }

  triggerDamage() {
    this._damageKick = 1.0;
    this.playMove('damage');
  }

  triggerBloomStrike() {
    this._bloomKick = 1.0;
    this._damageKick = Math.max(this._damageKick, 0.72);
    this.playMove('bloomStrike');
  }

  update(dt, arg1 = 0, arg2 = true, arg3 = false, arg4 = null, arg5 = null) {
    const safeDt = Math.min(0.05, Math.max(0.0001, Number(dt) || 0.016));
    this._elapsed += safeDt;

    let moveSpeed = 0;
    let isGrounded = true;
    let isHolding = this._isHolding;
    let reducedMotion = this._reducedMotion;
    let strafe = 0;
    let forward = 0;
    let swayIn = 0;
    let swayInY = 0;
    let velY = 0;
    let inAether = false;
    let bobAmpIn = null;

    if (arg1 && typeof arg1 === 'object') {
      moveSpeed = Number(arg1.speed ?? arg1.moveSpeed ?? 0);
      strafe = Number(arg1.strafe) || 0;
      forward = Number(arg1.forward) || 0;
      swayIn = Number(arg1.swayX) || 0;
      swayInY = Number(arg1.swayY) || 0;
      velY = Number(arg1.velY) || 0;
      inAether = Boolean(arg1.inAether);
      if (Number.isFinite(arg1.stridePhase)) this._stridePhase = arg1.stridePhase;
      if (Number.isFinite(arg1.bobAmp)) bobAmpIn = arg1.bobAmp;
      isGrounded = arg1.grounded !== undefined ? Boolean(arg1.grounded) : true;
      if (arg1.holding !== undefined || arg1.isHolding !== undefined) {
        isHolding = Boolean(arg1.holding ?? arg1.isHolding);
      }
      if (arg1.reducedMotion !== undefined) reducedMotion = Boolean(arg1.reducedMotion);
      if (arg1.aimValid !== undefined) this._aimValid = Boolean(arg1.aimValid);
      if (arg1.activeColor) this._resolveAccent(arg1.activeColor);
    } else {
      moveSpeed = Number(arg1) || 0;
      if (typeof arg2 === 'boolean') isGrounded = arg2;
      if (typeof arg3 === 'boolean') isHolding = arg3;
      if (arg4) this._resolveAccent(arg4);
      if (typeof arg5 === 'boolean') reducedMotion = arg5;
    }

    this._isHolding = isHolding;
    this._reducedMotion = reducedMotion;

    // Decay transient impulses
    this._recoil = Math.max(0, this._recoil - safeDt * 3.8);
    this._castFlash = Math.max(0, this._castFlash - safeDt * 1.55);
    this._fizzleShake = Math.max(0, this._fizzleShake - safeDt * 4.5);
    this._jumpKick = Math.max(0, this._jumpKick - safeDt * 4.2);
    this._landDip = Math.max(0, this._landDip - safeDt * 5.0);
    this._damageKick = Math.max(0, this._damageKick - safeDt * 3.4);
    this._bloomKick = Math.max(0, this._bloomKick - safeDt * 3.0);
    this._transitPulse = Math.max(0, this._transitPulse - safeDt * 2.2);
    this._interactPulse = Math.max(0, this._interactPulse - safeDt * 3.6);
    this._prismTwist *= Math.max(0, 1.0 - safeDt * 7.0);

    const wantChannel = (this._isHolding || this._isChanneling || this._castFlash > 0.14) ? 1.0 : 0.0;
    this._channelBlend += (wantChannel - this._channelBlend) * Math.min(1, safeDt * 7.5);
    const cSmooth = this._channelBlend * this._channelBlend * (3 - 2 * this._channelBlend);
    const motionScale = reducedMotion ? 0.28 : 1.0;

    const movingFactor = isGrounded ? Math.min(1, moveSpeed / 6.2) : 0;
    this._bobBlend += ((bobAmpIn ?? movingFactor) - this._bobBlend) * Math.min(1, safeDt * 8.0);
    this._walkPhase += safeDt * (3.2 + movingFactor * 6.8);

    // Figure-eight walk sway locked to the camera's footfalls when the controller supplies a stride phase
    const ph = this._stridePhase ?? this._walkPhase;
    const bobX = (this._stridePhase !== null ? Math.sin(ph) * 0.011 : Math.cos(ph) * 0.009) * this._bobBlend * motionScale;
    const bobY = (this._stridePhase !== null ? (0.5 + 0.5 * Math.cos(ph * 2.0)) * 0.012 : Math.abs(Math.sin(ph)) * 0.011) * this._bobBlend * motionScale;
    const breatheY = Math.sin(this._elapsed * 1.75) * 0.0038 * motionScale;
    const breatheRot = Math.sin(this._elapsed * 1.75 - 0.6) * 0.012 * motionScale;

    // Look sway: the gauntlet lags behind mouse turns on a soft spring, then settles
    const kS = 110;
    const cS = 2 * Math.sqrt(kS) * 0.62;
    this._swayVX += -swayIn * 9.0;
    this._swayVY += swayInY * 9.0;
    this._swayVX += (-kS * this._swayX - cS * this._swayVX) * safeDt;
    this._swayVY += (-kS * this._swayY - cS * this._swayVY) * safeDt;
    this._swayX = Math.max(-0.045, Math.min(0.045, this._swayX + this._swayVX * safeDt));
    this._swayY = Math.max(-0.035, Math.min(0.035, this._swayY + this._swayVY * safeDt));

    // Lean against strafing, rise with the fall (inertia), pull in when running forward, float in Aether
    const blendK = Math.min(1, safeDt * 7.0);
    this._strafeLean += (strafe - this._strafeLean) * blendK;
    const liftTarget = isGrounded ? 0 : Math.max(-0.022, Math.min(0.03, -velY * 0.0024));
    this._fallLift += (liftTarget - this._fallLift) * Math.min(1, safeDt * 6.0);
    this._pushBack += ((isGrounded ? Math.max(0, forward) * this._bobBlend : 0) - this._pushBack) * blendK;
    this._aetherBlend += ((inAether ? 1 : 0) - this._aetherBlend) * Math.min(1, safeDt * 3.0);
    this._stepJolt = Math.max(0, this._stepJolt - safeDt * 8.0);

    // After a few seconds of stillness the gauntlet "breathes" a flare of gold every ~6 s
    this._stillTime = this._bobBlend < 0.05 && !this._isHolding ? this._stillTime + safeDt : 0;
    if (this._stillTime === 0) this._nextFidget = Math.min(this._nextFidget, 4.0);
    if (this._stillTime > this._nextFidget && this._moves.length === 0) {
      // Cycle the fidgets so standing still never repeats the same move twice in a row
      this.playMove(IDLE_FIDGETS[this._fidgetIndex % IDLE_FIDGETS.length]);
      this._fidgetIndex++;
      this._nextFidget = this._stillTime + 5.5 + (this._fidgetIndex % 3) * 1.5;
    }
    const fidget = this._moves.find((m) => m.name === 'idleSpark' || m.name === 'idleInspect');
    this._idleFlare = fidget ? Math.sin(Math.min(1, fidget.t) * Math.PI) : 0;
    this._sampleMoves(safeDt);

    const ms = motionScale;
    const liveX = (this._swayX - this._strafeLean * 0.012 + this._stepSide * this._stepJolt * 0.003) * ms;
    const liveY = (this._swayY - this._stepJolt * 0.007 + this._fallLift - this._pushBack * 0.006
      + Math.sin(this._elapsed * 2.1) * 0.010 * this._aetherBlend) * ms;
    const liveZ = this._pushBack * 0.014 * ms;
    // Never perfectly still: slow layered drift, like a real arm holding itself up
    const e = this._elapsed;
    const driftX = (Math.sin(e * 0.73) * 0.004 + Math.sin(e * 1.91 + 0.4) * 0.0015) * ms;
    const driftY = (Math.sin(e * 0.57 + 1.1) * 0.004 + Math.sin(e * 2.3) * 0.001) * ms;
    const driftR = (Math.sin(e * 0.49 + 2.0) * 0.035 + Math.sin(e * 1.37) * 0.012) * ms;
    const shakeAmt = Math.max(this._moveShake, this._fizzleShake * 0.6);
    const fizzleX = shakeAmt > 0.01 ? Math.sin(this._elapsed * 58.0) * 0.012 * shakeAmt * motionScale : 0;
    const fizzleR = shakeAmt > 0.01 ? Math.sin(this._elapsed * 47.0 + 1.3) * 0.06 * shakeAmt * motionScale : 0;
    const hitJolt = Math.max(this._damageKick, this._bloomKick);
    const mv = this._moveOut;

    this.rig.position.lerpVectors(this._idlePos, this._channelPos, cSmooth);
    this.rig.position.x += bobX + fizzleX + liveX + driftX + mv[0] * motionScale;
    this.rig.position.y += breatheY - bobY + liveY + driftY + mv[1] * motionScale;
    this.rig.position.z += liveZ + mv[2] * motionScale;

    this.rig.rotation.set(
      this._idleRot.x + (this._channelRot.x - this._idleRot.x) * cSmooth + mv[3] * motionScale
        + breatheRot - this._swayY * 1.4 * ms + this._fallLift * 1.6 * ms,
      this._idleRot.y + (this._channelRot.y - this._idleRot.y) * cSmooth + this._swayX * 2.2 * ms + mv[4] * motionScale + driftR * 0.5,
      this._idleRot.z + (this._channelRot.z - this._idleRot.z) * cSmooth - bobX * 1.2 + this._prismTwist * motionScale + mv[5] * motionScale + fizzleR + driftR
        + (this._strafeLean * 0.07 + this._swayX * 1.1 + Math.sin(this._elapsed * 1.6) * 0.05 * this._aetherBlend) * ms,
      'YXZ'
    );

    // Subtle finger articulation (natural curled poise at idle, splays open on cast/hold)
    for (let i = 0; i < this._fingerPivots.length; i++) {
      const f = this._fingerPivots[i];
      const curl = f.restCurl * (1.0 - cSmooth * 0.65) - this._castFlash * 0.08;
      f.base.rotation.x = -curl;
      f.base.rotation.y = f.spread * (1.0 + cSmooth * 0.6);
      f.mid.rotation.x = -curl * 1.1;
      f.tip.rotation.x = -curl * 0.8;
    }

    // Continuously rotate the 3D tilted golden wrist rune band
    const spinBoost = 1.0 + cSmooth * 1.8 + this._castFlash * 3.0 + this._transitPulse * 3.5 + this._idleFlare * 2.0 + this._bobBlend * 0.6;
    if (this._wristBandTex && this._wristBandGroup) {
      this._wristBandTex.offset.x = (this._wristBandTex.offset.x + safeDt * 0.14 * spinBoost) % 1;
      if (this._customModelAttached) {
        // Hover around the gauntlet ring with a slow precessing wobble so it reads as floating magic
        this._wristBandGroup.rotation.set(
          Math.sin(this._elapsed * 1.3) * 0.09 * motionScale,
          Math.cos(this._elapsed * 1.1) * 0.07 * motionScale,
          0
        );
        const bandPulse = 0.72 + 0.22 * Math.sin(this._elapsed * 2.6) + cSmooth * 0.25 + this._castFlash * 0.4;
        if (this._wristBandMesh) this._wristBandMesh.material.opacity = Math.min(1, bandPulse);
      } else {
        this._wristBandGroup.rotation.x = 0.32 + Math.sin(this._elapsed * 1.5) * 0.04 * motionScale;
      }
    }

    // ---- Charge colour & living glow ----
    this._chargeColor.lerp(this._targetCharge, Math.min(1, safeDt * 5.0));
    this._chargeSwap = Math.max(0, this._chargeSwap - safeDt * 2.5);
    // Heartbeat: a soft double pulse every ~1.5 s, faster while channelling
    const beatT = (this._elapsed * (0.68 + cSmooth * 0.4)) % 1;
    const heart = Math.exp(-Math.pow((beatT - 0.08) / 0.05, 2)) + 0.6 * Math.exp(-Math.pow((beatT - 0.24) / 0.05, 2));
    const glowBoost = heart * 0.6 + this._chargeSwap * 1.5;
    const chargeMix = 0.78;
    if (this._customArmorMat) {
      this._customArmorMat.emissive.copy(this._goldColor).lerp(this._chargeColor, chargeMix);
    }
    if (this._rimUniforms) {
      this._rimUniforms.uRimColor.value.copy(this._chargeColor);
      this._rimUniforms.uRimStrength.value = 0.55 + glowBoost * 0.45 + cSmooth * 0.5 + this._castFlash * 1.6 + this._transitPulse * 1.0;
    }
    if (this._customRingMat) {
      this._customRingMat.emissive.copy(this._goldColor).lerp(this._chargeColor, 0.55);
    }
    if (this._wristBandMesh) {
      this._wristBandMesh.material.color.copy(this._goldColor).lerp(this._chargeColor, 0.7).multiplyScalar(2.0 + glowBoost * 0.6);
    }
    this._tmpColor2.copy(this._white).lerp(this._chargeColor, 0.65);
    if (this._motePoints) this._motePoints.material.color.copy(this._tmpColor2).multiplyScalar(1.3);
    if (this._castOrb) this._castOrb.material.color.copy(this._chargeColor).lerp(this._white, 0.35).multiplyScalar(2.4);
    if (this._castRing) this._castRing.material.color.copy(this._chargeColor).multiplyScalar(2.0);
    if (this._palmCircleDisc) this._palmCircleDisc.material.color.copy(this._chargeColor).lerp(this._goldColor, 0.25).multiplyScalar(2.2);
    if (this._sparkPoints) this._sparkPoints.material.color.copy(this._chargeColor).lerp(this._white, 0.2).multiplyScalar(2.0);

    if (this._customModelAttached) {
      if (this._customRingTex) {
        this._customRingTex.offset.x = (this._customRingTex.offset.x + safeDt * 0.22 * spinBoost) % 1;
      }
      if (this._customArmorMat) {
        const sigilBreath = 0.55 * (0.5 + 0.5 * Math.sin(this._elapsed * 2.1));
        this._customArmorMat.emissiveIntensity = 2.7 + sigilBreath + glowBoost + (this._aimValid ? 0.6 : 0) + cSmooth * 0.9 + this._castFlash * 1.8 + this._idleFlare * 1.3;
      }
      if (this._customRingMat) {
        this._customRingMat.emissiveIntensity = 1.9 + 0.35 * Math.sin(this._elapsed * 2.6 + 1.2) + glowBoost * 0.8 + cSmooth * 1.0 + this._castFlash * 1.8 + this._transitPulse * 1.5;
      }
    }

    // Sheet gauntlet: knuckle runes and crystal core glow in the colour of the rift about to be cast
    if (this._sheetGlowMat) {
      const breath = 0.35 * (0.5 + 0.5 * Math.sin(this._elapsed * 2.1));
      this._sheetGlowMat.emissive.copy(this._chargeColor);
      this._sheetGlowMat.emissiveIntensity = 0.55 + breath * 0.6 + glowBoost * 0.35 + (this._aimValid ? 0.2 : 0) + cSmooth * 0.5 + this._castFlash * 1.2 + this._idleFlare * 0.6;
    }
    if (this._sheetCrystalMat) {
      this._sheetCrystalMat.emissive.copy(this._white).lerp(this._chargeColor, 0.55);
      this._sheetCrystalMat.emissiveIntensity = 0.3 + glowBoost * 0.3 + cSmooth * 0.6 + this._castFlash * 1.4;
    }

    // Pulse dorsal gold sigil brighter on cast / aiming at Moonstone
    if (this._dorsalMat) {
      this._dorsalMat.emissiveIntensity = 1.75 + (this._aimValid ? 0.35 : 0) + cSmooth * 0.55 + this._castFlash * 1.1;
    }

    this._accentColor.lerp(this._targetAccent, Math.min(1, safeDt * 8.0));
    const activePower = Math.max(cSmooth, this._castFlash, this._transitPulse * 0.85);
    // The sculpted gauntlet always carries a faint living charge in the palm
    const idleCharge = this._customModelAttached ? 0.36 + 0.1 * Math.sin(this._elapsed * 3.1) + heart * 0.12 : 0;
    const orbPower = Math.max(activePower, idleCharge);

    // Cast orb & ring stay invisible at idle and ignite cleanly on cast/hold
    if (this._castOrb && this._castRing) {
      const vis = orbPower > 0.02;
      this._castOrb.visible = vis;
      this._castRing.visible = activePower > 0.02;
      if (vis) {
        const pulse = 1.0 + Math.sin(this._elapsed * 7.0) * 0.12 + this._castFlash * 0.35;
        this._castOrb.scale.setScalar((0.35 + orbPower * 0.85) * pulse);
        this._castOrb.material.opacity = orbPower * 0.92;
        this._castRing.scale.setScalar(0.55 + activePower * 0.65 + this._castFlash * 0.2);
        this._castRing.material.opacity = activePower * 0.85;
        this._castRing.rotation.z -= safeDt * 2.4;
      }
    }

    if (this._palmCircle) {
      const vis = activePower > 0.03;
      this._palmCircle.visible = vis;
      if (vis) {
        const open = Math.min(1, activePower * 1.25);
        const s = (0.55 + open * 0.55 + this._castFlash * 0.25) * (reducedMotion ? 1.0 : 1.0 + Math.sin(this._elapsed * 5.0) * 0.03);
        this._palmCircle.scale.setScalar(s);
        this._palmCircleDisc.rotation.z += safeDt * (1.2 + this._castFlash * 5.0) * (reducedMotion ? 0.35 : 1.0);
        this._palmCircleDisc.material.opacity = Math.min(1, open * 0.95);
      }
    }

    if (this._wristLight) {
      // The sculpted gauntlet is metallic and close to this light: keep it a subtle gold rim so the
      // obsidian armor does not read as solid gold in dark zones.
      // The painted Meshy gauntlet carries its own colour: only a faint charge light at rest,
      // flaring on casts, so its obsidian and bronze are not washed rift-green.
      this._wristLight.intensity = this._customTextured
        ? 0.08 + glowBoost * 0.08 + activePower * 0.7 + this._castFlash * 1.2 + hitJolt * 1.0
        : this._customModelAttached
        ? 0.7 + glowBoost * 0.5 + activePower * 1.1 + this._castFlash * 1.4 + hitJolt * 1.2
        : 1.05 + activePower * 1.6 + this._castFlash * 1.2 + hitJolt * 1.4;
      this._tmpColor.copy(this._chargeColor).lerp(this._goldColor, 0.3);
      if (hitJolt > 0.02) this._tmpColor.lerp(this._damageColor, Math.min(1, hitJolt * 0.85));
      this._wristLight.color.copy(this._tmpColor);
    }

    if (this._sparkPoints && this._sparkPosAttr) {
      const sparkAlpha = Math.max(0, Math.min(1, Math.max(activePower * 0.92, idleCharge * 1.4)));
      this._sparkPoints.material.opacity = sparkAlpha;
      this._sparkPoints.visible = sparkAlpha > 0.02;

      if (sparkAlpha > 0.02) {
        const arr = this._sparkPosAttr.array;
        for (let i = 0; i < SPARK_COUNT; i++) {
          const sp = this._sparkData[i];
          sp.age += safeDt * (0.9 + activePower * 1.5 + this._castFlash * 2.2);
          if (sp.age >= sp.life) sp.age -= sp.life;
          const t = sp.age / sp.life;
          const swirl = sp.angle + t * 4.0 + this._elapsed * 1.5;
          const spread = sp.radius * (1.0 + t * 1.4) * (1.0 - t * 0.35);
          arr[i * 3] = Math.cos(swirl) * spread;
          arr[i * 3 + 1] = Math.sin(swirl) * spread;
          arr[i * 3 + 2] = -t * (0.44 + this._castFlash * 0.30);
        }
        this._sparkPosAttr.needsUpdate = true;
      }
    }

    if (this._motePoints && this._motePosAttr) {
      const arr = this._motePosAttr.array;
      const rate = (reducedMotion ? 0.35 : 1.0) * (1.0 + cSmooth * 1.6 + this._castFlash * 2.5 + this._transitPulse * 2.0 + this._idleFlare * 1.5 + this._bobBlend * 0.8);
      for (let i = 0; i < MOTE_COUNT; i++) {
        const m = this._moteData[i];
        m.t += safeDt * m.speed * rate;
        if (m.t >= 1) m.t -= 1;
        m.angle += safeDt * m.spin * rate;
        // Spiral from just behind the wrist (+Z) up past the knuckles (-Z), widening then tucking in
        const along = m.t;
        const r = m.radius * (0.85 + Math.sin(along * Math.PI) * 0.45) * (1.0 + cSmooth * 0.25);
        arr[i * 3] = Math.cos(m.angle) * r;
        arr[i * 3 + 1] = Math.sin(m.angle) * r + 0.02;
        arr[i * 3 + 2] = 0.05 - along * 0.30;
      }
      this._motePosAttr.needsUpdate = true;
      this._motePoints.material.opacity = Math.min(1, 0.7 + 0.15 * Math.sin(this._elapsed * 4.3) + cSmooth * 0.3);
      this._motePoints.material.size = 0.020 + cSmooth * 0.006 + this._castFlash * 0.01;
    }
  }

  _resolveAccent(colorKey) {
    const pal = this._lastPalette || getActivePalette('default');
    let hex = pal.riftA || DEFAULT_EMERALD;
    if (typeof colorKey === 'number') {
      hex = colorKey;
    } else if (colorKey === 'secondary' || colorKey === 'yellow' || colorKey === 'orange' || colorKey === 'B') {
      hex = pal.riftB || DEFAULT_SOLAR;
    }
    this.activeColorHex = hex;
    this._targetAccent.setHex(hex);
  }

  dispose() {
    for (let i = 0; i < this._ownedGeos.length; i++) this._ownedGeos[i].dispose();
    for (let i = 0; i < this._ownedMats.length; i++) this._ownedMats[i].dispose();
    for (let i = 0; i < this._ownedTex.length; i++) this._ownedTex[i].dispose();
    this._ownedGeos.length = 0;
    this._ownedMats.length = 0;
    this._ownedTex.length = 0;
    this._fingerPivots.length = 0;
    this._sparkData.length = 0;
    this._moteData.length = 0;
    this._motePoints = null;
    this._motePosAttr = null;
    this._dorsalMat = null;
  }
}
