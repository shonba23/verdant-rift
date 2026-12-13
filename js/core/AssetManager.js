import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Verdant Rift v6.0 — Modular `.glb` Asset Loader, Normalizer & Instancing Extractor.
 * - Guardrail #3 (Zero 404 Console Spam): Every slot in `MODEL_MANIFEST` defaults to
 *   `enabled: false`. Drop any lightweight `.glb` into `public/assets/models/` and flip
 *   `enabled: true` (or call `AssetManager.enableModel('ancient_tree')`) to automatically
 *   replace procedural fallbacks with zero level-code rewrites.
 * - Normalizes imported models to deterministic world-unit heights and ground/center
 *   anchors so third-party CC0 kits (Quaternius / Poly Pizza / Kenney) snap flush to ruins.
 * - Tags cached GLTF geometries & materials as `userData.shared = true` so `WorldStreamer`
 *   protects them across zone unloads with zero GPU leaks.
 * - Exposes `extractInstancedParts(key)` so imported `.glb` trees, ferns, and pillars
 *   render through `InstancedMesh` batches at locked 60 FPS.
 */
export class AssetManager {
  /**
   * Opt-in 3D model manifest (`public/assets/models/*.glb`).
   * Flip `enabled: true` after placing the corresponding `.glb` file in `public/assets/models/`.
   */
  static MODEL_MANIFEST = {
    ruin_pillar:     { enabled: false, path: './assets/models/ruin_pillar.glb',     targetHeight: 6.0,  anchor: 'bottom' },
    ruin_arch:       { enabled: false, path: './assets/models/ruin_arch.glb',       targetHeight: 4.4,  anchor: 'bottom' },
    ancient_tree:    { enabled: true,  path: './assets/models/ancient_tree.glb',    targetHeight: 16.0, anchor: 'bottom' },
    heartwood_tree:  { enabled: false, path: './assets/models/heartwood_tree.glb',  targetHeight: 22.0, anchor: 'bottom' },
    fern_clump:      { enabled: false, path: './assets/models/fern_clump.glb',      targetHeight: 0.72, anchor: 'bottom' },
    runic_relic:     { enabled: true,  path: './assets/models/runic_relic.glb',     targetHeight: 0.84, anchor: 'center' },
    resonance_prism: { enabled: false, path: './assets/models/resonance_prism.glb', targetHeight: 0.84, anchor: 'center' },
    stalker_bloom:   { enabled: false, path: './assets/models/stalker_bloom.glb',   targetHeight: 1.32, anchor: 'bottom' },
    lore_monolith:   { enabled: true,  path: './assets/models/lore_monolith.glb',   targetHeight: 2.85, anchor: 'bottom' },
    wayshrine:       { enabled: true,  path: './assets/models/wayshrine.glb',       targetHeight: 2.35, anchor: 'bottom' },
    rift_hand:       { enabled: true,  path: './assets/models/rift_hand.glb',       targetHeight: 0.42, anchor: 'center' },
    // SYLVA, the old ghost wizard (Meshy "Frostbound Wraith Mage", CC BY 4.0): 1.4 m figure, feet at 0
    sylva_ghost:     { enabled: true,  path: './assets/models/sylva_ghost.glb',     targetHeight: 1.4,  anchor: 'bottom' },
    // The player's Rift Warden body (Meshy "Arcane Shadow Sentinel", CC BY 4.0), feet at 0
    rift_warden:     { enabled: true,  path: './assets/models/rift_warden.glb',     targetHeight: 1.86, anchor: 'bottom' },
    // Bioluminescent Sanctuary Butterfly (Meshy, CC BY 4.0): body along Z, wings up in a V
    butterfly:       { enabled: true,  path: './assets/models/butterfly.glb',       targetHeight: 0.22, anchor: 'center' },
  };

  static enableModel(key, customPath = null) {
    const entry = AssetManager.MODEL_MANIFEST[key];
    if (!entry) return false;
    entry.enabled = true;
    if (customPath) entry.path = customPath;
    return true;
  }

  constructor() {
    this._loader = new GLTFLoader();
    this._cache = new Map();          // key -> normalized template THREE.Group
    this._instancedCache = new Map(); // key -> Array<{ geometry, material }>
    this._pending = new Map();        // key -> Promise<THREE.Group | null>
    this._protectedGeos = new Set();
    this._onReadyCallbacks = [];
  }

  /** Preloads every model explicitly enabled in `MODEL_MANIFEST` (zero requests when none enabled) */
  async preloadEnabled() {
    const tasks = [];
    for (const [key, spec] of Object.entries(AssetManager.MODEL_MANIFEST)) {
      if (spec.enabled) {
        tasks.push(this.loadModel(key));
      }
    }
    if (tasks.length === 0) return [];
    const results = await Promise.all(tasks);
    while (this._onReadyCallbacks.length > 0) {
      const cb = this._onReadyCallbacks.shift();
      try {
        cb(this);
      } catch (_) {
        // Ignore callback errors
      }
    }
    return results;
  }

  onModelsReady(cb) {
    if (typeof cb === 'function') this._onReadyCallbacks.push(cb);
  }

  hasModel(key) {
    return this._cache.has(key);
  }

  /** Returns Set of cached GLTF geometries so WorldStreamer never disposes shared asset buffers */
  getProtectedGeometries() {
    return this._protectedGeos;
  }

  async loadModel(key) {
    if (this._cache.has(key)) return this._cache.get(key);
    if (this._pending.has(key)) return this._pending.get(key);

    const spec = AssetManager.MODEL_MANIFEST[key];
    if (!spec || !spec.enabled) return null;

    const promise = new Promise((resolve) => {
      this._loader.load(
        spec.path,
        (gltf) => {
          const normalized = this._normalizeScene(gltf.scene, spec);
          this._cache.set(key, normalized);
          this._instancedCache.set(key, this._bakeInstancedParts(normalized));
          this._pending.delete(key);
          resolve(normalized);
        },
        undefined,
        () => {
          // Graceful silent fallback to procedural sculpted mesh if file is missing/corrupt
          this._pending.delete(key);
          resolve(null);
        }
      );
    });

    this._pending.set(key, promise);
    return promise;
  }

  /**
   * Scales & aligns an imported GLTF hierarchy to exact world dimensions and anchor,
   * harmonizes stylized PBR shading, and marks shared buffers protected from zone disposal.
   */
  _normalizeScene(rawScene, spec) {
    const wrapper = new THREE.Group();
    rawScene.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(rawScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bounds.getSize(size);
    bounds.getCenter(center);

    const rawHeight = Math.max(0.001, size.y);
    const scale = spec.targetHeight ? spec.targetHeight / rawHeight : 1.0;

    rawScene.scale.multiplyScalar(scale);
    rawScene.updateMatrixWorld(true);

    const scaledBounds = new THREE.Box3().setFromObject(rawScene);
    const scaledCenter = new THREE.Vector3();
    scaledBounds.getCenter(scaledCenter);

    rawScene.position.x -= scaledCenter.x;
    rawScene.position.z -= scaledCenter.z;
    if (spec.anchor === 'bottom') {
      rawScene.position.y -= scaledBounds.min.y;
    } else {
      rawScene.position.y -= scaledCenter.y;
    }

    rawScene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.geometry) {
        this._protectedGeos.add(obj.geometry);
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat) continue;
        mat.userData.shared = true;
        // Harmonize stylized matte-painterly sheen across heterogeneous CC0 kits
        if (mat.isMeshStandardMaterial) {
          mat.envMapIntensity = Math.min(1.25, mat.envMapIntensity || 0.85);
          if (mat.roughness < 0.25 && !mat.transparent) {
            mat.roughness = 0.42;
          }
        }
      }
    });

    wrapper.add(rawScene);
    wrapper.updateMatrixWorld(true);
    return wrapper;
  }

  /**
   * Bakes sub-mesh local transforms into geometry copies once per cached model so
   * dropped-in `.glb` trees, ferns, and pillars can be instanced in 1 draw call per sub-material.
   */
  _bakeInstancedParts(normalizedGroup) {
    const parts = [];
    normalizedGroup.updateMatrixWorld(true);
    const invRoot = normalizedGroup.matrixWorld.clone().invert();
    const relMat = new THREE.Matrix4();

    normalizedGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      relMat.multiplyMatrices(invRoot, obj.matrixWorld);
      const bakedGeo = obj.geometry.clone();
      bakedGeo.applyMatrix4(relMat);
      this._protectedGeos.add(bakedGeo);
      parts.push({
        geometry: bakedGeo,
        material: obj.material,
      });
    });

    return parts;
  }

  /**
   * Returns a lightweight scene-ready clone of a loaded `.glb` asset (or `null` if not loaded).
   * Cloned meshes share cached geometries & materials (`userData.shared = true`) for zero GPU bloat.
   */
  cloneModel(key, opts = {}) {
    const template = this._cache.get(key);
    if (!template) return null;

    const clone = template.clone(true);
    if (typeof opts.scale === 'number') {
      clone.scale.setScalar(opts.scale);
    } else if (opts.scale && opts.scale.isVector3) {
      clone.scale.copy(opts.scale);
    }

    if (opts.castShadow === false || opts.receiveShadow === false) {
      clone.traverse((obj) => {
        if (!obj.isMesh) return;
        if (opts.castShadow === false) obj.castShadow = false;
        if (opts.receiveShadow === false) obj.receiveShadow = false;
      });
    }

    return clone;
  }

  /** Returns baked `{ geometry, material }[]` parts for `THREE.InstancedMesh` rendering, or `null` */
  getInstancedParts(key) {
    return this._instancedCache.get(key) || null;
  }

  /** Inspects loaded/available manifest state from DevTools (`verdantRift.assets.getStatus()`) */
  getStatus() {
    const summary = {};
    for (const [key, spec] of Object.entries(AssetManager.MODEL_MANIFEST)) {
      summary[key] = {
        enabled: spec.enabled,
        loaded: this._cache.has(key),
        path: spec.path,
      };
    }
    return summary;
  }
}