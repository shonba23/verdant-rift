import * as THREE from 'three';
import { COLORS } from './Constants.js';
import {
  paintSanctuaryFloor,
  paintSanctuaryMedallion,
  paintSanctuaryWall,
  paintAshlarBlocks,
  paintClearWater,
  paintMeadowTurf,
} from './SanctuarySurfaces.js';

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
 *  - `floor`       : 4 m Sanctuary Floor Tile: weathered flagstones with moss in the joints and
 *                    an inlaid bronze/verdigris octagonal rune lattice (+ `floorMedallion` decal).
 *  - `sanctuaryWall`: 4 m Sanctuary Wall Panel: pilasters, bronze bands, knotwork relief, rune
 *                    frieze, ivy and a carved plinth (normal + roughness/metal maps).
 *  - `dark`        : Weathered ashlar blocks matching the sanctuary stone.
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
    this._waterTime = { value: 0 };
    this._floorPaint = null;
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
    this._waterTime.value = elapsed;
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
    this._materials.set('floor', this._createSanctuaryFloorMaterial());
    this._materials.set('floorMedallion', this._createFloorMedallionMaterial());
    this._materials.set('dark', this._createAshlarMaterial(false));
    this._materials.set('sanctuaryWall', this._createSanctuaryWallMaterial());
    this._materials.set('baseboard', this._createBaseboardMaterial());
    this._materials.set('pillarStone', this._createPillarStoneMaterial());
    this._materials.set('white', this._createMoonstonePortalMaterial());
    this._materials.set('trimMetal', this._createWeatheredBronzeMaterial(false));
    this._materials.set('bronze', this._createWeatheredBronzeMaterial(true));
    this._materials.set('astrolabeGold', this._createAstrolabeGoldMaterial());
    this._materials.set('cascade', this._createCascadeMaterial());
    this._materials.set('moss', this._createLushMossMaterial());
    this._materials.set('vine', this._createHangingVineMaterial());
    this._materials.set('glass', this._createCrystalGlassMaterial());
    this._materials.set('acid', this._createAcidMireMaterial());
    this._materials.set('cavernRock', this._createAshlarMaterial(true));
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
    this._materials.set('torchFlame', this._createTorchFlameMaterial());
    this._materials.set('meadowTurf', this._createMeadowTurfMaterial());
    this._materials.set('heartwoodGlow', this._createHeartwoodGlowMaterial());
    // Decorative-only buckets (door archways, sconces): same look, never collider-backed
    this._materials.set('archStone', this._materials.get('dark'));
    this._materials.set('archBronze', this._materials.get('trimMetal'));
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

  // A single animated sheet per spillway. Reuse the water clock so pausing
  // and zone changes don't need a separate animation loop.
  _createCascadeMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { clockTime: this._waterTime },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `
        varying vec2 flowUV;
        void main() {
          flowUV = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 flowUV;
        uniform float clockTime;
        void main() {
          float y = flowUV.y;
          float t = clockTime * 2.3 + 5.0 * y;
          float x = flowUV.x + 0.009 * sin(t * 3.0 + flowUV.x * 14.0);
          float edge = smoothstep(0.0, 0.12, min(x, 1.0 - x));
          float ribbons = sin(57.0*x + sin(t)) * sin(103.0*x - cos(t*1.7));
          float glint = pow(max(0.0, sin(184.0*x + sin(t*4.0))), 6.0);
          float foam = 1.0 - smoothstep(0.0, 0.13 + ribbons*0.07, y);
          float light = clamp(0.34 + 0.32*ribbons + 0.35*glint + foam, 0.0, 1.0);
          vec3 water = mix(vec3(0.055,0.26,0.27), vec3(0.87,1.0,0.95), light);
          gl_FragColor = vec4(water, edge * (0.47 + 0.5*light));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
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
  // 1-2. SANCTUARY FLOOR TILE, WALL PANEL & ASHLAR (see SanctuarySurfaces.js)
  // ===========================================================================
  _surfaceMaterial(painted, { normalScale = 1.0, envMapIntensity = 1.0, extra = {} } = {}) {
    const mask = this._registerTexture(painted.mask, { colorSpace: THREE.NoColorSpace });
    const mat = new THREE.MeshStandardMaterial({
      map: this._registerTexture(painted.color, { colorSpace: THREE.SRGBColorSpace }),
      normalMap: this._registerTexture(painted.normal, { colorSpace: THREE.NoColorSpace }),
      normalScale: new THREE.Vector2(normalScale, normalScale),
      roughnessMap: mask,
      metalnessMap: mask,
      roughness: 1.0,
      metalness: 1.0,
      envMapIntensity,
      ...extra,
    });
    return mat;
  }

  /** 4 m x 4 m weathered flagstone slab with the inlaid bronze octagonal rune lattice. */
  _createSanctuaryFloorMaterial() {
    // Kept so the clear water can show the same lattice under its surface without repainting
    this._floorPaint = paintSanctuaryFloor(1024);
    return this._surfaceMaterial(this._floorPaint, { normalScale: 1.1 });
  }

  /** Bronze centre medallion decal laid on a room's central floor tile. */
  _createFloorMedallionMaterial() {
    const painted = paintSanctuaryMedallion(512);
    const tex = (c, cs) => this._registerTexture(c, { colorSpace: cs, repeat: false });
    const mask = tex(painted.mask, THREE.NoColorSpace);
    return new THREE.MeshStandardMaterial({
      map: tex(painted.color, THREE.SRGBColorSpace),
      normalMap: tex(painted.normal, THREE.NoColorSpace),
      roughnessMap: mask,
      metalnessMap: mask,
      roughness: 1.0,
      metalness: 1.0,
      alphaTest: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }

  /** 4 m wide pilastered wall panel (two 6 m storeys) for room shells and divider walls. */
  _createSanctuaryWallMaterial() {
    return this._surfaceMaterial(paintSanctuaryWall(640), { normalScale: 1.0 });
  }

  /** Weathered ashlar blocks for stairs, plinths and puzzle masonry (outdoor + cavern). */
  _createAshlarMaterial(isCavern = false) {
    return this._surfaceMaterial(paintAshlarBlocks(512, 2.8, isCavern), { normalScale: 1.0 });
  }

  /** Torch flames on the wall sconces: unlit, bright enough to catch the bloom pass. */
  _createTorchFlameMaterial() {
    return new THREE.MeshBasicMaterial({
      color: new THREE.Color(1, 1, 1).multiplyScalar(2.0),
      vertexColors: true,
      toneMapped: false,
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
    grad.addColorStop(0, '#7a776d');
    grad.addColorStop(0.18, '#5d5a52');
    grad.addColorStop(0.85, '#4a4842');
    grad.addColorStop(1, '#2e2c28');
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

    ctx.fillStyle = '#6e6c64';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);

    // Fluted vertical column grooves + horizontal stone drum joints
    const flutes = 8;
    const fw = size / flutes;
    for (let i = 0; i < flutes; i++) {
      const x = i * fw;
      const g = ctx.createLinearGradient(x, 0, x + fw, 0);
      g.addColorStop(0, '#4a4842');
      g.addColorStop(0.25, '#827f74');
      g.addColorStop(0.5, '#625f57');
      g.addColorStop(0.8, '#8a877c');
      g.addColorStop(1, '#4a4842');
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

    // Aged verdigris blooms to match the sanctuary floor and wall inlays
    for (let i = 0; i < 26; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 8 + rand() * 30;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          g.addColorStop(0, isBrightBracket ? 'rgba(84, 156, 132, 0.45)' : 'rgba(72, 140, 118, 0.55)');
          g.addColorStop(1, 'rgba(72, 140, 118, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
      }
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

  /**
   * Sanctuary Deep Water Hazard: dark churning water with one whirlpool per 4 m tile. The
   * vortex is spun rigidly around each tile centre in the shader (no texture winding), with
   * an arcane emissive glow that pulses in update().
   */
  /**
   * Sanctuary Water Block: clear shallow water over the submerged flagstone and bronze lattice.
   * Used for every hazard pool (style 'acid'); the kill volume is unchanged, only the look.
   * The shader scrolls two ripple normal layers, bends the floor under them a little and adds
   * moving caustic light; all of it is continuous in world UVs, so 4 m tiles meet with no seams.
   */
  _createAcidMireMaterial() {
    const floor = this._floorPaint || paintSanctuaryFloor(1024);
    const painted = paintClearWater(floor.color, 256);
    const mat = new THREE.MeshStandardMaterial({
      map: this._registerTexture(painted.color, { colorSpace: THREE.SRGBColorSpace }),
      normalMap: this._registerTexture(painted.normal, { colorSpace: THREE.NoColorSpace }),
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.06,
      metalness: 0.0,
      emissive: new THREE.Color(0xd2ffc8),
      emissiveIntensity: 0.34,
    });
    const waterTime = this._waterTime;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterTime;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `uniform float uWaterTime;
float vrCausticLayer(vec2 p, float t) {
  vec2 q = p + 0.9 * vec2(sin(p.y * 0.9 + t * 0.8), cos(p.x * 0.8 - t * 0.7));
  float n = abs(sin(q.x) + sin(q.y) + 0.35 * sin(q.x * 1.7 - q.y * 1.3 + t));
  return smoothstep(0.3, 0.0, n);
}
float vrCaustics(vec2 uv, float t) {
  vec2 p = uv * 5.0;
  float a = vrCausticLayer(p, t);
  float b = vrCausticLayer(p * 1.37 + vec2(3.1, 1.7), t * 1.21 + 2.0);
  return a * 0.45 + b * 0.35 + a * b * 0.9;
}
void main() {
  vec2 vrUv1 = vMapUv * 3.0 + uWaterTime * vec2(0.031, 0.019);
  vec2 vrUv2 = vMapUv * 2.3 + uWaterTime * vec2(-0.023, 0.017);
  vec3 vrRipple = texture2D(normalMap, vrUv1).xyz + texture2D(normalMap, vrUv2).xyz - 1.0;
  vec2 vrUv = vMapUv + vrRipple.xy * 0.012;`)
        .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace(/vMapUv/g, 'vrUv'))
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(
          'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          'vec3 mapN = normalize(vrRipple);'
        ))
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance *= vrCaustics(vrUv, uWaterTime * 0.9);`);
    };
    mat.customProgramCacheKey = () => 'vr-clear-water';
    this._acidMat = mat;
    return mat;
  }

  /**
   * Glowing heartwood core inside the Heartwood Tree's trunk split: molten amber heart fading
   * to the lens edge, cyan sap veins running along it and a few faint rune marks.
   */
  _createHeartwoodGlowMaterial() {
    const W = 128;
    const H = 384;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const rand = createSeededRandom(4471);
    const g = ctx.createRadialGradient(W / 2, H * 0.52, 4, W / 2, H * 0.52, H * 0.5);
    g.addColorStop(0, '#fff3c4');
    g.addColorStop(0.25, '#ffb43c');
    g.addColorStop(0.6, '#c8580e');
    g.addColorStop(1, '#3a1606');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      ctx.strokeStyle = k < 2 ? 'rgba(120,250,255,0.95)' : 'rgba(150,240,255,0.6)';
      ctx.lineWidth = k < 2 ? 4 : 2;
      ctx.beginPath();
      let x = W * (0.3 + rand() * 0.4);
      ctx.moveTo(x, H * 0.04);
      for (let y = H * 0.04; y < H * 0.96; y += 16) {
        x += (rand() - 0.5) * 14;
        x = Math.min(W * 0.8, Math.max(W * 0.2, x));
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,250,220,0.7)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 5; r++) {
      const cx = W * (0.35 + rand() * 0.3);
      const cy = H * (0.3 + r * 0.1);
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 7);
      ctx.lineTo(cx, cy + 7);
      ctx.lineTo(cx + 6, cy - 7);
      if (rand() > 0.5) { ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy); }
      ctx.stroke();
    }
    const map = this._registerTexture(c, { colorSpace: THREE.SRGBColorSpace, repeat: false });
    return new THREE.MeshBasicMaterial({
      map,
      color: new THREE.Color(1.6, 1.4, 1.2),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }

  /** Meadow turf ground for the Sanctuary Grass Block beds. */
  _createMeadowTurfMaterial() {
    const painted = paintMeadowTurf(512);
    const mat = this._surfaceMaterial(painted, { normalScale: 0.8 });
    mat.metalness = 0.0;
    mat.metalnessMap = null;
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