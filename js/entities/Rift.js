import * as THREE from 'three';
import { Entity } from './Entity.js';
import { PHYSICS, COLORS, getActivePalette } from '../core/Constants.js';

const DEFAULT_HALF_W = PHYSICS?.RIFT_HALF_W ?? 0.8;
const DEFAULT_HALF_H = PHYSICS?.RIFT_HALF_H ?? 1.2;
const FLING_COMPENSATION = PHYSICS?.RIFT_FLING_COMPENSATION ?? 1.18;
const MAX_FLING_SPEED = 30.0;
const TRANSIT_COOLDOWN_MS = 280;
const DEFAULT_GOLD = 0xffcf58;

// Per-body transit timestamps so cooldown never drifts across different entity classes
const _lastTransitMs = new WeakMap();

// =============================================================================
// NaN-SAFE GLSL LAYERED PORTAL VORTEX + LIVE SEE-THROUGH SHADER
// =============================================================================
const RIFT_SURFACE_VERTEX = `
  varying vec2 vUv;
  varying vec4 vClipPos;

  void main() {
    vUv = uv;
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vClipPos = clip;
    gl_Position = clip;
  }
`;

const RIFT_SURFACE_FRAGMENT = `
  uniform sampler2D tPortal;
  uniform float uLinked;
  uniform float uTime;
  uniform float uOpen;
  uniform float uProximity;
  uniform float uLinearOutput;
  uniform float uPortalIsHdr;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorAccent;
  uniform vec3 uGoldColor;
  varying vec2 vUv;
  varying vec4 vClipPos;

  float safePow(float b, float e) {
    return pow(max(b, 0.0001), e);
  }

  // Signed-safe square: safePow() clamps negative bases to ~0, which turned every
  // exp(-(r - k)^2) ring falloff into exp(0) = 1 inside the ring and washed the
  // whole aperture out to white. Gaussian bands must square the signed distance.
  float sq(float x) {
    return x * x;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x);
    float speed = 1.0 + uProximity * 1.45;
    float t = uTime * speed;

    // Multi-arm logarithmic spiral plasma vortex
    float swirlA = sin(ang * 5.0 - r * 11.5 + t * 5.2) * 0.5 + 0.5;
    float swirlB = cos(ang * 3.0 + r * 8.2 - t * 3.6) * 0.5 + 0.5;
    float swirlC = sin(ang * 8.0 - safePow(r, 0.72) * 14.0 + t * 7.4) * 0.5 + 0.5;

    // Crisp radial white-hot inner sparks whipping around the rim as player approaches
    float sparkBand = exp(-sq((r - 0.95) * 24.0));
    float sparkArc = safePow(0.5 + 0.5 * sin(ang * 14.0 - t * 9.5 + r * 6.0), 6.0);
    float fineFlicker = hash21(vec2(floor(ang * 10.0), floor(t * 14.0))) * 0.35 + 0.65;
    float rimSparks = sparkBand * sparkArc * fineFlicker * (0.75 + uProximity * 1.15);

    // Keep linked portal center crystal-clear; frame outer rim with swirling plasma
    float rimMask = smoothstep(0.885, 0.985, r);
    float edgeRing = exp(-sq((r - 0.955) * 22.0));
    float innerFade = smoothstep(1.0, 0.93, r);

    vec3 plasmaCol = mix(uColorPrimary, uColorAccent, swirlB * 0.55 + swirlC * 0.25);
    plasmaCol = mix(plasmaCol, uGoldColor, swirlA * rimMask * 0.48);

    // Unlinked: deep obsidian-emerald core ringed by luminous swirling plasma arms
    vec3 deepCore = uColorPrimary * 0.09 + vec3(0.012, 0.028, 0.026);
    float coreSpiral = (swirlA * 0.55 + swirlC * 0.45) * smoothstep(0.08, 0.92, r);
    vec3 unlinkedCol = mix(deepCore, plasmaCol * 1.45, coreSpiral * 0.82);
    unlinkedCol += vec3(0.96, 1.0, 0.98) * exp(-r * r * 6.5) * 0.28 * (0.7 + 0.3 * sin(t * 4.0));

    // Linked: live oblique-clipped destination texture with subtle edge plasma refraction
    vec2 screenUv = (vClipPos.xy / max(vClipPos.w, 0.0001)) * 0.5 + 0.5;
    vec2 warpOff = vec2(cos(ang + t * 3.0), sin(ang + t * 3.0)) * (0.0035 * rimMask * (1.0 + uProximity * 0.5));
    vec2 sampleUv = clamp(screenUv + warpOff, vec2(0.002), vec2(0.998));
    vec3 rawLiveCol = texture2D(tPortal, sampleUv).rgb;

    float alpha = innerFade * clamp(uOpen, 0.0, 1.0);
    if (alpha < 0.01) discard;

    // Performance direct-sRGB path when portal RT is already tone-mapped sRGB (avoid double tonemapping)
    if (uLinearOutput < 0.5 && uLinked > 0.5 && uPortalIsHdr < 0.5) {
      vec3 plasmaSrgb = pow(clamp(plasmaCol * 1.15, vec3(0.0), vec3(1.0)), vec3(1.0 / 2.2));
      vec3 rimAdd = mix(plasmaCol, uGoldColor, 0.42) * edgeRing * (0.9 + uProximity * 0.4)
                  + vec3(1.0, 0.98, 0.92) * rimSparks * 0.6;
      // No pow() lift here: it turned faint glow tails into a milky veil over the live view
      vec3 rimAddSrgb = clamp(rimAdd, vec3(0.0), vec3(1.0));
      vec3 outSrgb = mix(rawLiveCol, plasmaSrgb, rimMask * (0.6 + swirlA * 0.3)) + rimAddSrgb;
      gl_FragColor = vec4(clamp(outSrgb, vec3(0.0), vec3(1.0)), alpha);
      return;
    }

    // Linear HDR blending path (decode sRGB RT only if feeding a linear composer)
    vec3 liveCol = (uPortalIsHdr < 0.5 && uLinearOutput > 0.5)
      ? pow(max(rawLiveCol, vec3(0.0001)), vec3(2.2))
      : rawLiveCol;

    vec3 linkedCol = mix(liveCol, plasmaCol * 1.55, rimMask * (0.55 + swirlA * 0.35));
    vec3 finalCol = mix(unlinkedCol, linkedCol, clamp(uLinked, 0.0, 1.0));
    finalCol += mix(plasmaCol, uGoldColor, 0.42) * edgeRing * (1.35 + uProximity * 0.55);
    finalCol += vec3(1.0, 0.98, 0.92) * rimSparks * 1.65;

    gl_FragColor = vec4(finalCol, alpha);
    if (uLinearOutput < 0.5) {
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  }
`;

// =============================================================================
// LIGHTWEIGHT SCREEN-SPACE CROSSING BURST OVERLAY (Shared Singleton, Reduced-Motion Safe)
// =============================================================================
class RiftCrossingOverlay {
  static _instance = null;

  static get() {
    if (!this._instance && typeof document !== 'undefined') {
      this._instance = new RiftCrossingOverlay();
    }
    return this._instance;
  }

  constructor() {
    this._styleEl = null;
    this._root = null;
    this._timer = null;
    this._inject();
  }

  _inject() {
    if (document.getElementById('vr-rift-transit-styles')) return;
    const style = document.createElement('style');
    style.id = 'vr-rift-transit-styles';
    style.textContent = `
      #vr-rift-transit-fx {
        position: fixed;
        inset: 0;
        z-index: 8150;
        pointer-events: none;
        opacity: 0;
        overflow: hidden;
        --rift-c1: rgba(54, 255, 164, 0.72);
        --rift-c2: rgba(56, 232, 255, 0.56);
      }
      #vr-rift-transit-fx.is-burst {
        animation: vrRiftBurst 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      #vr-rift-transit-fx.is-burst-soft {
        animation: vrRiftBurstSoft 0.30s ease-out forwards;
      }
      .vr-rift-vignette {
        position: absolute;
        inset: -6%;
        background:
          radial-gradient(circle at 50% 50%,
            rgba(240, 255, 248, 0.42) 0%,
            transparent 34%,
            var(--rift-c2) 72%,
            var(--rift-c1) 100%);
        mix-blend-mode: screen;
        transform: scale(1.0);
      }
      #vr-rift-transit-fx.is-burst .vr-rift-vignette {
        animation: vrRiftSwirlZoom 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      .vr-rift-rays {
        position: absolute;
        inset: -14%;
        background:
          repeating-conic-gradient(
            from 0deg at 50% 50%,
            rgba(255, 255, 255, 0.55) 0deg 1.4deg,
            transparent 1.4deg 14.5deg,
            rgba(180, 255, 234, 0.38) 14.5deg 15.6deg,
            transparent 15.6deg 26deg
          );
        -webkit-mask-image: radial-gradient(circle at 50% 50%, transparent 24%, black 72%, transparent 100%);
        mask-image: radial-gradient(circle at 50% 50%, transparent 24%, black 72%, transparent 100%);
        mix-blend-mode: screen;
      }
      #vr-rift-transit-fx.is-burst .vr-rift-rays {
        animation: vrRiftRaysRush 0.40s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      #vr-rift-transit-fx.is-burst-soft .vr-rift-rays {
        display: none;
      }
      @keyframes vrRiftBurst {
        0%   { opacity: 0.95; }
        22%  { opacity: 0.82; }
        100% { opacity: 0.0; }
      }
      @keyframes vrRiftBurstSoft {
        0%   { opacity: 0.42; }
        100% { opacity: 0.0; }
      }
      @keyframes vrRiftSwirlZoom {
        0%   { transform: scale(0.84) rotate(-8deg); }
        100% { transform: scale(1.18) rotate(6deg); }
      }
      @keyframes vrRiftRaysRush {
        0%   { transform: scale(0.75) rotate(0deg); opacity: 0.95; }
        100% { transform: scale(1.48) rotate(16deg); opacity: 0.0; }
      }
    `;
    document.head.appendChild(style);
    this._styleEl = style;

    const root = document.createElement('div');
    root.id = 'vr-rift-transit-fx';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="vr-rift-vignette"></div>
      <div class="vr-rift-rays"></div>
    `;
    document.body.appendChild(root);
    this._root = root;
  }

  trigger(hexColor = 0x36ffa4, reducedMotion = false) {
    if (!this._root) return;
    const isGold = ((hexColor >> 16) & 255) > 190 && ((hexColor >> 8) & 255) > 130 && (hexColor & 255) < 120;
    if (isGold) {
      this._root.style.setProperty('--rift-c1', 'rgba(255, 204, 72, 0.72)');
      this._root.style.setProperty('--rift-c2', 'rgba(255, 236, 150, 0.52)');
    } else {
      this._root.style.setProperty('--rift-c1', 'rgba(46, 255, 162, 0.74)');
      this._root.style.setProperty('--rift-c2', 'rgba(56, 236, 255, 0.56)');
    }

    this._root.classList.remove('is-burst', 'is-burst-soft');
    void this._root.offsetWidth;
    this._root.classList.add(reducedMotion ? 'is-burst-soft' : 'is-burst');

    if (this._timer) clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._root?.classList.remove('is-burst', 'is-burst-soft');
      this._timer = null;
    }, reducedMotion ? 340 : 460);
  }
}

// =============================================================================
// SHARED PROCEDURAL TEXTURES (Upper-Rim Sigil + 1x1 Fallback Portal Sampler)
// =============================================================================
let _sharedSigilTexture = null;
let _sharedFallbackPortalTex = null;
let _sharedRefCount = 0;

function acquireSharedRiftTextures() {
  _sharedRefCount += 1;
  if (!_sharedFallbackPortalTex) {
    _sharedFallbackPortalTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    _sharedFallbackPortalTex.needsUpdate = true;
  }
  if (_sharedSigilTexture) {
    return { sigilTex: _sharedSigilTexture, fallbackTex: _sharedFallbackPortalTex };
  }

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const half = size * 0.5;
  const R = size * 0.42;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(half, half);

  const strokeGlow = (fn, lw) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 214, 96, 0.95)';
    ctx.shadowColor = '#ffb830';
    ctx.shadowBlur = 10;
    ctx.lineWidth = lw;
    fn();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 252, 232, 0.92)';
    ctx.lineWidth = Math.max(1, lw * 0.45);
    fn();
    ctx.restore();
  };

  strokeGlow(() => {
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
  }, 3.6);

  strokeGlow(() => {
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.76, 0, Math.PI * 2);
    ctx.stroke();
  }, 2.4);

  strokeGlow(() => {
    for (let s = 0; s < 2; s++) {
      ctx.save();
      ctx.rotate((s * Math.PI) / 4);
      const side = R * 0.74 * Math.SQRT2;
      ctx.strokeRect(-side * 0.5, -side * 0.5, side, side);
      ctx.restore();
    }
  }, 2.2);

  strokeGlow(() => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.78);
      ctx.lineTo(0, -R * 0.98);
      ctx.stroke();
      ctx.restore();
    }
  }, 2.0);

  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _sharedSigilTexture = tex;
  return { sigilTex: _sharedSigilTexture, fallbackTex: _sharedFallbackPortalTex };
}

function releaseSharedRiftTextures() {
  _sharedRefCount = Math.max(0, _sharedRefCount - 1);
  if (_sharedRefCount === 0) {
    if (_sharedSigilTexture) {
      _sharedSigilTexture.dispose();
      _sharedSigilTexture = null;
    }
    if (_sharedFallbackPortalTex) {
      _sharedFallbackPortalTex.dispose();
      _sharedFallbackPortalTex = null;
    }
  }
}

/**
 * Verdant Rift v6.4 — Layered Emerald-and-Gold Swirling Spatial Rift (`Rift`).
 *
 * Full parity with `PhysicsWorld`, `RenderPipeline`, `SanctuaryObjects`, and `WorldStreamer`.
 */
export class Rift extends Entity {
  constructor(arg0, arg1, arg2, arg3, arg4 = {}) {
    const posFirst = Boolean(arg0 && arg0.isVector3);
    const position = posFirst ? arg0 : arg1;
    const normal = posFirst ? arg1 : arg2;
    const upHint = posFirst ? arg2 : arg3;
    const colorArg = posFirst ? arg3 : arg0;
    const optsRaw = arg4;
    const opts = typeof optsRaw === 'number'
      ? { resolution: optsRaw }
      : (optsRaw && typeof optsRaw === 'object' ? optsRaw : {});

    super(position || new THREE.Vector3());

    const keyStr = typeof colorArg === 'string' ? colorArg.toLowerCase() : 'primary';
    this.isPrimary = !(
      keyStr === 'secondary' ||
      keyStr === 'yellow' ||
      keyStr === 'orange' ||
      keyStr === 'b'
    );
    this.colorKey = this.isPrimary ? 'primary' : 'secondary';
    this.color = this.isPrimary ? 'green' : 'yellow';
    this.type = this.color;

    this.halfW = opts.halfW ?? DEFAULT_HALF_W;
    this.halfH = opts.halfH ?? DEFAULT_HALF_H;
    this.width = this.halfW * 2.0;
    this.height = this.halfH * 2.0;
    this.isHeroRift = Boolean(opts.isHeroRift || opts.isFixed || opts.carvedFrame);
    this.zoneId = opts.zoneId ?? null;
    this.surfaceCollider = opts.surfaceCollider || opts.collider || null;
    this.wallCollider = this.surfaceCollider;

    // Orthonormal right-handed surface basis (det = +1)
    this.normal = (normal ? normal.clone() : new THREE.Vector3(0, 0, 1)).normalize();
    const rawUp = upHint && upHint.isVector3
      ? upHint.clone().normalize()
      : (Math.abs(this.normal.y) > 0.92 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0));

    this.right = new THREE.Vector3().crossVectors(rawUp, this.normal);
    if (this.right.lengthSq() < 1e-5) {
      this.right.set(1, 0, 0);
    } else {
      this.right.normalize();
    }
    this.up = new THREE.Vector3().crossVectors(this.normal, this.right).normalize();

    // Rigid portal transform matrix, inverse & frustum-culling bounding sphere
    this.rigidMatrix = new THREE.Matrix4().makeBasis(this.right, this.up, this.normal);
    this.rigidMatrix.setPosition(this.position);
    this.rigidMatrixInverse = new THREE.Matrix4().copy(this.rigidMatrix).invert();
    this.boundingSphere = new THREE.Sphere(
      this.position.clone(),
      Math.hypot(this.halfW, this.halfH) + 0.45
    );

    // Palette & state
    this._lastPalette = opts.palette || getActivePalette('default');
    this.hexColor = this.isPrimary
      ? (this._lastPalette.riftA ?? COLORS.RIFT_A ?? 0x36ffa4)
      : (this._lastPalette.riftB ?? COLORS.RIFT_B ?? 0xffc648);

    this.linked = false;
    this.isLinked = false;
    this.linkedRift = null;
    this.pair = null;
    this._hasLiveTexture = null;
    this.openAnim = 0;
    this._elapsed = 0;
    this._proximity = 0;
    this._resW = Math.max(128, Math.min(2048, Number(opts.resolution) || 512));
    this._resH = this._resW;
    this._resolution = this._resW;
    this.renderTarget = null;

    // Owned GPU resources for strict disposal
    this._ownedGeos = [];
    this._ownedMats = [];
    this._ribbonArcs = [];
    this._sigilGroup = null;
    this._sigilDisc = null;
    this._keystoneGems = [];

    // Pre-allocated scratch math objects (zero per-frame heap allocations)
    this._rotYPi = new THREE.Matrix4().makeRotationY(Math.PI);
    this._tmpMat = new THREE.Matrix4();
    this._virtWorldMat = new THREE.Matrix4();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpVecC = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._clipPlane = new THREE.Plane();
    this._clipVec4 = new THREE.Vector4();
    this._clipQ = new THREE.Vector4();

    this._buildMesh();
    this.setPalette(this._lastPalette);
  }

  _trackGeo(g) {
    this._ownedGeos.push(g);
    return g;
  }

  _trackMat(m) {
    this._ownedMats.push(m);
    return m;
  }

  _buildMesh() {
    const { sigilTex, fallbackTex } = acquireSharedRiftTextures();

    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);
    this.mesh.quaternion.setFromRotationMatrix(this.rigidMatrix);
    this.mesh.position.addScaledVector(this.normal, 0.025);

    this.scalePivot = new THREE.Group();
    this.scalePivot.scale.setScalar(0.001);
    this.mesh.add(this.scalePivot);

    // 1. Live See-Through / Swirling Vortex Portal Surface Quad
    const surfGeo = this._trackGeo(new THREE.PlaneGeometry(this.width * 1.04, this.height * 1.04));
    const accentHex = this.isPrimary ? 0x26e8ff : 0xffe484;
    this.surfaceMat = this._trackMat(new THREE.ShaderMaterial({
      uniforms: {
        tPortal: { value: fallbackTex },
        uLinked: { value: 0.0 },
        uTime: { value: 0.0 },
        uOpen: { value: 0.0 },
        uProximity: { value: 0.0 },
        uLinearOutput: { value: 0.0 },
        uPortalIsHdr: { value: 0.0 },
        uColorPrimary: { value: new THREE.Color(this.hexColor) },
        uColorAccent: { value: new THREE.Color(accentHex) },
        uGoldColor: { value: new THREE.Color(DEFAULT_GOLD) },
      },
      vertexShader: RIFT_SURFACE_VERTEX,
      fragmentShader: RIFT_SURFACE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    }));

    this.screenMesh = new THREE.Mesh(surfGeo, this.surfaceMat);
    this.screenMesh.position.z = 0.015;
    this.screenMesh.renderOrder = 2;
    this.scalePivot.add(this.screenMesh);

    this.viewMesh = this.screenMesh;
    this.portalMesh = this.screenMesh;
    this.surfaceMesh = this.screenMesh;

    // 2. Sculpted Carved Stone & Bronze Oval Ring Frame
    const rimScaleX = this.halfW * 1.03;
    const rimScaleY = this.halfH * 1.03;
    const stoneTube = this.isHeroRift ? 0.145 : 0.078;

    const stoneFrameMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0x26312c,
      roughness: 0.72,
      metalness: 0.24,
    }));
    const bronzeTrimMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: 0xb69554,
      roughness: 0.30,
      metalness: 0.86,
      emissive: new THREE.Color(0x3a280a),
      emissiveIntensity: 0.45,
    }));
    this.rimGlowMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.hexColor).multiplyScalar(1.75),
      toneMapped: false,
    }));
    this.goldArcMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: new THREE.Color(DEFAULT_GOLD).multiplyScalar(1.85),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));
    this.keystoneMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.hexColor).multiplyScalar(2.0),
      toneMapped: false,
    }));

    const stoneRingGeo = this._trackGeo(new THREE.TorusGeometry(1.0, stoneTube, 8, 36));
    const stoneRing = new THREE.Mesh(stoneRingGeo, stoneFrameMat);
    stoneRing.scale.set(rimScaleX + stoneTube * 0.4, rimScaleY + stoneTube * 0.4, 0.45);
    stoneRing.position.z = 0.01;
    this.scalePivot.add(stoneRing);

    const bronzeRingGeo = this._trackGeo(new THREE.TorusGeometry(1.0, 0.042, 8, 40));
    const bronzeRing = new THREE.Mesh(bronzeRingGeo, bronzeTrimMat);
    bronzeRing.scale.set(rimScaleX, rimScaleY, 0.55);
    bronzeRing.position.z = 0.028;
    this.scalePivot.add(bronzeRing);

    const glowLipGeo = this._trackGeo(new THREE.TorusGeometry(1.0, 0.026, 8, 44));
    const glowLip = new THREE.Mesh(glowLipGeo, this.rimGlowMat);
    glowLip.scale.set(rimScaleX * 0.96, rimScaleY * 0.96, 0.5);
    glowLip.position.z = 0.036;
    this.scalePivot.add(glowLip);

    const gemGeo = this._trackGeo(new THREE.OctahedronGeometry(0.095, 0));
    for (const sign of [-1, 1]) {
      const gem = new THREE.Mesh(gemGeo, this.keystoneMat);
      gem.scale.set(0.75, 1.35, 0.55);
      gem.position.set(0, sign * (rimScaleY + stoneTube * 0.35), 0.055);
      this.scalePivot.add(gem);
      this._keystoneGems.push(gem);
    }

    // 3. Three Orbiting Golden Ribbon Energy Arcs whipping dynamically around the portal rim
    const arcSpecs = [
      { arcLen: Math.PI * 0.62, tube: 0.022, radScale: 1.07, tiltX: 0.14, tiltY: 0.10, zOff: 0.07, speed: 1.85, phase: 0.0 },
      { arcLen: Math.PI * 0.48, tube: 0.018, radScale: 1.12, tiltX: -0.18, tiltY: 0.16, zOff: 0.11, speed: -2.35, phase: 2.1 },
      { arcLen: Math.PI * 0.38, tube: 0.016, radScale: 1.02, tiltX: 0.12, tiltY: -0.20, zOff: 0.09, speed: 3.10, phase: 4.2 },
    ];
    for (let i = 0; i < arcSpecs.length; i++) {
      const as = arcSpecs[i];
      const holder = new THREE.Group();
      holder.position.z = as.zOff;
      holder.rotation.set(as.tiltX, as.tiltY, as.phase);

      const arcGeo = this._trackGeo(new THREE.TorusGeometry(1.0, as.tube, 6, 28, as.arcLen));
      const arcMesh = new THREE.Mesh(arcGeo, this.goldArcMat);
      arcMesh.scale.set(rimScaleX * as.radScale, rimScaleY * as.radScale, 1.0);
      holder.add(arcMesh);
      this.scalePivot.add(holder);

      this._ribbonArcs.push({
        holder,
        baseTiltX: as.tiltX,
        baseTiltY: as.tiltY,
        speed: as.speed,
        phase: as.phase,
      });
    }

    // 4. Floating Rotating Golden Arcane Glyph Circle hovering beside the upper-right rim edge
    const sigilGroup = new THREE.Group();
    sigilGroup.position.set(rimScaleX * 0.74, rimScaleY * 0.78, 0.10);

    const sigilMat = this._trackMat(new THREE.MeshBasicMaterial({
      map: sigilTex,
      color: new THREE.Color(DEFAULT_GOLD).multiplyScalar(1.65),
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    const sigilGeo = this._trackGeo(new THREE.PlaneGeometry(0.62, 0.62));
    const sigilDisc = new THREE.Mesh(sigilGeo, sigilMat);
    sigilGroup.add(sigilDisc);

    const miniGem = new THREE.Mesh(gemGeo, this.keystoneMat);
    miniGem.scale.set(0.55, 0.95, 0.45);
    miniGem.position.z = 0.015;
    sigilGroup.add(miniGem);
    this._keystoneGems.push(miniGem);

    this.scalePivot.add(sigilGroup);
    this._sigilGroup = sigilGroup;
    this._sigilDisc = sigilDisc;
  }

  // ===========================================================================
  // VIRTUAL CAMERA + OBLIQUE NEAR-PLANE CLIPPING (Called by RenderPipeline.js)
  // ===========================================================================
  computeVirtualCameraMatrix(mainCamera, destRift, outMatrix) {
    this._tmpMat.multiplyMatrices(destRift.rigidMatrix, this._rotYPi);
    this._tmpMat.multiply(this.rigidMatrixInverse);
    outMatrix.multiplyMatrices(this._tmpMat, mainCamera.matrixWorld);
    return outMatrix;
  }

  computeVirtualCamera(mainCamera, destRift, virtualCamera) {
    if (!mainCamera || !destRift || !virtualCamera) return;

    this.computeVirtualCameraMatrix(mainCamera, destRift, this._virtWorldMat);
    this._virtWorldMat.decompose(this._tmpVecA, this._tmpQuat, this._tmpVecB);

    virtualCamera.position.copy(this._tmpVecA);
    virtualCamera.quaternion.copy(this._tmpQuat);
    virtualCamera.scale.set(1, 1, 1);
    virtualCamera.fov = mainCamera.fov;
    virtualCamera.aspect = mainCamera.aspect;
    virtualCamera.near = mainCamera.near;
    virtualCamera.far = mainCamera.far;
    // RenderPipeline creates the virtual camera with matrixAutoUpdate = false, so
    // updateMatrixWorld() never recomposes .matrix from position/quaternion. Compose it
    // explicitly, otherwise the portal view is rendered from the world origin.
    virtualCamera.matrix.compose(virtualCamera.position, virtualCamera.quaternion, virtualCamera.scale);
    virtualCamera.matrixWorldNeedsUpdate = true;
    virtualCamera.updateMatrixWorld(true);
    // Explicitly sync matrixWorldInverse before transforming the oblique clip plane
    virtualCamera.matrixWorldInverse.copy(virtualCamera.matrixWorld).invert();
    virtualCamera.updateProjectionMatrix();

    // Transform exit plane into virtual camera view space for Lengyel oblique near-plane clipping
    this._clipPlane.setFromNormalAndCoplanarPoint(destRift.normal, destRift.position);
    this._clipPlane.applyMatrix4(virtualCamera.matrixWorldInverse);

    if (this._clipPlane.normal.z < -0.02 && this._clipPlane.constant < -0.06) {
      const c = this._clipVec4.set(
        this._clipPlane.normal.x,
        this._clipPlane.normal.y,
        this._clipPlane.normal.z,
        this._clipPlane.constant + 0.02
      );
      const proj = virtualCamera.projectionMatrix;
      const e = proj.elements;
      const q = this._clipQ.set(
        ((c.x >= 0 ? 1 : -1) + e[8]) / e[0],
        ((c.y >= 0 ? 1 : -1) + e[9]) / e[5],
        -1.0,
        (1.0 + e[10]) / e[14]
      );
      const denom = c.dot(q);
      if (Math.abs(denom) > 0.0005) {
        const scale = 2.0 / denom;
        e[2] = c.x * scale;
        e[6] = c.y * scale;
        e[10] = c.z * scale + 1.0;
        e[14] = c.w * scale;
      }
    }
  }

  // ===========================================================================
  // RENDER TARGET, LINKING, LINEAR HDR PARITY & PALETTE API
  // ===========================================================================
  setLinearOutput(isLinear) {
    if (this.surfaceMat) {
      this.surfaceMat.uniforms.uLinearOutput.value = isLinear ? 1.0 : 0.0;
    }
  }

  setResolution(resW, resH = null) {
    const w = Math.max(128, Math.min(2048, Math.floor(Number(resW) || 512)));
    const h = Math.max(128, Math.min(2048, Math.floor(Number(resH ?? resW) || w)));
    if (w === this._resW && h === this._resH) return;
    this._resW = w;
    this._resH = h;
    this._resolution = w;
    if (this.renderTarget) {
      this.renderTarget.setSize(w, h);
    }
  }

  setLinked(isLinked, otherOrTexture = null) {
    const linked = Boolean(isLinked);
    this.linked = linked;
    this.isLinked = linked;
    if (otherOrTexture && otherOrTexture.isTexture) {
      this.surfaceMat.uniforms.tPortal.value = otherOrTexture;
    } else if (otherOrTexture instanceof Rift) {
      this.linkedRift = otherOrTexture;
      this.pair = otherOrTexture;
    } else if (!linked) {
      this.linkedRift = null;
      this.pair = null;
      this._hasLiveTexture = false;
    }
    if (this._hasLiveTexture === null || !linked) {
      this.surfaceMat.uniforms.uLinked.value = linked ? 1.0 : 0.0;
    }
  }

  setPortalTexture(texture, hasLiveTexture = undefined, isHdrRT = undefined) {
    if (texture && this.surfaceMat) {
      this.surfaceMat.uniforms.tPortal.value = texture;
    }
    if (typeof hasLiveTexture === 'boolean') {
      this._hasLiveTexture = hasLiveTexture;
      if (this.surfaceMat) {
        this.surfaceMat.uniforms.uLinked.value = hasLiveTexture ? 1.0 : 0.0;
      }
    }
    if (typeof isHdrRT === 'boolean' && this.surfaceMat) {
      this.surfaceMat.uniforms.uPortalIsHdr.value = isHdrRT ? 1.0 : 0.0;
    }
  }

  setRenderTargetTexture(texture, hasLiveTexture = undefined, isHdrRT = undefined) {
    this.setPortalTexture(texture, hasLiveTexture, isHdrRT);
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.hexColor = this.isPrimary
      ? (palette.riftA ?? COLORS.RIFT_A ?? 0x36ffa4)
      : (palette.riftB ?? COLORS.RIFT_B ?? 0xffc648);

    const accentHex = this.isPrimary
      ? (palette.aether ?? 0x26e8ff)
      : 0xffe694;

    if (this.surfaceMat) {
      this.surfaceMat.uniforms.uColorPrimary.value.setHex(this.hexColor);
      this.surfaceMat.uniforms.uColorAccent.value.setHex(accentHex);
    }
    if (this.rimGlowMat) {
      this.rimGlowMat.color.setHex(this.hexColor).multiplyScalar(1.75);
    }
    if (this.keystoneMat) {
      this.keystoneMat.color.setHex(this.hexColor).multiplyScalar(2.0);
    }
  }

  // ===========================================================================
  // DETERMINISTIC SPATIAL TRANSIT + SAFE EXIT CLEARANCE (Called by PhysicsWorld.js)
  // ===========================================================================
  shouldTransit(body) {
    if (!body || this.openAnim < 0.45) return false;

    const nowMs = performance.now();
    const lastMs = _lastTransitMs.get(body) || 0;
    if (nowMs - lastMs < TRANSIT_COOLDOWN_MS) return false;

    const bodyCenter = typeof body.getCenter === 'function'
      ? body.getCenter(this._tmpVecA)
      : this._tmpVecA.set(body.position.x, body.position.y + (body.height || 1.7) * 0.5, body.position.z);

    this._tmpVecB.subVectors(bodyCenter, this.position);
    const distPlane = this._tmpVecB.dot(this.normal);
    // The surface stops the body at its half-extent along the normal (0.42m sideways on walls,
    // half its height on floors), so the entry window must start from that extent or floor
    // rifts can never be entered.
    const n = this.normal;
    const bodyHalfW = body.halfW ?? 0.42;
    const bodyHalfH = (body.height || 1.7) * 0.5;
    const reach = bodyHalfW * (Math.abs(n.x) + Math.abs(n.z)) + bodyHalfH * Math.abs(n.y) + 0.23;
    if (distPlane > reach || distPlane < -0.95) return false;

    const u = Math.abs(this._tmpVecB.dot(this.right));
    const v = Math.abs(this._tmpVecB.dot(this.up));
    if (u > this.halfW * 0.90 || v > this.halfH * 0.90) return false;

    const approachVel = body.velocity ? body.velocity.dot(this.normal) : -1.0;
    return approachVel < 0.55;
  }

  shouldTeleport(body) {
    return this.shouldTransit(body);
  }

  containsBody(body) {
    return this.shouldTransit(body);
  }

  transitBody(body, destRift, world) {
    if (!body || !destRift) return false;

    _lastTransitMs.set(body, performance.now());

    this._tmpMat.multiplyMatrices(destRift.rigidMatrix, this._rotYPi);
    this._tmpMat.multiply(this.rigidMatrixInverse);

    const isPlayer = Boolean(world && body === world.player);
    const bodyHeight = body.height || (isPlayer ? (PHYSICS?.PLAYER_HEIGHT ?? 1.72) : 0.84);
    const halfH = bodyHeight * 0.5;
    const bodyRadius = body.radius || (isPlayer ? (PHYSICS?.PLAYER_RADIUS ?? 0.38) : 0.42);

    // 1. Project entry offset onto exit plane (clamped inside aperture) & place cleanly in front of exit wall
    const inCenter = typeof body.getCenter === 'function'
      ? body.getCenter(this._tmpVecA)
      : this._tmpVecA.set(body.position.x, body.position.y + halfH, body.position.z);

    this._tmpVecB.subVectors(inCenter, this.position);
    const localU = Math.max(-this.halfW * 0.45, Math.min(this.halfW * 0.45, this._tmpVecB.dot(this.right)));
    const localV = Math.max(-this.halfH * 0.45, Math.min(this.halfH * 0.45, this._tmpVecB.dot(this.up)));

    // RotateY(PI) flips local U; always exit strictly on the front (+normal) side of destRift
    // Emerge fully clear of the exit surface: the body's AABB half-extent along the exit
    // normal plus a margin, so the collision solver never has to shove it through a wall/floor.
    const dn = destRift.normal;
    const bodyHalfW = body.halfW ?? bodyRadius;
    const exitClearance = bodyHalfW * (Math.abs(dn.x) + Math.abs(dn.z)) + halfH * Math.abs(dn.y) + 0.12;
    this._tmpVecB.copy(destRift.position)
      .addScaledVector(destRift.right, -localU)
      .addScaledVector(destRift.up, localV)
      .addScaledVector(destRift.normal, exitClearance);

    let outFeetY = this._tmpVecB.y - halfH;
    if (destRift.normal.y > 0.65) {
      // Floor exit: keep feet cleanly above floor plane
      outFeetY = Math.max(outFeetY, destRift.position.y + 0.12);
    } else if (destRift.normal.y < -0.65) {
      // Ceiling exit: keep head cleanly below ceiling plane
      outFeetY = Math.min(outFeetY, destRift.position.y - bodyHeight - 0.18);
    }
    body.position.set(this._tmpVecB.x, outFeetY, this._tmpVecB.z);

    // 2. Transform velocity with momentum-fling compensation
    if (body.velocity) {
      const inSpeed = body.velocity.length();
      const enteringFloor = this.normal.y > 0.65;
      const exitingWall = Math.abs(destRift.normal.y) < 0.45;

      this._tmpVecC.copy(body.velocity).transformDirection(this._tmpMat);

      if (enteringFloor && exitingWall && inSpeed > 4.2) {
        const outSpeed = Math.min(MAX_FLING_SPEED, Math.max(8.6, inSpeed * FLING_COMPENSATION));
        const outVy = outSpeed > 9.5 ? Math.min(5.6, outSpeed * 0.30) : 2.5;
        body.velocity.copy(destRift.normal).multiplyScalar(outSpeed);
        body.velocity.y = outVy;
      } else {
        const preservedSpeed = Math.min(MAX_FLING_SPEED, Math.max(3.6, inSpeed * 1.02));
        body.velocity.copy(this._tmpVecC).multiplyScalar(preservedSpeed);
        // Ensure velocity points outward from exit portal so body never re-enters immediately
        const outDot = body.velocity.dot(destRift.normal);
        if (outDot < 2.4) {
          body.velocity.addScaledVector(destRift.normal, 2.4 - outDot);
        }
        if (destRift.normal.y > 0.65 && body.velocity.y < 6.8) {
          body.velocity.y = Math.max(6.8, preservedSpeed);
        }
      }
    }

    // 3. Transform player look heading cleanly without camera roll
    if (isPlayer && typeof body.yaw === 'number') {
      const cosP = Math.cos(body.pitch || 0);
      this._tmpVecA.set(
        -Math.sin(body.yaw) * cosP,
        Math.sin(body.pitch || 0),
        -Math.cos(body.yaw) * cosP
      );
      this._tmpVecA.transformDirection(this._tmpMat).normalize();

      const nextYaw = Math.atan2(-this._tmpVecA.x, -this._tmpVecA.z);
      const nextPitch = Math.max(-1.48, Math.min(1.48, Math.asin(Math.max(-1, Math.min(1, this._tmpVecA.y)))));
      body.yaw = nextYaw;
      body.pitch = nextPitch;
      if ('_targetYaw' in body) body._targetYaw = nextYaw;
      if ('_targetPitch' in body) body._targetPitch = nextPitch;
      body.syncCamera?.();
    }

    body.grounded = false;

    if (isPlayer) {
      const reducedMotion = Boolean(world?.reducedMotion);
      RiftCrossingOverlay.get()?.trigger(destRift.hexColor, reducedMotion);
      body.hand?.triggerTransit?.(destRift.color);
      // Player-side feedback (FOV kick, camera sync) without overriding the transformed yaw
      body.onRiftTransit?.(destRift, world);
      world?.audio?.play?.('rift_warp');
    } else if (typeof body.onTeleport === 'function') {
      body.onTeleport(destRift, world);
    }

    world?.spawnBurst?.(destRift.position, destRift.hexColor, isPlayer ? 22 : 12);
    return true;
  }

  teleportBody(body, destRift, world) {
    return this.transitBody(body, destRift, world);
  }

  update(dt, world = null) {
    const safeDt = Math.min(0.05, Math.max(0.0001, Number(dt) || 0.016));
    this._elapsed += safeDt;

    if (world?.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (this.openAnim < 1.0) {
      this.openAnim = Math.min(1.0, this.openAnim + safeDt * 3.8);
      const x = this.openAnim;
      const elastic = x >= 1.0
        ? 1.0
        : Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1.0;
      this.scalePivot.scale.setScalar(Math.max(0.001, elastic));
    }

    let targetProx = 0;
    if (world?.player?.position) {
      const dist = world.player.position.distanceTo(this.position);
      targetProx = Math.max(0, Math.min(1, 1.0 - (dist - 1.2) / 6.3));
    }
    this._proximity += (targetProx - this._proximity) * Math.min(1, safeDt * 6.0);

    if (this.surfaceMat) {
      this.surfaceMat.uniforms.uTime.value = this._elapsed;
      this.surfaceMat.uniforms.uOpen.value = this.openAnim;
      this.surfaceMat.uniforms.uProximity.value = this._proximity;
      if (this._hasLiveTexture === null) {
        this.surfaceMat.uniforms.uLinked.value = this.linked ? 1.0 : 0.0;
      }
    }

    const speedBoost = 1.0 + this._proximity * 1.45;
    for (let i = 0; i < this._ribbonArcs.length; i++) {
      const arc = this._ribbonArcs[i];
      arc.holder.rotation.z += safeDt * arc.speed * speedBoost;
      arc.holder.rotation.x = arc.baseTiltX + Math.sin(this._elapsed * 1.8 + arc.phase) * 0.08;
      arc.holder.rotation.y = arc.baseTiltY + Math.cos(this._elapsed * 1.5 + arc.phase) * 0.08;
    }

    if (this._sigilDisc && this._sigilGroup) {
      this._sigilDisc.rotation.z -= safeDt * (0.85 + this._proximity * 1.35);
      this._sigilGroup.position.z = 0.10 + Math.sin(this._elapsed * 2.4) * 0.025;
    }

    for (let i = 0; i < this._keystoneGems.length; i++) {
      this._keystoneGems[i].rotation.y += safeDt * (1.4 + this._proximity * 1.8);
    }
  }

  dispose(parentGroup = null) {
    if (this.mesh) {
      if (parentGroup && typeof parentGroup.remove === 'function') {
        parentGroup.remove(this.mesh);
      } else if (this.mesh.parent) {
        this.mesh.parent.remove(this.mesh);
      }
    }
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    for (let i = 0; i < this._ownedGeos.length; i++) {
      this._ownedGeos[i].dispose();
    }
    for (let i = 0; i < this._ownedMats.length; i++) {
      this._ownedMats[i].dispose();
    }
    this._ownedGeos.length = 0;
    this._ownedMats.length = 0;
    this._ribbonArcs.length = 0;
    this._keystoneGems.length = 0;
    this._sigilGroup = null;
    this._sigilDisc = null;
    releaseSharedRiftTextures();
  }
}