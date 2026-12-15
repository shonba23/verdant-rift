import * as THREE from 'three';
import { COLORS } from './Constants.js';

/**
 * Biome atmosphere presets contrasting warm sunlit sage-gold outdoor ruins against
 * deep starry indigo-teal celestial/observatory vistas so gold, cyan, and emerald
 * emissives pop cleanly without washing out masonry.
 */
const BIOME_MOODS = Object.freeze({
  prologue: {
    music: 'prologue',
    zenith: 0x3b7896,
    horizon: 0xd8d7b2,
    groundMist: 0x4b6352,
    cloudTint: 0xfff4d6,
    nebulaA: 0x26485a,
    nebulaB: 0x3c3266,
    sunColor: 0xffe2aa,
    sunDir: [-0.48, 0.86, 0.28],
    sunIntensity: 3.25,
    hemiSky: 0xdcece2,
    hemiGround: 0x687053,
    hemiIntensity: 1.65,
    ambientColor: 0xb4c6b1,
    ambientIntensity: 0.53,
    fogColor: 0x8ea38e,
    fogDensity: 0.0115,
    nightMix: 0.0,
    starDensity: 0.0,
    cloudCover: 0.44,
    exposure: 1.13,
  },
  chapter1: {
    music: 'chapter1',
    zenith: 0x2e6d8a,
    horizon: 0xd6d2a4,
    groundMist: 0x3f5946,
    cloudTint: 0xfff0c8,
    nebulaA: 0x204254,
    nebulaB: 0x382e5e,
    sunColor: 0xffdf99,
    sunDir: [0.46, 0.52, -0.72],
    sunIntensity: 2.55,
    hemiSky: 0xd6eadc,
    hemiGround: 0x2f4332,
    hemiIntensity: 1.02,
    ambientColor: 0x667d6e,
    ambientIntensity: 0.30,
    fogColor: 0x849c84,
    fogDensity: 0.0110,
    nightMix: 0.0,
    starDensity: 0.0,
    cloudCover: 0.48,
    exposure: 1.05,
  },
  chapter2: {
    music: 'chapter1',
    zenith: 0x2a6978,
    horizon: 0xc9d2a8,
    groundMist: 0x385442,
    cloudTint: 0xf4f2d2,
    nebulaA: 0x1c404d,
    nebulaB: 0x323056,
    sunColor: 0xffe8b4,
    sunDir: [0.38, 0.60, -0.70],
    sunIntensity: 2.40,
    hemiSky: 0xcfe8dc,
    hemiGround: 0x2b4030,
    hemiIntensity: 1.08,
    ambientColor: 0x5c786a,
    ambientIntensity: 0.32,
    fogColor: 0x7a9682,
    fogDensity: 0.0122,
    nightMix: 0.0,
    starDensity: 0.0,
    cloudCover: 0.52,
    exposure: 1.03,
  },
  chapter3: {
    music: 'chapter1',
    zenith: 0x306a8c,
    horizon: 0xe2cf9c,
    groundMist: 0x4d5c46,
    cloudTint: 0xffe9b8,
    nebulaA: 0x264458,
    nebulaB: 0x3e325c,
    sunColor: 0xffd584,
    sunDir: [0.54, 0.44, -0.71],
    sunIntensity: 2.70,
    hemiSky: 0xdfead8,
    hemiGround: 0x384430,
    hemiIntensity: 0.98,
    ambientColor: 0x737d66,
    ambientIntensity: 0.28,
    fogColor: 0x949c7e,
    fogDensity: 0.0105,
    nightMix: 0.0,
    starDensity: 0.0,
    cloudCover: 0.40,
    exposure: 1.06,
  },
  chapter4: {
    music: 'chapter4',
    zenith: 0x091a26,
    horizon: 0x133846,
    groundMist: 0x081c22,
    cloudTint: 0x3d7c8a,
    nebulaA: 0x0e4454,
    nebulaB: 0x1d2b52,
    sunColor: 0x7ee8ff,
    sunDir: [0.22, 0.78, -0.58],
    sunIntensity: 1.45,
    hemiSky: 0x56a4b8,
    hemiGround: 0x102226,
    hemiIntensity: 0.85,
    ambientColor: 0x264852,
    ambientIntensity: 0.34,
    fogColor: 0x112b34,
    fogDensity: 0.0165,
    nightMix: 0.78,
    starDensity: 0.42,
    cloudCover: 0.24,
    exposure: 1.0,
  },
  chapter5: {
    music: 'chapter5',
    zenith: 0x070d22,
    horizon: 0x133548,
    groundMist: 0x091624,
    cloudTint: 0x4a6b96,
    nebulaA: 0x15526a,
    nebulaB: 0x4a246e,
    sunColor: 0x9bd6ff,
    sunDir: [-0.36, 0.48, -0.80],
    sunIntensity: 1.65,
    hemiSky: 0x5a84b2,
    hemiGround: 0x121828,
    hemiIntensity: 0.72,
    ambientColor: 0x283652,
    ambientIntensity: 0.28,
    fogColor: 0x112638,
    fogDensity: 0.0138,
    nightMix: 1.0,
    starDensity: 1.0,
    cloudCover: 0.30,
    exposure: 1.02,
  },
  chapter6: {
    music: 'chapter5',
    zenith: 0x091228,
    horizon: 0x183d4c,
    groundMist: 0x0a1a26,
    cloudTint: 0x527a96,
    nebulaA: 0x18566c,
    nebulaB: 0x3b2664,
    sunColor: 0x9ce2ff,
    sunDir: [-0.28, 0.54, -0.79],
    sunIntensity: 1.72,
    hemiSky: 0x628eb0,
    hemiGround: 0x131d28,
    hemiIntensity: 0.76,
    ambientColor: 0x2a3d52,
    ambientIntensity: 0.29,
    fogColor: 0x142c3c,
    fogDensity: 0.0132,
    nightMix: 0.94,
    starDensity: 0.88,
    cloudCover: 0.32,
    exposure: 1.02,
  },
  chapter7: {
    music: 'chapter5',
    zenith: 0x0a102a,
    horizon: 0x1e3f5a,
    groundMist: 0x0c192b,
    cloudTint: 0x6a82b4,
    nebulaA: 0x1d627c,
    nebulaB: 0x5e2c82,
    sunColor: 0xb6e2ff,
    sunDir: [-0.40, 0.46, -0.79],
    sunIntensity: 1.82,
    hemiSky: 0x6f96c4,
    hemiGround: 0x151b2e,
    hemiIntensity: 0.78,
    ambientColor: 0x31405e,
    ambientIntensity: 0.28,
    fogColor: 0x172d44,
    fogDensity: 0.0124,
    nightMix: 1.0,
    starDensity: 1.0,
    cloudCover: 0.34,
    exposure: 1.04,
  },
  chapter8: {
    music: 'chapter8',
    zenith: 0x142644,
    horizon: 0xd9a866,
    groundMist: 0x1d2b36,
    cloudTint: 0xffe0a8,
    nebulaA: 0x1e5a6e,
    nebulaB: 0x5a326e,
    sunColor: 0xffd788,
    sunDir: [0.14, 0.34, -0.93],
    sunIntensity: 2.55,
    hemiSky: 0xb6c8dc,
    hemiGround: 0x2a2f28,
    hemiIntensity: 0.92,
    ambientColor: 0x52585e,
    ambientIntensity: 0.30,
    fogColor: 0x404e54,
    fogDensity: 0.0112,
    nightMix: 0.56,
    starDensity: 0.72,
    cloudCover: 0.42,
    exposure: 1.06,
  },
});

const MOOD_ALIASES = Object.freeze({
  default: 'prologue',
  menu: 'chapter1',
  grotto: 'chapter4',
  observatory: 'chapter5',
  spire: 'chapter6',
  gale: 'chapter7',
  finale: 'chapter8',
  heartwood: 'chapter8',
});

// =============================================================================
// NaN-SAFE PROCEDURAL SKY DOME SHADER (Daylight Canopy <-> Starry Indigo-Teal Night)
// =============================================================================
const SKY_VERTEX = `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = `
  uniform float uTime;
  uniform float uNightMix;
  uniform float uStarDensity;
  uniform float uCloudCover;
  uniform float uLinearOutput;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundMistColor;
  uniform vec3 uCloudTint;
  uniform vec3 uNebulaA;
  uniform vec3 uNebulaB;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  varying vec3 vWorldDir;

  float safePow(float b, float e) {
    return pow(max(b, 0.0001), e);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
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
      p = m * p * 2.04 + vec2(1.7, 2.9);
      a *= 0.50;
    }
    return v;
  }

  float starLayer(vec3 dir, float scale, float threshold, float timeSec) {
    vec3 p = dir * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float rnd = hash31(id);
    if (rnd < threshold) return 0.0;

    vec3 jitter = vec3(
      hash31(id + 13.1),
      hash31(id + 29.7),
      hash31(id + 47.3)
    ) - 0.5;
    float d = length(f - jitter * 0.62);
    float core = smoothstep(0.16, 0.015, d);
    float twinkle = 0.62 + 0.38 * sin(timeSec * (1.8 + rnd * 3.8) + rnd * 62.83);
    return core * twinkle * smoothstep(threshold, 1.0, rnd);
  }

  void main() {
    vec3 dir = vWorldDir / max(length(vWorldDir), 0.0001);
    vec3 sunDir = uSunDir / max(length(uSunDir), 0.0001);
    float elev = clamp(dir.y, 0.0, 1.0);

    float gradPow = mix(0.56, 0.68, uNightMix);
    vec3 skyCol = mix(uHorizonColor, uZenithColor, safePow(elev, gradPow));

    float horizonBand = exp(-abs(dir.y) * mix(6.5, 4.8, uNightMix));
    skyCol += uHorizonColor * horizonBand * mix(0.22, 0.14, uNightMix);

    if (uNightMix > 0.01 && dir.y > -0.15) {
      vec2 nebUv = (dir.xz / (max(dir.y, 0.05) + 0.52)) * 1.15;
      float nA = fbm(nebUv + vec2(uTime * 0.006, -uTime * 0.004));
      float nB = fbm(nebUv * 1.85 - vec2(uTime * 0.008, uTime * 0.005));
      float nebulaBand = smoothstep(0.26, 0.82, nA * 0.64 + nB * 0.36);
      float aboveHorizon = smoothstep(-0.08, 0.28, dir.y);
      vec3 nebulaCol = mix(uNebulaA, uNebulaB, smoothstep(0.30, 0.76, nB));
      skyCol += nebulaCol * nebulaBand * aboveHorizon * uNightMix * 0.62;

      vec2 rotUv = mat2(0.766, -0.642, 0.642, 0.766) * (dir.xz / (max(dir.y, 0.12) + 0.45));
      float streakWave = sin(rotUv.x * 26.0 + fbm(rotUv * 2.4) * 3.5);
      float streakLine = safePow(max(0.5 + 0.5 * streakWave, 0.0001), 16.0);
      float streakMask = smoothstep(0.18, 0.65, dir.y) * smoothstep(0.42, 0.82, nA);
      vec3 streakCol = mix(vec3(0.45, 0.88, 1.0), vec3(0.84, 0.62, 1.0), nB);
      skyCol += streakCol * streakLine * streakMask * uNightMix * 0.24;
    }

    if (uStarDensity > 0.01 && dir.y > -0.04) {
      float starFade = smoothstep(-0.02, 0.22, dir.y) * uStarDensity;
      float sSmall = starLayer(dir, 58.0, 0.915, uTime);
      float sHero = starLayer(dir, 26.0, 0.968, uTime * 0.8);
      vec3 starTint = mix(vec3(0.78, 0.92, 1.0), vec3(1.0, 0.93, 0.78), hash31(floor(dir * 26.0)));
      skyCol += vec3(0.84, 0.94, 1.0) * sSmall * starFade * 0.78;
      skyCol += starTint * sHero * starFade * 1.22;
    }

    if (uCloudCover > 0.01 && dir.y > 0.01) {
      vec2 cUv = (dir.xz / (dir.y + 0.34)) * 0.95;
      float c1 = fbm(cUv + vec2(uTime * 0.011, -uTime * 0.006));
      float c2 = fbm(cUv * 2.1 - vec2(uTime * 0.016, uTime * 0.009));
      float cloud = smoothstep(1.0 - uCloudCover * 0.95, 0.88, c1 * 0.68 + c2 * 0.32);
      float cloudFade = smoothstep(0.01, 0.16, dir.y) * smoothstep(0.96, 0.32, dir.y);
      float sunDotC = max(dot(dir, sunDir), 0.0);
      vec3 cloudBase = mix(uHorizonColor * 0.86, uCloudTint, 0.55 + safePow(sunDotC, 3.0) * 0.45);
      skyCol = mix(skyCol, cloudBase, cloud * cloudFade * mix(0.62, 0.30, uNightMix));
    }

    float sunDot = max(dot(dir, sunDir), 0.0);
    float sunHalo = safePow(sunDot, mix(14.0, 28.0, uNightMix));
    float sunCore = smoothstep(0.9965, 0.9994, sunDot);
    skyCol += uSunColor * sunHalo * mix(0.42, 0.24, uNightMix);
    skyCol += mix(uSunColor, vec3(1.0, 0.99, 0.95), 0.65) * sunCore * mix(1.18, 0.85, uNightMix);

    float lowerMist = smoothstep(0.04, -0.26, dir.y);
    skyCol = mix(skyCol, uGroundMistColor, lowerMist);
    skyCol = clamp(skyCol, vec3(0.0), vec3(1.24));

    gl_FragColor = vec4(skyCol, 1.0);
    if (uLinearOutput < 0.5) {
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  }
`;

/**
 * Verdant Rift v6.4 — Stylized Atmospheric Lighting, Sky Dome, Procedural IBL &
 * Dynamic Rift Bounce Light Director (`EnvironmentDirector`).
 */
export class EnvironmentDirector {
  /**
   * @param {THREE.Scene|object} sceneOrOpts
   * @param {THREE.WebGLRenderer|null} [renderer=null]
   * @param {import('./RenderPipeline.js').RenderPipeline|null} [renderPipeline=null]
   */
  constructor(sceneOrOpts, renderer = null, renderPipeline = null) {
    if (sceneOrOpts && !sceneOrOpts.isScene && typeof sceneOrOpts === 'object' && sceneOrOpts.scene) {
      this.scene = sceneOrOpts.scene;
      this.renderer = sceneOrOpts.renderer || null;
      this.renderPipeline = sceneOrOpts.renderPipeline || null;
    } else {
      this.scene = sceneOrOpts;
      this.renderer = renderer;
      this.renderPipeline = renderPipeline;
    }

    this.currentMood = 'prologue';
    this._targetMood = BIOME_MOODS.prologue;
    this._moodBlend = 1.0;
    this._lastTexElapsed = -1;
    this._riftLightsEnabled = true;
    this._palette = null;
    this._splashA = 0;
    this._splashB = 0;

    // Pre-allocated color & vector scratch buffers (zero per-frame allocations)
    this._sunOffset = new THREE.Vector3(24, 34, -40);
    this._targetSunDir = new THREE.Vector3(0.42, 0.56, -0.71).normalize();
    this._curSunDir = new THREE.Vector3(0.42, 0.56, -0.71).normalize();

    this._curZenith = new THREE.Color(BIOME_MOODS.prologue.zenith);
    this._curHorizon = new THREE.Color(BIOME_MOODS.prologue.horizon);
    this._curGroundMist = new THREE.Color(BIOME_MOODS.prologue.groundMist);
    this._curCloudTint = new THREE.Color(BIOME_MOODS.prologue.cloudTint);
    this._curNebulaA = new THREE.Color(BIOME_MOODS.prologue.nebulaA);
    this._curNebulaB = new THREE.Color(BIOME_MOODS.prologue.nebulaB);
    this._curSunCol = new THREE.Color(BIOME_MOODS.prologue.sunColor);
    this._curHemiSky = new THREE.Color(BIOME_MOODS.prologue.hemiSky);
    this._curHemiGround = new THREE.Color(BIOME_MOODS.prologue.hemiGround);
    this._curAmbCol = new THREE.Color(BIOME_MOODS.prologue.ambientColor);
    this._curFogCol = new THREE.Color(BIOME_MOODS.prologue.fogColor);

    this._tgtColorA = new THREE.Color();
    this._tmpVec = new THREE.Vector3();

    // Owned GPU assets
    this._skyGeo = null;
    this.skyMat = null;
    this.skyDome = null;
    this._pmremRT = null;

    // Lights & fog alias
    this.fog = null;
    this.ambientLight = null;
    this.hemiLight = null;
    this.sunLight = null;
    this.riftLightA = null;
    this.riftLightB = null;

    this._buildFogAndLights();
    this._buildSkyDome();
    this._buildProceduralIBL();
    this._buildAstrolabeVista();
    this.setMood('prologue', true);
  }

  _buildFogAndLights() {
    this.fog = new THREE.FogExp2(BIOME_MOODS.prologue.fogColor, BIOME_MOODS.prologue.fogDensity);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(BIOME_MOODS.prologue.fogColor);

    this.ambientLight = new THREE.AmbientLight(
      BIOME_MOODS.prologue.ambientColor,
      BIOME_MOODS.prologue.ambientIntensity
    );
    this.hemiLight = new THREE.HemisphereLight(
      BIOME_MOODS.prologue.hemiSky,
      BIOME_MOODS.prologue.hemiGround,
      BIOME_MOODS.prologue.hemiIntensity
    );

    this.sunLight = new THREE.DirectionalLight(
      BIOME_MOODS.prologue.sunColor,
      BIOME_MOODS.prologue.sunIntensity
    );
    this.sunLight.position.copy(this._sunOffset);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2.0;
    this.sunLight.shadow.camera.far = 135.0;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.035;

    this.riftLightA = new THREE.PointLight(COLORS.RIFT_A || 0x36ffa4, 0, 14.5, 1.5);
    this.riftLightB = new THREE.PointLight(COLORS.RIFT_B || 0xffc648, 0, 14.5, 1.5);

    this.scene.add(
      this.ambientLight,
      this.hemiLight,
      this.sunLight,
      this.sunLight.target,
      this.riftLightA,
      this.riftLightB
    );
  }

  _buildSkyDome() {
    this._skyGeo = new THREE.SphereGeometry(195, 36, 22);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uNightMix: { value: 0 },
        uStarDensity: { value: 0 },
        uCloudCover: { value: 0.44 },
        uLinearOutput: { value: 0 },
        uZenithColor: { value: this._curZenith.clone() },
        uHorizonColor: { value: this._curHorizon.clone() },
        uGroundMistColor: { value: this._curGroundMist.clone() },
        uCloudTint: { value: this._curCloudTint.clone() },
        uNebulaA: { value: this._curNebulaA.clone() },
        uNebulaB: { value: this._curNebulaB.clone() },
        uSunColor: { value: this._curSunCol.clone() },
        uSunDir: { value: this._curSunDir.clone() },
      },
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    this.skyDome = new THREE.Mesh(this._skyGeo, this.skyMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -100;
    this.scene.add(this.skyDome);
  }

  _buildProceduralIBL() {
    if (!this.renderer) return;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();

      const envScene = new THREE.Scene();
      const domeGeo = new THREE.SphereGeometry(10, 16, 12);
      const domeMat = new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color(0x5288a4) },
          uMid: { value: new THREE.Color(0xdccda4) },
          uBot: { value: new THREE.Color(0x1f2e24) },
        },
        vertexShader: `
          varying vec3 vP;
          void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot;
          varying vec3 vP;
          void main() {
            float y = vP.y;
            vec3 c = y >= 0.0 ? mix(uMid, uTop, pow(y, 0.65)) : mix(uMid * 0.55, uBot, pow(-y, 0.55));
            gl_FragColor = vec4(c, 1.0);
          }
        `,
        side: THREE.BackSide,
      });
      envScene.add(new THREE.Mesh(domeGeo, domeMat));

      this._pmremRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this._pmremRT.texture;
      if ('environmentIntensity' in this.scene) {
        this.scene.environmentIntensity = 0.58;
      }

      domeGeo.dispose();
      domeMat.dispose();
      pmrem.dispose();
    } catch (_) {
      // Safe fallback if WebGL context is unavailable during headless checks
    }
  }

  /**
   * Returns the procedural PMREM environment texture for viewmodel IBL (`RiftHand.setEnvironment`).
   */
  // ===========================================================================
  // CELESTIAL ASTROLABE SPIRE VISTA (twilight / observatory / finale backdrops)
  // A colossal obsidian spire rising out of the abyss with a blazing cyan-white core,
  // a vertical light beam, three counter-rotating cyan / violet / amber orbital rings
  // carrying glowing orbs, and a halo of suspended faceted shards. It is a far backdrop
  // that follows the focus point (like the sky dome), fades in with the night mix, and
  // costs ~8 draw calls. Fog-free so it reads through the twilight haze.
  // ===========================================================================
  _buildAstrolabeVista() {
    const g = new THREE.Group();
    g.name = 'AstrolabeVista';
    g.visible = false;
    this._vistaGeos = [];
    this._vistaMats = [];
    const geo = (x) => { this._vistaGeos.push(x); return x; };
    const mat = (x) => { x.fog = false; this._vistaMats.push(x); return x; };
    const glow = (hex, k, opacity = 1.0) => mat(new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(k),
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));

    const stoneMat = mat(new THREE.MeshBasicMaterial({ color: 0x121722, transparent: true, opacity: 1.0 }));
    const spire = new THREE.Mesh(geo(new THREE.CylinderGeometry(1.6, 6.5, 170, 6)), stoneMat);
    spire.position.y = -10;
    g.add(spire);
    const tip = new THREE.Mesh(geo(new THREE.ConeGeometry(1.6, 18, 6)), stoneMat);
    tip.position.y = 84;
    g.add(tip);

    const coreMat = glow(0xbff6ff, 2.6);
    const core = new THREE.Mesh(geo(new THREE.OctahedronGeometry(6.5, 0)), coreMat);
    core.scale.set(1, 1.7, 1);
    core.position.y = 34;
    g.add(core);
    this._vistaCore = core;

    const beam = new THREE.Mesh(geo(new THREE.CylinderGeometry(1.4, 2.6, 260, 16, 1, true)), glow(0x7fe9ff, 1.4, 0.32));
    beam.position.y = 120;
    g.add(beam);

    const ringSpecs = [
      { r: 30, hex: 0x48e8ff, tilt: [0.42, 0.0, 0.18], speed: 0.10 },
      { r: 40, hex: 0xc66bff, tilt: [-0.30, 0.0, -0.36], speed: -0.07 },
      { r: 51, hex: 0xffb347, tilt: [0.16, 0.0, 0.52], speed: 0.05 },
    ];
    const orbGeo = geo(new THREE.SphereGeometry(1.9, 12, 10));
    this._vistaRings = [];
    for (let i = 0; i < ringSpecs.length; i++) {
      const rs = ringSpecs[i];
      const holder = new THREE.Group();
      holder.position.y = 34;
      holder.rotation.set(rs.tilt[0], rs.tilt[1], rs.tilt[2]);
      const spin = new THREE.Group();
      const ring = new THREE.Mesh(geo(new THREE.TorusGeometry(rs.r, 0.55, 6, 96)), glow(rs.hex, 1.9));
      ring.rotation.x = Math.PI * 0.5;
      spin.add(ring);
      const orbMat = glow(rs.hex, 2.4);
      for (let k = 0; k < 2; k++) {
        const orb = new THREE.Mesh(orbGeo, orbMat);
        const a = k * Math.PI + i * 0.9;
        orb.position.set(Math.cos(a) * rs.r, 0, Math.sin(a) * rs.r);
        spin.add(orb);
      }
      holder.add(spin);
      g.add(holder);
      this._vistaRings.push({ spin, speed: rs.speed });
    }

    const SHARDS = 42;
    const shardMesh = new THREE.InstancedMesh(geo(new THREE.IcosahedronGeometry(2.4, 0)), stoneMat, SHARDS);
    shardMesh.frustumCulled = false;
    const d = new THREE.Object3D();
    for (let i = 0; i < SHARDS; i++) {
      const a = (i / SHARDS) * Math.PI * 2 + Math.sin(i * 12.9898) * 0.3;
      const r = 58 + ((i * 37) % 23);
      d.position.set(Math.cos(a) * r, 10 + ((i * 53) % 50), Math.sin(a) * r);
      d.rotation.set(i * 0.7, i * 1.3, i * 0.4);
      const sc = 0.6 + ((i * 29) % 10) / 7;
      d.scale.set(sc, sc * 1.6, sc);
      d.updateMatrix();
      shardMesh.setMatrixAt(i, d.matrix);
    }
    g.add(shardMesh);
    this._vistaShards = shardMesh;

    // Fixed bearing from the focus point (north-west of the play space, far beyond the walls)
    this._vistaOffset = new THREE.Vector3(-0.55, 0, -0.84).normalize().multiplyScalar(165);
    this._vistaOffset.y = -18;
    this._vistaFade = 0;
    this.scene.add(g);
    this._vista = g;
  }

  _updateAstrolabeVista(dt, elapsed, focusPos, reducedMotion) {
    if (!this._vista || !this.skyMat) return;
    const night = this.skyMat.uniforms.uNightMix ? this.skyMat.uniforms.uNightMix.value : 0;
    const target = night > 0.45 ? 1 : 0;
    this._vistaFade += (target - this._vistaFade) * Math.min(1, dt * 1.5);
    const vis = this._vistaFade > 0.02;
    this._vista.visible = vis;
    if (!vis) return;
    if (focusPos) {
      this._vista.position.set(focusPos.x + this._vistaOffset.x, focusPos.y + this._vistaOffset.y, focusPos.z + this._vistaOffset.z);
    }
    const f = this._vistaFade;
    for (let i = 0; i < this._vistaMats.length; i++) {
      const m = this._vistaMats[i];
      if (m.userData.baseOpacity === undefined) m.userData.baseOpacity = m.opacity;
      m.opacity = m.userData.baseOpacity * f;
    }
    const motion = reducedMotion ? 0.3 : 1.0;
    for (let i = 0; i < this._vistaRings.length; i++) {
      const r = this._vistaRings[i];
      r.spin.rotation.y += dt * r.speed * motion;
    }
    if (this._vistaCore) {
      this._vistaCore.rotation.y += dt * 0.25 * motion;
      const pulse = 1.0 + Math.sin(elapsed * 1.3) * 0.06 * motion;
      this._vistaCore.scale.set(pulse, 1.7 * pulse, pulse);
    }
    if (this._vistaShards) this._vistaShards.rotation.y += dt * 0.012 * motion;
  }

  getEnvironmentTexture() {
    return this._pmremRT ? this._pmremRT.texture : (this.scene?.environment || null);
  }

  /**
   * Triggers a brief dynamic bounce-light pulse when casting or emerging from a Rift.
   */
  triggerRiftSplash(color = 'primary') {
    const k = typeof color === 'string' ? color.toLowerCase() : '';
    const isSecondary = k === 'secondary' || k === 'yellow' || k === 'orange' || k === 'b';
    if (isSecondary) {
      this._splashB = 1.0;
    } else {
      this._splashA = 1.0;
    }
  }

  setMood(moodKey, instant = false) {
    const rawKey = typeof moodKey === 'string' ? moodKey.toLowerCase() : 'prologue';
    const resolved = BIOME_MOODS[rawKey] ? rawKey : (MOOD_ALIASES[rawKey] || 'prologue');
    const preset = BIOME_MOODS[resolved] || BIOME_MOODS.prologue;

    this.currentMood = resolved;
    this._targetMood = preset;
    this._targetSunDir.set(preset.sunDir[0], preset.sunDir[1], preset.sunDir[2]).normalize();

    if (instant) {
      this._applyPresetImmediate(preset);
    } else {
      this._moodBlend = 0;
    }

    return preset.music;
  }

  _applyPresetImmediate(preset) {
    this._moodBlend = 1.0;

    this._curZenith.setHex(preset.zenith);
    this._curHorizon.setHex(preset.horizon);
    this._curGroundMist.setHex(preset.groundMist);
    this._curCloudTint.setHex(preset.cloudTint);
    this._curNebulaA.setHex(preset.nebulaA);
    this._curNebulaB.setHex(preset.nebulaB);
    this._curSunCol.setHex(preset.sunColor);
    this._curHemiSky.setHex(preset.hemiSky);
    this._curHemiGround.setHex(preset.hemiGround);
    this._curAmbCol.setHex(preset.ambientColor);
    this._curFogCol.setHex(preset.fogColor);
    this._curSunDir.copy(this._targetSunDir);
    this._sunOffset.copy(this._curSunDir).multiplyScalar(58.0);

    if (this.scene.fog) {
      this.scene.fog.color.copy(this._curFogCol);
      this.scene.fog.density = preset.fogDensity;
    }
    if (this.scene.background && this.scene.background.isColor) {
      this.scene.background.copy(this._curFogCol);
    }

    this.sunLight.color.copy(this._curSunCol);
    this.sunLight.intensity = preset.sunIntensity;
    this.hemiLight.color.copy(this._curHemiSky);
    this.hemiLight.groundColor.copy(this._curHemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;
    this.ambientLight.color.copy(this._curAmbCol);
    this.ambientLight.intensity = preset.ambientIntensity;

    const u = this.skyMat.uniforms;
    u.uZenithColor.value.copy(this._curZenith);
    u.uHorizonColor.value.copy(this._curHorizon);
    u.uGroundMistColor.value.copy(this._curGroundMist);
    u.uCloudTint.value.copy(this._curCloudTint);
    u.uNebulaA.value.copy(this._curNebulaA);
    u.uNebulaB.value.copy(this._curNebulaB);
    u.uSunColor.value.copy(this._curSunCol);
    u.uSunDir.value.copy(this._curSunDir);
    u.uNightMix.value = preset.nightMix;
    u.uStarDensity.value = preset.starDensity;
    u.uCloudCover.value = preset.cloudCover;

    if (this.renderer && typeof preset.exposure === 'number') {
      this.renderer.toneMappingExposure = preset.exposure;
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._palette = palette;
    if (this.riftLightA && typeof palette.riftA === 'number') {
      this.riftLightA.color.setHex(palette.riftA);
    }
    if (this.riftLightB && typeof palette.riftB === 'number') {
      this.riftLightB.color.setHex(palette.riftB);
    }
  }

  setRiftLightsEnabled(enabled) {
    this._riftLightsEnabled = Boolean(enabled);
    if (!this._riftLightsEnabled) {
      if (this.riftLightA) this.riftLightA.intensity = 0;
      if (this.riftLightB) this.riftLightB.intensity = 0;
    }
  }

  setSkyLinearOutput(isLinear) {
    if (this.skyMat) {
      this.skyMat.uniforms.uLinearOutput.value = isLinear ? 1.0 : 0.0;
    }
  }

  syncSkyPosition(pos) {
    if (this.skyDome && pos) {
      this.skyDome.position.copy(pos);
    }
  }

  syncRiftLights(primaryRift, secondaryRift, elapsed = 0, proximityBoost = 0, reducedMotion = false) {
    if (!this._riftLightsEnabled) {
      if (this.riftLightA) this.riftLightA.intensity = 0;
      if (this.riftLightB) this.riftLightB.intensity = 0;
      return;
    }

    const pulseAmp = reducedMotion ? 0.04 : 0.14;
    const boost = 1.0 + Math.max(0, Math.min(1, Number(proximityBoost) || 0)) * 0.45;

    const applyLight = (light, rift, phase, fallbackHex, splash) => {
      if (!light) return;
      if (!rift || rift.openAnim <= 0.02) {
        light.intensity = 0;
        return;
      }
      this._tmpVec.copy(rift.position).addScaledVector(rift.normal, 0.95);
      light.position.copy(this._tmpVec);
      light.color.setHex(rift.hexColor ?? fallbackHex);
      const pulse = 1.0 + Math.sin(elapsed * 3.8 + phase) * pulseAmp + splash * 0.85;
      light.intensity = (rift.linked ? 7.2 : 5.4) * rift.openAnim * pulse * boost;
    };

    applyLight(this.riftLightA, primaryRift, 0.0, this._palette?.riftA ?? COLORS.RIFT_A ?? 0x36ffa4, this._splashA);
    applyLight(this.riftLightB, secondaryRift, 2.3, this._palette?.riftB ?? COLORS.RIFT_B ?? 0xffc648, this._splashB);
  }

  update(dt, elapsed = 0, focusPos = null, reducedMotion = false, textures = null) {
    const safeDt = Math.min(0.05, Math.max(0.0001, Number(dt) || 0.016));
    const p = this._targetMood;

    if (this._splashA > 0) this._splashA = Math.max(0, this._splashA - safeDt * 3.2);
    if (this._splashB > 0) this._splashB = Math.max(0, this._splashB - safeDt * 3.2);

    if (this.skyMat) {
      this.skyMat.uniforms.uTime.value = elapsed * (reducedMotion ? 0.35 : 1.0);
    }

    const rate = Math.min(1.0, safeDt * 2.2);
    if (this._moodBlend < 0.999) {
      this._moodBlend = Math.min(1.0, this._moodBlend + safeDt * 0.85);

      const lerpHex = (curColor, targetHex) => {
        this._tgtColorA.setHex(targetHex);
        curColor.lerp(this._tgtColorA, rate);
      };

      lerpHex(this._curZenith, p.zenith);
      lerpHex(this._curHorizon, p.horizon);
      lerpHex(this._curGroundMist, p.groundMist);
      lerpHex(this._curCloudTint, p.cloudTint);
      lerpHex(this._curNebulaA, p.nebulaA);
      lerpHex(this._curNebulaB, p.nebulaB);
      lerpHex(this._curSunCol, p.sunColor);
      lerpHex(this._curHemiSky, p.hemiSky);
      lerpHex(this._curHemiGround, p.hemiGround);
      lerpHex(this._curAmbCol, p.ambientColor);
      lerpHex(this._curFogCol, p.fogColor);

      this._curSunDir.lerp(this._targetSunDir, rate).normalize();
      this._sunOffset.copy(this._curSunDir).multiplyScalar(58.0);

      if (this.scene.fog) {
        this.scene.fog.color.copy(this._curFogCol);
        this.scene.fog.density += (p.fogDensity - this.scene.fog.density) * rate;
      }
      if (this.scene.background && this.scene.background.isColor) {
        this.scene.background.copy(this._curFogCol);
      }

      this.sunLight.color.copy(this._curSunCol);
      this.sunLight.intensity += (p.sunIntensity - this.sunLight.intensity) * rate;
      this.hemiLight.color.copy(this._curHemiSky);
      this.hemiLight.groundColor.copy(this._curHemiGround);
      this.hemiLight.intensity += (p.hemiIntensity - this.hemiLight.intensity) * rate;
      this.ambientLight.color.copy(this._curAmbCol);
      this.ambientLight.intensity += (p.ambientIntensity - this.ambientLight.intensity) * rate;

      const u = this.skyMat.uniforms;
      u.uZenithColor.value.copy(this._curZenith);
      u.uHorizonColor.value.copy(this._curHorizon);
      u.uGroundMistColor.value.copy(this._curGroundMist);
      u.uCloudTint.value.copy(this._curCloudTint);
      u.uNebulaA.value.copy(this._curNebulaA);
      u.uNebulaB.value.copy(this._curNebulaB);
      u.uSunColor.value.copy(this._curSunCol);
      u.uSunDir.value.copy(this._curSunDir);
      u.uNightMix.value += (p.nightMix - u.uNightMix.value) * rate;
      u.uStarDensity.value += (p.starDensity - u.uStarDensity.value) * rate;
      u.uCloudCover.value += (p.cloudCover - u.uCloudCover.value) * rate;

      if (this.renderer && typeof p.exposure === 'number') {
        this.renderer.toneMappingExposure += (p.exposure - this.renderer.toneMappingExposure) * rate;
      }
    }

    if (focusPos) {
      this.syncSkyPosition(focusPos);
      if (this.renderPipeline && typeof this.renderPipeline.updateTexelSnappedSun === 'function') {
        this.renderPipeline.updateTexelSnappedSun(focusPos, this.sunLight, this._sunOffset);
      } else {
        this.sunLight.target.position.set(focusPos.x, focusPos.y, focusPos.z);
        this.sunLight.position.copy(focusPos).add(this._sunOffset);
      }
    }

    this._updateAstrolabeVista(safeDt, elapsed, focusPos, reducedMotion);

    if (textures && typeof textures.update === 'function' && elapsed !== this._lastTexElapsed) {
      this._lastTexElapsed = elapsed;
      textures.update(safeDt, elapsed);
    }
  }

  dispose() {
    if (this._vista) {
      this.scene.remove(this._vista);
      this._vistaGeos.forEach((x) => x.dispose());
      this._vistaMats.forEach((x) => x.dispose());
      this._vista = null;
    }
    if (this.skyDome) {
      this.scene.remove(this.skyDome);
      this.skyDome = null;
    }
    if (this._skyGeo) {
      this._skyGeo.dispose();
      this._skyGeo = null;
    }
    if (this.skyMat) {
      this.skyMat.dispose();
      this.skyMat = null;
    }
    if (this._pmremRT) {
      if (this.scene.environment === this._pmremRT.texture) {
        this.scene.environment = null;
      }
      this._pmremRT.dispose();
      this._pmremRT = null;
    }

    const lights = [
      this.ambientLight,
      this.hemiLight,
      this.sunLight,
      this.sunLight?.target,
      this.riftLightA,
      this.riftLightB,
    ];
    for (let i = 0; i < lights.length; i++) {
      if (lights[i]) this.scene.remove(lights[i]);
    }
    this.ambientLight = null;
    this.hemiLight = null;
    this.sunLight = null;
    this.riftLightA = null;
    this.riftLightB = null;
    this.fog = null;
  }
}