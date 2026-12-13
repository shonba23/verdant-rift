import * as THREE from 'three';
import { COLORS } from './Constants.js';

/**
 * Deterministic PRNG (Mulberry32) so procedural painterly textures stay identical
 * across reloads and Desktop/Web builds with zero runtime randomness flicker.
 */
function createSeededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smooth periodic 2D value noise for seamless tileable stone grain and organic moss patches.
 */
function createTileNoise(period, seed) {
  const rand = createSeededRandom(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  const sample = (gx, gy) => {
    const x = ((gx % period) + period) % period;
    const y = ((gy % period) + period) % period;
    return grid[y * period + x];
  };

  return (u, v) => {
    const fx = u * period;
    const fy = v * period;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = sample(x0, y0);
    const b = sample(x0 + 1, y0);
    const c = sample(x0, y0 + 1);
    const d = sample(x0 + 1, y0 + 1);
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

/**
 * Verdant Rift v6.4 — Stylized Painterly PBR Texture & Material Factory (`TextureFactory`).
 *
 * Generates paired Color + Bump + Roughness (+ selective Emissive) CanvasTextures at boot:
 *  - `floor`       : Beveled weathered stone flagstones, deep dark mortar seams, warm-grey
 *                    and sage tonal variation, hairline cracks, and organic moss clusters
 *                    hugging tile edges and seams.
 *  - `dark`        : Crisp staggered courtyard masonry blocks with dark weathered crevices,
 *                    top bevel highlights, and subtle lichen accents.
 *  - `white`       : Framed pale Moonstone portal slabs with a centered HDR-emissive
 *                    emerald diamond rune glyph (tuned so only the rune blooms cleanly).
 *  - `vine`        : Layered hanging forest ivy fronds with stems & tapered sunlit leaves.
 *  - Plus full stylized material suite (`baseboard`, `pillarStone`, `trimMetal`, `moss`,
 *    `glass`, `acid`, `cavernRock`, `cavernCrystal`, `bark`, `canopy`, `distantCanopy`,
 *    `fern`, `grass`, `pebble`, `mushroom`, `godray`, `twilightRay`, `forestGround`,
 *    `astrolabeGold`, `cube`, `bronze`).
 *
 * GPU Hygiene: Every generated `CanvasTexture` and `Material` is tracked and freed cleanly
 * inside `dispose()`.
 */
export class TextureFactory {
  /**
   * @param {THREE.WebGLRenderer|number|null} [rendererOrAniso=null]
   */
  constructor(rendererOrAniso = null) {
    this._anisotropy = 4;
    if (rendererOrAniso && typeof rendererOrAniso.capabilities?.getMaxAnisotropy === 'function') {
      this._anisotropy = Math.min(8, Math.max(1, rendererOrAniso.capabilities.getMaxAnisotropy()));
    } else if (typeof rendererOrAniso === 'number' && Number.isFinite(rendererOrAniso)) {
      this._anisotropy = Math.min(8, Math.max(1, Math.floor(rendererOrAniso)));
    }

    this._materials = new Map();
    this._textures = [];
    this._acidTextures = [];
    this._moonstoneMat = null;
    this._acidMat = null;

    this._buildAllMaterials();
  }

  /**
   * Retrieves a cached stylized PBR material by style key.
   *
   * @param {string} style
   * @returns {THREE.Material}
   */
  get(style) {
    if (this._materials.has(style)) {
      return this._materials.get(style);
    }
    // Safe fallback aliases
    if (style === 'moonstone' || style === 'portal') return this._materials.get('white');
    if (style === 'metal') return this._materials.get('trimMetal');
    if (style === 'stone') return this._materials.get('dark');
    return this._materials.get('dark');
  }

  /**
   * Applies centered, world-scaled UV coordinates across all 6 faces of a `BoxGeometry`
   * so flagstones, masonry courses, and Moonstone diamond runes stay crisp and distortion-free.
   *
   * @param {THREE.BufferGeometry} geo
   * @param {number} sx Box width
   * @param {number} sy Box height
   * @param {number} sz Box depth
   * @param {number} [tileScale=2.8] Meters per texture repeat
   */
  applyBoxUVs(geo, sx, sy, sz, tileScale = 2.8) {
    const uv = geo?.attributes?.uv;
    if (!uv || uv.count < 24) return;

    const scale = Math.max(0.25, tileScale);
    const faceDims = [
      [sz, sy], // +X
      [sz, sy], // -X
      [sx, sz], // +Y
      [sx, sz], // -Y
      [sx, sy], // +Z
      [sx, sy], // -Z
    ];

    const vertsPerFace = Math.floor(uv.count / 6);
    for (let f = 0; f < 6; f++) {
      const repU = faceDims[f][0] / scale;
      const repV = faceDims[f][1] / scale;
      const base = f * vertsPerFace;
      for (let i = 0; i < vertsPerFace; i++) {
        const idx = base + i;
        const u = (uv.getX(idx) - 0.5) * repU + 0.5;
        const v = (uv.getY(idx) - 0.5) * repV + 0.5;
        uv.setXY(idx, u, v);
      }
    }
    uv.needsUpdate = true;
  }

  /**
   * Gently animates hazard mire UV drift (zero per-frame allocations).
   */
  update(dt, elapsed = 0) {
    const safeDt = Math.min(0.05, Math.max(0, dt || 0));
    for (let i = 0; i < this._acidTextures.length; i++) {
      const tex = this._acidTextures[i];
      tex.offset.x = (tex.offset.x + safeDt * 0.045) % 1;
      tex.offset.y = (tex.offset.y + safeDt * 0.028) % 1;
    }
    if (this._acidMat) {
      this._acidMat.emissiveIntensity = 0.72 + Math.sin(elapsed * 2.2) * 0.14;
    }
  }

  setAnisotropy(level) {
    const next = Math.min(8, Math.max(1, Math.floor(Number(level) || 1)));
    this._anisotropy = next;
    for (let i = 0; i < this._textures.length; i++) {
      this._textures[i].anisotropy = next;
      this._textures[i].needsUpdate = true;
    }
  }

  setPalette(palette) {
    if (!palette) return;
    if (this._moonstoneMat && typeof palette.riftA === 'number') {
      this._moonstoneMat.emissive.setHex(palette.riftA);
    }
  }

  _registerTexture(canvas, { colorSpace = THREE.SRGBColorSpace, repeat = true } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = colorSpace;
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.anisotropy = this._anisotropy;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    this._textures.push(tex);
    return tex;
  }

  _buildAllMaterials() {
    this._materials.set('floor', this._createBeveledFlagstoneMaterial());
    this._materials.set('dark', this._createCourtyardMasonryMaterial(false));
    this._materials.set('baseboard', this._createBaseboardMaterial());
    this._materials.set('pillarStone', this._createPillarStoneMaterial());
    this._materials.set('white', this._createMoonstonePortalMaterial());
    this._materials.set('trimMetal', this._createWeatheredBronzeMaterial(false));
    this._materials.set('bronze', this._createWeatheredBronzeMaterial(true));
    this._materials.set('astrolabeGold', this._createAstrolabeGoldMaterial());
    this._materials.set('moss', this._createLushMossMaterial());
    this._materials.set('vine', this._createHangingVineMaterial());
    this._materials.set('glass', this._createCrystalGlassMaterial());
    this._materials.set('acid', this._createAcidMireMaterial());
    this._materials.set('cavernRock', this._createCourtyardMasonryMaterial(true));
    this._materials.set('cavernCrystal', this._createCavernCrystalMaterial());
    this._materials.set('bark', this._createAncientBarkMaterial());
    this._materials.set('canopy', this._createCanopyFoliageMaterial(false));
    this._materials.set('distantCanopy', this._createCanopyFoliageMaterial(true));
    this._materials.set('fern', this._createFernMaterial());
    this._materials.set('grass', this._createTallGrassMaterial());
    this._materials.set('pebble', this._createObsidianStoneDebrisMaterial());
    this._materials.set('mushroom', this._createSanctuaryMushroomMaterial());
    this._materials.set('godray', this._createVolumetricRayMaterial(false));
    this._materials.set('twilightRay', this._createVolumetricRayMaterial(true));
    this._materials.set('forestGround', this._createForestGroundMaterial());
    this._materials.set('cube', this._createRunicRelicStoneMaterial());
    // Keys requested by WorldStreamer / ArcaneMechanics that previously fell back to 'dark'
    // masonry (stone birds, stone prisms, stone leaves...).
    this._materials.set('platform', this._createShuttleDeckMaterial());
    this._materials.set('prismCrystal', this._createPrismCrystalMaterial());
    this._materials.set('echoAura', this._createEchoAuraMaterial());
    this._materials.set('leaf', this._createFallingLeafMaterial());
    this._materials.set('butterfly', this._createButterflyMaterial());
    this._materials.set('bird', this._createBirdSilhouetteMaterial());

    // Factory materials are shared across zones: zone teardown must never dispose them
    for (const mat of this._materials.values()) {
      mat.userData.shared = true;
    }
  }

  _createShuttleDeckMaterial() {
    // Same carved pillar stone as the sanctum, slightly warmer so moving lifts read clearly
    const mat = this._createPillarStoneMaterial();
    mat.color.offsetHSL(0.02, 0.04, 0.05);
    return mat;
  }

  _createPrismCrystalMaterial() {
    return new THREE.MeshPhysicalMaterial({
      color: 0xffd24d,
      emissive: new THREE.Color(0xffd24d),
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      flatShading: true,
    });
  }

  _createEchoAuraMaterial() {
    return new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x9effd6).multiplyScalar(1.3),
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
  }

  _leafLikeCanvas(draw) {
    const size = 128;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    draw(ctx, size);
    return this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace, repeat: false });
  }

  _createFallingLeafMaterial() {
    const map = this._leafLikeCanvas((ctx, size) => {
      const g = ctx.createLinearGradient(0, 0, size, size);
      g.addColorStop(0, '#c9b14a');
      g.addColorStop(0.55, '#8fa83c');
      g.addColorStop(1, '#5d7a2a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.04);
      ctx.quadraticCurveTo(size * 0.96, size * 0.42, size * 0.5, size * 0.96);
      ctx.quadraticCurveTo(size * 0.04, size * 0.42, size * 0.5, size * 0.04);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70, 60, 20, 0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.1);
      ctx.lineTo(size * 0.5, size * 0.92);
      ctx.stroke();
    });
    return new THREE.MeshStandardMaterial({
      map,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
    });
  }

  _createButterflyMaterial() {
    const map = this._leafLikeCanvas((ctx, size) => {
      ctx.fillStyle = '#7dffd0';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(size * (0.5 + sx * 0.22), size * 0.4, size * 0.2, size * 0.26, sx * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(size * (0.5 + sx * 0.17), size * 0.72, size * 0.13, size * 0.16, -sx * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#1a2b24';
      ctx.fillRect(size * 0.47, size * 0.2, size * 0.06, size * 0.66);
    });
    return new THREE.MeshBasicMaterial({
      map,
      color: new THREE.Color(0xb8ffe6).multiplyScalar(1.2),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }

  _createBirdSilhouetteMaterial() {
    return new THREE.MeshBasicMaterial({
      color: 0x1c2420,
      side: THREE.DoubleSide,
      fog: true,
    });
  }

  // ===========================================================================
  // 1. BEVELED FLAGSTONE FLOORS (Deep Mortar + Subtle Tone Shifts + Organic Moss)
  // ===========================================================================
  _createBeveledFlagstoneMaterial() {
    const size = 512;
    const colorC = makeCanvas(size);
    const bumpC = makeCanvas(size);
    const roughC = makeCanvas(size);

    const cCtx = colorC.getContext('2d');
    const bCtx = bumpC.getContext('2d');
    const rCtx = roughC.getContext('2d');

    const rand = createSeededRandom(104729);
    const grain = createTileNoise(24, 1991);
    const mossNoise = createTileNoise(12, 7717);

    // Deep dark recessed mortar bed
    cCtx.fillStyle = '#1b231e';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#141414';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#ebebe8';
    rCtx.fillRect(0, 0, size, size);

    // Staggered flagstone rows (4 courses with varied slab widths for hand-cut look)
    const rows = 4;
    const rowH = size / rows;
    const mortar = 9;
    const rowPatterns = [
      [0.34, 0.28, 0.38],
      [0.26, 0.40, 0.34],
      [0.38, 0.30, 0.32],
      [0.30, 0.34, 0.36],
    ];
    // Warm-grey and muted sage stone palette
    const stonePalette = [
      [112, 118, 108],
      [102, 111, 102],
      [121, 123, 111],
      [96, 107, 99],
      [116, 114, 103],
    ];

    const seamCenters = [];

    for (let r = 0; r < rows; r++) {
      const widths = rowPatterns[r];
      const y0 = r * rowH + mortar * 0.5;
      const h = rowH - mortar;
      let xCursor = (r % 2 === 1 ? -size * 0.14 : 0);

      for (let pass = 0; pass < 2; pass++) {
        let localX = xCursor + (pass === 1 ? size : 0);
        for (let k = 0; k < widths.length; k++) {
          const wFull = widths[k] * size;
          const x0 = localX + mortar * 0.5;
          const w = wFull - mortar;
          localX += wFull;

          if (x0 + w < 0 || x0 > size) continue;

          const base = stonePalette[(r * 3 + k) % stonePalette.length];
          const jitter = Math.floor((rand() - 0.5) * 14);
          const cr = Math.max(55, Math.min(155, base[0] + jitter));
          const cg = Math.max(60, Math.min(160, base[1] + jitter));
          const cb = Math.max(54, Math.min(150, base[2] + jitter));

          // Soft chamfered stone slab fill
          const rad = 7;
          const drawRoundedSlab = (ctx, inset) => {
            const ix = x0 + inset;
            const iy = y0 + inset;
            const iw = Math.max(4, w - inset * 2);
            const ih = Math.max(4, h - inset * 2);
            const rr = Math.max(2, rad - inset * 0.4);
            ctx.beginPath();
            ctx.moveTo(ix + rr, iy);
            ctx.lineTo(ix + iw - rr, iy);
            ctx.quadraticCurveTo(ix + iw, iy, ix + iw, iy + rr);
            ctx.lineTo(ix + iw, iy + ih - rr);
            ctx.quadraticCurveTo(ix + iw, iy + ih, ix + iw - rr, iy + ih);
            ctx.lineTo(ix + rr, iy + ih);
            ctx.quadraticCurveTo(ix, iy + ih, ix, iy + ih - rr);
            ctx.lineTo(ix, iy + rr);
            ctx.quadraticCurveTo(ix, iy, ix + rr, iy);
            ctx.closePath();
          };

          // Color: outer dark bevel -> inner lit warm-sage stone face
          drawRoundedSlab(cCtx, 0);
          cCtx.fillStyle = `rgb(${Math.floor(cr * 0.66)},${Math.floor(cg * 0.68)},${Math.floor(cb * 0.65)})`;
          cCtx.fill();

          drawRoundedSlab(cCtx, 4);
          const grad = cCtx.createLinearGradient(x0, y0, x0, y0 + h);
          grad.addColorStop(0, `rgb(${Math.min(200, cr + 16)},${Math.min(200, cg + 16)},${Math.min(195, cb + 13)})`);
          grad.addColorStop(0.55, `rgb(${cr},${cg},${cb})`);
          grad.addColorStop(1, `rgb(${Math.max(40, cr - 14)},${Math.max(44, cg - 13)},${Math.max(40, cb - 14)})`);
          cCtx.fillStyle = grad;
          cCtx.fill();

          // Crisp sunlit top-left bevel catch-light
          cCtx.strokeStyle = 'rgba(225, 232, 212, 0.22)';
          cCtx.lineWidth = 2;
          cCtx.beginPath();
          cCtx.moveTo(x0 + 6, y0 + h - 8);
          cCtx.lineTo(x0 + 6, y0 + 6);
          cCtx.lineTo(x0 + w - 8, y0 + 6);
          cCtx.stroke();

          // Bump: deep mortar -> chamfered bevel -> flat raised plateau
          drawRoundedSlab(bCtx, 0);
          bCtx.fillStyle = '#707070';
          bCtx.fill();
          drawRoundedSlab(bCtx, 5);
          bCtx.fillStyle = '#cfcfcf';
          bCtx.fill();

          // Roughness: stone face smoother than mortar, slightly weathered
          drawRoundedSlab(rCtx, 3);
          const rv = 175 + Math.floor(rand() * 30);
          rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
          rCtx.fill();

          // Subtle fine hairline crack on ~50% of flagstones
          if (rand() < 0.55) {
            const cx = x0 + w * (0.2 + rand() * 0.6);
            const cy = y0 + h * (0.15 + rand() * 0.3);
            cCtx.strokeStyle = 'rgba(24, 32, 26, 0.52)';
            cCtx.lineWidth = 1.4;
            bCtx.strokeStyle = '#323232';
            bCtx.lineWidth = 2.0;

            const pts = [[cx, cy]];
            let px = cx;
            let py = cy;
            for (let s = 0; s < 3; s++) {
              px += (rand() - 0.5) * 28;
              py += 14 + rand() * 20;
              pts.push([px, py]);
            }
            for (const targetCtx of [cCtx, bCtx]) {
              targetCtx.beginPath();
              targetCtx.moveTo(pts[0][0], pts[0][1]);
              for (let s = 1; s < pts.length; s++) targetCtx.lineTo(pts[s][0], pts[s][1]);
              targetCtx.stroke();
            }
          }

          // Collect mortar corner/edge anchors for organic moss clusters
          seamCenters.push([x0, y0]);
          seamCenters.push([x0 + w * 0.5, y0]);
        }
      }
    }

    // Painterly micro-grain across stone faces (seamless tileable)
    const img = cCtx.getImageData(0, 0, size, size);
    const bImg = bCtx.getImageData(0, 0, size, size);
    const d = img.data;
    const bd = bImg.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n = (grain(u, v) - 0.5) * 22;
        const idx = (y * size + x) * 4;
        d[idx] = Math.max(0, Math.min(255, d[idx] + n));
        d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + n));
        d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + n * 0.9));
        const bn = (grain(u, v) - 0.5) * 26;
        const bv = Math.max(0, Math.min(255, bd[idx] + bn));
        bd[idx] = bd[idx + 1] = bd[idx + 2] = bv;
      }
    }
    cCtx.putImageData(img, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    // Organic vibrant moss patches clustering naturally along mortar seams & tile corners
    for (let i = 0; i < seamCenters.length; i++) {
      const [sx, sy] = seamCenters[i];
      const u = ((sx % size) + size) % size / size;
      const v = ((sy % size) + size) % size / size;
      if (mossNoise(u, v) < 0.42) continue;

      const clusterBlobs = 6 + Math.floor(rand() * 7);
      for (let b = 0; b < clusterBlobs; b++) {
        const bx = sx + (rand() - 0.5) * 46;
        const by = sy + (rand() - 0.5) * 26;
        const rad = 8 + rand() * 18;

        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const px = bx + ox;
            const py = by + oy;
            if (px < -rad || px > size + rad || py < -rad || py > size + rad) continue;

            const mg = cCtx.createRadialGradient(px, py, rad * 0.12, px, py, rad);
            mg.addColorStop(0, 'rgba(72, 128, 56, 0.88)');
            mg.addColorStop(0.55, 'rgba(54, 102, 44, 0.65)');
            mg.addColorStop(1, 'rgba(42, 78, 36, 0)');
            cCtx.fillStyle = mg;
            cCtx.beginPath();
            cCtx.arc(px, py, rad, 0, Math.PI * 2);
            cCtx.fill();

            // Soft raised moss puff in bump + matte velvet in roughness
            const bg = bCtx.createRadialGradient(px, py, 1, px, py, rad * 0.85);
            bg.addColorStop(0, 'rgba(218, 218, 218, 0.55)');
            bg.addColorStop(1, 'rgba(180, 180, 180, 0)');
            bCtx.fillStyle = bg;
            bCtx.beginPath();
            bCtx.arc(px, py, rad * 0.85, 0, Math.PI * 2);
            bCtx.fill();

            rCtx.fillStyle = 'rgba(244, 244, 244, 0.55)';
            rCtx.beginPath();
            rCtx.arc(px, py, rad * 0.72, 0, Math.PI * 2);
            rCtx.fill();
          }
        }
      }
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(colorC, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(bumpC, { colorSpace: THREE.NoColorSpace }),
      bumpScale: 0.065,
      roughnessMap: this._registerTexture(roughC, { colorSpace: THREE.NoColorSpace }),
      roughness: 0.92,
      metalness: 0.04,
    });
  }

  // ===========================================================================
  // 2. STAGGERED COURTYARD MASONRY WALLS (Dark Crevices + Cavern Variant)
  // ===========================================================================
  _createCourtyardMasonryMaterial(isCavern = false) {
    const size = 512;
    const colorC = makeCanvas(size);
    const bumpC = makeCanvas(size);
    const roughC = makeCanvas(size);

    const cCtx = colorC.getContext('2d');
    const bCtx = bumpC.getContext('2d');
    const rCtx = roughC.getContext('2d');

    const rand = createSeededRandom(isCavern ? 99271 : 55103);
    const grain = createTileNoise(24, isCavern ? 881 : 409);

    cCtx.fillStyle = isCavern ? '#141a20' : '#18211b';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#121212';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#f0f0f0';
    rCtx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const rowH = size / rows;
    const colW = size / cols;
    const seam = 6;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + offset + seam * 0.5;
        const y = r * rowH + seam * 0.5;
        const w = colW - seam;
        const h = rowH - seam;
        if (x + w < 0 || x > size) continue;

        const shade = (rand() - 0.5) * 20;
        const br = isCavern ? 62 + shade : 74 + shade;
        const bg = isCavern ? 70 + shade : 86 + shade;
        const bb = isCavern ? 78 + shade : 76 + shade;

        const grad = cCtx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, `rgb(${Math.min(180, br + 16)},${Math.min(185, bg + 16)},${Math.min(180, bb + 14)})`);
        grad.addColorStop(0.55, `rgb(${Math.floor(br)},${Math.floor(bg)},${Math.floor(bb)})`);
        grad.addColorStop(1, `rgb(${Math.max(24, br - 16)},${Math.max(28, bg - 16)},${Math.max(24, bb - 16)})`);
        cCtx.fillStyle = grad;
        cCtx.fillRect(x, y, w, h);

        // Chiseled upper rim highlight + recessed underside shadow
        cCtx.fillStyle = 'rgba(220, 232, 214, 0.14)';
        cCtx.fillRect(x + 2, y + 2, w - 4, 3);
        cCtx.fillStyle = 'rgba(10, 16, 12, 0.34)';
        cCtx.fillRect(x + 2, y + h - 4, w - 4, 3);

        // Occasional subtle moss/lichen smear in horizontal crevices (outdoor only)
        if (!isCavern && rand() < 0.28) {
          const mg = cCtx.createRadialGradient(x + w * rand(), y, 2, x + w * 0.5, y + 6, 28);
          mg.addColorStop(0, 'rgba(62, 114, 52, 0.62)');
          mg.addColorStop(1, 'rgba(42, 78, 38, 0)');
          cCtx.fillStyle = mg;
          cCtx.fillRect(x, y, w, h * 0.55);
        }

        // Bump block elevation
        const bv = 178 + Math.floor(rand() * 38);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x + 2, y + 2, w - 4, h - 4);

        const rv = 188 + Math.floor(rand() * 34);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x + 1, y + 1, w - 2, h - 2);
      }
    }

    // Tileable chisel micro-grain
    const img = cCtx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n = (grain(u, v) - 0.5) * 20;
        const idx = (y * size + x) * 4;
        d[idx] = Math.max(0, Math.min(255, d[idx] + n));
        d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + n));
        d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + n));
      }
    }
    cCtx.putImageData(img, 0, 0);

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(colorC, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(bumpC, { colorSpace: THREE.NoColorSpace }),
      bumpScale: 0.055,
      roughnessMap: this._registerTexture(roughC, { colorSpace: THREE.NoColorSpace }),
      roughness: 0.9,
      metalness: isCavern ? 0.12 : 0.06,
    });
  }

  // ===========================================================================
  // 3. FRAMED MOONSTONE PORTAL SLABS (Centered Glowing Emerald Diamond Rune!)
  // ===========================================================================
  _createMoonstonePortalMaterial() {
    const size = 512;
    const colorC = makeCanvas(size);
    const bumpC = makeCanvas(size);
    const roughC = makeCanvas(size);
    const emissiveC = makeCanvas(size);

    const cCtx = colorC.getContext('2d');
    const bCtx = bumpC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const eCtx = emissiveC.getContext('2d');

    const grain = createTileNoise(16, 3313);
    const vein = createTileNoise(8, 7001);

    // Pure black emissive base so stone NEVER blooms — ONLY the carved emerald diamond rune glows!
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    // Luminous weathered pale moonstone limestone base
    const img = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const d = img.data;
    const bd = bImg.data;
    const rd = rImg.data;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const g = grain(u, v);
        const vn = Math.sin((u * 3.0 + vein(u, v) * 1.4) * Math.PI * 2) * 0.5 + 0.5;
        const marble = g * 18 + (vn > 0.86 ? -12 : 0);
        const idx = (y * size + x) * 4;
        d[idx] = Math.max(0, Math.min(255, 198 + marble));
        d[idx + 1] = Math.max(0, Math.min(255, 208 + marble));
        d[idx + 2] = Math.max(0, Math.min(255, 198 + marble));
        d[idx + 3] = 255;

        const bv = Math.floor(175 + g * 35);
        bd[idx] = bd[idx + 1] = bd[idx + 2] = bv;
        bd[idx + 3] = 255;

        const rv = Math.floor(138 + g * 36);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
        rd[idx + 3] = 255;
      }
    }
    cCtx.putImageData(img, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    // Crisp recessed sanctuary stone border frame around each Moonstone slab
    cCtx.strokeStyle = '#5f6f66';
    cCtx.lineWidth = 18;
    cCtx.strokeRect(9, 9, size - 18, size - 18);

    cCtx.strokeStyle = '#9aa89b';
    cCtx.lineWidth = 4;
    cCtx.strokeRect(26, 26, size - 52, size - 52);

    // Subtle inlaid antique-bronze corner brackets
    cCtx.strokeStyle = '#9b8352';
    cCtx.lineWidth = 5;
    const cornerLen = 46;
    const corners = [
      [26, 26, 1, 1],
      [size - 26, 26, -1, 1],
      [26, size - 26, 1, -1],
      [size - 26, size - 26, -1, -1],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy, dx, dy] = corners[i];
      cCtx.beginPath();
      cCtx.moveTo(cx + dx * cornerLen, cy);
      cCtx.lineTo(cx, cy);
      cCtx.lineTo(cx, cy + dy * cornerLen);
      cCtx.stroke();
    }

    // Recessed bump bevel along outer border & inner frame
    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 14;
    bCtx.strokeRect(10, 10, size - 20, size - 20);
    bCtx.strokeStyle = '#555555';
    bCtx.lineWidth = 5;
    bCtx.strokeRect(28, 28, size - 56, size - 56);

    // Centered Carved Glowing Emerald Diamond Rune Glyph (signature portalable signifier)
    const cx = size * 0.5;
    const cy = size * 0.5;

    const drawDiamondGlyph = (ctx, strokeCol, lw, fillCoreCol = null) => {
      ctx.save();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'miter';

      // Outer elongated diamond
      ctx.beginPath();
      ctx.moveTo(cx, cy - 86);
      ctx.lineTo(cx + 58, cy);
      ctx.lineTo(cx, cy + 86);
      ctx.lineTo(cx - 58, cy);
      ctx.closePath();
      ctx.stroke();

      // Inner nested diamond
      ctx.beginPath();
      ctx.moveTo(cx, cy - 52);
      ctx.lineTo(cx + 34, cy);
      ctx.lineTo(cx, cy + 52);
      ctx.lineTo(cx - 34, cy);
      ctx.closePath();
      ctx.stroke();

      // Delicate cardinal rune ticks extending from the diamond points
      ctx.beginPath();
      ctx.moveTo(cx, cy - 114); ctx.lineTo(cx, cy - 92);
      ctx.moveTo(cx, cy + 92);  ctx.lineTo(cx, cy + 114);
      ctx.moveTo(cx - 82, cy);  ctx.lineTo(cx - 64, cy);
      ctx.moveTo(cx + 64, cy);  ctx.lineTo(cx + 82, cy);
      ctx.stroke();

      if (fillCoreCol) {
        ctx.fillStyle = fillCoreCol;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 22);
        ctx.lineTo(cx + 14, cy);
        ctx.lineTo(cx, cy + 22);
        ctx.lineTo(cx - 14, cy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    // Etch recessed channel in color & bump
    drawDiamondGlyph(cCtx, '#244738', 11, '#26694a');
    drawDiamondGlyph(bCtx, '#2a2a2a', 11, '#3a3a3a');

    // Crisp luminous emerald rune line on color + pure white/emerald on emissive map
    drawDiamondGlyph(cCtx, '#52ffb0', 4.5, '#7effc4');

    eCtx.shadowColor = '#34ffa0';
    eCtx.shadowBlur = 14;
    drawDiamondGlyph(eCtx, '#ffffff', 5.5, '#ffffff');
    eCtx.shadowBlur = 0;
    drawDiamondGlyph(eCtx, '#ffffff', 3.0, '#ffffff');

    const mat = new THREE.MeshStandardMaterial({
      map: this._registerTexture(colorC, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(bumpC, { colorSpace: THREE.NoColorSpace }),
      bumpScale: 0.04,
      roughnessMap: this._registerTexture(roughC, { colorSpace: THREE.NoColorSpace }),
      roughness: 0.62,
      metalness: 0.06,
      emissive: new THREE.Color(COLORS.RIFT_A || 0x36ffa4),
      emissiveMap: this._registerTexture(emissiveC, { colorSpace: THREE.SRGBColorSpace }),
      emissiveIntensity: 1.45,
    });
    this._moonstoneMat = mat;
    return mat;
  }

  // ===========================================================================
  // 4. LAYERED HANGING FOREST IVY VINES (Crisp Tapered Leaves & Draping Stems)
  // ===========================================================================
  _createHangingVineMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const rand = createSeededRandom(31415);

    ctx.clearRect(0, 0, size, size);

    const strands = 5;
    for (let s = 0; s < strands; s++) {
      const baseX = 28 + (s / (strands - 1)) * (size - 56) + (rand() - 0.5) * 14;
      const len = size * (0.64 + rand() * 0.34);
      const swayAmp = 10 + rand() * 14;
      const swayPhase = rand() * Math.PI * 2;

      // Dark mossy vine stem
      ctx.strokeStyle = '#253b1f';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let y = 0; y <= len; y += 6) {
        const x = baseX + Math.sin(y * 0.032 + swayPhase) * swayAmp;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Overlapping heart-shaped ivy leaves alternating left/right along the stem
      const leafSteps = Math.floor(len / 13);
      for (let l = 1; l < leafSteps; l++) {
        const y = l * 13 + (rand() - 0.5) * 4;
        const t = y / len;
        const x = baseX + Math.sin(y * 0.032 + swayPhase) * swayAmp;
        const side = l % 2 === 0 ? 1 : -1;
        const leafSize = (11 + rand() * 7) * (1.0 - t * 0.42);
        const angle = side * (0.45 + rand() * 0.55);

        ctx.save();
        ctx.translate(x + side * 4, y);
        ctx.rotate(angle);

        const gShift = Math.floor(rand() * 28);
        const grad = ctx.createLinearGradient(0, -leafSize * 0.5, 0, leafSize);
        grad.addColorStop(0, `rgb(${42 + gShift},${96 + gShift},${36 + Math.floor(gShift * 0.5)})`);
        grad.addColorStop(1, `rgb(${68 + gShift},${142 + gShift},${48 + Math.floor(gShift * 0.5)})`);
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.moveTo(0, -leafSize * 0.3);
        ctx.bezierCurveTo(leafSize * 0.85, -leafSize * 0.2, leafSize * 0.75, leafSize * 0.7, 0, leafSize);
        ctx.bezierCurveTo(-leafSize * 0.75, leafSize * 0.7, -leafSize * 0.85, -leafSize * 0.2, 0, -leafSize * 0.3);
        ctx.closePath();
        ctx.fill();

        // Crisp sunlit leaf midrib highlight
        ctx.strokeStyle = 'rgba(176, 224, 126, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, leafSize * 0.78);
        ctx.stroke();
        ctx.restore();
      }
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace, repeat: false }),
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.02,
    });
  }

  // ===========================================================================
  // 5. SUPPORTING ARCHITECTURAL, BRONZE, FOLIAGE & VOLUMETRIC MATERIALS
  // ===========================================================================
  _createBaseboardMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#4f5d52');
    grad.addColorStop(0.18, '#38453b');
    grad.addColorStop(0.85, '#2b362e');
    grad.addColorStop(1, '#1c241f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#917a4d';
    ctx.fillRect(0, 18, size, 10);
    ctx.fillStyle = 'rgba(14, 20, 16, 0.45)';
    ctx.fillRect(0, 28, size, 6);

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      roughness: 0.82,
      metalness: 0.14,
    });
  }

  _createPillarStoneMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const b = makeCanvas(size);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');

    ctx.fillStyle = '#536056';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);

    // Fluted vertical column grooves + horizontal stone drum joints
    const flutes = 8;
    const fw = size / flutes;
    for (let i = 0; i < flutes; i++) {
      const x = i * fw;
      const g = ctx.createLinearGradient(x, 0, x + fw, 0);
      g.addColorStop(0, '#3a463d');
      g.addColorStop(0.25, '#627064');
      g.addColorStop(0.5, '#4c594f');
      g.addColorStop(0.8, '#69776a');
      g.addColorStop(1, '#3a463d');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, fw, size);

      const bg = bCtx.createLinearGradient(x, 0, x + fw, 0);
      bg.addColorStop(0, '#505050');
      bg.addColorStop(0.5, '#d8d8d8');
      bg.addColorStop(1, '#505050');
      bCtx.fillStyle = bg;
      bCtx.fillRect(x, 0, fw, size);
    }

    for (let j = 1; j < 4; j++) {
      const y = (j / 4) * size;
      ctx.fillStyle = 'rgba(20, 26, 22, 0.58)';
      ctx.fillRect(0, y - 2, size, 4);
      bCtx.fillStyle = '#202020';
      bCtx.fillRect(0, y - 2, size, 4);
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(b, { colorSpace: THREE.NoColorSpace }),
      bumpScale: 0.045,
      roughness: 0.84,
      metalness: 0.08,
    });
  }

  _createWeatheredBronzeMaterial(isBrightBracket = false) {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const rand = createSeededRandom(isBrightBracket ? 8021 : 4019);

    ctx.fillStyle = isBrightBracket ? '#8a7246' : '#4a4332';
    ctx.fillRect(0, 0, size, size);

    // Subtle brushed bronze streaks + aged verdigris patina
    for (let i = 0; i < 90; i++) {
      const y = rand() * size;
      ctx.fillStyle = rand() < 0.24
        ? 'rgba(56, 108, 86, 0.18)'
        : isBrightBracket
          ? 'rgba(214, 186, 122, 0.16)'
          : 'rgba(130, 114, 78, 0.14)';
      ctx.fillRect(0, y, size, 1 + rand() * 4);
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      roughness: isBrightBracket ? 0.34 : 0.48,
      metalness: isBrightBracket ? 0.84 : 0.72,
    });
  }

  _createAstrolabeGoldMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#b58d42');
    grad.addColorStop(0.5, '#e8c775');
    grad.addColorStop(1, '#9b7430');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Delicate engraved celestial graduation ticks
    ctx.strokeStyle = 'rgba(72, 48, 14, 0.48)';
    ctx.lineWidth = 2;
    for (let x = 8; x < size; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, x % 32 === 0 ? 48 : 26);
      ctx.stroke();
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      roughness: 0.28,
      metalness: 0.88,
      emissive: new THREE.Color(0x3a2608),
      emissiveIntensity: 0.45,
    });
  }

  _createLushMossMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const b = makeCanvas(size);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');
    const rand = createSeededRandom(6123);

    ctx.fillStyle = '#335d2c';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 4 + rand() * 11;
      const bright = rand();
      ctx.fillStyle = bright > 0.65
        ? 'rgba(104, 162, 64, 0.55)'
        : bright > 0.3
          ? 'rgba(66, 118, 48, 0.62)'
          : 'rgba(34, 68, 30, 0.62)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const bv = Math.floor(110 + bright * 120);
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.8, 0, Math.PI * 2);
      bCtx.fill();
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(b, { colorSpace: THREE.NoColorSpace }),
      bumpScale: 0.05,
      roughness: 0.94,
      metalness: 0.0,
    });
  }

  _createCrystalGlassMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');

    ctx.fillStyle = 'rgba(175, 224, 214, 0.22)';
    ctx.fillRect(0, 0, size, size);

    // Subtle beveled glass pane reflections
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, 'rgba(235, 255, 248, 0.24)');
    grad.addColorStop(0.35, 'rgba(140, 210, 200, 0.04)');
    grad.addColorStop(0.68, 'rgba(235, 255, 248, 0.16)');
    grad.addColorStop(1, 'rgba(110, 180, 175, 0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(218, 246, 236, 0.35)';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, size - 8, size - 8);

    return new THREE.MeshPhysicalMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      color: 0xc8eee6,
      transparent: true,
      opacity: 0.32,
      roughness: 0.12,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  _createAcidMireMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const n1 = createTileNoise(8, 2219);
    const n2 = createTileNoise(16, 4493);

    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const w = n1(u, v) * 0.65 + n2(u, v) * 0.35;
        const foam = w > 0.68 ? (w - 0.68) * 3.1 : 0;
        const idx = (y * size + x) * 4;
        d[idx] = Math.min(255, Math.floor(24 + w * 46 + foam * 115));
        d[idx + 1] = Math.min(255, Math.floor(72 + w * 115 + foam * 95));
        d[idx + 2] = Math.min(255, Math.floor(42 + w * 54 + foam * 40));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace });
    this._acidTextures.push(map);

    const mat = new THREE.MeshStandardMaterial({
      map,
      emissive: new THREE.Color(0x28c868),
      emissiveMap: map,
      emissiveIntensity: 0.72,
      roughness: 0.26,
      metalness: 0.12,
    });
    this._acidMat = mat;
    return mat;
  }

  _createCavernCrystalMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0x52e5ff,
      emissive: new THREE.Color(0x2ad4f5),
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.15,
    });
  }

  _createAncientBarkMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const b = makeCanvas(size);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');
    const rand = createSeededRandom(5591);

    ctx.fillStyle = '#3b2e22';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 64; i++) {
      const x = rand() * size;
      const w = 3 + rand() * 8;
      ctx.fillStyle = rand() < 0.3 ? 'rgba(28, 20, 14, 0.75)' : 'rgba(74, 58, 42, 0.55)';
      ctx.fillRect(x, 0, w, size);
      bCtx.fillStyle = rand() < 0.45 ? '#353535' : '#c4c4c4';
      bCtx.fillRect(x, 0, w, size);
    }

    // Occasional soft green moss patches clinging to ancient bark
    for (let i = 0; i < 12; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 24;
      const mg = ctx.createRadialGradient(x, y, 2, x, y, r);
      mg.addColorStop(0, 'rgba(66, 108, 46, 0.55)');
      mg.addColorStop(1, 'rgba(66, 108, 46, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(b, { colorSpace: THREE.NoColorSpace }),
      bumpScale: 0.06,
      roughness: 0.92,
      metalness: 0.02,
    });
  }

  _createCanopyFoliageMaterial(isDistant = false) {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const rand = createSeededRandom(isDistant ? 9127 : 7411);

    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;

    for (let i = 0; i < 150; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * (size * 0.41);
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      const leafR = 11 + rand() * 17;
      const lit = 1.0 - rad / (size * 0.46);

      const r = isDistant ? 44 + lit * 26 : 42 + lit * 48;
      const g = isDistant ? 82 + lit * 34 : 88 + lit * 72;
      const b = isDistant ? 68 + lit * 22 : 38 + lit * 26;

      ctx.fillStyle = `rgba(${Math.floor(r)},${Math.floor(g)},${Math.floor(b)},0.92)`;
      ctx.beginPath();
      ctx.ellipse(x, y, leafR, leafR * 0.68, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace, repeat: false }),
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
    });
  }

  _createFernMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    const cx = size * 0.5;
    ctx.strokeStyle = '#3b6c2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, size - 6);
    ctx.lineTo(cx, 12);
    ctx.stroke();

    const pairs = 15;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1);
      const y = size - 20 - t * (size - 40);
      const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 96 + 10;
      const h = 11 * (1 - t * 0.45);

      for (const side of [-1, 1]) {
        const g = ctx.createLinearGradient(cx, y, cx + side * span, y - 8);
        g.addColorStop(0, '#2e5d28');
        g.addColorStop(0.65, '#4f9638');
        g.addColorStop(1, '#7fc252');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx, y + h * 0.45);
        ctx.quadraticCurveTo(cx + side * span * 0.55, y - h, cx + side * span, y - 6);
        ctx.quadraticCurveTo(cx + side * span * 0.55, y + h * 0.75, cx, y - h * 0.25);
        ctx.closePath();
        ctx.fill();
      }
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace, repeat: false }),
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
    });
  }

  _createTallGrassMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const rand = createSeededRandom(2089);
    ctx.clearRect(0, 0, size, size);

    for (let i = 0; i < 24; i++) {
      const bx = 22 + rand() * (size - 44);
      const bh = size * (0.48 + rand() * 0.46);
      const bend = (rand() - 0.5) * 44;
      const bw = 5 + rand() * 5;

      const grad = ctx.createLinearGradient(bx, size, bx + bend, size - bh);
      grad.addColorStop(0, '#244820');
      grad.addColorStop(0.55, '#4d8c36');
      grad.addColorStop(1, '#98cc5c');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.5, size);
      ctx.quadraticCurveTo(bx + bend * 0.45 - bw * 0.2, size - bh * 0.55, bx + bend, size - bh);
      ctx.quadraticCurveTo(bx + bend * 0.45 + bw * 0.2, size - bh * 0.55, bx + bw * 0.5, size);
      ctx.closePath();
      ctx.fill();
    }

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace, repeat: false }),
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    });
  }

  _createObsidianStoneDebrisMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0x26302d,
      roughness: 0.78,
      metalness: 0.16,
    });
  }

  _createSanctuaryMushroomMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0x62f2b4,
      emissive: new THREE.Color(0x30d898),
      emissiveIntensity: 0.92,
      roughness: 0.42,
      metalness: 0.05,
    });
  }

  _createVolumetricRayMaterial(isTwilight = false) {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    // Horizontally feathered beam fading cleanly toward top and bottom (zero hard edges)
    const hGrad = ctx.createLinearGradient(0, 0, size, 0);
    hGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.28, 'rgba(255,255,255,0.42)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,0.88)');
    hGrad.addColorStop(0.72, 'rgba(255,255,255,0.42)');
    hGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, size, size);

    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, size);
    vGrad.addColorStop(0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.18, 'rgba(255,255,255,0.92)');
    vGrad.addColorStop(0.65, 'rgba(255,255,255,0.55)');
    vGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, size, size);

    return new THREE.MeshBasicMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace, repeat: false }),
      color: isTwilight ? 0x6ac8ff : 0xffe6a6,
      transparent: true,
      opacity: isTwilight ? 0.16 : 0.21,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  _createForestGroundMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const ctx = c.getContext('2d');
    const n1 = createTileNoise(8, 3037);
    const n2 = createTileNoise(16, 6199);

    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const w = n1(u, v) * 0.65 + n2(u, v) * 0.35;
        const idx = (y * size + x) * 4;
        d[idx] = Math.floor(26 + w * 28);
        d[idx + 1] = Math.floor(46 + w * 44);
        d[idx + 2] = Math.floor(24 + w * 22);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace });
    tex.repeat.set(16, 16);

    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.96,
      metalness: 0.0,
    });
  }

  _createRunicRelicStoneMaterial() {
    const size = 256;
    const c = makeCanvas(size);
    const b = makeCanvas(size);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');

    ctx.fillStyle = '#313d36';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);

    // Carved sunken square frame & diagonal rune filigree on every relic face
    ctx.strokeStyle = '#1b241f';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 14;
    bCtx.strokeRect(18, 18, size - 36, size - 36);

    ctx.strokeStyle = '#8b7448';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, size - 64, size - 64);

    ctx.strokeStyle = '#47594e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 48);
    ctx.lineTo(size - 48, size * 0.5);
    ctx.lineTo(size * 0.5, size - 48);
    ctx.lineTo(48, size * 0.5);
    ctx.closePath();
    ctx.stroke();

    return new THREE.MeshStandardMaterial({
      map: this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(b, { colorSpace: THREE.NoColorSpace }),
      bumpScale: 0.04,
      roughness: 0.64,
      metalness: 0.22,
    });
  }

  /**
   * Disposes every generated procedural texture and material cleanly on engine teardown.
   */
  dispose() {
    for (let i = 0; i < this._textures.length; i++) {
      this._textures[i].dispose();
    }
    for (const mat of this._materials.values()) {
      mat.dispose();
    }
    this._textures.length = 0;
    this._acidTextures.length = 0;
    this._materials.clear();
    this._moonstoneMat = null;
    this._acidMat = null;
  }
}