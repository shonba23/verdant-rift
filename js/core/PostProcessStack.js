import * as THREE from 'three';
import { QUALITY_PRESETS } from './Constants.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Pre-Bloom Linear-HDR NaN / Infinity Sanitizer Pass.
 *
 * Eliminates the classic HalfFloat (RGBA16F) UnrealBloomPass black-block explosion:
 * even a single NaN or +Inf pixel from a driver quirk, sky/godray pow(0.0, ...),
 * or grazing PBR specular spike would otherwise expand across all 5 Gaussian bloom
 * mip levels into massive ~32x32 stair-stepped pure-black regions.
 *
 * Uses strict IEEE-754 range comparisons rather than `max(x, 0.0)` because HLSL/ANGLE
 * fast-math may preserve NaN through min/max/clamp.
 */
const HDR_SANITIZE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;

    vec3 sanitizeHdr(vec3 c) {
      float r = (c.r >= 0.0 && c.r <= 12.0) ? c.r : ((c.r > 12.0) ? 12.0 : 0.0);
      float g = (c.g >= 0.0 && c.g <= 12.0) ? c.g : ((c.g > 12.0) ? 12.0 : 0.0);
      float b = (c.b >= 0.0 && c.b <= 12.0) ? c.b : ((c.b > 12.0) ? 12.0 : 0.0);
      return vec3(r, g, b);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      gl_FragColor = vec4(sanitizeHdr(texel.rgb), 1.0);
    }
  `,
};

/**
 * Linear-HDR Cinematic Grading, Vignette, Transient Radial Chromatic Pulse,
 * and Perceptual-Luma FXAA Shader.
 *
 * Designed to execute strictly BEFORE `OutputPass` inside a linear HalfFloat
 * `EffectComposer` chain:
 *  - Never clamps HDR highlights to 1.0, preserving full dynamic range for
 *    `OutputPass`'s ACES Filmic tone-mapping and sRGB encoding (zero double
 *    tone-mapping and zero sRGB-into-HalfFloat buffer bleed).
 *  - Performs single-pass perceptual-luma FXAA 3.11 edge smoothing in linear HDR
 *    space so non-MSAA HalfFloat ping-pong targets stay razor-sharp without
 *    triggering Windows ANGLE/D3D11 multisampled RGBA16F resolve glitches.
 */
const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uInvResolution: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uEnableAA: { value: 1.0 },
    uVignette: { value: 0.24 },
    uChroma: { value: 0.0 },
    uGradeStrength: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uInvResolution;
    uniform float uEnableAA;
    uniform float uVignette;
    uniform float uChroma;
    uniform float uGradeStrength;
    varying vec2 vUv;

    vec3 sanitizeHdr(vec3 c) {
      float r = (c.r >= 0.0 && c.r <= 16.0) ? c.r : ((c.r > 16.0) ? 16.0 : 0.0);
      float g = (c.g >= 0.0 && c.g <= 16.0) ? c.g : ((c.g > 16.0) ? 16.0 : 0.0);
      float b = (c.b >= 0.0 && c.b <= 16.0) ? c.b : ((c.b > 16.0) ? 16.0 : 0.0);
      return vec3(r, g, b);
    }

    // Reinhard-compressed perceptual luma keeps FXAA edge detection stable across HDR (> 1.0) pixels
    float perceptualLuma(vec3 rgb) {
      vec3 c = max(rgb, vec3(0.0));
      vec3 mapped = c / (vec3(1.0) + c);
      return dot(mapped, vec3(0.299, 0.587, 0.114));
    }

    vec3 sampleLinearFXAA(vec2 uv) {
      vec3 rgbM = sanitizeHdr(texture2D(tDiffuse, uv).rgb);
      if (uEnableAA < 0.5) return rgbM;

      vec2 inv = uInvResolution;
      vec3 rgbNW = sanitizeHdr(texture2D(tDiffuse, uv + vec2(-inv.x, -inv.y)).rgb);
      vec3 rgbNE = sanitizeHdr(texture2D(tDiffuse, uv + vec2( inv.x, -inv.y)).rgb);
      vec3 rgbSW = sanitizeHdr(texture2D(tDiffuse, uv + vec2(-inv.x,  inv.y)).rgb);
      vec3 rgbSE = sanitizeHdr(texture2D(tDiffuse, uv + vec2( inv.x,  inv.y)).rgb);

      float lumaM  = perceptualLuma(rgbM);
      float lumaNW = perceptualLuma(rgbNW);
      float lumaNE = perceptualLuma(rgbNE);
      float lumaSW = perceptualLuma(rgbSW);
      float lumaSE = perceptualLuma(rgbSE);

      float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
      float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
      float lumaRange = lumaMax - lumaMin;

      // Skip low-contrast areas so procedural stone grain and moss textures remain razor-sharp
      if (lumaRange < max(0.0312, lumaMax * 0.125)) {
        return rgbM;
      }

      vec2 dir;
      dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
      dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));

      float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
      dir = clamp(dir * rcpDirMin, vec2(-6.0), vec2(6.0)) * inv;

      vec3 rgbA = 0.5 * (
        sanitizeHdr(texture2D(tDiffuse, uv + dir * (1.0 / 3.0 - 0.5)).rgb) +
        sanitizeHdr(texture2D(tDiffuse, uv + dir * (2.0 / 3.0 - 0.5)).rgb)
      );
      vec3 rgbB = rgbA * 0.5 + 0.25 * (
        sanitizeHdr(texture2D(tDiffuse, uv + dir * -0.5).rgb) +
        sanitizeHdr(texture2D(tDiffuse, uv + dir *  0.5).rgb)
      );

      float lumaB = perceptualLuma(rgbB);
      if (lumaB < lumaMin || lumaB > lumaMax) {
        return rgbA;
      }
      return rgbB;
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      vec3 col = sampleLinearFXAA(vUv);

      // Subtle transient radial chromatic pulse ONLY during rift transit or high-speed flings
      if (uChroma > 0.0001) {
        vec2 shift = centered * uChroma * (0.45 + r2 * 2.2);
        col.r = sanitizeHdr(texture2D(tDiffuse, clamp(vUv + shift, vec2(0.001), vec2(0.999))).rgb).r;
        col.b = sanitizeHdr(texture2D(tDiffuse, clamp(vUv - shift, vec2(0.001), vec2(0.999))).rgb).b;
      }

      col = sanitizeHdr(col);

      // Warm-emerald filmic split-tone in linear HDR space (perceptually weighted)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float lumaPerceptual = luma / (1.0 + luma);
      vec3 shadowTint = vec3(0.962, 1.016, 0.994);
      vec3 highlightTint = vec3(1.032, 1.012, 0.964);
      vec3 tint = mix(shadowTint, highlightTint, smoothstep(0.14, 0.72, lumaPerceptual));
      col *= mix(vec3(1.0), tint, uGradeStrength);

      // Gentle midtone contrast lift strictly bounded below 1.0 so HDR bloom highlights stay unclipped
      vec3 baseRange = min(col, vec3(1.0));
      vec3 hdrExcess = max(col - vec3(1.0), vec3(0.0));
      vec3 curvedBase = mix(baseRange, baseRange * baseRange * (3.0 - 2.0 * baseRange), 0.08 * uGradeStrength);
      col = curvedBase + hdrExcess;

      // Soft natural framing vignette
      float vig = 1.0 - smoothstep(0.24, 0.90, r2) * uVignette;
      col *= vig;

      gl_FragColor = vec4(sanitizeHdr(col), 1.0);
    }
  `,
};

/**
 * Custom EffectComposer Pass rendering the first-person RiftHand directly into
 * the active linear HDR `readBuffer` with `clearDepth()` ONLY:
 *  - `needsSwap = false` keeps world color intact.
 *  - Freezes `shadowMap.needsUpdate` so viewmodel rendering never triggers a shadow rebuild.
 *  - Restores `renderer.autoClear` cleanly before returning.
 */
class ViewmodelPass extends Pass {
  /**
   * @param {THREE.Scene} viewmodelScene
   * @param {THREE.Camera} viewmodelCamera
   * @param {() => boolean} shouldRenderFn
   */
  constructor(viewmodelScene, viewmodelCamera, shouldRenderFn) {
    super();
    this.viewmodelScene = viewmodelScene;
    this.viewmodelCamera = viewmodelCamera;
    this.shouldRender = shouldRenderFn;
    this.needsSwap = false;
  }

  render(renderer, writeBuffer, readBuffer) {
    if (typeof this.shouldRender === 'function' && !this.shouldRender()) return;
    const prevAutoClear = renderer.autoClear;
    const prevShadowUpdate = renderer.shadowMap.needsUpdate;

    renderer.autoClear = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    renderer.render(this.viewmodelScene, this.viewmodelCamera);

    renderer.shadowMap.needsUpdate = prevShadowUpdate;
    renderer.autoClear = prevAutoClear;
  }
}

const BLOOM_QUALITY_TUNING = Object.freeze({
  high: { strength: 0.44, radius: 0.55, threshold: 1.05 },
  medium: { strength: 0.36, radius: 0.46, threshold: 1.08 },
});

/**
 * Verdant Rift v6.4 — Hardened Linear-HDR Post-Processing Stack (`PostProcessStack`).
 *
 * Pass Chain (strictly Linear HDR until final `OutputPass`):
 *   1. `RenderPass`          — Renders main scene into non-MSAA HalfFloat HDR target (100% ANGLE/D3D11 safe).
 *   2. `ViewmodelPass`       — Depth-clears and renders `RiftHand` into the same HDR buffer.
 *   3. `HdrSanitizePass`     — Strips any NaN / +Inf / -Inf / negative values before Bloom mip downsampling.
 *   4. `UnrealBloomPass`     — Threshold >= 1.05 so sunlit Moonstone & sky stay crisp; only
 *                              true HDR magic (rifts, runes, crystals, spores) blooms.
 *   5. `CinematicGradePass`  — Pre-output perceptual-luma Linear FXAA, warm-emerald grade,
 *                              soft vignette, and transit chromatic pulse.
 *   6. `OutputPass`          — Final screen pass applying ACES Filmic tone-mapping + sRGB once.
 *
 * Bypasses cleanly to single-pass rendering when `quality === 'performance'` or `enabled === false`.
 */
export class PostProcessStack {
  /**
   * @param {import('./RenderPipeline.js').RenderPipeline} renderPipeline
   * @param {THREE.Scene} scene
   * @param {THREE.PerspectiveCamera} mainCamera
   * @param {THREE.Scene} viewmodelScene
   * @param {THREE.PerspectiveCamera} viewmodelCamera
   * @param {() => boolean} shouldRenderViewmodelFn
   * @param {object} [opts]
   * @param {boolean} [opts.enabled=true]
   * @param {'high'|'medium'|'performance'} [opts.quality='high']
   */
  constructor(
    renderPipeline,
    scene,
    mainCamera,
    viewmodelScene,
    viewmodelCamera,
    shouldRenderViewmodelFn,
    opts = {}
  ) {
    this.renderPipeline = renderPipeline;
    this.scene = scene;
    this.mainCamera = mainCamera;
    this.viewmodelScene = viewmodelScene;
    this.viewmodelCamera = viewmodelCamera;
    this.shouldRenderViewmodelFn = shouldRenderViewmodelFn;

    this.enabled = opts.enabled !== undefined ? Boolean(opts.enabled) : true;
    this.quality = opts.quality || renderPipeline.quality || 'high';
    this._chromaPulse = 0;

    this.composer = null;
    this._composerRT = null;
    this.renderPass = null;
    this.viewmodelPass = null;
    this.sanitizePass = null;
    this.bloomPass = null;
    this.cinematicPass = null;
    this.outputPass = null;

    // Telemetry exposed to DiagnosticsProfiler (F3)
    this.metrics = {
      postProcessMs: 0,
      msaaSamples: 0,
      fallbackAA: true,
      nanSanitizerActive: true,
      bloomActive: false,
      bufferWidth: 0,
      bufferHeight: 0,
    };

    this._buildComposer();
    this.setQuality(this.quality);
  }

  _buildComposer() {
    const renderer = this.renderPipeline.renderer;
    const caps = this.renderPipeline.getCapabilities();
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    // Non-MSAA HalfFloat ping-pong targets + Linear-HDR Perceptual FXAA eliminate
    // Windows ANGLE/D3D11 multisampled RGBA16F resolve/AdditiveBlending tile corruption
    // while cutting EffectComposer VRAM & bandwidth by 4x.
    this._composerRT = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: caps.rtType,
      samples: 0,
      depthBuffer: true,
      stencilBuffer: false,
    });

    this.composer = new EffectComposer(renderer, this._composerRT);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(w, h);

    // 1. Main World Pass (clears color + depth into HDR readBuffer)
    this.renderPass = new RenderPass(this.scene, this.mainCamera);
    this.renderPass.clear = true;
    this.renderPass.clearDepth = true;

    // 2. Viewmodel Pass (depth-clear only into same HDR readBuffer so runes bloom cleanly)
    this.viewmodelPass = new ViewmodelPass(
      this.viewmodelScene,
      this.viewmodelCamera,
      this.shouldRenderViewmodelFn
    );

    // 3. Pre-Bloom NaN / Infinity Sanitizer (prevents 32x32 black bloom tile propagation)
    this.sanitizePass = new ShaderPass(HDR_SANITIZE_SHADER);

    // 4. Threshold-tuned HDR Bloom (threshold >= 1.05 keeps sunlit Moonstone & sky 100% unbloomed)
    const tune = BLOOM_QUALITY_TUNING[this.quality] || BLOOM_QUALITY_TUNING.high;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      tune.strength,
      tune.radius,
      tune.threshold
    );

    // 5. Pre-Output Linear Perceptual FXAA + Cinematic Grade (zero sRGB buffer bleed)
    this.cinematicPass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    this.cinematicPass.uniforms.uEnableAA.value = 1.0;

    // 6. Final Screen Output Pass (single ACES Filmic tone-mapping + sRGB encode straight to screen)
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.viewmodelPass);
    this.composer.addPass(this.sanitizePass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.cinematicPass);
    this.composer.addPass(this.outputPass);

    this._syncTargetMetrics();
    this._clearComposerBuffers();
  }

  _syncTargetMetrics() {
    if (!this.composer || !this.composer.readBuffer) return;
    const bw = Math.max(1, this.composer.readBuffer.width);
    const bh = Math.max(1, this.composer.readBuffer.height);

    this.metrics.bufferWidth = bw;
    this.metrics.bufferHeight = bh;
    this.metrics.msaaSamples = 0;
    this.metrics.fallbackAA = true;
    this.metrics.nanSanitizerActive = Boolean(this.sanitizePass);

    if (this.cinematicPass) {
      this.cinematicPass.uniforms.uInvResolution.value.set(1 / bw, 1 / bh);
      this.cinematicPass.uniforms.uEnableAA.value = 1.0;
    }
  }

  /**
   * Explicitly wipes both EffectComposer ping-pong targets after creation or resize
   * to prevent VRAM garbage or previous-size resize ghosting on Windows ANGLE drivers.
   */
  _clearComposerBuffers() {
    if (!this.composer || this.renderPipeline.isContextLost) return;
    const renderer = this.renderPipeline.renderer;
    const prevTarget = renderer.getRenderTarget();

    if (this.composer.renderTarget1) {
      renderer.setRenderTarget(this.composer.renderTarget1);
      renderer.clear(true, true, false);
    }
    if (this.composer.renderTarget2) {
      renderer.setRenderTarget(this.composer.renderTarget2);
      renderer.clear(true, true, false);
    }

    renderer.setRenderTarget(prevTarget);
  }

  /**
   * Returns true when the HDR EffectComposer pipeline should handle the current frame.
   * Bypasses when the quality preset has `bloom: false` (the shipped High preset, for neutral
   * lighting), Bloom Off, or WebGL context loss.
   *
   * @returns {boolean}
   */
  isActive() {
    const active = Boolean(
      this.composer &&
      this.enabled &&
      QUALITY_PRESETS[this.quality]?.bloom !== false &&
      !this.renderPipeline.isContextLost
    );
    this.metrics.bloomActive = active;
    return active;
  }

  /**
   * Enables or disables the post-processing pipeline (Settings -> Cinematic Bloom & Grading).
   *
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.metrics.bloomActive = this.isActive();
  }

  /**
   * Adapts Bloom parameters and composer resolution to the active graphics quality preset.
   *
   * @param {'high'|'medium'|'performance'} level
   */
  setQuality(level) {
    this.quality = level || 'high';
    if (this.bloomPass) {
      const tune = BLOOM_QUALITY_TUNING[this.quality] || BLOOM_QUALITY_TUNING.high;
      this.bloomPass.strength = tune.strength;
      this.bloomPass.radius = tune.radius;
      this.bloomPass.threshold = tune.threshold;
    }
    this.resize(window.innerWidth, window.innerHeight);
    this.metrics.bloomActive = this.isActive();
  }

  /**
   * Writes the exact physical pixel dimensions of `composer.readBuffer` into `outVec2`.
   * Passed to `RenderPipeline.renderRifts()` so portal `uResolution` stays pixel-locked
   * under 125% / 150% / 200% Windows DPI scaling.
   *
   * @param {THREE.Vector2} outVec2
   * @returns {THREE.Vector2}
   */
  getTargetSize(outVec2) {
    if (this.composer && this.composer.readBuffer) {
      outVec2.set(
        Math.max(1, this.composer.readBuffer.width),
        Math.max(1, this.composer.readBuffer.height)
      );
    } else {
      this.renderPipeline.renderer.getDrawingBufferSize(outVec2);
    }
    return outVec2;
  }

  /**
   * Triggers a brief radial chromatic aberration pulse (e.g. on Rift transit).
   *
   * @param {number} [strength=1.0]
   * @param {boolean} [reducedMotion=false]
   */
  triggerChromaPulse(strength = 1.0, reducedMotion = false) {
    if (reducedMotion) {
      this._chromaPulse = 0;
      return;
    }
    this._chromaPulse = Math.max(this._chromaPulse, Math.min(1.25, Number(strength) || 1.0));
  }

  /**
   * Updates per-frame cinematic grading, vignette, and speed/transit chromatic uniforms.
   * Zero allocations.
   *
   * @param {number} rawDt Unscaled frame delta in seconds
   * @param {object} state
   * @param {boolean} state.isMenu
   * @param {boolean} state.isPlaying
   * @param {boolean} state.reducedMotion
   * @param {number} state.playerSpeed
   */
  updateEffects(rawDt, state) {
    if (!this.cinematicPass) return;

    this._chromaPulse = Math.max(0, this._chromaPulse - rawDt * 2.6);

    let speedChroma = 0;
    if (!state.reducedMotion && state.isPlaying && state.playerSpeed > 13.0) {
      speedChroma = Math.min(1.0, (state.playerSpeed - 13.0) / 14.0) * 0.0042;
    }

    const pulseChroma = state.reducedMotion ? 0 : this._chromaPulse * this._chromaPulse * 0.0095;
    this.cinematicPass.uniforms.uChroma.value = pulseChroma + speedChroma;
    this.cinematicPass.uniforms.uVignette.value = state.isMenu ? 0.30 : 0.24;
  }

  /**
   * Resizes the composer and bloom buffers in lockstep with the renderer pixel ratio,
   * updates FXAA inverse resolution, and clears ping-pong targets to stop resize ghosting.
   *
   * @param {number} width
   * @param {number} height
   */
  resize(width, height) {
    if (!this.composer) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const dpr = this.renderPipeline.renderer.getPixelRatio();

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
    this._syncTargetMetrics();
    this._clearComposerBuffers();
  }

  /**
   * Executes the full linear HDR post-processing stack with single-pass shadow cadence.
   */
  render() {
    if (!this.composer || this.renderPipeline.isContextLost) return;
    const t0 = performance.now();

    // Update shadow map strictly ONCE per frame on the main RenderPass
    this.renderPipeline.armSinglePassShadowUpdate();
    this.composer.render();

    this.metrics.postProcessMs = performance.now() - t0;
  }

  /**
   * Safely tears down and reconstructs the composer (used after WebGL context restoration).
   */
  rebuild() {
    this.dispose();
    this._buildComposer();
    this.setQuality(this.quality);
  }

  /**
   * Releases all owned EffectComposer render targets, shaders, and passes (zero GPU leaks).
   */
  dispose() {
    if (this.sanitizePass && typeof this.sanitizePass.dispose === 'function') {
      this.sanitizePass.dispose();
    }
    if (this.bloomPass && typeof this.bloomPass.dispose === 'function') {
      this.bloomPass.dispose();
    }
    if (this.cinematicPass && typeof this.cinematicPass.dispose === 'function') {
      this.cinematicPass.dispose();
    }
    if (this.outputPass && typeof this.outputPass.dispose === 'function') {
      this.outputPass.dispose();
    }
    if (this.renderPass && typeof this.renderPass.dispose === 'function') {
      this.renderPass.dispose();
    }
    if (this.viewmodelPass && typeof this.viewmodelPass.dispose === 'function') {
      this.viewmodelPass.dispose();
    }
    if (this.composer && typeof this.composer.dispose === 'function') {
      this.composer.dispose();
    }

    this.composer = null;
    this._composerRT = null;
    this.renderPass = null;
    this.viewmodelPass = null;
    this.sanitizePass = null;
    this.bloomPass = null;
    this.cinematicPass = null;
    this.outputPass = null;
  }
}