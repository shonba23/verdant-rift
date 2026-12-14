import * as THREE from 'three';
import { QUALITY_PRESETS, PORTAL_RESOLUTIONS } from './Constants.js';

const SHADOW_FRUSTUM_HALF = 26;
const SHADOW_MAP_SIZE = 1024;
const SHADOW_TEXEL_WORLD = (SHADOW_FRUSTUM_HALF * 2) / SHADOW_MAP_SIZE;

/**
 * Verdant Rift v6.4 — Core WebGL2 Render Pipeline, Capability Probe, Single-Pass Shadow
 * Controller, and Perspective-Correct Live Rift RenderTarget Manager.
 *
 * Eliminates the 3 primary High/Medium WebGL2 graphics bugs:
 *  1. Proactively probes WebGL2 framebuffer completeness for RGBA16F (HalfFloat) and
 *     4x MSAA RGBA16F renderbuffers at boot so Windows ANGLE/D3D11 drivers that reject
 *     multisampled HalfFloat FBOs fall back cleanly to non-MSAA HDR + shader AA.
 *  2. Locks `renderer.shadowMap.autoUpdate = false` and triggers `shadowMap.needsUpdate`
 *     strictly ONCE per frame on the main scene pass—eliminating 3x shadow re-renders
 *     and shadow flickering inside live see-through portals.
 *  3. Synchronizes each Rift's `uResolution` uniform to the exact physical pixel dimensions
 *     of the active render destination (`composer.readBuffer` vs. drawing buffer) so portal
 *     screen-UV sampling stays pixel-locked under 125%/150%/200% Windows DPI scaling.
 */
export class RenderPipeline {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} [opts]
   * @param {number} [opts.fov=74]
   * @param {number} [opts.portalResolution=768]
   * @param {string} [opts.quality='high']
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.quality = QUALITY_PRESETS[opts.quality] ? opts.quality : 'high';
    this.portalResolution = PORTAL_RESOLUTIONS.includes(Number(opts.portalResolution))
      ? Number(opts.portalResolution)
      : QUALITY_PRESETS[this.quality].portalRes;

    this.shadowsEnabled = Boolean(QUALITY_PRESETS[this.quality].shadows);
    this._contextLost = false;
    this._shadowPrimed = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = this.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Manual shadow cadence: updated strictly ONCE per frame on the main pass [single-pass shadow freeze]
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = this.shadowsEnabled;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;

    // Probe real hardware FBO support before allocating any HDR or MSAA render targets
    this.capabilities = this._probeWebGLCapabilities();
    this.isHdrRT = this.capabilities.supportsHdrRT;
    this.rtType = this.capabilities.rtType;
    this.msaaSamples = this.capabilities.msaaSamples;

    // Virtual camera used for perspective-correct oblique-clipped portal views (Layer 1 enabled for Player Echo)
    const initialFov = Number(opts.fov) || 74;
    this.virtualCamera = new THREE.PerspectiveCamera(
      initialFov,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      240
    );
    this.virtualCamera.matrixAutoUpdate = false;
    this.virtualCamera.layers.enable(1);

    // 1x1 fallback texture bound to unlinked or off-screen rifts (prevents WebGL feedback loops)
    const fallbackPixel = new Uint8Array([8, 16, 14, 255]);
    this._dummyPortalTex = new THREE.DataTexture(fallbackPixel, 1, 1, THREE.RGBAFormat);
    this._dummyPortalTex.needsUpdate = true;

    // Aspect-matched linear HDR RenderTargets for Primary (green) & Secondary (yellow) Rifts
    const [rtW, rtH] = this._computeRiftRTSize(this.portalResolution);
    this.portalTargets = {
      green: this._createRiftRT(rtW, rtH),
      yellow: this._createRiftRT(rtW, rtH),
    };

    // Pre-allocated scratch structures (zero per-frame heap allocations)
    this._frustum = new THREE.Frustum();
    this._projScreenMatrix = new THREE.Matrix4();
    this._drawBufSize = new THREE.Vector2();
    this._toCam = new THREE.Vector3();
    this._sunForward = new THREE.Vector3();
    this._sunRight = new THREE.Vector3();
    this._sunOrthoUp = new THREE.Vector3();
    this._sunFocusTmp = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);

    // Per-frame telemetry read by DiagnosticsProfiler (F3)
    this.metrics = {
      riftPassMs: 0,
      activeRiftPasses: 0,
      portalRTWidth: rtW,
      portalRTHeight: rtH,
      shadowUpdatesLastFrame: 0,
      activeResolutionW: 0,
      activeResolutionH: 0,
    };

    // WebGL context loss / recovery safety listeners
    this._onContextLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      this.capabilities = this._probeWebGLCapabilities();
      this.isHdrRT = this.capabilities.supportsHdrRT;
      this.rtType = this.capabilities.rtType;
      this.msaaSamples = this.capabilities.msaaSamples;
      this._rebuildPortalTargets();
      this._shadowPrimed = false;
      this.renderer.shadowMap.needsUpdate = this.shadowsEnabled;
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

    this.applyQualityPreset(this.quality);
  }

  /**
   * Actively tests WebGL2 framebuffer completeness for RGBA16F textures and 4x MSAA
   * RGBA16F renderbuffers on the user's live GPU driver (Windows ANGLE/D3D11 safe).
   * Cleans up all temporary GL probe objects immediately.
   *
   * @returns {{
   *   isWebGL2: boolean,
   *   supportsHdrRT: boolean,
   *   supportsMsaaHdr: boolean,
   *   maxSamples: number,
   *   msaaSamples: number,
   *   rtType: number,
   *   gpuRenderer: string
   * }}
   */
  _probeWebGLCapabilities() {
    const gl = this.renderer.getContext();
    const isWebGL2 = Boolean(this.renderer.capabilities.isWebGL2);
    const maxSamples = isWebGL2 ? Number(this.renderer.capabilities.maxSamples || 0) : 0;

    let gpuRenderer = 'WebGL';
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        gpuRenderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'WebGL');
      }
    } catch (_) {
      // Masked by browser privacy flags
    }

    if (!isWebGL2) {
      return {
        isWebGL2: false,
        supportsHdrRT: false,
        supportsMsaaHdr: false,
        maxSamples: 0,
        msaaSamples: 0,
        rtType: THREE.UnsignedByteType,
        gpuRenderer,
      };
    }

    const hasFloatColorExt = Boolean(
      this.renderer.extensions.has('EXT_color_buffer_float') ||
      this.renderer.extensions.has('EXT_color_buffer_half_float')
    );

    let supportsHdrRT = false;
    let supportsMsaaHdr = false;
    const desiredSamples = Math.min(4, maxSamples);

    if (hasFloatColorExt) {
      const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      const prevRbo = gl.getParameter(gl.RENDERBUFFER_BINDING);
      const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D);

      // Drain any stale GL error before probing
      while (gl.getError() !== gl.NO_ERROR) { /* clear queue */ }

      // Probe 1: Non-MSAA RGBA16F Texture FBO (used for Rift RTs & non-MSAA HDR Composer)
      const fboTex = gl.createFramebuffer();
      const colorTex = gl.createTexture();
      const depthRbo = gl.createRenderbuffer();
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboTex);
        gl.bindTexture(gl.TEXTURE_2D, colorTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 8, 8, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);

        gl.bindRenderbuffer(gl.RENDERBUFFER, depthRbo);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 8, 8);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRbo);

        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        supportsHdrRT = status === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR;
      } catch (_) {
        supportsHdrRT = false;
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
        gl.bindTexture(gl.TEXTURE_2D, prevTex);
        gl.bindRenderbuffer(gl.RENDERBUFFER, prevRbo);
        gl.deleteFramebuffer(fboTex);
        gl.deleteTexture(colorTex);
        gl.deleteRenderbuffer(depthRbo);
      }

      // Probe 2: Multisampled RGBA16F Renderbuffer FBO (the exact path that breaks on some D3D11/ANGLE GPUs)
      if (supportsHdrRT && desiredSamples >= 2) {
        while (gl.getError() !== gl.NO_ERROR) { /* clear queue */ }
        const fboMsaa = gl.createFramebuffer();
        const colorRbo = gl.createRenderbuffer();
        const depthMsaaRbo = gl.createRenderbuffer();
        try {
          gl.bindFramebuffer(gl.FRAMEBUFFER, fboMsaa);

          gl.bindRenderbuffer(gl.RENDERBUFFER, colorRbo);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, desiredSamples, gl.RGBA16F, 8, 8);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorRbo);

          gl.bindRenderbuffer(gl.RENDERBUFFER, depthMsaaRbo);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, desiredSamples, gl.DEPTH_COMPONENT24, 8, 8);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthMsaaRbo);

          const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
          supportsMsaaHdr = status === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR;
        } catch (_) {
          supportsMsaaHdr = false;
        } finally {
          gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
          gl.bindRenderbuffer(gl.RENDERBUFFER, prevRbo);
          gl.deleteFramebuffer(fboMsaa);
          gl.deleteRenderbuffer(colorRbo);
          gl.deleteRenderbuffer(depthMsaaRbo);
        }
      }
    }

    return {
      isWebGL2,
      supportsHdrRT,
      supportsMsaaHdr,
      maxSamples,
      msaaSamples: supportsMsaaHdr ? desiredSamples : 0,
      rtType: supportsHdrRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
      gpuRenderer,
    };
  }

  get isContextLost() {
    return this._contextLost;
  }

  getCapabilities() {
    return this.capabilities;
  }

  _computeRiftRTSize(baseHeight) {
    const aspect = Math.max(0.75, Math.min(2.6, window.innerWidth / Math.max(1, window.innerHeight)));
    // Rifts sample the target in screen space, so a target smaller than the screen makes the view
    // through them blurry. Match the real drawing-buffer height (capped at 1440) for a crisp view.
    const bufH = this.renderer
      ? Math.round(window.innerHeight * this.renderer.getPixelRatio())
      : 0;
    const h = Math.max(192, Math.round(baseHeight), Math.min(1440, bufH));
    const w = Math.max(256, Math.min(2048, Math.round(h * aspect)));
    return [w, h];
  }

  /**
   * Switches a portal RT between linear HDR capture (composer path) and display capture (direct
   * path). three.js applies renderer tone mapping and the texture's colour space only to the screen
   * and to XR targets, so the flag below makes the RT receive the same output as the screen.
   * Storage stays plain RGBA (forceLinearTransfer), so the rift shader reads raw sRGB values.
   */
  _setDisplayCapture(rt, display) {
    if (!rt || rt._vrDisplayCapture === display) return;
    rt._vrDisplayCapture = display;
    rt.isXRRenderTarget = display;
    rt.texture.colorSpace = display ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  }

  _createRiftRT(width, height) {
    return new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: this.rtType,
      depthBuffer: true,
      stencilBuffer: false,
    });
  }

  _rebuildPortalTargets() {
    if (this.portalTargets?.green) this.portalTargets.green.dispose();
    if (this.portalTargets?.yellow) this.portalTargets.yellow.dispose();
    const [rtW, rtH] = this._computeRiftRTSize(this.portalResolution);
    this.portalTargets = {
      green: this._createRiftRT(rtW, rtH),
      yellow: this._createRiftRT(rtW, rtH),
    };
    this.metrics.portalRTWidth = rtW;
    this.metrics.portalRTHeight = rtH;
  }

  /**
   * Configures pixel ratio and directional shadow toggle from a quality preset.
   *
   * @param {'high'|'medium'|'performance'} level
   * @param {THREE.DirectionalLight|null} [sunLight=null]
   * @returns {object} Resolved preset object
   */
  applyQualityPreset(level, sunLight = null) {
    const preset = QUALITY_PRESETS[level] || QUALITY_PRESETS.high;
    this.quality = QUALITY_PRESETS[level] ? level : 'high';
    this.shadowsEnabled = Boolean(preset.shadows);

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxDpr));
    this.renderer.shadowMap.enabled = this.shadowsEnabled;
    this.renderer.shadowMap.type = preset.shadowSoft === false ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = this.shadowsEnabled;
    this._shadowPrimed = false;
    this._shadowEvery = Math.max(1, Math.round(preset.shadowEvery || 1));
    this._shadowFrame = 0;

    if (sunLight) {
      sunLight.castShadow = this.shadowsEnabled;
      const size = preset.shadowMapSize || 2048;
      if (sunLight.shadow.mapSize.x !== size) {
        sunLight.shadow.mapSize.set(size, size);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
    }

    // Pixel ratio feeds the rift target size
    if (this.portalTargets) this.resizeRiftTargets();

    return preset;
  }

  /**
   * Updates aspect-matched Rift RenderTarget resolution.
   *
   * @param {number} size Base vertical height in pixels (256 | 512 | 768)
   * @returns {number} Clamped resolution applied
   */
  setPortalResolution(size) {
    const res = PORTAL_RESOLUTIONS.includes(Number(size)) ? Number(size) : 512;
    this.portalResolution = res;
    this.resizeRiftTargets();
    return res;
  }

  resizeRiftTargets() {
    const [rtW, rtH] = this._computeRiftRTSize(this.portalResolution);
    if (this.portalTargets.green.width !== rtW || this.portalTargets.green.height !== rtH) {
      this.portalTargets.green.setSize(rtW, rtH);
      this.portalTargets.yellow.setSize(rtW, rtH);
      this.metrics.portalRTWidth = rtW;
      this.metrics.portalRTHeight = rtH;
    }
  }

  /**
   * Resizes the WebGLRenderer and aspect-matched Rift targets together.
   *
   * @param {number} width
   * @param {number} height
   */
  resize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    this.renderer.setSize(w, h);
    this.resizeRiftTargets();
  }

  /**
   * Configures a DirectionalLight with consistent soft shadow bounds matching texel-snapping constants.
   *
   * @param {THREE.DirectionalLight} sunLight
   */
  configureSunShadowCamera(sunLight) {
    sunLight.castShadow = this.shadowsEnabled;
    sunLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 84;
    sunLight.shadow.camera.left = -SHADOW_FRUSTUM_HALF;
    sunLight.shadow.camera.right = SHADOW_FRUSTUM_HALF;
    sunLight.shadow.camera.top = SHADOW_FRUSTUM_HALF;
    sunLight.shadow.camera.bottom = -SHADOW_FRUSTUM_HALF;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    sunLight.shadow.camera.updateProjectionMatrix();
  }

  /**
   * Snaps the directional shadow frustum origin onto exact world-space shadow-map texel
   * increments in light-basis coordinates so shadow edges never shimmer/crawl as the player moves.
   *
   * @param {THREE.Vector3} focusPos
   * @param {THREE.DirectionalLight} sunLight
   * @param {THREE.Vector3} sunOffset
   */
  updateTexelSnappedSun(focusPos, sunLight, sunOffset) {
    this._sunForward.copy(sunOffset).normalize();
    this._sunRight.crossVectors(this._worldUp, this._sunForward).normalize();
    this._sunOrthoUp.crossVectors(this._sunForward, this._sunRight).normalize();

    this._sunFocusTmp.set(focusPos.x, focusPos.y, focusPos.z - 4.0);

    const u = Math.round(this._sunFocusTmp.dot(this._sunRight) / SHADOW_TEXEL_WORLD) * SHADOW_TEXEL_WORLD;
    const v = Math.round(this._sunFocusTmp.dot(this._sunOrthoUp) / SHADOW_TEXEL_WORLD) * SHADOW_TEXEL_WORLD;
    const w = this._sunFocusTmp.dot(this._sunForward);

    sunLight.target.position
      .set(0, 0, 0)
      .addScaledVector(this._sunRight, u)
      .addScaledVector(this._sunOrthoUp, v)
      .addScaledVector(this._sunForward, w);

    sunLight.position.copy(sunLight.target.position).add(sunOffset);
    sunLight.target.updateMatrixWorld();
  }

  /**
   * Forces the directional shadow map to refresh on the next main pass (e.g., after zone warp).
   */
  invalidateShadowMap() {
    this._shadowPrimed = false;
  }

  /**
   * Marks the directional shadow map to update strictly ONCE during the upcoming main pass.
   * Must be called AFTER `renderRifts()` so portal passes never trigger shadow re-renders.
   */
  armSinglePassShadowUpdate() {
    // Cheap-shadow presets refresh the map only every Nth frame (always on the first one)
    const every = this._shadowEvery || 1;
    this._shadowFrame = (this._shadowFrame || 0) + 1;
    if (this.shadowsEnabled && this._shadowPrimed && every > 1 && this._shadowFrame % every !== 0) {
      this.renderer.shadowMap.needsUpdate = false;
      this.metrics.shadowUpdatesLastFrame = 0;
      return;
    }
    if (this.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.metrics.shadowUpdatesLastFrame = 1;
      this._shadowPrimed = true;
    } else {
      this.renderer.shadowMap.needsUpdate = false;
      this.metrics.shadowUpdatesLastFrame = 0;
    }
  }

  /**
   * Renders up to 2 live perspective-correct, oblique-clipped Rift RenderTargets.
   *
   * Key invariants:
   *  - Directional shadow updates are explicitly FROZEN during virtual camera renders
   *    (except on the very first unprimed frame after boot/warp), preventing 3x shadow
   *    builds and portal shadow flicker.
   *  - `uResolution` is synced to the exact physical pixel dimensions of the destination
   *    render target (`targetWidth`, `targetHeight`) so `gl_FragCoord.xy / uResolution`
   *    remains pixel-aligned under any OS DPI scaling (125% / 150% / 200%).
   *
   * @param {object} params
   * @param {THREE.Scene} params.scene
   * @param {THREE.PerspectiveCamera} params.mainCamera
   * @param {import('../entities/Rift.js').Rift|null} params.primaryRift
   * @param {import('../entities/Rift.js').Rift|null} params.secondaryRift
   * @param {THREE.Object3D|null} params.previewRing
   * @param {THREE.Object3D|null} params.skyDome
   * @param {THREE.ShaderMaterial|null} params.skyMat
   * @param {boolean} params.useComposer
   * @param {number} [params.targetWidth] Exact physical pixel width of main render target
   * @param {number} [params.targetHeight] Exact physical pixel height of main render target
   */
  renderRifts(params) {
    if (this._contextLost) return;

    const {
      scene,
      mainCamera,
      primaryRift,
      secondaryRift,
      previewRing,
      skyDome,
      skyMat,
      useComposer,
      targetWidth,
      targetHeight,
    } = params;

    // Resolve exact physical pixel dimensions of the active main framebuffer (fixes DPI portal shift)
    let resW = targetWidth;
    let resH = targetHeight;
    if (!resW || !resH) {
      this.renderer.getDrawingBufferSize(this._drawBufSize);
      resW = this._drawBufSize.x;
      resH = this._drawBufSize.y;
    }
    this.metrics.activeResolutionW = resW;
    this.metrics.activeResolutionH = resH;

    if (primaryRift) {
      primaryRift.setResolution(resW, resH);
      primaryRift.setLinearOutput(useComposer);
    }
    if (secondaryRift) {
      secondaryRift.setResolution(resW, resH);
      secondaryRift.setLinearOutput(useComposer);
    }

    if (!primaryRift || !secondaryRift) {
      if (primaryRift) primaryRift.setRenderTargetTexture(this._dummyPortalTex, false, this.isHdrRT);
      if (secondaryRift) secondaryRift.setRenderTargetTexture(this._dummyPortalTex, false, this.isHdrRT);
      this.metrics.activeRiftPasses = 0;
      this.metrics.riftPassMs = 0;
      return;
    }

    const t0 = performance.now();

    mainCamera.updateMatrixWorld();
    this._projScreenMatrix.multiplyMatrices(
      mainCamera.projectionMatrix,
      mainCamera.matrixWorldInverse
    );
    this._frustum.setFromProjectionMatrix(this._projScreenMatrix);

    const previewWasVisible = previewRing ? previewRing.visible : false;
    if (previewRing) previewRing.visible = false;

    // With the composer the portal RTs capture linear HDR. Without it (the shipped direct path)
    // they capture exactly what the screen shows: tone-mapped + sRGB, so the view through a rift
    // has the same colours and contrast as the room itself instead of a milky, lifted copy.
    const hdrCapture = useComposer && this.isHdrRT;
    this._setDisplayCapture(this.portalTargets.green, !useComposer);
    this._setDisplayCapture(this.portalTargets.yellow, !useComposer);
    if (skyMat) {
      skyMat.uniforms.uLinearOutput.value = hdrCapture ? 1.0 : 0.0;
    }

    // Freeze directional shadow updates during both virtual camera passes
    this.renderer.shadowMap.needsUpdate = false;

    let passesExecuted = 0;
    for (let i = 0; i < 2; i++) {
      const entry = i === 0 ? primaryRift : secondaryRift;
      const exit = i === 0 ? secondaryRift : primaryRift;
      const rt = i === 0 ? this.portalTargets.green : this.portalTargets.yellow;

      this._toCam.subVectors(mainCamera.position, entry.position);
      const facing = this._toCam.dot(entry.normal) > -0.35;
      const inFrustum = facing && this._frustum.intersectsSphere(entry.boundingSphere);

      if (!inFrustum) {
        entry.setRenderTargetTexture(this._dummyPortalTex, false, hdrCapture);
        continue;
      }

      entry.computeVirtualCamera(mainCamera, exit, this.virtualCamera);

      exit.mesh.visible = false;
      entry.setRenderTargetTexture(this._dummyPortalTex, false, hdrCapture);
      if (skyDome) skyDome.position.copy(this.virtualCamera.position);

      this.renderer.setRenderTarget(rt);
      this.renderer.clear();
      this.renderer.render(scene, this.virtualCamera);
      this.renderer.setRenderTarget(null);

      exit.mesh.visible = true;
      entry.setRenderTargetTexture(rt.texture, true, hdrCapture);
      passesExecuted += 1;
    }

    // Restore sky shader mode & position for the upcoming main pass
    if (skyMat) {
      skyMat.uniforms.uLinearOutput.value = useComposer ? 1.0 : 0.0;
    }
    if (previewRing) previewRing.visible = previewWasVisible;
    if (skyDome) skyDome.position.copy(mainCamera.position);

    this.metrics.activeRiftPasses = passesExecuted;
    this.metrics.riftPassMs = performance.now() - t0;
  }

  /**
   * Executes the direct single-pass fallback when EffectComposer / Bloom is bypassed
   * (Performance preset or Settings -> Bloom Off).
   *
   * @param {THREE.Scene} scene
   * @param {THREE.Camera} mainCamera
   * @param {object|null} hand Viewmodel exposing `.render(renderer)`
   * @param {boolean} renderHand
   */
  renderDirectBypass(scene, mainCamera, hand, renderHand) {
    if (this._contextLost) return;
    this.armSinglePassShadowUpdate();
    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.renderer.render(scene, mainCamera);
    if (renderHand && hand && typeof hand.render === 'function') {
      hand.render(this.renderer);
    }
  }

  /**
   * Releases all owned GPU render targets and DOM listeners cleanly.
   */
  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored, false);

    if (this.portalTargets?.green) this.portalTargets.green.dispose();
    if (this.portalTargets?.yellow) this.portalTargets.yellow.dispose();
    if (this._dummyPortalTex) this._dummyPortalTex.dispose();
    this.renderer.dispose();
  }
}