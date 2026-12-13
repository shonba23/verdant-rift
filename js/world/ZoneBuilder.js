import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PropKit, buildCrumbledWall, buildRuinArch, buildHeartwoodTree, addCanopy } from './RuinProps.js';
import { PHYSICS, WORLD_MAP, COLORS } from '../core/Constants.js';
import {
  SanctuaryGate,
  PurgeVeil,
  Wayshrine,
  LoreMonolith,
  RuneLantern,
} from '../entities/SanctuaryObjects.js';

/**
 * Derived physical reach envelopes for automated solvability auditing:
 *  - Player jump peak: v^2 / (2g) = 9.8^2 / 48 = 2.00 m -> strict safe cap 1.70 m.
 *  - Player flat jump reach: 7.8 * (2 * 9.8 / 24) = 6.37 m -> strict safe cap 4.60 m.
 *  - Rift placement footprint: 2 * RIFT_HALF_W (1.6 m) x 2 * RIFT_HALF_H (2.4 m).
 */
const AUDIT_LIMITS = Object.freeze({
  MAX_SAFE_VERT_JUMP: 1.70,
  MAX_SAFE_FLAT_JUMP: 4.60,
  JUMP_REACH_SAFETY_RATIO: 0.78,
  FLING_REACH_SAFETY_RATIO: 0.88,
  MIN_RIFT_SLAB_SHORT: PHYSICS.RIFT_HALF_W * 2.0 - 0.05,
  MIN_RIFT_SLAB_LONG: PHYSICS.RIFT_HALF_H * 2.0 - 0.05,
  STEP_MAX_HEIGHT: PHYSICS.STEP_HEIGHT - 0.02,
});

const WORLD_TILED_STYLES = Object.freeze({
  white: 2.8,
  dark: 2.8,
  floor: 4.0, // one Sanctuary Floor Tile per 4 m grid cell
  sanctuaryWall: 4.0,
  cavernRock: 2.8,
  acid: 4.0, // clear water over one 4 m submerged floor tile
  glass: 3.0,
  trimMetal: 2.6,
  moss: 2.4,
  baseboard: 2.6,
  pillarStone: 2.8,
});

/** Sanctuary Wall Panel texture footprint (metres): 4 m wide, painted for two 6 m storeys. */
const WALL_PANEL_W = 4.0;
const WALL_PANEL_H = 12.0;
/** Door archway frame dimensions (visual only; never collider-backed). */
const ARCH_JAMB_W = 0.5;
const ARCH_PROTRUDE = 0.12;

// =============================================================================
// NaN-SAFE GPU ATMOSPHERE SHADERS (Zero CPU Per-Frame Loops, Clean Zone Disposal)
// =============================================================================

const COURTYARD_MOTE_VERTEX = `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uHeight;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vMix;

  void main() {
    float cycle = fract((position.y + uTime * aSpeed + aPhase * uHeight) / max(uHeight, 0.1));
    float y = cycle * uHeight;
    float swayX = sin(uTime * 0.55 + aPhase * 12.566) * 0.45;
    float swayZ = cos(uTime * 0.42 + aPhase * 9.424) * 0.45;
    vec3 p = vec3(position.x + swayX, y, position.z + swayZ);

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float dist = max(-mvPos.z, 1.2);
    gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / dist), 1.6, 18.0);

    float edgeFade = smoothstep(0.0, 0.15, cycle) * (1.0 - smoothstep(0.80, 1.0, cycle));
    float nearFade = smoothstep(1.2, 3.8, dist);
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + aPhase * 23.0);
    vAlpha = edgeFade * nearFade * twinkle;
    vMix = aPhase;
  }
`;

const COURTYARD_MOTE_FRAGMENT = `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vMix;

  void main() {
    vec2 uv = (gl_PointCoord - 0.5) * 2.0;
    float r = length(uv);
    if (r > 1.0) discard;
    float soft = exp(-r * r * 4.4);
    vec3 col = mix(uColorA, uColorB, vMix) * 1.42;
    gl_FragColor = vec4(col, soft * vAlpha * uOpacity);
  }
`;

const SPIRE_BEAM_VERTEX = `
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

const SPIRE_BEAM_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    float edgeSoft = pow(max(ndotv, 0.0001), 1.85);
    float vertFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float flow = 0.82 + 0.18 * sin(vUv.y * 18.0 - uTime * 3.2 + sin(vUv.x * 12.566));
    vec3 col = mix(uEdgeColor, uCoreColor, edgeSoft) * (1.55 * flow);
    float alpha = edgeSoft * vertFade * 0.52;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Verdant Rift v6.4 — Batched Sanctuary Architecture Builder, Curved Bronze Overhead Arches,
 * Levitating Courtyard Debris, Showstopper Celestial Astrolabe Spire Vista & Strict Auditor.
 *
 * Preserves 100% of existing puzzle geometry, Moonstone coordinates, PhysicsWorld colliders,
 * and automated solvability proofs while elevating architectural framing & vista depth.
 */
export class ZoneBuilder {
  static _registry = new Map();

  static registerZone(zoneIndex, spec) {
    this._registry.set(zoneIndex, spec);
  }

  static hasZone(zoneIndex) {
    return this._registry.has(zoneIndex);
  }

  static _getSpec(zoneIndex) {
    if (this._registry.has(zoneIndex)) {
      return this._registry.get(zoneIndex);
    }
    return this._createOverlookFallbackSpec(zoneIndex);
  }

  static _makeCtx(zone, world) {
    const ox = zone.origin.x;
    const oy = zone.origin.y;
    const oz = zone.origin.z;

    return {
      zone,
      world,
      origin: zone.origin,

      vec(lx, ly, lz) {
        return new THREE.Vector3(ox + lx, oy + ly, oz + lz);
      },

      box(lx, ly, lz, sx, sy, sz, style = 'dark', opts = {}) {
        return ZoneBuilder.addBox(zone, world, ox + lx, oy + ly, oz + lz, sx, sy, sz, style, opts);
      },

      shell(cfg) {
        ZoneBuilder.buildOpenShell(zone, world, cfg);
      },

      corridor(cfg) {
        ZoneBuilder.buildCorridor(zone, world, cfg);
      },

      forest(cfg) {
        ZoneBuilder.buildForestBackdrop(zone, world, cfg);
      },

      biomeProps(type, cfg = {}) {
        ZoneBuilder.buildBiomeProps(zone, world, type, cfg);
      },

      celestialVista(cfg = {}) {
        ZoneBuilder.buildCelestialSpireVista(zone, world, cfg);
      },

      heartwoodTree(lx, ly, lz, opts = {}) {
        ZoneBuilder.buildHeartwoodTree(zone, world, ox + lx, oy + ly, oz + lz, opts);
      },

      staircase(lx, ly, lz, opts = {}) {
        ZoneBuilder.buildStaircase(zone, world, ox + lx, oy + ly, oz + lz, opts);
      },

      pillar(lx, ly, lz, height = 6.0, opts = {}) {
        ZoneBuilder.buildPillar(zone, world, ox + lx, oy + ly, oz + lz, height, opts);
      },

      archway(lx, ly, lz, width = 4.4, height = 4.4, depth = 1.1, opts = {}) {
        ZoneBuilder.buildArchway(zone, world, ox + lx, oy + ly, oz + lz, width, height, depth, opts);
      },

      dividerWall(lx, ly, lz, span, height, thickness = 0.6, opts = {}) {
        ZoneBuilder.buildDividerWall(zone, world, ox + lx, oy + ly, oz + lz, span, height, thickness, opts);
      },

      pedestalPlinth(lx, ly, lz, opts = {}) {
        ZoneBuilder.buildPedestalPlinth(zone, world, ox + lx, oy + ly, oz + lz, opts);
      },

      catwalk(lx, ly, lz, sx, sz, opts = {}) {
        ZoneBuilder.buildCatwalk(zone, world, ox + lx, oy + ly, oz + lz, sx, sz, opts);
      },

      ruinArchRib(lx, ly, lz, radius = 8.0, tube = 0.36, yaw = 0) {
        const trimMat = world.textures.get('trimMetal');
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(radius, tube, 8, 28, Math.PI),
          trimMat
        );
        rib.position.set(ox + lx, oy + ly, oz + lz);
        rib.rotation.y = yaw;
        zone.group.add(rib);
        return rib;
      },

      heroRays(specs, isTwilight = false) {
        zone._hasCustomHeroRays = true;
        ZoneBuilder.addVolumetricRays(zone, world, specs, isTwilight);
      },

      registerJumpCheck(fromLocal, toLocal, label = 'jump') {
        zone._jumpChecks.push({
          from: new THREE.Vector3(ox + fromLocal[0], oy + fromLocal[1], oz + fromLocal[2]),
          to: new THREE.Vector3(ox + toLocal[0], oy + toLocal[1], oz + toLocal[2]),
          label,
        });
      },

      registerFlingCheck(dropHeight, exitToLandDeltaY, horizGap, label = 'fling') {
        zone._flingChecks.push({
          dropHeight,
          exitToLandDeltaY,
          horizGap,
          label,
        });
      },

      spawnProp(assetKey, lx, ly, lz, opts = {}) {
        const model = world.assets?.cloneModel?.(assetKey, opts);
        if (!model) return null;
        model.position.set(ox + lx, oy + ly, oz + lz);
        if (typeof opts.yaw === 'number') model.rotation.y = opts.yaw;
        zone.group.add(model);
        return model;
      },

      add(entity, listName) {
        return world.addZoneEntity(zone, entity, listName);
      },

      setExitDoor(lx, ly, lz, requiredChannels = [], opts = {}) {
        const door = new SanctuaryGate(
          new THREE.Vector3(ox + lx, oy + ly, oz + lz),
          requiredChannels,
          { isExitGate: true, latchOpen: false, ...opts }
        );
        world.addZoneEntity(zone, door, 'doors');
        zone.exitDoor = door;
        return door;
      },

      setEntryAirlock(lx = 0, ly = 0, lz = 0, opts = {}) {
        const door = new SanctuaryGate(
          new THREE.Vector3(ox + lx, oy + ly, oz + lz),
          [],
          { isExitGate: false, latchOpen: false, ...opts }
        );
        door.openAnim = 1;
        door.isActive = true;
        door.unlockedOnce = true;
        door.leftLeaf.position.x = -door._leafW * 0.5 - door._openTravel;
        door.rightLeaf.position.x = door._leafW * 0.5 + door._openTravel;
        door._colliderEntry.solid = false;

        world.addZoneEntity(zone, door, 'doors');
        zone.entryAirlockDoor = door;
        return door;
      },

      addWayshrine(lx, ly, lz, opts = {}) {
        const meta = zone.meta || WORLD_MAP[zone.zoneIndex] || WORLD_MAP[0];
        const spawnLocal = opts.spawnOffset || new THREE.Vector3(0, 0.1, 1.8);
        const ws = new Wayshrine(new THREE.Vector3(ox + lx, oy + ly, oz + lz), {
          zoneIndex: zone.zoneIndex,
          wayshrineId: opts.wayshrineId || meta.wayshrineId,
          spawnPos: new THREE.Vector3(
            ox + lx + spawnLocal.x,
            oy + ly + spawnLocal.y,
            oz + lz + spawnLocal.z
          ),
          spawnYaw: opts.spawnYaw ?? 0,
          activationRadius: opts.activationRadius ?? 3.1,
        });
        world.addZoneEntity(zone, ws, 'wayshrines');
        if (zone.wayshrines.length === 1) {
          zone.spawnPos.copy(ws.spawnPos);
          zone.spawnYaw = ws.spawnYaw;
        }
        return ws;
      },

      addLoreMonolith(lx, ly, lz, loreId, yaw = 0) {
        const monolith = new LoreMonolith(new THREE.Vector3(ox + lx, oy + ly, oz + lz), loreId, yaw);
        return world.addZoneEntity(zone, monolith, 'loreMonoliths');
      },

      addLantern(lx, ly, lz, colorHex = COLORS.LANTERN) {
        const lantern = new RuneLantern(new THREE.Vector3(ox + lx, oy + ly, oz + lz), colorHex);
        return world.addZoneEntity(zone, lantern, 'lanterns');
      },

      setPreloadTrigger(lx, ly, lz, sx, sy, sz) {
        zone.preloadTriggerBox = new THREE.Box3(
          new THREE.Vector3(ox + lx - sx * 0.5, oy + ly - sy * 0.5, oz + lz - sz * 0.5),
          new THREE.Vector3(ox + lx + sx * 0.5, oy + ly + sy * 0.5, oz + lz + sz * 0.5)
        );
      },
    };
  }

  static _ensureBatchState(zone) {
    if (!zone._staticBatchBuckets) {
      zone._staticBatchBuckets = new Map();
      zone._staticBatched = false;
      zone.animatedProps = zone.animatedProps || [];
      zone._jumpChecks = zone._jumpChecks || [];
      zone._flingChecks = zone._flingChecks || [];
      zone._lowestWalkableLocalY = 0;
      zone.validationWarnings = [];
      zone.batchStats = { rawBoxes: 0, mergedMeshes: 0 };
      zone._celestialVistaBuilt = false;
      zone._courtyardAtmosphereBuilt = false;
    }
  }

  static _queueStaticGeometry(zone, style, geometry, castShadow, receiveShadow, colliderEntry = null) {
    this._ensureBatchState(zone);
    const key = `${style}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
    let bucket = zone._staticBatchBuckets.get(key);
    if (!bucket) {
      bucket = {
        style,
        castShadow: Boolean(castShadow),
        receiveShadow: Boolean(receiveShadow),
        geos: [],
        firstSolidCollider: null,
        isGlass: style === 'glass',
      };
      zone._staticBatchBuckets.set(key, bucket);
    }

    bucket.geos.push(geometry);
    zone.batchStats.rawBoxes += 1;

    if (colliderEntry && colliderEntry.solid && !bucket.firstSolidCollider) {
      bucket.firstSolidCollider = colliderEntry;
    }
  }

  static finalizeStaticBatching(zone, world) {
    this._ensureBatchState(zone);
    if (zone._staticBatched) return;
    zone._staticBatched = true;

    let mergedCount = 0;

    for (const bucket of zone._staticBatchBuckets.values()) {
      if (bucket.geos.length === 0) continue;

      let hasIndexed = false;
      let hasNonIndexed = false;
      for (let i = 0; i < bucket.geos.length; i++) {
        if (bucket.geos[i].index) hasIndexed = true;
        else hasNonIndexed = true;
      }

      const mergeInput = [];
      for (let i = 0; i < bucket.geos.length; i++) {
        let g = bucket.geos[i];
        if (hasIndexed && hasNonIndexed && g.index) {
          const nonIdx = g.toNonIndexed();
          g.dispose();
          g = nonIdx;
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          const count = g.attributes.position.count;
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        }
        mergeInput.push(g);
      }

      const mergedGeo = mergeInput.length === 1 ? mergeInput[0] : mergeGeometries(mergeInput, false);

      if (mergeInput.length > 1) {
        for (let i = 0; i < mergeInput.length; i++) {
          mergeInput[i].dispose();
        }
      }

      if (!mergedGeo) continue;

      const mat = world.textures.get(bucket.style);
      const mesh = new THREE.Mesh(mergedGeo, mat);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      mesh.userData.riftable = false;
      mesh.userData.portalable = false;
      mesh.userData.zoneId = zone.zoneId;
      zone.group.add(mesh);
      mergedCount += 1;

      if (bucket.firstSolidCollider) {
        bucket.firstSolidCollider.mesh = mesh;
        mesh.userData.collider = bucket.firstSolidCollider;
        world.physics.raycastMeshes.push(mesh);
        if (!bucket.isGlass) {
          world.physics.laserMeshes.push(mesh);
        }
      }
    }

    zone.batchStats.mergedMeshes = mergedCount;
    zone._staticBatchBuckets.clear();
  }

  static buildStageGeometry(zoneIndex, zone, world) {
    this._ensureBatchState(zone);
    const spec = this._getSpec(zoneIndex);
    const ctx = this._makeCtx(zone, world);
    zone._isV64Redesigned = Boolean(spec.isV64Redesigned);
    if (spec.quote) zone.quote = spec.quote;
    if (typeof spec.localDeathY === 'number') zone.localDeathY = spec.localDeathY;
    if (spec.exitAnchor) zone.exitAnchor.copy(spec.exitAnchor);
    if (typeof spec.buildGeometry === 'function') spec.buildGeometry(ctx);
    this.finalizeStaticBatching(zone, world);
  }

  static buildStageEntities(zoneIndex, zone, world) {
    const spec = this._getSpec(zoneIndex);
    const ctx = this._makeCtx(zone, world);
    if (typeof spec.buildEntities === 'function') spec.buildEntities(ctx);
    this.placeWallTorches(zone, world);
    this.placeLanternBollards(zone, world);
    this.placeHazardWaterDecor(zone, world);
    this.placeGrassBeds(zone, world);
  }

  /** Solid or hazard colliders of this zone (for keeping decorations clear of gameplay). */
  static _zoneColliders(zone, world) {
    const all = world.physics._allColliders ? world.physics._allColliders() : (world.physics.colliders || []);
    return all.filter((c) => c && c.box && (c.zoneId == null || c.zoneId === zone.zoneId));
  }

  static _zoneEntityPositions(zone) {
    const out = [];
    for (const key of Object.keys(zone)) {
      const arr = zone[key];
      if (!Array.isArray(arr)) continue;
      for (let i = 0; i < arr.length; i++) {
        const e = arr[i];
        if (e && e.position && e.position.isVector3) out.push(e.position);
      }
    }
    return out;
  }

  /**
   * Sanctuary Water Block dressing: a few leaves floating on every hazard pool, kept clear of
   * anything standing in the water. Visual only; the hazard collider and kill volume are untouched.
   */
  static placeHazardWaterDecor(zone, world) {
    const boxes = zone._hazardWaterBoxes;
    zone._hazardWaterBoxes = null;
    if (!boxes || boxes.length === 0) return;
    const colliders = this._zoneColliders(zone, world);
    const leafMat = world.textures.get('leaf');

    const leaves = [];
    let seed = (zone.zoneIndex + 7) * 7919;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (const b of boxes) {
      const top = b.cy + b.sy * 0.5;
      // Grass islands in the chasm, along both side walls (staggered 4 m between sides), seen
      // from the bridges above. placeGrassBeds drops any cell that something stands in.
      if (b.sx >= 12 && b.sz >= 8) {
        zone._grassBedCandidates = zone._grassBedCandidates || [];
        const zMin = b.cz - b.sz * 0.5 + 2.2;
        const zMax = b.cz + b.sz * 0.5 - 2.2;
        for (const side of [-1, 1]) {
          for (let z = zMax - (side > 0 ? 0 : 4); z >= zMin; z -= 8) {
            zone._grassBedCandidates.push({ x: b.cx + side * (b.sx * 0.5 - 2.1), y: top + 0.05, z, island: true });
          }
        }
      }
      const count = Math.round((b.sx * b.sz) / 16 * 1.4);
      for (let n = 0; n < count; n++) {
        const x = b.cx + (rand() - 0.5) * (b.sx - 0.6);
        const z = b.cz + (rand() - 0.5) * (b.sz - 0.6);
        let blocked = false;
        for (let c = 0; c < colliders.length && !blocked; c++) {
          const bx = colliders[c].box;
          if (colliders[c].isHazard) continue;
          if (bx.max.y <= top - 0.25 || bx.min.y > top + 0.5) continue;
          if (x > bx.min.x - 0.2 && x < bx.max.x + 0.2 && z > bx.min.z - 0.2 && z < bx.max.z + 0.2) blocked = true;
        }
        if (!blocked) leaves.push({ x, z, top, s: 0.16 + rand() * 0.12, yaw: rand() * Math.PI * 2 });
      }
    }

    if (leaves.length > 0 && leafMat) {
      const geo = new THREE.PlaneGeometry(1, 1.3);
      geo.rotateX(-Math.PI * 0.5);
      const inst = new THREE.InstancedMesh(geo, leafMat, leaves.length);
      const dummy = new THREE.Object3D();
      leaves.forEach((l, i) => {
        dummy.position.set(l.x, l.top + 0.012, l.z);
        dummy.rotation.set(0, l.yaw, 0);
        dummy.scale.set(l.s, 1, l.s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.userData.decorative = true;
      inst.userData.zoneId = zone.zoneId;
      zone.group.add(inst);
    }
    zone.floatingLeafCount = leaves.length;
  }

  /**
   * Sanctuary Grass Block beds: 4 m meadow turf cells set into the flagstone floor along the
   * side walls (alternate rows), each with a low stone curb, bronze corner brackets, grass
   * tufts and ferns. A cell is used only if nothing in the level touches it, so puzzles,
   * buttons and paths are never covered. Visual only (no colliders).
   */
  static placeGrassBeds(zone, world) {
    const cells = zone._grassBedCandidates;
    zone._grassBedCandidates = null;
    if (!cells || cells.length === 0) return;
    const colliders = this._zoneColliders(zone, world);
    const entities = this._zoneEntityPositions(zone);
    const chosen = [];
    for (const c of cells) {
      const minX = c.x - 2.05;
      const maxX = c.x + 2.05;
      const minZ = c.z - 2.05;
      const maxZ = c.z + 2.05;
      const minY = c.y + 0.05;
      const maxY = c.y + 2.6;
      let blocked = false;
      for (let i = 0; i < colliders.length && !blocked; i++) {
        const b = colliders[i].box;
        // shell walls only touch the cell's outer edge; anything reaching inside blocks it
        if (b.max.x > minX + 0.1 && b.min.x < maxX - 0.1 &&
            b.max.y > minY && b.min.y < maxY &&
            b.max.z > minZ + 0.1 && b.min.z < maxZ - 0.1) blocked = true;
      }
      for (let i = 0; i < entities.length && !blocked; i++) {
        const p = entities[i];
        if (Math.abs(p.x - c.x) < 2.6 && Math.abs(p.z - c.z) < 2.6 && p.y > c.y - 1 && p.y < c.y + 3) blocked = true;
      }
      if (!blocked) chosen.push(c);
    }
    zone.grassBedCount = (zone.grassBedCount || 0) + chosen.length;
    if (chosen.length === 0) return;

    const turfGeos = [];
    const stoneGeos = [];
    const bronzeGeos = [];
    const add = (list, geo, x, y, z) => {
      geo.translate(x, y, z);
      list.push(geo.index ? geo.toNonIndexed() : geo);
    };
    for (const c of chosen) {
      const turf = new THREE.PlaneGeometry(3.64, 3.64);
      turf.rotateX(-Math.PI * 0.5);
      const uv = turf.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.91 + 0.045, uv.getY(i) * 0.91 + 0.045);
      add(turfGeos, turf, c.x, c.y + 0.012, c.z);
      // low curb (well under step height, so it never reads as a trip hazard)
      for (const [w, d, ox, oz] of [[4, 0.18, 0, -1.91], [4, 0.18, 0, 1.91], [0.18, 3.64, -1.91, 0], [0.18, 3.64, 1.91, 0]]) {
        const g = new THREE.BoxGeometry(w, 0.07, d);
        world.textures.applyBoxUVs(g, w, 0.07, d, 2.8);
        add(stoneGeos, g, c.x + ox, c.y + 0.035, c.z + oz);
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          add(bronzeGeos, new THREE.BoxGeometry(0.3, 0.09, 0.3), c.x + sx * 1.85, c.y + 0.045, c.z + sz * 1.85);
          add(bronzeGeos, new THREE.BoxGeometry(0.5, 0.08, 0.07), c.x + sx * 1.7, c.y + 0.04, c.z + sz * 1.66);
          add(bronzeGeos, new THREE.BoxGeometry(0.07, 0.08, 0.5), c.x + sx * 1.66, c.y + 0.04, c.z + sz * 1.7);
        }
      }
    }
    for (const [list, mat] of [[turfGeos, 'meadowTurf'], [stoneGeos, 'archStone'], [bronzeGeos, 'archBronze']]) {
      const m = new THREE.Mesh(mergeGeometries(list, false), world.textures.get(mat));
      m.receiveShadow = true;
      m.userData.decorative = true;
      m.userData.zoneId = zone.zoneId;
      zone.group.add(m);
    }

    // Tufts and ferns
    let seed = (zone.zoneIndex + 3) * 104729;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const perCell = 36;
    const grassInst = new THREE.InstancedMesh(this._createTallGrassClusterGeometry(), world.textures.get('grass'), chosen.length * perCell);
    const fernInst = new THREE.InstancedMesh(this._createFernClusterGeometry(), world.textures.get('fern'), chosen.length * 2);
    const dummy = new THREE.Object3D();
    let gi = 0;
    let fi = 0;
    for (const c of chosen) {
      for (let k = 0; k < perCell; k++) {
        const gx = (k % 6) / 5;
        const gz = Math.floor(k / 6) / 5;
        dummy.position.set(c.x - 1.5 + gx * 3.0 + (rand() - 0.5) * 0.45, c.y + 0.01, c.z - 1.5 + gz * 3.0 + (rand() - 0.5) * 0.45);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        const sc = 0.5 + rand() * 0.35;
        dummy.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
        dummy.updateMatrix();
        grassInst.setMatrixAt(gi++, dummy.matrix);
      }
      for (let k = 0; k < 2; k++) {
        dummy.position.set(c.x + (rand() - 0.5) * 2.4, c.y + 0.01, c.z + (rand() - 0.5) * 2.4);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.setScalar(0.55 + rand() * 0.2);
        dummy.updateMatrix();
        fernInst.setMatrixAt(fi++, dummy.matrix);
      }
    }
    for (const inst of [grassInst, fernInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.userData.decorative = true;
      inst.userData.zoneId = zone.zoneId;
      zone.group.add(inst);
    }
  }

  static buildStageForest(zoneIndex, zone, world) {
    const spec = this._getSpec(zoneIndex);
    const ctx = this._makeCtx(zone, world);
    if (typeof spec.buildForest === 'function') spec.buildForest(ctx);
    this.placeGrassBeds(zone, world); // meadow beds queued by the forest backdrop
    this.applyTrailerDressing(zone, world);

    // Auto-mount Celestial Astrolabe Spire Vista in Chapter V, VII & VIII twilight/finale backdrops
    const chapterId = zone.meta?.chapterId ?? 0;
    if (!zone._celestialVistaBuilt && (chapterId === 5 || chapterId === 7 || chapterId === 8)) {
      const fCfg = zone._forestCfg || { w: 24, h: 15, d: 36, floorY: 0 };
      this.buildCelestialSpireVista(zone, world, {
        w: fCfg.w,
        h: fCfg.h,
        d: fCfg.d,
        floorY: fCfg.floorY,
      });
    }
  }

  static buildZoneImmediate(zoneIndex, zone, world) {
    this.buildStageGeometry(zoneIndex, zone, world);
    this.buildStageEntities(zoneIndex, zone, world);
    this.buildStageForest(zoneIndex, zone, world);

    if (zone.entryAirlockDoor) {
      const d = zone.entryAirlockDoor;
      d.forceClosed = true;
      d.isActive = false;
      d.openAnim = 0;
      d.leftLeaf.position.x = -d._leafW * 0.5;
      d.rightLeaf.position.x = d._leafW * 0.5;
      d._colliderEntry.solid = true;
    }

    this.validateZone(zone, world);
  }

  static addBox(zone, world, cx, cy, cz, sx, sy, sz, style = 'dark', opts = {}) {
    this._ensureBatchState(zone);

    const localTopY = (cy + sy * 0.5) - zone.origin.y;
    if (style !== 'acid' && style !== 'glass' && sy <= 2.2 && sx >= 2.0 && sz >= 2.0) {
      if (localTopY < zone._lowestWalkableLocalY) {
        zone._lowestWalkableLocalY = localTopY;
      }
    }

    const geo = new THREE.BoxGeometry(sx, sy, sz);
    const tileScale = WORLD_TILED_STYLES[style];
    if (style === 'sanctuaryWall' && opts.panelUV) {
      this._applyPanelUVs(geo, cx, cy, cz, opts.panelUV);
    } else if (tileScale) {
      world.textures.applyBoxUVs(geo, sx, sy, sz, tileScale);
    }
    if (style === 'acid') {
      zone._hazardWaterBoxes = zone._hazardWaterBoxes || [];
      zone._hazardWaterBoxes.push({ cx, cy, cz, sx, sy, sz });
    }

    const isOuterShell = Boolean(opts.isShell);
    const castShadow = !isOuterShell && style !== 'glass' && style !== 'acid';
    const receiveShadow = style !== 'glass';
    const isRiftable = style === 'white' || Boolean(opts.riftable ?? opts.portalable);

    if (isRiftable || zone._staticBatched) {
      const mat = world.textures.get(style);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, cy, cz);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      zone.group.add(mesh);

      world.physics.addBox(cx, cy, cz, sx, sy, sz, mesh, {
        zoneId: zone.zoneId,
        riftable: isRiftable,
        portalable: isRiftable,
        isGlass: style === 'glass',
        isHazard: style === 'acid',
        solid: style !== 'acid',
        ...opts,
      });
      return mesh;
    }

    geo.translate(cx, cy, cz);
    const colEntry = world.physics.addBox(cx, cy, cz, sx, sy, sz, null, {
      zoneId: zone.zoneId,
      riftable: false,
      portalable: false,
      isGlass: style === 'glass',
      isHazard: style === 'acid',
      solid: style !== 'acid',
      ...opts,
    });

    this._queueStaticGeometry(zone, style, geo, castShadow, receiveShadow, colEntry);
    return colEntry;
  }

  /**
   * World-anchored UVs for Sanctuary Wall Panel boxes: U runs 4 m per panel along the wall
   * (centred on `panel.center`, so every segment of a wall with openings lines up), V runs
   * 12 m per repeat upward from `panel.y0` (the floor), so the plinth sits on the floor.
   * @param {{axis:'x'|'z', center:number, y0:number}} panel
   */
  static _applyPanelUVs(geo, cx, cy, cz, panel) {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const alongX = panel.axis === 'x';
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i) + cx;
      const py = pos.getY(i) + cy;
      const pz = pos.getZ(i) + cz;
      const nx = nor.getX(i);
      const ny = nor.getY(i);
      const nz = nor.getZ(i);
      const along = alongX ? px : pz;
      const across = alongX ? pz : px;
      let u;
      let v;
      if (Math.abs(ny) > 0.5) {
        u = (along - panel.center) / WALL_PANEL_W + 0.5;
        v = across / WALL_PANEL_W;
      } else if (alongX ? Math.abs(nx) > 0.5 : Math.abs(nz) > 0.5) {
        // End caps (door reveals): read as pilaster blocks
        u = (across - (alongX ? cz : cx)) / WALL_PANEL_W;
        v = (py - panel.y0) / WALL_PANEL_H;
      } else {
        // Keep the panel reading left-to-right from whichever side it is seen
        const sign = alongX ? (nz < 0 ? -1 : 1) : (nx > 0 ? -1 : 1);
        u = (sign * (along - panel.center)) / WALL_PANEL_W + 0.5;
        v = (py - panel.y0) / WALL_PANEL_H;
      }
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }

  /** Extruded annulus sector (voussoir) in the XY plane, centred on depth. */
  static _voussoirGeometry(r0, r1, a0, a1, depth) {
    const shape = new THREE.Shape();
    shape.moveTo(Math.cos(a0) * r1, Math.sin(a0) * r1);
    shape.absarc(0, 0, r1, a0, a1, false);
    shape.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0);
    shape.absarc(0, 0, r0, a1, a0, true);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, -depth * 0.5);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.8, uv.getY(i) / 2.8);
    uv.needsUpdate = true;
    return g;
  }

  /**
   * Sanctuary archway around a doorway opening: stone jambs, bronze imposts, a voussoir arch
   * with a bronze keystone and inner band, plus a pair of wall torches. Purely visual: the
   * pieces sit outside the opening and go into buckets that never carry colliders, so
   * movement, rifts and laser beams behave exactly as before.
   *
   * o.axis 'x'|'z' (direction the wall runs), o.along (opening centre along the wall),
   * o.line (wall centre line), o.y0 (sill Y), o.w / o.h (opening size), o.thick, o.top (wall top Y),
   * o.minAlong / o.maxAlong (wall extent along its axis). All world space.
   */
  static _buildDoorArch(zone, world, o) {
    const alongX = o.axis === 'x';
    const depth = o.thick + ARCH_PROTRUDE * 2;
    const jw = ARCH_JAMB_W;
    const place = (geo, a, y, style) => {
      if (alongX) geo.translate(a, y, o.line);
      else {
        geo.rotateY(-Math.PI * 0.5);
        geo.translate(o.line, y, a);
      }
      this._queueStaticGeometry(zone, style, geo, false, true);
    };
    const minA = o.minAlong ?? -Infinity;
    const maxA = o.maxAlong ?? Infinity;
    const hasLeft = o.along - o.w * 0.5 - jw >= minA - 0.01;
    const hasRight = o.along + o.w * 0.5 + jw <= maxA + 0.01;

    // Jambs + bronze impost caps + bronze foot bands
    for (const side of [-1, 1]) {
      if ((side < 0 && !hasLeft) || (side > 0 && !hasRight)) continue;
      const a = o.along + side * (o.w * 0.5 + jw * 0.5);
      const jamb = new THREE.BoxGeometry(jw, o.h, depth);
      world.textures.applyBoxUVs(jamb, jw, o.h, depth, 2.8);
      place(jamb, a, o.y0 + o.h * 0.5, 'archStone');
      const imp = new THREE.BoxGeometry(jw + 0.14, 0.16, depth + 0.08);
      world.textures.applyBoxUVs(imp, jw + 0.14, 0.16, depth + 0.08, 2.6);
      place(imp, a, o.y0 + o.h + 0.08, 'archBronze');
      const foot = new THREE.BoxGeometry(jw + 0.06, 0.12, depth + 0.04);
      world.textures.applyBoxUVs(foot, jw + 0.06, 0.12, depth + 0.04, 2.6);
      place(foot, a, o.y0 + 0.42, 'archBronze');
    }

    // Torch sconces either side of the archway (resolved once entities exist, see placeWallTorches)
    const ty = o.y0 + Math.min(2.5, o.h * 0.62);
    for (const side of [-1, 1]) {
      const a = o.along + side * (o.w * 0.5 + jw + 0.45);
      if (a < minA + 0.4 || a > maxA - 0.4) continue;
      for (const face of [-1, 1]) {
        this._queueTorch(zone, alongX, a, ty, o.line + face * o.thick * 0.5, face);
      }
    }

    // Lantern bollards flanking the doorway on both faces
    for (const side of [-1, 1]) {
      const a = o.along + side * (o.w * 0.5 + jw + 0.75);
      if (a < minA + 0.4 || a > maxA - 0.4) continue;
      for (const face of [-1, 1]) {
        const n = o.line + face * (o.thick * 0.5 + 0.6);
        if (alongX) this._queueBollard(zone, a, o.y0, n);
        else this._queueBollard(zone, n, o.y0, a);
      }
    }

    // Arch: springs from the impost tops, squashed if the wall is too low for a full half-circle
    const spring = o.y0 + o.h + 0.16;
    const ri = o.w * 0.5;
    const band = 0.09;
    const ro = ri + jw;
    const room = o.top - spring - 0.12;
    if (!hasLeft || !hasRight || room < 0.3) return;
    const sy = Math.min(1, room / (ro + 0.14));
    if (sy < 0.32) {
      const lintelH = Math.min(0.55, room);
      const lintel = new THREE.BoxGeometry(o.w + jw * 2, lintelH, depth);
      world.textures.applyBoxUVs(lintel, o.w + jw * 2, lintelH, depth, 2.8);
      place(lintel, o.along, spring + lintelH * 0.5, 'archStone');
      return;
    }
    const finish = (g) => {
      g.scale(1, sy, 1);
      g.translate(0, spring, 0);
      return g;
    };
    place(finish(this._voussoirGeometry(ri, ri + band, 0, Math.PI, depth + 0.04)), o.along, 0, 'archBronze');
    // voussoirs with thin joints, odd count so a bronze keystone crowns the arch
    const n = ro > 2.6 ? 13 : ro > 1.8 ? 11 : 9;
    const gap = 0.012;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI + gap;
      const a1 = ((i + 1) / n) * Math.PI - gap;
      const isKey = i === (n - 1) / 2;
      const g = finish(this._voussoirGeometry(ri + band, ro + (isKey ? 0.14 : 0), a0, a1, depth + (isKey ? 0.1 : 0)));
      place(g, o.along, 0, isKey ? 'archBronze' : 'archStone');
    }
  }

  static _queueBollard(zone, x, y, z) {
    zone._bollardCandidates = zone._bollardCandidates || [];
    zone._bollardCandidates.push({ x, y, z });
  }

  /**
   * Lantern Bollards (shon's sheet): 1.15 m floor path lights with an octagonal stone foot,
   * rune-carved tapered stone post, bronze bands, a cage lantern with a warm amber crystal and
   * a conical bronze cap. Decor only (no collider); a bollard is skipped if anything solid or
   * any puzzle entity is within reach of it, so it never hides or crowds gameplay.
   */
  static placeLanternBollards(zone, world) {
    const list = zone._bollardCandidates;
    zone._bollardCandidates = null;
    if (!list || list.length === 0) return;
    const colliders = this._zoneColliders(zone, world);
    const entities = this._zoneEntityPositions(zone);
    const stoneGeos = [];
    const bronzeGeos = [];
    const glowGeos = [];
    const test = new THREE.Box3();
    let placed = 0;
    const cyl = (list2, rt, rb, h, y, seg, x, z, by) => {
      const g = new THREE.CylinderGeometry(rt, rb, h, seg);
      g.translate(x, by + y + h * 0.5, z);
      list2.push(g.index ? g.toNonIndexed() : g);
    };
    for (const b of list) {
      test.min.set(b.x - 0.3, b.y + 0.06, b.z - 0.3);
      test.max.set(b.x + 0.3, b.y + 1.2, b.z + 0.3);
      let blocked = false;
      for (let i = 0; i < colliders.length && !blocked; i++) {
        if (colliders[i].box.intersectsBox(test)) blocked = true;
      }
      for (let i = 0; i < entities.length && !blocked; i++) {
        const p = entities[i];
        if (Math.abs(p.x - b.x) < 1.1 && Math.abs(p.z - b.z) < 1.1 && p.y > b.y - 1 && p.y < b.y + 2.5) blocked = true;
      }
      if (blocked) continue;
      // standing on something? (floor top within 0.15 m below the foot)
      let grounded = false;
      for (let i = 0; i < colliders.length && !grounded; i++) {
        const c = colliders[i].box;
        if (colliders[i].isHazard) continue;
        if (b.x > c.min.x && b.x < c.max.x && b.z > c.min.z && b.z < c.max.z && Math.abs(c.max.y - b.y) < 0.15) grounded = true;
      }
      if (!grounded) continue;
      const { x, y, z } = b;
      cyl(stoneGeos, 0.19, 0.22, 0.1, 0, 8, x, z, y);
      cyl(bronzeGeos, 0.165, 0.185, 0.1, 0.1, 8, x, z, y);
      cyl(stoneGeos, 0.105, 0.145, 0.48, 0.2, 8, x, z, y);
      cyl(bronzeGeos, 0.135, 0.125, 0.08, 0.68, 8, x, z, y);
      cyl(bronzeGeos, 0.15, 0.12, 0.04, 0.76, 6, x, z, y);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const bar = new THREE.BoxGeometry(0.016, 0.2, 0.016);
        bar.translate(x + Math.cos(a) * 0.125, y + 0.9, z + Math.sin(a) * 0.125);
        bronzeGeos.push(bar.toNonIndexed());
      }
      cyl(bronzeGeos, 0.15, 0.145, 0.03, 0.99, 6, x, z, y);
      const cap = new THREE.ConeGeometry(0.19, 0.12, 6);
      cap.translate(x, y + 1.08, z);
      bronzeGeos.push(cap.toNonIndexed());
      const fin = new THREE.ConeGeometry(0.025, 0.07, 6);
      fin.translate(x, y + 1.17, z);
      bronzeGeos.push(fin.toNonIndexed());
      const cr = new THREE.OctahedronGeometry(0.06, 0);
      cr.scale(1, 1.6, 1);
      const p = cr.attributes.position;
      const col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const k = Math.min(1, Math.abs(p.getY(i)) / 0.096);
        col[i * 3] = 1.0;
        col[i * 3 + 1] = 0.9 - k * 0.3;
        col[i * 3 + 2] = 0.55 - k * 0.35;
      }
      cr.setAttribute('color', new THREE.BufferAttribute(col, 3));
      cr.translate(x, y + 0.88, z);
      glowGeos.push(cr);
      placed++;
    }
    zone.bollardCount = placed;
    if (placed === 0) return;
    const strip = (g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
    for (const [geos, key, shadow] of [[stoneGeos, 'pillarStone', true], [bronzeGeos, 'archBronze', true], [glowGeos, 'torchFlame', false]]) {
      const m = new THREE.Mesh(mergeGeometries(geos.map(strip), false), world.textures.get(key));
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.userData.decorative = true;
      m.userData.riftable = false;
      m.userData.portalable = false;
      m.userData.zoneId = zone.zoneId;
      zone.group.add(m);
    }
  }

  static _queueTorch(zone, alongX, along, y, faceCoord, faceSign) {
    zone._torchCandidates = zone._torchCandidates || [];
    zone._torchCandidates.push({ alongX, along, y, faceCoord, faceSign });
  }

  /**
   * Builds the queued wall torches after the zone's entities exist, skipping any sconce that
   * would clip a collider or sit right next to a puzzle entity. One merged bronze mesh + one
   * merged flame mesh per zone and no lights, so the frame cost is two draw calls.
   */
  static placeWallTorches(zone, world) {
    const list = zone._torchCandidates;
    zone._torchCandidates = null;
    if (!list || list.length === 0) return;

    const entityPositions = [];
    for (const key of Object.keys(zone)) {
      if (key === 'lanterns') continue;
      const arr = zone[key];
      if (!Array.isArray(arr)) continue;
      for (let i = 0; i < arr.length; i++) {
        const e = arr[i];
        if (e && e.position && e.position.isVector3) entityPositions.push(e.position);
      }
    }
    const colliders = world.physics._allColliders ? world.physics._allColliders() : (world.physics.colliders || []);

    const bronzeGeos = [];
    const stoneGeos = [];
    const flameGeos = [];
    const test = new THREE.Box3();
    let placed = 0;
    for (const t of list) {
      // footprint of the sconce in front of the wall face
      const out0 = t.faceCoord + t.faceSign * 0.03;
      const out1 = t.faceCoord + t.faceSign * 0.52;
      const lo = Math.min(out0, out1);
      const hi = Math.max(out0, out1);
      if (t.alongX) {
        test.min.set(t.along - 0.22, t.y - 1.25, lo);
        test.max.set(t.along + 0.22, t.y - 0.4, hi);
      } else {
        test.min.set(lo, t.y - 1.25, t.along - 0.22);
        test.max.set(hi, t.y - 0.4, t.along + 0.22);
      }

      let blocked = false;
      for (let i = 0; i < colliders.length && !blocked; i++) {
        const c = colliders[i];
        if (!c || !c.box || (c.zoneId != null && c.zoneId !== zone.zoneId)) continue;
        if (c.box.intersectsBox(test)) blocked = true;
      }
      for (let i = 0; i < entityPositions.length && !blocked; i++) {
        const p = entityPositions[i];
        const da = t.alongX ? p.x - t.along : p.z - t.along;
        const dn = t.alongX ? p.z - t.faceCoord : p.x - t.faceCoord;
        if (Math.abs(da) < 0.9 && Math.abs(dn) < 1.4 && p.y < t.y + 1.0 && p.y > t.y - 3.2) blocked = true;
      }
      if (blocked) continue;

      // Wall Light (shon's sheet): stone backplate, verdigris bronze scroll bracket and a cage
      // lantern holding a glowing cyan crystal; 0.75 m tall, 0.38 m out from the wall.
      const cy = t.y - 0.8; // lantern centre ~1.6-1.7 m above the floor for standard sconces
      const parts = [];
      const stone = [];
      const plate = new THREE.BoxGeometry(0.26, 0.75, 0.06);
      plate.translate(0, -0.05, 0.03);
      stone.push(plate);
      const plateTrim = new THREE.BoxGeometry(0.2, 0.62, 0.025);
      plateTrim.translate(0, -0.05, 0.07);
      stone.push(plateTrim);
      const arm = new THREE.BoxGeometry(0.045, 0.045, 0.26);
      arm.translate(0, -0.26, 0.16);
      parts.push(arm);
      for (const [r, y, z, a0] of [[0.075, -0.33, 0.1, 0], [0.06, 0.08, 0.1, Math.PI], [0.045, -0.36, 0.25, Math.PI * 0.5]]) {
        const scroll = new THREE.TorusGeometry(r, 0.014, 4, 10, Math.PI * 1.4);
        scroll.rotateZ(a0);
        scroll.rotateY(Math.PI * 0.5);
        scroll.translate(0, y, z);
        parts.push(scroll);
      }
      const riser = new THREE.BoxGeometry(0.035, 0.34, 0.035);
      riser.translate(0, -0.1, 0.07);
      parts.push(riser);
      const cupL = new THREE.CylinderGeometry(0.105, 0.05, 0.1, 6);
      cupL.translate(0, -0.17, 0.25);
      parts.push(cupL);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const bar = new THREE.BoxGeometry(0.014, 0.26, 0.014);
        bar.translate(Math.cos(a) * 0.088, 0, 0.25 + Math.sin(a) * 0.088);
        parts.push(bar);
      }
      const ring = new THREE.CylinderGeometry(0.115, 0.105, 0.035, 6);
      ring.translate(0, 0.14, 0.25);
      parts.push(ring);
      const dome = new THREE.ConeGeometry(0.11, 0.13, 6);
      dome.translate(0, 0.22, 0.25);
      parts.push(dome);
      const finial = new THREE.ConeGeometry(0.022, 0.09, 6);
      finial.translate(0, 0.32, 0.25);
      parts.push(finial);
      const crystal = new THREE.OctahedronGeometry(0.06, 0);
      crystal.scale(1, 1.7, 1);
      crystal.translate(0, -0.01, 0.25);

      const orient = (g, keepUV = false) => {
        const out = g.index ? g.toNonIndexed() : g;
        if (out.attributes.uv && !keepUV) out.deleteAttribute('uv');
        // local +Z points away from the wall face
        if (t.alongX) {
          if (t.faceSign < 0) out.rotateY(Math.PI);
          out.translate(t.along, cy, t.faceCoord);
        } else {
          out.rotateY(t.faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          out.translate(t.faceCoord, cy, t.along);
        }
        return out;
      };
      for (const g of parts) bronzeGeos.push(orient(g));
      for (const g of stone) stoneGeos.push(orient(g, true));
      // Crystal glow: pale cyan-white heart to bright cyan tips
      {
        const g = crystal.index ? crystal.toNonIndexed() : crystal;
        const p = g.attributes.position;
        const col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const k = Math.min(1, Math.abs(p.getY(i) + 0.01) / 0.1);
          col[i * 3] = 0.85 - k * 0.45;
          col[i * 3 + 1] = 1.0;
          col[i * 3 + 2] = 1.0;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        flameGeos.push(orient(g));
      }
      placed++;
    }
    zone.wallTorchCount = placed;
    if (placed === 0) return;
    const bronze = new THREE.Mesh(mergeGeometries(bronzeGeos, false), world.textures.get('archBronze'));
    bronze.receiveShadow = true;
    const flames = new THREE.Mesh(mergeGeometries(flameGeos, false), world.textures.get('torchFlame'));
    const plates = new THREE.Mesh(mergeGeometries(stoneGeos, false), world.textures.get('archStone'));
    plates.receiveShadow = true;
    for (const m of [bronze, flames, plates]) {
      m.userData.riftable = false;
      m.userData.portalable = false;
      m.userData.zoneId = zone.zoneId;
      m.userData.decorative = true;
      zone.group.add(m);
    }
  }

  /**
   * Queues sconces along a plain wall run (every ~8 m on the 4 m panel grid, between pilasters).
   */
  static _queueWallRunTorches(zone, alongX, from, to, center, y, faceCoord, faceSign) {
    const lo = Math.min(from, to) + 2.0;
    const hi = Math.max(from, to) - 2.0;
    // pilasters sit at center +/- 2 + 4k; put torches on alternate pilasters
    const k0 = Math.ceil((lo - center - 2) / 8);
    for (let k = k0; center + 2 + k * 8 <= hi; k++) {
      this._queueTorch(zone, alongX, center + 2 + k * 8, y, faceCoord, faceSign);
    }
  }

  // ---------------------------------------------------------------------------
  // ARCHITECTURAL KIT PRIMITIVES (Multi-Stage Courtyards, Zero Programmer Art)
  // ---------------------------------------------------------------------------

  static buildStaircase(zone, world, x, y, z, opts = {}) {
    const width = opts.width ?? 3.0;
    const rise = Math.max(0.3, opts.rise ?? 2.4);
    const run = Math.max(0.8, opts.run ?? 3.6);
    const dir = opts.dir || 'north';
    const style = opts.style || 'dark';

    const steps = Math.max(2, Math.ceil(rise / AUDIT_LIMITS.STEP_MAX_HEIGHT));
    const stepH = rise / steps;
    const stepD = run / steps;

    for (let i = 0; i < steps; i++) {
      const cumH = stepH * (i + 1);
      const offset = stepD * (i + 0.5);
      let cx = x;
      let cz = z;
      let sx = width;
      let sz = stepD;

      if (dir === 'north') {
        cz = z - offset;
      } else if (dir === 'south') {
        cz = z + offset;
      } else if (dir === 'east') {
        cx = x + offset;
        sx = stepD;
        sz = width;
      } else {
        cx = x - offset;
        sx = stepD;
        sz = width;
      }

      this.addBox(zone, world, cx, y + cumH * 0.5, cz, sx, cumH, sz, style);
    }

    const curbH = 0.22;
    const curbW = 0.14;
    const slopeLen = Math.hypot(run, rise);
    if (dir === 'north' || dir === 'south') {
      const sign = dir === 'north' ? -1 : 1;
      for (const side of [-1, 1]) {
        const g = new THREE.BoxGeometry(curbW, curbH, slopeLen);
        world.textures.applyBoxUVs(g, curbW, curbH, slopeLen, 2.6);
        const slopeAngle = Math.atan2(rise, run) * (dir === 'north' ? 1 : -1);
        g.rotateX(slopeAngle);
        g.translate(x + side * (width * 0.5 + curbW * 0.4), y + rise * 0.5 + 0.12, z + sign * run * 0.5);
        this._queueStaticGeometry(zone, 'trimMetal', g, false, true);
      }
    } else {
      const sign = dir === 'east' ? 1 : -1;
      for (const side of [-1, 1]) {
        const g = new THREE.BoxGeometry(slopeLen, curbH, curbW);
        world.textures.applyBoxUVs(g, slopeLen, curbH, curbW, 2.6);
        const slopeAngle = Math.atan2(rise, run) * (dir === 'east' ? 1 : -1);
        g.rotateZ(slopeAngle);
        g.translate(x + sign * run * 0.5, y + rise * 0.5 + 0.12, z + side * (width * 0.5 + curbW * 0.4));
        this._queueStaticGeometry(zone, 'trimMetal', g, false, true);
      }
    }
  }

  static buildPillar(zone, world, x, y, z, height = 6.0, opts = {}) {
    const solid = opts.solid !== false;
    const style = opts.style || 'pillarStone';
    const radius = opts.radius ?? 0.46;

    const geo = this._createSculptedPillarGeometry(height);
    if (Math.abs(radius - 0.46) > 0.02) {
      const sc = radius / 0.46;
      geo.scale(sc, 1.0, sc);
    }
    geo.translate(x, y, z);

    let colEntry = null;
    if (solid) {
      const w = radius * 1.9;
      colEntry = world.physics.addBox(x, y + height * 0.5, z, w, height, w, null, {
        zoneId: zone.zoneId,
        solid: true,
        riftable: false,
        portalable: false,
      });
    }

    this._queueStaticGeometry(zone, style, geo, true, true, colEntry);

    if (opts.moss !== false) {
      const mossGeo = new THREE.CylinderGeometry(radius * 1.08, radius * 1.15, 0.26, 8);
      mossGeo.translate(x, y + height - 0.28, z);
      this._queueStaticGeometry(zone, 'moss', mossGeo, false, true);
    }
  }

  static buildArchway(zone, world, x, y, z, width = 4.4, height = 4.4, depth = 1.1, opts = {}) {
    const axis = opts.axis || 'z';
    const pillarW = opts.pillarW ?? 0.85;
    const lintelH = opts.lintelH ?? 0.95;
    const style = opts.style || 'dark';

    if (axis === 'z') {
      const halfSpan = width * 0.5 + pillarW * 0.5;
      this.addBox(zone, world, x - halfSpan, y + height * 0.5, z, pillarW, height, depth, style);
      this.addBox(zone, world, x + halfSpan, y + height * 0.5, z, pillarW, height, depth, style);
      this.addBox(zone, world, x, y + height + lintelH * 0.5, z, width + pillarW * 2 + 0.3, lintelH, depth + 0.16, style);

      const cw = width + pillarW * 2 + 0.55;
      const cd = depth + 0.34;
      const cornice = new THREE.BoxGeometry(cw, 0.22, cd);
      world.textures.applyBoxUVs(cornice, cw, 0.22, cd, 2.6);
      cornice.translate(x, y + height + lintelH + 0.11, z);
      this._queueStaticGeometry(zone, 'trimMetal', cornice, false, true);

      if (opts.moss !== false) {
        const mw = width * 0.85;
        const md = depth * 0.92;
        const moss = new THREE.BoxGeometry(mw, 0.18, md);
        world.textures.applyBoxUVs(moss, mw, 0.18, md, 2.4);
        moss.translate(x, y + height + lintelH + 0.28, z);
        this._queueStaticGeometry(zone, 'moss', moss, false, true);
      }
    } else {
      const halfSpan = width * 0.5 + pillarW * 0.5;
      this.addBox(zone, world, x, y + height * 0.5, z - halfSpan, depth, height, pillarW, style);
      this.addBox(zone, world, x, y + height * 0.5, z + halfSpan, depth, height, pillarW, style);
      this.addBox(zone, world, x, y + height + lintelH * 0.5, z, depth + 0.16, lintelH, width + pillarW * 2 + 0.3, style);

      const cd = depth + 0.34;
      const cw = width + pillarW * 2 + 0.55;
      const cornice = new THREE.BoxGeometry(cd, 0.22, cw);
      world.textures.applyBoxUVs(cornice, cd, 0.22, cw, 2.6);
      cornice.translate(x, y + height + lintelH + 0.11, z);
      this._queueStaticGeometry(zone, 'trimMetal', cornice, false, true);
    }
  }

  static buildDividerWall(zone, world, x, y, z, span, height, thickness = 0.6, opts = {}) {
    const axis = opts.axis || 'z';
    // Room-dividing masonry walls take the Sanctuary Wall Panel; low partitions stay ashlar
    const isRoomWall = height >= 4.0 && thickness >= 0.5;
    const style = !opts.style || (opts.style === 'dark' && isRoomWall) ? 'sanctuaryWall' : opts.style;
    const openings = [];
    // axis 'z' walls run along X (they face +/-Z)
    const panelUV = { axis: axis === 'z' ? 'x' : 'z', center: axis === 'z' ? x : z, y0: y };

    if (opts.arch) {
      openings.push({
        kind: 'arch',
        offset: opts.arch.offset ?? 0,
        y: opts.arch.y ?? 0,
        w: opts.arch.w ?? 3.2,
        h: opts.arch.h ?? 3.6,
      });
    }
    if (opts.window) {
      openings.push({
        kind: 'window',
        offset: opts.window.offset ?? 0,
        y: opts.window.y ?? 1.1,
        w: opts.window.w ?? 5.0,
        h: opts.window.h ?? 3.0,
      });
    }
    if (Array.isArray(opts.openings)) {
      for (let i = 0; i < opts.openings.length; i++) {
        openings.push(opts.openings[i]);
      }
    }

    const placeSegment = (segStart, segEnd, botY, topY, segStyle = style) => {
      const segW = segEnd - segStart;
      const segH = topY - botY;
      if (segW <= 0.08 || segH <= 0.08) return;
      const midOff = (segStart + segEnd) * 0.5;
      const midY = y + (botY + topY) * 0.5;
      const thick = segStyle === 'glass' ? Math.min(0.2, thickness) : thickness;

      if (axis === 'z') {
        this.addBox(zone, world, x + midOff, midY, z, segW, segH, thick, segStyle, { panelUV });
      } else {
        this.addBox(zone, world, x, midY, z + midOff, thick, segH, segW, segStyle, { panelUV });
      }
    };

    if (openings.length === 0) {
      placeSegment(-span * 0.5, span * 0.5, 0, height, style);
      return;
    }

    openings.sort((a, b) => (a.offset - a.w * 0.5) - (b.offset - b.w * 0.5));

    let cursor = -span * 0.5;
    const maxEdge = span * 0.5;

    for (let i = 0; i < openings.length; i++) {
      const op = openings[i];
      const opL = Math.max(cursor, op.offset - op.w * 0.5);
      const opR = Math.min(maxEdge, op.offset + op.w * 0.5);

      if (opL > cursor + 0.08) {
        placeSegment(cursor, opL, 0, height, style);
      }

      const opBot = Math.max(0, op.y ?? 0);
      const opTop = Math.min(height, opBot + (op.h ?? 3.0));

      if (opBot > 0.08) {
        placeSegment(opL, opR, 0, opBot, style);
      }
      if (opTop < height - 0.08) {
        placeSegment(opL, opR, opTop, height, style);
      }
      if (op.kind !== 'window' && style === 'sanctuaryWall' && opR - opL > 0.6) {
        this._buildDoorArch(zone, world, {
          axis: axis === 'z' ? 'x' : 'z',
          along: (axis === 'z' ? x : z) + (opL + opR) * 0.5,
          line: axis === 'z' ? z : x,
          y0: y + opBot,
          w: opR - opL,
          h: opTop - opBot,
          thick: thickness,
          top: y + height,
          minAlong: (axis === 'z' ? x : z) - span * 0.5,
          maxAlong: (axis === 'z' ? x : z) + span * 0.5,
        });
      }
      if (op.kind === 'window') {
        placeSegment(opL, opR, opBot, opTop, 'glass');

        const midOff = (opL + opR) * 0.5;
        const winW = opR - opL;
        const winH = opTop - opBot;
        if (opts.bronzeFrame !== false) {
          const frameBarH = 0.14;
          for (const fy of [y + opBot + frameBarH * 0.5, y + opTop - frameBarH * 0.5]) {
            const gx = axis === 'z' ? winW + 0.12 : thickness + 0.12;
            const gz = axis === 'z' ? thickness + 0.12 : winW + 0.12;
            const g = new THREE.BoxGeometry(gx, frameBarH, gz);
            world.textures.applyBoxUVs(g, gx, frameBarH, gz, 2.6);
            g.translate(axis === 'z' ? x + midOff : x, fy, axis === 'z' ? z : z + midOff);
            this._queueStaticGeometry(zone, 'trimMetal', g, false, true);
          }
          if (winW > 3.6) {
            const mx = axis === 'z' ? 0.14 : thickness + 0.08;
            const mz = axis === 'z' ? thickness + 0.08 : 0.14;
            const m = new THREE.BoxGeometry(mx, winH, mz);
            world.textures.applyBoxUVs(m, mx, winH, mz, 2.6);
            m.translate(axis === 'z' ? x + midOff : x, y + (opBot + opTop) * 0.5, axis === 'z' ? z : z + midOff);
            this._queueStaticGeometry(zone, 'trimMetal', m, false, true);
          }
        }
      }

      cursor = Math.max(cursor, opR);
    }

    if (cursor < maxEdge - 0.08) {
      placeSegment(cursor, maxEdge, 0, height, style);
    }
  }

  static buildPedestalPlinth(zone, world, x, y, z, opts = {}) {
    const w = opts.width ?? 1.8;
    const h = opts.height ?? 0.55;
    const style = opts.style || 'dark';

    this.addBox(zone, world, x, y + h * 0.5, z, w, h, w, style);

    const tw = w + 0.18;
    const trim = new THREE.BoxGeometry(tw, 0.12, tw);
    world.textures.applyBoxUVs(trim, tw, 0.12, tw, 2.6);
    trim.translate(x, y + h - 0.04, z);
    this._queueStaticGeometry(zone, 'trimMetal', trim, false, true);
  }

  static buildCatwalk(zone, world, x, y, z, sx, sz, opts = {}) {
    const thickness = opts.thickness ?? 0.45;
    const style = opts.style || 'floor';
    this.addBox(zone, world, x, y - thickness * 0.5, z, sx, thickness, sz, style);

    const bx = sx * 0.94;
    const bz = sz * 0.94;
    const beam = new THREE.BoxGeometry(bx, 0.22, bz);
    world.textures.applyBoxUVs(beam, bx, 0.22, bz, 2.6);
    beam.translate(x, y - thickness - 0.10, z);
    this._queueStaticGeometry(zone, 'trimMetal', beam, false, true);

    if (opts.curbX) {
      for (const side of [-1, 1]) {
        const curb = new THREE.BoxGeometry(0.18, 0.24, sz);
        world.textures.applyBoxUVs(curb, 0.18, 0.24, sz, 2.6);
        curb.translate(x + side * (sx * 0.5 - 0.09), y + 0.12, z);
        this._queueStaticGeometry(zone, 'trimMetal', curb, false, true);
      }
    }
    if (opts.curbZ) {
      for (const side of [-1, 1]) {
        const curb = new THREE.BoxGeometry(sx, 0.24, 0.18);
        world.textures.applyBoxUVs(curb, sx, 0.24, 0.18, 2.6);
        curb.translate(x, y + 0.12, z + side * (sz * 0.5 - 0.09));
        this._queueStaticGeometry(zone, 'trimMetal', curb, false, true);
      }
    }
  }

  static addVolumetricRays(zone, world, specs, isTwilight = false) {
    if (!Array.isArray(specs) || specs.length === 0) return;
    const ox = zone.origin.x;
    const oy = zone.origin.y;
    const oz = zone.origin.z;
    const mat = isTwilight
      ? (world.textures.get('twilightRay') || world.textures.get('godray'))
      : world.textures.get('godray');

    const dummy = new THREE.Object3D();
    const geo = new THREE.PlaneGeometry(1, 1);
    const inst = new THREE.InstancedMesh(geo, mat, specs.length * 2);
    let k = 0;

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      dummy.position.set(ox + s.x, oy + s.y, oz + s.z);
      dummy.rotation.set(s.rx ?? 0.24, s.ry ?? 0.2, s.rz ?? -0.28);
      dummy.scale.set(s.w, s.h, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(k++, dummy.matrix);

      dummy.rotation.set(s.rx ?? 0.24, (s.ry ?? 0.2) + 1.05, s.rz ?? -0.28);
      dummy.scale.set(s.w * 0.85, s.h, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(k++, dummy.matrix);
    }

    inst.instanceMatrix.needsUpdate = true;
    zone.group.add(inst);
  }

  static _buildArchWallZ(zone, world, ox, oy, oz, w, h, localZ, arch, floorY = 0, wallStyle = 'dark') {
    const wallT = 0.6;
    const totalH = h - floorY;
    const midY = floorY + totalH * 0.5;
    const shellOpts = { isShell: true, panelUV: { axis: 'x', center: ox, y0: oy + floorY } };
    const isSanctuary = wallStyle === 'sanctuaryWall';
    // Inner face of this end wall (south wall at localZ 0 faces -Z, north wall faces +Z)
    const innerFace = localZ < -0.01 ? 1 : -1;

    if (!arch) {
      this.addBox(zone, world, ox, oy + midY, oz + localZ, w + wallT * 2, totalH, wallT, wallStyle, shellOpts);
      if (isSanctuary) {
        this._queueWallRunTorches(zone, true, ox - w * 0.5, ox + w * 0.5, ox, oy + floorY + 2.6, oz + localZ + innerFace * wallT * 0.5, innerFace);
      }
      return;
    }

    const ax = arch.x ?? 0;
    const ay = arch.y ?? 0;
    const aw = arch.w ?? 2.8;
    const ah = arch.h ?? 3.2;

    const minX = -w * 0.5 - wallT;
    const maxX = w * 0.5 + wallT;
    const openL = ax - aw * 0.5;
    const openR = ax + aw * 0.5;

    const leftW = openL - minX;
    if (leftW > 0.1) {
      this.addBox(zone, world, ox + minX + leftW * 0.5, oy + midY, oz + localZ, leftW, totalH, wallT, wallStyle, shellOpts);
    }

    const rightW = maxX - openR;
    if (rightW > 0.1) {
      this.addBox(zone, world, ox + openR + rightW * 0.5, oy + midY, oz + localZ, rightW, totalH, wallT, wallStyle, shellOpts);
    }

    const lowerH = ay - floorY;
    if (lowerH > 0.1) {
      this.addBox(zone, world, ox + ax, oy + floorY + lowerH * 0.5, oz + localZ, aw, lowerH, wallT, wallStyle, shellOpts);
    }

    const topStart = ay + ah;
    const upperH = h - topStart;
    if (upperH > 0.1) {
      this.addBox(zone, world, ox + ax, oy + topStart + upperH * 0.5, oz + localZ, aw, upperH, wallT, wallStyle, shellOpts);
    }

    if (isSanctuary) {
      this._buildDoorArch(zone, world, {
        axis: 'x',
        along: ox + ax,
        line: oz + localZ,
        y0: oy + ay,
        w: aw,
        h: ah,
        thick: wallT,
        top: oy + h,
        minAlong: ox + minX,
        maxAlong: ox + maxX,
      });
    }
  }

  /**
   * Bronze centre medallion decal on the room's central floor tile (the floor texture puts a
   * tile centre at the floor box centre). Visual only: not a collider, not a raycast target.
   */
  static _addFloorMedallion(zone, world, x, y, z) {
    const mat = world.textures.get('floorMedallion');
    if (!mat || mat === world.textures.get('dark')) return;
    const geo = new THREE.PlaneGeometry(2.2, 2.2);
    geo.rotateX(-Math.PI * 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.004, z);
    mesh.receiveShadow = true;
    mesh.userData.decorative = true;
    mesh.userData.zoneId = zone.zoneId;
    zone.group.add(mesh);
  }

  static buildOpenShell(zone, world, cfg) {
    const {
      w = 20,
      h = 12,
      d = 28,
      floorStyle = 'floor',
      floorY = 0,
      southArch = null,
      northArch = null,
      openSides = false,
      skyCap = true,
      autoLanterns = true,
      enclosedCavern = false,
    } = cfg;

    const ox = zone.origin.x;
    const oy = zone.origin.y;
    const oz = zone.origin.z;
    const wallT = 0.6;
    const totalH = h - floorY;
    const midY = floorY + totalH * 0.5;
    const midZ = -d * 0.5;
    const wallStyle = enclosedCavern ? 'cavernRock' : 'sanctuaryWall';

    if (enclosedCavern) {
      this.addBox(zone, world, ox, oy + h + 0.55, oz + midZ, w + 2.4, 1.1, d + 2.0, 'cavernRock', { isShell: true });
      const haunchW = Math.min(4.8, w * 0.24);
      for (const side of [-1, 1]) {
        const haunchGeo = new THREE.BoxGeometry(haunchW, 1.8, d - wallT);
        world.textures.applyBoxUVs(haunchGeo, haunchW, 1.8, d - wallT, 3.0);
        haunchGeo.rotateZ(side * 0.46);
        haunchGeo.translate(ox + side * (w * 0.5 - haunchW * 0.34), oy + h - 0.55, oz + midZ);
        this._queueStaticGeometry(zone, 'cavernRock', haunchGeo, false, true);
      }
    } else if (skyCap) {
      world.physics.addBox(ox, oy + h + 1.5, oz + midZ, w + 2.4, 1.0, d + 2.4, null, {
        zoneId: zone.zoneId,
        solid: true,
        riftable: false,
        portalable: false,
      });
    }

    if (!openSides) {
      const sideSpan = Math.max(0.5, d - wallT);
      const sideOpts = { isShell: true, panelUV: { axis: 'z', center: oz + midZ, y0: oy + floorY } };
      this.addBox(zone, world, ox - w * 0.5 - wallT * 0.5, oy + midY, oz + midZ, wallT, totalH, sideSpan, wallStyle, sideOpts);
      this.addBox(zone, world, ox + w * 0.5 + wallT * 0.5, oy + midY, oz + midZ, wallT, totalH, sideSpan, wallStyle, sideOpts);
      if (wallStyle === 'sanctuaryWall') {
        for (const side of [-1, 1]) {
          this._queueWallRunTorches(zone, false, oz, oz - d, oz + midZ, oy + floorY + 2.6, ox + side * w * 0.5, -side);
        }
      }
    }

    this._buildArchWallZ(zone, world, ox, oy, oz, w, h, 0, southArch, floorY, wallStyle);
    this._buildArchWallZ(zone, world, ox, oy, oz, w, h, -d, northArch, floorY, wallStyle);

    if (floorStyle) {
      this.addBox(zone, world, ox, oy + floorY - 0.5, oz + midZ, w + wallT * 2, 1.0, d + wallT, floorStyle, { isShell: true });
      if (floorStyle === 'floor') this._addFloorMedallion(zone, world, ox, oy + floorY, oz + midZ);
      if (floorStyle === 'floor' && !enclosedCavern) {
        // Grass beds on the floor tile grid (tile centres at the floor centre + 4 m steps)
        const cols = Math.floor((w * 0.5 - 2) / 4);
        const rows = Math.floor((d * 0.5 - 2.3) / 4);
        if (cols >= 1) {
          zone._grassBedCandidates = zone._grassBedCandidates || [];
          for (let r = -rows; r <= rows; r++) {
            if ((r + rows) % 2 !== 0) continue;
            for (const side of [-1, 1]) {
              zone._grassBedCandidates.push({ x: ox + side * cols * 4, y: oy + floorY, z: oz + midZ + r * 4 });
            }
          }
        }
      }
    }

    const trimMat = world.textures.get('trimMetal');
    const pillarMat = world.textures.get('pillarStone') || trimMat;
    const mossMat = world.textures.get('moss');
    const vineMat = world.textures.get('vine');
    const crystalMat = world.textures.get('cavernCrystal');
    const dummy = new THREE.Object3D();

    if (floorStyle && !openSides) {
      const bbH = 0.52;
      const bbD = 0.16;
      const bbSpan = Math.max(1.0, d - 0.8);
      for (const side of [-1, 1]) {
        const bbGeo = new THREE.BoxGeometry(bbD, bbH, bbSpan);
        world.textures.applyBoxUVs(bbGeo, bbD, bbH, bbSpan, 2.6);
        bbGeo.translate(ox + side * (w * 0.5 - bbD * 0.5), oy + floorY + bbH * 0.5, oz + midZ);
        this._queueStaticGeometry(zone, 'baseboard', bbGeo, false, true);
      }

      if (autoLanterns) {
        const lx = Math.max(2.6, Math.min(w * 0.5 - 1.1, 4.4));
        const lColor = enclosedCavern || zone.meta?.chapterId === 4
          ? COLORS.AETHER
          : zone.meta?.chapterId === 5
            ? COLORS.CHRONOS
            : COLORS.LANTERN;

        world.addZoneEntity(zone, new RuneLantern(new THREE.Vector3(ox - lx, oy + floorY, oz - 1.3), lColor), 'lanterns');
        world.addZoneEntity(zone, new RuneLantern(new THREE.Vector3(ox + lx, oy + floorY, oz - 1.3), lColor), 'lanterns');
        if (!northArch || (northArch.y ?? 0) <= floorY + 0.1) {
          world.addZoneEntity(zone, new RuneLantern(new THREE.Vector3(ox - lx, oy + floorY, oz - d + 1.3), lColor), 'lanterns');
          world.addZoneEntity(zone, new RuneLantern(new THREE.Vector3(ox + lx, oy + floorY, oz - d + 1.3), lColor), 'lanterns');
        }
      }
    }

    const archCount = Math.max(3, Math.round(d / 8.5));

    if (enclosedCavern) {
      const archBeamGeo = new THREE.BoxGeometry(w + 0.6, 0.56, 0.74);
      world.textures.applyBoxUVs(archBeamGeo, w + 0.6, 0.56, 0.74, 2.6);
      const archBeamInst = new THREE.InstancedMesh(archBeamGeo, trimMat, archCount);
      const stalactiteInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 2.35, 5), crystalMat, archCount * 3);
      let sIdx = 0;
      for (let i = 0; i < archCount; i++) {
        const az = -d * 0.16 - (i / Math.max(1, archCount - 1)) * (d * 0.68);
        dummy.position.set(ox, oy + h - 0.25, oz + az);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        archBeamInst.setMatrixAt(i, dummy.matrix);

        for (let k = -1; k <= 1; k++) {
          const sx = ox + k * (w * 0.26) + (i % 2 === 0 ? 0.5 : -0.5);
          const sc = 0.75 + ((i + k + 3) % 3) * 0.28;
          dummy.position.set(sx, oy + h - 1.05 * sc, oz + az + k * 0.6);
          dummy.rotation.set(Math.PI, i * 0.9 + k, k * 0.12);
          dummy.scale.set(sc * 0.85, sc, sc * 0.85);
          dummy.updateMatrix();
          stalactiteInst.setMatrixAt(sIdx++, dummy.matrix);
        }
      }
      archBeamInst.instanceMatrix.needsUpdate = true;
      stalactiteInst.instanceMatrix.needsUpdate = true;
      zone.group.add(archBeamInst, stalactiteInst);
    } else {
      // Graceful curved dark-bronze overhead architectural rib arches framing the open sky
      const archSpanRadius = w * 0.51;
      const archRiseScale = Math.min(0.42, 3.6 / Math.max(4.0, archSpanRadius));
      const curvedRibGeo = new THREE.TorusGeometry(archSpanRadius, 0.34, 8, 28, Math.PI);
      const curvedRibInst = new THREE.InstancedMesh(curvedRibGeo, trimMat, archCount);

      // Subtle bronze keystone crest at apex of each curved rib arch
      const keystoneGeo = new THREE.BoxGeometry(0.76, 0.72, 0.96);
      world.textures.applyBoxUVs(keystoneGeo, 0.76, 0.72, 0.96, 2.6);
      const keystoneInst = new THREE.InstancedMesh(keystoneGeo, trimMat, archCount);

      // Soft moss cushions hugging the arch shoulders + rich layered hanging vines
      const shoulderMossGeo = new THREE.BoxGeometry(w * 0.28, 0.26, 0.86);
      world.textures.applyBoxUVs(shoulderMossGeo, w * 0.28, 0.26, 0.86, 2.4);
      const shoulderMossInst = new THREE.InstancedMesh(shoulderMossGeo, mossMat, archCount * 2);

      const vineGeo = new THREE.PlaneGeometry(1.95, 3.3);
      vineGeo.translate(0, -1.65, 0);
      const wallVineCount = !openSides ? Math.max(6, Math.round(d / 4.2)) * 2 : 0;
      const vineInst = new THREE.InstancedMesh(vineGeo, vineMat, archCount * 3 + wallVineCount);

      let mIdx = 0;
      let vIdx = 0;
      const archBaseY = oy + h - 0.75;
      const apexY = archBaseY + archSpanRadius * archRiseScale;

      for (let i = 0; i < archCount; i++) {
        const az = -d * 0.16 - (i / Math.max(1, archCount - 1)) * (d * 0.68);
        dummy.position.set(ox, archBaseY, oz + az);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.0, archRiseScale, 1.0);
        dummy.updateMatrix();
        curvedRibInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(ox, apexY, oz + az);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        keystoneInst.setMatrixAt(i, dummy.matrix);

        for (const side of [-1, 1]) {
          const sx = side * w * 0.31;
          const sy = archBaseY + Math.sqrt(Math.max(0.05, 1.0 - Math.pow(sx / archSpanRadius, 2))) * archSpanRadius * archRiseScale;
          dummy.position.set(ox + sx, sy + 0.12, oz + az);
          dummy.rotation.set(0, 0, -side * 0.28);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          shoulderMossInst.setMatrixAt(mIdx++, dummy.matrix);

          // Hanging vines draping organically from the arch shoulders
          dummy.position.set(ox + sx * 1.08, sy - 0.08, oz + az + side * 0.16);
          dummy.rotation.set(0, side * 0.42 + (i % 2) * 0.2, 0);
          dummy.scale.set(0.95 + (i % 2) * 0.22, 0.82 + ((i + (side > 0 ? 1 : 0)) % 3) * 0.22, 1);
          dummy.updateMatrix();
          vineInst.setMatrixAt(vIdx++, dummy.matrix);
        }

        // Delicate center-drape vine off-axis from the arch crown
        const cOff = (i % 2 === 0 ? -1 : 1) * (w * 0.10);
        dummy.position.set(ox + cOff, apexY - 0.12, oz + az - 0.14);
        dummy.rotation.set(0, (i % 2 === 0 ? 0.22 : -0.22), 0);
        dummy.scale.set(0.75, 0.65 + (i % 3) * 0.15, 1);
        dummy.updateMatrix();
        vineInst.setMatrixAt(vIdx++, dummy.matrix);
      }

      // Spilling perimeter-rim ivy cascading down inner upper wall crests
      if (wallVineCount > 0) {
        const pairs = wallVineCount / 2;
        for (let i = 0; i < pairs; i++) {
          const vz = oz - 2.4 - (i / Math.max(1, pairs - 1)) * (d - 4.8);
          for (const side of [-1, 1]) {
            dummy.position.set(ox + side * (w * 0.5 - 0.16), oy + h - 0.15, vz);
            dummy.rotation.set(0, side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 0);
            dummy.scale.set(0.9 + (i % 3) * 0.18, 0.72 + ((i + (side > 0 ? 1 : 0)) % 4) * 0.24, 1);
            dummy.updateMatrix();
            vineInst.setMatrixAt(vIdx++, dummy.matrix);
          }
        }
      }

      curvedRibInst.instanceMatrix.needsUpdate = true;
      keystoneInst.instanceMatrix.needsUpdate = true;
      shoulderMossInst.instanceMatrix.needsUpdate = true;
      vineInst.instanceMatrix.needsUpdate = true;
      zone.group.add(curvedRibInst, keystoneInst, shoulderMossInst, vineInst);
    }

    if (!openSides) {
      const glbPillarParts = world.assets?.getInstancedParts?.('ruin_pillar');
      const pillarPositions = [];
      for (const sx of [-1, 1]) {
        for (const sz of [0, -d]) {
          pillarPositions.push([
            ox + sx * (w * 0.5 - 0.32),
            oz + sz + (sz === 0 ? -0.36 : 0.36),
          ]);
        }
      }
      if (d >= 34) {
        const midCount = Math.floor(d / 16);
        for (let m = 1; m < midCount; m++) {
          const mz = -(d * m) / midCount;
          pillarPositions.push([ox - (w * 0.5 - 0.32), oz + mz]);
          pillarPositions.push([ox + (w * 0.5 - 0.32), oz + mz]);
        }
      }

      if (glbPillarParts && glbPillarParts.length > 0) {
        const yScale = totalH / 6.0;
        for (let p = 0; p < glbPillarParts.length; p++) {
          const part = glbPillarParts[p];
          const inst = new THREE.InstancedMesh(part.geometry, part.material, pillarPositions.length);
          for (let i = 0; i < pillarPositions.length; i++) {
            dummy.position.set(pillarPositions[i][0], oy + floorY, pillarPositions[i][1]);
            dummy.rotation.set(0, (i % 2) * Math.PI * 0.5, 0);
            dummy.scale.set(1.0, yScale, 1.0);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          zone.group.add(inst);
        }
      } else {
        const pillarGeo = this._createSculptedPillarGeometry(totalH);
        const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarPositions.length);
        pillarInst.castShadow = true;
        pillarInst.receiveShadow = true;

        const mossCuffInst = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.48, 0.52, 0.32, 8),
          mossMat,
          pillarPositions.length * 2
        );
        let mIdx = 0;
        for (let i = 0; i < pillarPositions.length; i++) {
          const [px, pz] = pillarPositions[i];
          dummy.position.set(px, oy + floorY, pz);
          dummy.rotation.set(0, Math.PI / 8, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          pillarInst.setMatrixAt(i, dummy.matrix);

          if (!enclosedCavern) {
            dummy.position.set(px, oy + h - 0.34, pz);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            mossCuffInst.setMatrixAt(mIdx++, dummy.matrix);

            dummy.position.set(px, oy + floorY + 0.16, pz);
            dummy.updateMatrix();
            mossCuffInst.setMatrixAt(mIdx++, dummy.matrix);
          }
        }
        pillarInst.instanceMatrix.needsUpdate = true;
        zone.group.add(pillarInst);
        if (!enclosedCavern) {
          mossCuffInst.instanceMatrix.needsUpdate = true;
          zone.group.add(mossCuffInst);
        } else {
          mossCuffInst.geometry.dispose();
        }
      }
    }
  }

  static buildCorridor(zone, world, cfg) {
    const {
      x = 0,
      y = 0,
      startZ = -28,
      length = 10,
      width = 4.6,
      height = 4.4,
      openAir = true,
      thresholdVeil = true,
    } = cfg;

    const ox = zone.origin.x + x;
    const oy = zone.origin.y + y;
    const oz = zone.origin.z;

    const span = Math.max(1.0, length - 0.6);
    const midZ = startZ - length * 0.5;
    const wallT = 0.5;
    const wallStyle = openAir ? 'dark' : 'cavernRock';

    this.addBox(zone, world, ox, oy - 0.5, oz + midZ, width + wallT * 2, 1.0, span, 'floor', { isShell: true });

    const wallH = openAir ? 1.35 : height;
    for (const side of [-1, 1]) {
      this.addBox(
        zone,
        world,
        ox + side * (width * 0.5 + wallT * 0.5),
        oy + wallH * 0.5,
        oz + midZ,
        wallT,
        wallH,
        span,
        wallStyle,
        { isShell: true }
      );
    }

    if (!openAir) {
      this.addBox(zone, world, ox, oy + height + 0.35, oz + midZ, width + 1.4, 0.7, span, 'cavernRock', { isShell: true });
    } else {
      const railH = Math.max(0.5, height - wallH + 0.6);
      for (const side of [-1, 1]) {
        world.physics.addBox(
          ox + side * (width * 0.5 + wallT * 0.5),
          oy + wallH + railH * 0.5,
          oz + midZ,
          wallT,
          railH,
          span,
          null,
          { zoneId: zone.zoneId, solid: true, riftable: false, portalable: false }
        );
      }
    }

    const ribCount = Math.max(2, Math.round(length / 4.0));
    for (let i = 0; i < ribCount; i++) {
      const rz = oz + startZ - 1.5 - (i / Math.max(1, ribCount - 1)) * (length - 3.0);

      const bw = width + 0.9;
      const beamGeo = new THREE.BoxGeometry(bw, 0.36, 0.48);
      world.textures.applyBoxUVs(beamGeo, bw, 0.36, 0.48, 2.6);
      beamGeo.translate(ox, oy + height - 0.18, rz);
      this._queueStaticGeometry(zone, 'trimMetal', beamGeo, false, true);

      if (openAir) {
        const mw = width * 0.72;
        const mossGeo = new THREE.BoxGeometry(mw, 0.16, 0.54);
        world.textures.applyBoxUVs(mossGeo, mw, 0.16, 0.54, 2.4);
        mossGeo.translate(ox, oy + height + 0.06, rz);
        this._queueStaticGeometry(zone, 'moss', mossGeo, false, true);
      }

      for (const side of [-1, 1]) {
        const colGeo = new THREE.BoxGeometry(0.42, height, 0.42);
        world.textures.applyBoxUVs(colGeo, 0.42, height, 0.42, 2.8);
        colGeo.translate(ox + side * (width * 0.5 + 0.18), oy + height * 0.5, rz);
        this._queueStaticGeometry(zone, 'pillarStone', colGeo, true, true);
      }
    }

    // Lantern bollards lining the path, just inside the parapets
    for (let bz = oz + startZ - 1.6; bz > oz + startZ - length + 1.2; bz -= 3.4) {
      for (const side of [-1, 1]) this._queueBollard(zone, ox + side * (width * 0.5 - 0.32), oy, bz);
    }

    if (openAir) {
      const lanternZ = oz + startZ - length * 0.32;
      const lanternX = width * 0.5 + wallT * 0.5;
      world.addZoneEntity(zone, new RuneLantern(new THREE.Vector3(ox - lanternX, oy + wallH, lanternZ)), 'lanterns');
      world.addZoneEntity(zone, new RuneLantern(new THREE.Vector3(ox + lanternX, oy + wallH, lanternZ)), 'lanterns');
    }

    if (thresholdVeil) {
      const veil = new PurgeVeil(ox, oy + 1.7, oz + midZ, width - 0.15, 3.4, 0.25, {
        isCorridorThreshold: true,
      });
      world.addZoneEntity(zone, veil, 'fizzlers');
    }
  }

  /**
   * Builds levitating dark stone shards (`InstancedMesh`, zero physics colliders) and
   * drifting warm-gold / emerald airborne spores above open-air courtyards and spires.
   */
  static _addLevitatingCourtyardAtmosphere(zone, world, cfg) {
    this._ensureBatchState(zone);
    if (zone._courtyardAtmosphereBuilt) return;
    zone._courtyardAtmosphereBuilt = true;

    const { w = 20, h = 12, d = 28, floorY = 0 } = cfg;
    const ox = zone.origin.x;
    const oy = zone.origin.y;
    const oz = zone.origin.z;
    const midZ = -d * 0.5;
    const isTwilight = (zone.meta?.chapterId ?? 0) >= 5;

    let seed = (zone.zoneIndex + 3) * 7919 + 12347;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 1. Levitating Dark Stone Shards hovering high above the courtyard (drifting gently)
    const shardPivot = new THREE.Group();
    shardPivot.position.set(ox, oy + floorY + Math.max(4.6, h * 0.48), oz + midZ);

    const shardCount = Math.min(26, Math.max(14, Math.round(d * 0.65)));
    const shardGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const shardMat = world.textures.get('pebble') || world.textures.get('dark');
    const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    const dummy = new THREE.Object3D();

    const maxRadX = Math.max(2.5, w * 0.38);
    const maxRadZ = Math.max(3.5, d * 0.36);

    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2 + rand() * 0.5;
      const radial = 0.42 + rand() * 0.58;
      dummy.position.set(
        Math.cos(ang) * maxRadX * radial,
        (rand() - 0.35) * Math.min(5.5, h * 0.42),
        Math.sin(ang) * maxRadZ * radial
      );
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      const sx = 0.45 + rand() * 0.95;
      const sy = 0.35 + rand() * 0.85;
      const sz = 0.45 + rand() * 0.95;
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      shardInst.setMatrixAt(i, dummy.matrix);
    }
    shardInst.instanceMatrix.needsUpdate = true;
    shardPivot.add(shardInst);
    zone.group.add(shardPivot);

    // Gentle weightless orbital drift via WorldStreamer's existing animatedProps updater
    zone.animatedProps.push({
      mesh: shardPivot,
      rotSpeedX: 0.004,
      rotSpeedY: isTwilight ? 0.038 : 0.022,
      rotSpeedZ: -0.003,
    });

    // 2. Soft Glowing Warm-Gold & Emerald Airborne Spores catching volumetric light
    const moteCount = Math.min(130, Math.max(70, Math.round(d * 3.0)));
    const mPos = new Float32Array(moteCount * 3);
    const mPhase = new Float32Array(moteCount);
    const mSpeed = new Float32Array(moteCount);
    const mSize = new Float32Array(moteCount);
    const moteH = Math.max(8.0, h * 0.95);

    for (let i = 0; i < moteCount; i++) {
      mPos[i * 3] = (rand() - 0.5) * (w - 2.2);
      mPos[i * 3 + 1] = rand() * moteH;
      mPos[i * 3 + 2] = (rand() - 0.5) * (d - 2.6);
      mPhase[i] = rand();
      mSpeed[i] = 0.24 + rand() * 0.58;
      mSize[i] = rand() < 0.24 ? (7.5 + rand() * 5.5) : (3.2 + rand() * 4.2);
    }

    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(mPhase, 1));
    moteGeo.setAttribute('aSpeed', new THREE.BufferAttribute(mSpeed, 1));
    moteGeo.setAttribute('aSize', new THREE.BufferAttribute(mSize, 1));

    const moteMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: moteH },
        uPixelRatio: { value: Math.min(2, window.devicePixelRatio || 1) },
        uColorA: { value: new THREE.Color(isTwilight ? 0x62f5ff : 0xffe494) },
        uColorB: { value: new THREE.Color(isTwilight ? 0xd07cff : 0x6effb4) },
        uOpacity: { value: isTwilight ? 0.72 : 0.64 },
      },
      vertexShader: COURTYARD_MOTE_VERTEX,
      fragmentShader: COURTYARD_MOTE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const motes = new THREE.Points(moteGeo, moteMat);
    motes.position.set(ox, oy + floorY + 0.6, oz + midZ);
    motes.frustumCulled = false;
    motes.onBeforeRender = () => {
      moteMat.uniforms.uTime.value = (performance.now() * 0.001) % 3600;
    };
    zone.group.add(motes);
  }

  /**
   * Builds the Showstopper Celestial Astrolabe Spire Vista beyond twilight/observatory/finale
   * chambers (zero physics colliders, zero interference with playable space):
   *  - Colossal slender dark-obsidian monolith spire rising from the misty abyss.
   *  - Blazing cyan-white crystalline energy core + vertical volumetric light beam.
   *  - 3 giant tilted, counter-rotating glowing cyan, violet-magenta, and golden-amber
   *    orbital astrolabe rings carrying orbiting glowing planetary orbs with spark trails.
   *  - Floating halo of 48 suspended dark cubic/faceted stone shards encircling the spire.
   *  - Ancient arched stone viaducts spanning the chasm below, lined with warm golden rune orbs.
   */
  static buildCelestialSpireVista(zone, world, cfg = {}) {
    this._ensureBatchState(zone);
    if (zone._celestialVistaBuilt) return;
    zone._celestialVistaBuilt = true;

    const { w = 24, h = 15, d = 36, floorY = 0 } = cfg;
    const ox = zone.origin.x;
    const oy = zone.origin.y + floorY;
    const oz = zone.origin.z - (d + 30.0);

    const vistaGroup = new THREE.Group();
    vistaGroup.position.set(ox, oy, oz);

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x111824,
      roughness: 0.72,
      metalness: 0.34,
    });
    const viaductMat = new THREE.MeshStandardMaterial({
      color: 0x16202c,
      roughness: 0.78,
      metalness: 0.24,
    });
    const bronzeMat = world.textures.get('astrolabeGold') || new THREE.MeshStandardMaterial({
      color: 0xd4a854,
      roughness: 0.28,
      metalness: 0.88,
    });

    // HDR emissive accents tuned cleanly above UnrealBloomPass threshold (>= 1.02)
    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x9cf8ff).multiplyScalar(2.2),
      toneMapped: false,
    });
    const cyanRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x38f2ff).multiplyScalar(1.65),
      toneMapped: false,
    });
    const violetRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xd056ff).multiplyScalar(1.65),
      toneMapped: false,
    });
    const goldRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffc247).multiplyScalar(1.70),
      toneMapped: false,
    });
    const goldOrbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffd26a).multiplyScalar(1.95),
      toneMapped: false,
    });

    // 1. Colossal Central Obsidian Monolith Spire rising out of the abyss
    const spireBaseY = -22.0;
    const spireH = 48.0;
    const coreY = Math.max(12.5, h * 0.96);

    const lowerShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 2.85, coreY - spireBaseY - 2.6, 8),
      obsidianMat
    );
    lowerShaft.position.y = spireBaseY + (coreY - spireBaseY - 2.6) * 0.5;
    vistaGroup.add(lowerShaft);

    const upperNeedleH = spireH - (coreY - spireBaseY) - 2.2;
    const upperNeedle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 1.05, Math.max(10.0, upperNeedleH), 8),
      obsidianMat
    );
    upperNeedle.position.y = coreY + 2.4 + Math.max(10.0, upperNeedleH) * 0.5;
    vistaGroup.add(upperNeedle);

    // Sculpted bronze fins framing the crystal core cradle
    const finGeo = new THREE.BoxGeometry(0.28, 7.6, 2.9);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, bronzeMat);
      fin.position.y = coreY;
      fin.rotation.y = (i / 4) * Math.PI;
      vistaGroup.add(fin);
    }

    // Blazing cyan-white crystalline energy core + spinning inner cage
    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.85, 0), coreMat);
    coreCrystal.scale.set(0.76, 1.55, 0.76);
    coreCrystal.position.y = coreY;
    vistaGroup.add(coreCrystal);
    zone.animatedProps.push({
      mesh: coreCrystal,
      rotSpeedX: 0,
      rotSpeedY: 0.75,
      rotSpeedZ: 0,
    });

    // Vertical volumetric cyan-white light beam shooting skyward from the spire core
    const beamGeo = new THREE.CylinderGeometry(0.95, 2.1, 68.0, 20, 1, true);
    beamGeo.translate(0, 34.0, 0);
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCoreColor: { value: new THREE.Color(0xc8fbff) },
        uEdgeColor: { value: new THREE.Color(0x3a8dff) },
      },
      vertexShader: SPIRE_BEAM_VERTEX,
      fragmentShader: SPIRE_BEAM_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = coreY - 2.0;
    beamMesh.onBeforeRender = () => {
      beamMat.uniforms.uTime.value = (performance.now() * 0.001) % 3600;
    };
    vistaGroup.add(beamMesh);

    // 2. Intersecting Tilted Counter-Rotating Glowing Astrolabe Rings + Orbiting Planetary Orbs
    const ringSpecs = [
      { rad: 12.6, tube: 0.16, mat: cyanRingMat,   rx: 0.56,  ry: 0.22,  rz: 0.18,  vx: 0.03,  vy: 0.18,  vz: 0.05 },
      { rad: 16.4, tube: 0.15, mat: violetRingMat, rx: -0.68, ry: 0.42,  rz: -0.34, vx: -0.04, vy: -0.14, vz: 0.06 },
      { rad: 20.2, tube: 0.18, mat: goldRingMat,   rx: 1.05,  ry: -0.28, rz: 0.48,  vx: 0.02,  vy: 0.11,  vz: -0.04 },
    ];

    const orbGeo = new THREE.SphereGeometry(0.62, 12, 10);
    const trailPipGeo = new THREE.SphereGeometry(0.22, 6, 6);

    for (let i = 0; i < ringSpecs.length; i++) {
      const rs = ringSpecs[i];
      const ringHolder = new THREE.Group();
      ringHolder.position.y = coreY;
      ringHolder.rotation.set(rs.rx, rs.ry, rs.rz);

      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(rs.rad, rs.tube, 10, 64), rs.mat);
      const metalBacking = new THREE.Mesh(
        new THREE.TorusGeometry(rs.rad - 0.34, rs.tube * 0.65, 8, 64),
        bronzeMat
      );
      ringHolder.add(glowRing, metalBacking);

      // Two opposite orbiting planetary orbs + soft 4-pip spark trails along the ring circumference
      for (let o = 0; o < 2; o++) {
        const baseAng = o * Math.PI + i * 0.7;
        const orb = new THREE.Mesh(orbGeo, rs.mat);
        orb.position.set(Math.cos(baseAng) * rs.rad, Math.sin(baseAng) * rs.rad, 0);
        ringHolder.add(orb);

        for (let p = 1; p <= 4; p++) {
          const trailAng = baseAng - p * 0.065;
          const pip = new THREE.Mesh(trailPipGeo, rs.mat);
          pip.position.set(Math.cos(trailAng) * rs.rad, Math.sin(trailAng) * rs.rad, 0);
          pip.scale.setScalar(1.0 - p * 0.20);
          ringHolder.add(pip);
        }
      }

      vistaGroup.add(ringHolder);
      zone.animatedProps.push({
        mesh: ringHolder,
        rotSpeedX: rs.vx,
        rotSpeedY: rs.vy,
        rotSpeedZ: rs.vz,
      });
    }

    // 3. Floating Halo of 48 Suspended Dark Cubic & Faceted Stone Shards Around the Spire
    const debrisPivot = new THREE.Group();
    debrisPivot.position.y = coreY;
    const dummy = new THREE.Object3D();

    let seed = (zone.zoneIndex + 11) * 4421 + 997;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const cubicInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), obsidianMat, 24);
    const facetInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.68, 0), obsidianMat, 24);
    for (let i = 0; i < 24; i++) {
      for (let kind = 0; kind < 2; kind++) {
        const ang = ((i + kind * 0.5) / 24) * Math.PI * 2 + rand() * 0.25;
        const rad = 11.5 + rand() * 14.0;
        const dy = (rand() - 0.5) * 18.0;
        dummy.position.set(Math.cos(ang) * rad, dy, Math.sin(ang) * rad);
        dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
        const sc = 0.55 + rand() * 1.15;
        dummy.scale.set(sc, sc * (0.7 + rand() * 0.7), sc);
        dummy.updateMatrix();
        if (kind === 0) cubicInst.setMatrixAt(i, dummy.matrix);
        else facetInst.setMatrixAt(i, dummy.matrix);
      }
    }
    cubicInst.instanceMatrix.needsUpdate = true;
    facetInst.instanceMatrix.needsUpdate = true;
    debrisPivot.add(cubicInst, facetInst);
    vistaGroup.add(debrisPivot);
    zone.animatedProps.push({
      mesh: debrisPivot,
      rotSpeedX: 0.004,
      rotSpeedY: 0.045,
      rotSpeedZ: -0.005,
    });

    // 4. Ancient Arched Stone Viaducts Below the Spire Lined with Warm Golden Rune Orbs
    const viaductY = -4.5;
    const spanW = Math.max(46, w + 28);
    const viaductZOffsets = [8.5, -9.5];
    const orbPositions = [];

    for (let v = 0; v < viaductZOffsets.length; v++) {
      const vz = viaductZOffsets[v];
      const deck = new THREE.Mesh(new THREE.BoxGeometry(spanW, 1.2, 3.2), viaductMat);
      deck.position.set(0, viaductY, vz);
      vistaGroup.add(deck);

      const pierCount = 5;
      for (let p = 0; p < pierCount; p++) {
        const px = -spanW * 0.42 + (p / (pierCount - 1)) * (spanW * 0.84);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.8, 22.0, 2.8), viaductMat);
        pier.position.set(px, viaductY - 11.6, vz);
        vistaGroup.add(pier);

        if (p < pierCount - 1) {
          const nextX = -spanW * 0.42 + ((p + 1) / (pierCount - 1)) * (spanW * 0.84);
          const archRad = (nextX - px) * 0.46;
          const arch = new THREE.Mesh(
            new THREE.TorusGeometry(archRad, 0.45, 6, 18, Math.PI),
            viaductMat
          );
          arch.position.set((px + nextX) * 0.5, viaductY - archRad * 0.82, vz);
          vistaGroup.add(arch);
        }

        // Warm golden rune orbs flanking each viaduct pier parapet
        orbPositions.push([px, viaductY + 1.15, vz + 1.35]);
        orbPositions.push([px, viaductY + 1.15, vz - 1.35]);
      }
    }

    const vOrbGeo = new THREE.SphereGeometry(0.36, 8, 8);
    const vOrbInst = new THREE.InstancedMesh(vOrbGeo, goldOrbMat, orbPositions.length);
    for (let i = 0; i < orbPositions.length; i++) {
      dummy.position.set(orbPositions[i][0], orbPositions[i][1], orbPositions[i][2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      vOrbInst.setMatrixAt(i, dummy.matrix);
    }
    vOrbInst.instanceMatrix.needsUpdate = true;
    vistaGroup.add(vOrbInst);

    zone.group.add(vistaGroup);
  }

  /**
   * Builds exterior ancient-forest framing around open-air ruin chambers with strict
   * wall & roofline clearance invariants + levitating courtyard shards & airborne spores.
   */
  static buildForestBackdrop(zone, world, cfg) {
    const {
      w = 20,
      h = 12,
      d = 28,
      floorY = 0,
      hasFerns = true,
      treeCount = 24,
      isSubterranean = false,
    } = cfg;

    if (isSubterranean) return;

    zone._forestCfg = { w, h, d, floorY, hasFerns, isSubterranean };

    const ox = zone.origin.x;
    const oy = zone.origin.y;
    const oz = zone.origin.z;
    const midZ = -d * 0.5;

    const barkMat = world.textures.get('bark');
    const canopyMat = world.textures.get('canopy');
    const distantCanopyMat = world.textures.get('distantCanopy') || canopyMat;
    const fernMat = world.textures.get('fern');
    const grassMat = world.textures.get('grass');
    const pebbleMat = world.textures.get('pebble');
    const mushroomMat = world.textures.get('mushroom');
    const godrayMat = zone.meta?.chapterId === 5
      ? (world.textures.get('twilightRay') || world.textures.get('godray'))
      : world.textures.get('godray');
    const dummy = new THREE.Object3D();

    // Meadow ground between the levels (Sanctuary Grass Block turf, 4 m per repeat)
    const groundGeo = new THREE.PlaneGeometry(w + 116, d + 84);
    const guv = groundGeo.attributes.uv;
    for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * (w + 116) / 4, guv.getY(i) * (d + 84) / 4);
    const forestFloor = new THREE.Mesh(groundGeo, world.textures.get('meadowTurf') || world.textures.get('forestGround'));
    forestFloor.rotation.x = -Math.PI / 2;
    forestFloor.position.set(ox, oy + floorY - 0.65, oz + midZ - 14);
    forestFloor.receiveShadow = true;
    zone.group.add(forestFloor);

    let seed = (zone.zoneIndex + 1) * 9301 + 49297;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Meadow between the levels: curbed grass beds beside the hall and under the sky
    // corridors, plus loose tufts over the ground, all seen from the bridges above.
    {
      const gy = oy + floorY - 0.65;
      zone._grassBedCandidates = zone._grassBedCandidates || [];
      for (const side of [-1, 1]) {
        for (let z = oz - 2 - (side > 0 ? 4 : 0); z > oz - d - 18; z -= 8) {
          zone._grassBedCandidates.push({ x: ox + side * (w * 0.5 + 4.6), y: gy, z, meadow: true });
        }
        for (let z = oz - d - 4 - (side > 0 ? 0 : 4); z > oz - d - 18; z -= 8) {
          zone._grassBedCandidates.push({ x: ox + side * 6.2, y: gy, z, meadow: true });
        }
      }
      const tuftCount = 320;
      const tufts = new THREE.InstancedMesh(this._createTallGrassClusterGeometry(), grassMat, tuftCount);
      for (let i = 0; i < tuftCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const tx = ox + side * (w * 0.5 + 1.2 + Math.pow(rand(), 1.6) * 34);
        const tz = oz + 6 - rand() * (d + 30);
        const ts = 0.6 + rand() * 0.6;
        dummy.position.set(tx, gy, tz);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(ts, ts * (0.8 + rand() * 0.5), ts);
        dummy.updateMatrix();
        tufts.setMatrixAt(i, dummy.matrix);
      }
      tufts.instanceMatrix.needsUpdate = true;
      tufts.userData.decorative = true;
      zone.group.add(tufts);
    }

    const treeSpots = [];
    if (treeCount > 0) {
      const glbTreeParts = world.assets?.getInstancedParts?.('ancient_tree');
      const wallSpanH = Math.max(h, h - floorY);
      const transforms = [];

      for (let i = 0; i < treeCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lateralDist = w * 0.5 + 7.2 + rand() * 14.5;
        const treeH = wallSpanH + 8.5 + rand() * 10.5;
        transforms.push({
          side,
          tx: ox + side * lateralDist,
          lateralDist,
          tz: oz - 1.5 - rand() * (d + 4.0),
          treeH,
          trunkScale: 0.85 + rand() * 0.75,
          rotY: rand() * Math.PI * 2,
          tiltX: (rand() - 0.5) * 0.04,
          tiltZ: (rand() - 0.5) * 0.04,
          rJitter: rand(),
          cJitter: rand(),
        });
        const tr = transforms[transforms.length - 1];
        const crownR = 0.37 * 16.0 * ((tr.treeH / 16.0) * (0.85 + tr.rJitter * 0.22)) * 0.92;
        treeSpots.push([tr.tx, tr.tz], [ox + side * Math.max(lateralDist, w * 0.5 + crownR + 0.5), tr.tz]);
      }

      if (glbTreeParts && glbTreeParts.length > 0) {
        for (let p = 0; p < glbTreeParts.length; p++) {
          const part = glbTreeParts[p];
          const inst = new THREE.InstancedMesh(part.geometry, part.material, treeCount);
          for (let i = 0; i < treeCount; i++) {
            const tr = transforms[i];
            const s = (tr.treeH / 16.0) * (0.85 + tr.rJitter * 0.22);
            // Keep the wide GLB crown (~37% of its height in radius) outside the play space
            const crownR = 0.37 * 16.0 * s * 0.92;
            const gx = ox + tr.side * Math.max(tr.lateralDist, w * 0.5 + crownR + 0.5);
            dummy.position.set(gx, oy + floorY - 0.65, tr.tz);
            dummy.rotation.set(tr.tiltX, tr.rotY, tr.tiltZ);
            dummy.scale.set(s * 0.92, s, s * 0.92);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.castShadow = true;
          inst.receiveShadow = true;
          zone.group.add(inst);
        }
      } else {
        const trunkInst = new THREE.InstancedMesh(this._createSculptedTrunkGeometry(), barkMat, treeCount);
        const rootInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.45, 2.8, 5), barkMat, treeCount * 3);
        const canopyInst = new THREE.InstancedMesh(this._createVolumetricCanopyGeometry(), canopyMat, treeCount * 2);

        let rIdx = 0;
        let cIdx = 0;
        for (let i = 0; i < treeCount; i++) {
          const tr = transforms[i];
          dummy.position.set(tr.tx, oy + floorY - 0.7, tr.tz);
          dummy.rotation.set(tr.tiltX, tr.rotY, tr.tiltZ);
          dummy.scale.set(tr.trunkScale, tr.treeH, tr.trunkScale);
          dummy.updateMatrix();
          trunkInst.setMatrixAt(i, dummy.matrix);

          for (let r = 0; r < 3; r++) {
            const ra = (r / 3) * Math.PI * 2 + tr.rJitter * 0.7 + r * 0.35;
            dummy.position.set(
              tr.tx + Math.cos(ra) * 1.12 * tr.trunkScale,
              oy + floorY + 0.4,
              tr.tz + Math.sin(ra) * 1.12 * tr.trunkScale
            );
            dummy.rotation.set(Math.sin(ra) * 1.05, 0, -Math.cos(ra) * 1.05);
            dummy.scale.set(tr.trunkScale, 0.88 + tr.rJitter * 0.42, tr.trunkScale);
            dummy.updateMatrix();
            rootInst.setMatrixAt(rIdx++, dummy.matrix);
          }

          for (let c = 0; c < 2; c++) {
            const cScale = 0.82 + tr.cJitter * 0.52;
            const crownRadius = cScale * 4.85;
            const rawX = tr.tx + (c === 0 ? -1 : 1) * (0.6 + tr.rJitter * 1.4);
            const minAbsX = w * 0.5 + crownRadius + 1.5;
            const clampedX = ox + tr.side * Math.max(Math.abs(rawX - ox), minAbsX);

            const minCrownY = oy + h + 2.4 + c * 2.6;
            const crownY = Math.max(minCrownY, oy + floorY + tr.treeH * (0.78 + c * 0.14));

            dummy.position.set(
              clampedX,
              crownY,
              tr.tz + (c === 0 ? 1 : -1) * (0.7 + tr.rJitter * 1.4)
            );
            dummy.rotation.set((tr.cJitter - 0.5) * 0.18, tr.rotY + c * 1.4, (tr.rJitter - 0.5) * 0.18);
            dummy.scale.setScalar(cScale);
            dummy.updateMatrix();
            canopyInst.setMatrixAt(cIdx++, dummy.matrix);
          }
        }
        trunkInst.instanceMatrix.needsUpdate = true;
        rootInst.instanceMatrix.needsUpdate = true;
        canopyInst.instanceMatrix.needsUpdate = true;
        zone.group.add(trunkInst, rootInst, canopyInst);
      }

      const horizonCount = 20;
      const horizonInst = new THREE.InstancedMesh(
        this._createVolumetricCanopyGeometry(),
        distantCanopyMat,
        horizonCount
      );
      for (let i = 0; i < horizonCount; i++) {
        const ang = (i / horizonCount) * Math.PI * 2;
        const hScale = 1.65 + rand() * 0.95;
        const radX = w * 0.5 + 30 + rand() * 14;
        const radZ = d * 0.5 + 32 + rand() * 14;
        const hx = ox + Math.cos(ang) * radX;
        const hz = oz + midZ + Math.sin(ang) * radZ;
        const hy = oy + h + 4.8 + rand() * 9.0;
        dummy.position.set(hx, hy, hz);
        dummy.rotation.set(0.08, rand() * Math.PI * 2, 0.06);
        dummy.scale.setScalar(hScale);
        dummy.updateMatrix();
        horizonInst.setMatrixAt(i, dummy.matrix);
      }
      horizonInst.instanceMatrix.needsUpdate = true;
      zone.group.add(horizonInst);
    }

    if (hasFerns) {
      const fernCount = Math.min(44, Math.max(24, Math.round(d * 0.9)));
      const glbFernParts = world.assets?.getInstancedParts?.('fern_clump');

      if (glbFernParts && glbFernParts.length > 0) {
        const fernPos = [];
        for (let i = 0; i < fernCount; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          fernPos.push([
            ox + side * (w * 0.5 - 0.58 - rand() * 0.65),
            oz - 2.2 - rand() * (d - 4.4),
            rand() * Math.PI * 2,
            0.78 + rand() * 0.55,
          ]);
        }
        for (let p = 0; p < glbFernParts.length; p++) {
          const part = glbFernParts[p];
          const inst = new THREE.InstancedMesh(part.geometry, part.material, fernCount);
          for (let i = 0; i < fernCount; i++) {
            const [fx, fz, ry, fs] = fernPos[i];
            dummy.position.set(fx, oy + floorY + 0.01, fz);
            dummy.rotation.set(0, ry, 0);
            dummy.scale.setScalar(fs);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          zone.group.add(inst);
        }
      } else {
        const fernInst = new THREE.InstancedMesh(this._createFernClusterGeometry(), fernMat, fernCount);
        for (let i = 0; i < fernCount; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const fx = ox + side * (w * 0.5 - 0.56 - rand() * 0.72);
          const fz = oz - 2.0 - rand() * (d - 4.0);
          const fs = 0.72 + rand() * 0.52;
          dummy.position.set(fx, oy + floorY + 0.01, fz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.setScalar(fs);
          dummy.updateMatrix();
          fernInst.setMatrixAt(i, dummy.matrix);
        }
        fernInst.instanceMatrix.needsUpdate = true;
        zone.group.add(fernInst);
      }

      const grassCount = Math.min(56, Math.max(32, Math.round(d * 1.15)));
      const grassInst = new THREE.InstancedMesh(this._createTallGrassClusterGeometry(), grassMat, grassCount);
      for (let i = 0; i < grassCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const gx = ox + side * (w * 0.5 - 0.42 - rand() * 1.15);
        const gz = oz - 1.6 - rand() * (d - 3.2);
        const gs = 0.68 + rand() * 0.56;
        dummy.position.set(gx, oy + floorY + 0.005, gz);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(gs, gs * (0.82 + rand() * 0.38), gs);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
      }
      grassInst.instanceMatrix.needsUpdate = true;
      zone.group.add(grassInst);

      if (pebbleMat) {
        const pebbleCount = 24;
        const pebbleGeo = new THREE.DodecahedronGeometry(0.16, 0);
        const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
        pebbleInst.receiveShadow = true;
        for (let i = 0; i < pebbleCount; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const px = ox + side * (w * 0.5 - 0.36 - rand() * 0.85);
          const pz = oz - 1.8 - rand() * (d - 3.6);
          dummy.position.set(px, oy + floorY + 0.04, pz);
          dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
          dummy.scale.set(0.65 + rand() * 1.1, 0.38 + rand() * 0.42, 0.65 + rand() * 0.95);
          dummy.updateMatrix();
          pebbleInst.setMatrixAt(i, dummy.matrix);
        }
        pebbleInst.instanceMatrix.needsUpdate = true;
        zone.group.add(pebbleInst);
      }

      if (mushroomMat) {
        const mushCount = 14;
        const mushInst = new THREE.InstancedMesh(this._createMushroomClusterGeometry(), mushroomMat, mushCount);
        for (let i = 0; i < mushCount; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const mx = ox + side * (w * 0.5 - 0.38 - rand() * 0.52);
          const mz = oz - 2.6 - rand() * (d - 5.2);
          const ms = 0.72 + rand() * 0.55;
          dummy.position.set(mx, oy + floorY, mz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.setScalar(ms);
          dummy.updateMatrix();
          mushInst.setMatrixAt(i, dummy.matrix);
        }
        mushInst.instanceMatrix.needsUpdate = true;
        zone.group.add(mushInst);
      }
    }

    const rayCount = Math.min(8, Math.max(5, Math.round(d / 6.5)));
    const rayInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.8, h * 1.48), godrayMat, rayCount * 2);
    let rIdx = 0;
    for (let i = 0; i < rayCount; i++) {
      const rz = oz - d * 0.14 - (i / Math.max(1, rayCount - 1)) * (d * 0.72);
      const rx = ox + (i % 2 === 0 ? -1 : 1) * (w * 0.16);
      const ry = oy + floorY + h * 0.56;
      const scX = 0.92 + (i % 3) * 0.24;
      const yawBase = i % 2 === 0 ? 0.35 : -0.35;

      dummy.position.set(rx, ry, rz);
      dummy.rotation.set(0.24, yawBase, -0.26);
      dummy.scale.set(scX, 1.0, 1.0);
      dummy.updateMatrix();
      rayInst.setMatrixAt(rIdx++, dummy.matrix);

      dummy.rotation.set(0.24, yawBase + 1.02, -0.26);
      dummy.scale.set(scX * 0.85, 1.0, 1.0);
      dummy.updateMatrix();
      rayInst.setMatrixAt(rIdx++, dummy.matrix);
    }
    rayInst.instanceMatrix.needsUpdate = true;
    zone.group.add(rayInst);

    // Levitating dark stone shards & soft warm-gold airborne spores above every open-air sanctuary
    this._addLevitatingCourtyardAtmosphere(zone, world, { w, h, d, floorY });

    this.placeMeadowRuins(zone, world, { w, d, gy: oy + floorY - 0.65, treeSpots });
  }

  /**
   * Crumbled Sanctuary wall panels and freestanding Ruin Arches standing in the meadow beside
   * the hall, facing it, kept clear of the backdrop trees. Outside the playable space, so they
   * carry no colliders; merged into a few decorative meshes.
   */
  static placeMeadowRuins(zone, world, { w, d, gy, treeSpots }) {
    const ox = zone.origin.x;
    const oz = zone.origin.z;
    let seed = (zone.zoneIndex + 11) * 48271;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const kit = new PropKit();
    const placed = [];
    let count = 0;
    for (const side of [-1, 1]) {
      let kind = side > 0 ? 1 : 0;
      for (let z = oz - 3 - (side > 0 ? 5 : 0); z > oz - d - 8; z -= 10 + rand() * 4) {
        const x = ox + side * (w * 0.5 + 8.5 + rand() * 3.5);
        const clear = treeSpots.every(([tx, tz]) => Math.hypot(tx - x, tz - z) > 4.2) &&
          placed.every(([px, pz]) => Math.hypot(px - x, pz - z) > 6);
        if (!clear) continue;
        kit.place(x, gy, z, side * Math.PI * 0.5 + (rand() - 0.5) * 0.5);
        if (kind % 2 === 0) buildCrumbledWall(kit, zone.zoneIndex * 10 + count);
        else buildRuinArch(kit, zone.zoneIndex * 10 + count);
        placed.push([x, z]);
        kind += 1;
        count += 1;
      }
    }
    kit.build(zone, world);
    zone.meadowRuinCount = count;
  }

  /** The Heartwood Tree landmark (scenery only, no colliders). */
  static buildHeartwoodTree(zone, world, x, y, z, { rotY = 0, scale = 1 } = {}) {
    const kit = new PropKit();
    kit.place(x, y, z, rotY, scale);
    const clumps = buildHeartwoodTree(kit, world, zone.zoneIndex + 1);
    const matrix = kit.matrix.clone();
    kit.build(zone, world);
    addCanopy(zone, world, clumps, this._createVolumetricCanopyGeometry(), matrix);
    zone.heartwoodTreeBuilt = true;
  }

  static applyTrailerDressing(zone, world) {
    if (zone._hasCustomHeroRays || zone._isV64Redesigned) return;

    const idx = zone.zoneIndex;
    const ox = zone.origin.x;
    const oy = zone.origin.y;
    const oz = zone.origin.z;

    const dummy = new THREE.Object3D();
    const fernMat = world.textures.get('fern');
    const grassMat = world.textures.get('grass');
    const mushroomMat = world.textures.get('mushroom');
    const vineMat = world.textures.get('vine');
    const barkMat = world.textures.get('bark');
    const canopyMat = world.textures.get('canopy');
    const distantCanopyMat = world.textures.get('distantCanopy') || canopyMat;
    const trimMat = world.textures.get('trimMetal');

    if (idx === 2) {
      this.addVolumetricRays(zone, world, [
        { x: 0.0,  y: 5.4, z: -29.6, w: 5.6, h: 14.5, ry: 0.12, rz: -0.22 },
        { x: -1.8, y: 5.8, z: -34.5, w: 6.2, h: 15.0, ry: -0.22, rz: -0.26 },
        { x: 2.0,  y: 5.8, z: -38.5, w: 6.2, h: 15.0, ry: 0.26, rz: -0.24 },
      ], false);

      const vineGeo = new THREE.PlaneGeometry(1.85, 2.5);
      vineGeo.translate(0, -1.25, 0);
      const vCoords = [
        [-2.2, 5.1, -31.8], [2.2, 5.1, -31.8],
        [-2.3, 5.1, -36.0], [2.3, 5.1, -36.0],
        [-2.1, 5.1, -40.5], [2.1, 5.1, -40.5],
      ];
      const vineInst = new THREE.InstancedMesh(vineGeo, vineMat, vCoords.length);
      for (let i = 0; i < vCoords.length; i++) {
        dummy.position.set(ox + vCoords[i][0], oy + vCoords[i][1], oz + vCoords[i][2]);
        dummy.rotation.set(0, (i % 2 === 0 ? 0.35 : -0.35), 0);
        dummy.scale.setScalar(0.95 + (i % 3) * 0.12);
        dummy.updateMatrix();
        vineInst.setMatrixAt(i, dummy.matrix);
      }
      vineInst.instanceMatrix.needsUpdate = true;
      zone.group.add(vineInst);

      const fernSpots = [
        [-4.2, 0.01, -27.4, 1.15], [4.2, 0.01, -27.4, 1.15],
        [-2.35, 0.01, -33.2, 0.85], [2.35, 0.01, -33.2, 0.85],
        [-2.35, 0.01, -39.2, 0.90], [2.35, 0.01, -39.2, 0.90],
      ];
      const fInst = new THREE.InstancedMesh(this._createFernClusterGeometry(), fernMat, fernSpots.length);
      for (let i = 0; i < fernSpots.length; i++) {
        const sp = fernSpots[i];
        dummy.position.set(ox + sp[0], oy + sp[1], oz + sp[2]);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.setScalar(sp[3]);
        dummy.updateMatrix();
        fInst.setMatrixAt(i, dummy.matrix);
      }
      fInst.instanceMatrix.needsUpdate = true;
      zone.group.add(fInst);
      return;
    }

    if (idx === 3) {
      this.addVolumetricRays(zone, world, [
        { x: -3.2, y: 7.5, z: -9.0,  w: 6.8, h: 19.0, ry: 0.25, rz: -0.28 },
        { x: 3.6,  y: 8.2, z: -16.0, w: 7.4, h: 20.0, ry: -0.28, rz: -0.26 },
        { x: 0.0,  y: 9.0, z: -24.5, w: 8.0, h: 21.0, ry: 0.14, rz: -0.25 },
      ], false);

      const vistaTrees = 12;
      const trunkInst = new THREE.InstancedMesh(this._createSculptedTrunkGeometry(), barkMat, vistaTrees);
      const crownInst = new THREE.InstancedMesh(this._createVolumetricCanopyGeometry(), canopyMat, vistaTrees * 2);
      let cIdx = 0;
      for (let i = 0; i < vistaTrees; i++) {
        const spread = -30 + (i / (vistaTrees - 1)) * 60;
        const depth = -55 - (i % 3) * 9;
        const treeH = 26 + (i % 4) * 5.5;
        dummy.position.set(ox + spread, oy - 4.8, oz + depth);
        dummy.rotation.set(0, i * 1.3, 0);
        dummy.scale.set(1.45, treeH, 1.45);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        for (let c = 0; c < 2; c++) {
          dummy.position.set(ox + spread + (c === 0 ? -2.0 : 2.0), oy - 4.8 + treeH * (0.78 + c * 0.14), oz + depth);
          dummy.rotation.set(0.1, i * 0.9 + c * 1.4, 0.06);
          dummy.scale.setScalar(1.8 + (i % 3) * 0.35);
          dummy.updateMatrix();
          crownInst.setMatrixAt(cIdx++, dummy.matrix);
        }
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      zone.group.add(trunkInst, crownInst);

      const gSpots = [
        [-10.6, 0.01, -3.5], [10.6, 0.01, -3.5],
        [-10.4, 0.01, -8.5], [10.4, 0.01, -8.5],
        [-10.6, 3.21, -21.2], [-10.6, 3.21, -25.8],
      ];
      const gInst = new THREE.InstancedMesh(this._createTallGrassClusterGeometry(), grassMat, gSpots.length);
      for (let i = 0; i < gSpots.length; i++) {
        dummy.position.set(ox + gSpots[i][0], oy + gSpots[i][1], oz + gSpots[i][2]);
        dummy.rotation.set(0, i * 1.2, 0);
        dummy.scale.setScalar(1.05);
        dummy.updateMatrix();
        gInst.setMatrixAt(i, dummy.matrix);
      }
      gInst.instanceMatrix.needsUpdate = true;
      zone.group.add(gInst);
      return;
    }

    if (idx === 1) {
      this.addVolumetricRays(zone, world, [
        { x: 0.0,  y: 7.4, z: -13.5, w: 7.2, h: 20.5, ry: 0.22, rz: -0.28 },
        { x: -3.2, y: 6.8, z: -18.5, w: 6.4, h: 19.0, ry: -0.24, rz: -0.26 },
        { x: 4.5,  y: 5.5, z: -6.8,  w: 4.8, h: 15.5, ry: 0.35, rz: -0.20 },
      ], false);

      const archGeo = new THREE.TorusGeometry(9.6, 0.34, 8, 28, Math.PI);
      for (const az of [-13.0, -18.8]) {
        const arch = new THREE.Mesh(archGeo, trimMat);
        arch.position.set(ox, oy + 7.2, oz + az);
        zone.group.add(arch);
      }

      const cCount = 8;
      const cInst = new THREE.InstancedMesh(this._createVolumetricCanopyGeometry(), distantCanopyMat, cCount);
      for (let i = 0; i < cCount; i++) {
        const sx = -24 + (i / (cCount - 1)) * 48;
        dummy.position.set(ox + sx, oy + 16.5 + (i % 3) * 3.5, oz - 54 - (i % 2) * 8);
        dummy.rotation.set(0.10, i * 0.8, 0.05);
        dummy.scale.setScalar(1.9 + (i % 3) * 0.35);
        dummy.updateMatrix();
        cInst.setMatrixAt(i, dummy.matrix);
      }
      cInst.instanceMatrix.needsUpdate = true;
      zone.group.add(cInst);
      return;
    }

    if (idx === 12) {
      this.addVolumetricRays(zone, world, [
        { x: 0.0,  y: 8.2, z: -12.0, w: 6.2, h: 18.0, ry: 0.18, rz: -0.24 },
        { x: 5.2,  y: 8.0, z: -26.8, w: 6.8, h: 19.0, ry: -0.25, rz: -0.26 },
        { x: -5.4, y: 8.2, z: -29.0, w: 6.0, h: 18.0, ry: 0.30, rz: -0.22 },
      ], true);

      const mSpots = [
        [-10.8, 0.01, -21.2], [-10.8, 0.01, -26.8],
        [10.8, 0.01, -21.0],  [10.8, 0.01, -31.8],
        [-10.6, 0.01, -34.2], [-10.6, 0.01, -8.5],
      ];
      const mInst = new THREE.InstancedMesh(this._createMushroomClusterGeometry(), mushroomMat, mSpots.length);
      for (let i = 0; i < mSpots.length; i++) {
        dummy.position.set(ox + mSpots[i][0], oy + mSpots[i][1], oz + mSpots[i][2]);
        dummy.rotation.set(0, i * 1.4, 0);
        dummy.scale.setScalar(1.05 + (i % 2) * 0.32);
        dummy.updateMatrix();
        mInst.setMatrixAt(i, dummy.matrix);
      }
      mInst.instanceMatrix.needsUpdate = true;
      zone.group.add(mInst);
    }
  }

  static buildBiomeProps(zone, world, type, cfg = {}) {
    this._ensureBatchState(zone);
    const { w = 24, h = 15, d = 36, floorY = 0 } = cfg;
    const ox = zone.origin.x;
    const oy = zone.origin.y;
    const oz = zone.origin.z;
    const dummy = new THREE.Object3D();

    if (type === 'grotto') {
      const crystalMat = world.textures.get('cavernCrystal');
      const barkMat = world.textures.get('bark');
      const count = 24;
      const crystalInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.45, 2.9, 5), crystalMat, count);
      const rootInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.72, 6.2, 7), barkMat, 16);

      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const cx = ox + side * (w * 0.5 - 0.65);
        const cz = oz - 2.8 - (i / count) * (d - 5.6);
        const cy = oy + floorY + 0.9 + (i % 3) * 0.35;
        dummy.position.set(cx, cy, cz);
        dummy.rotation.set((i % 3 - 1) * 0.22, i * 1.1, side * 0.34);
        dummy.scale.set(0.8 + (i % 3) * 0.35, 0.8 + (i % 4) * 0.38, 0.8 + (i % 3) * 0.35);
        dummy.updateMatrix();
        crystalInst.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        dummy.position.set(ox + side * (w * 0.32 + (i % 3) * 1.1), oy + h - 2.3, oz - 3.6 - (i / 16) * (d - 7.2));
        dummy.rotation.set(0.18, i * 0.9, side * 0.28);
        dummy.scale.set(1, 1.0 + (i % 3) * 0.3, 1);
        dummy.updateMatrix();
        rootInst.setMatrixAt(i, dummy.matrix);
      }
      crystalInst.instanceMatrix.needsUpdate = true;
      rootInst.instanceMatrix.needsUpdate = true;
      zone.group.add(crystalInst, rootInst);
      return;
    }

    if (type === 'observatory') {
      const goldMat = world.textures.get('astrolabeGold');
      const pipColors = [0x38f2ff, 0xd056ff, 0xffc247];
      const midZ = oz - d * 0.5;
      const ringSpecs = [
        { rad: w * 0.52, tube: 0.24, rx: 0.42, ry: 0.18, rz: 0.12, vx: 0.04, vy: 0.16, vz: 0.03 },
        { rad: w * 0.40, tube: 0.18, rx: -0.52, ry: 0.35, rz: -0.22, vx: -0.06, vy: -0.22, vz: 0.05 },
        { rad: w * 0.28, tube: 0.14, rx: 0.85, ry: -0.25, rz: 0.40, vx: 0.09, vy: 0.30, vz: -0.07 },
      ];
      const orbGeo = new THREE.OctahedronGeometry(0.46, 0);

      for (let i = 0; i < ringSpecs.length; i++) {
        const spec = ringSpecs[i];
        const ringGroup = new THREE.Group();
        ringGroup.position.set(ox, oy + h + 2.2, midZ);
        ringGroup.rotation.set(spec.rx, spec.ry, spec.rz);

        const pipMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(pipColors[i % pipColors.length]).multiplyScalar(1.65),
          toneMapped: false,
        });

        const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.rad, spec.tube, 10, 48), goldMat);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(spec.rad + 0.36, spec.tube * 0.45, 8, 48), pipMat);
        ringGroup.add(ring, halo);

        for (const sign of [-1, 1]) {
          const orb = new THREE.Mesh(orbGeo, pipMat);
          orb.position.set(sign * spec.rad, 0, 0);
          ringGroup.add(orb);
        }

        zone.group.add(ringGroup);
        zone.animatedProps.push({
          mesh: ringGroup,
          rotSpeedX: spec.vx,
          rotSpeedY: spec.vy,
          rotSpeedZ: spec.vz,
        });
      }

      // Mount the colossal Celestial Astrolabe Spire Vista beyond the Observatory vista
      this.buildCelestialSpireVista(zone, world, { w, h, d, floorY });
      return;
    }

    if (type === 'gale') {
      const trimMat = world.textures.get('trimMetal');
      const archCount = Math.max(4, Math.round(d / 10));
      const archGeo = new THREE.TorusGeometry(w * 0.54, 0.42, 8, 28, Math.PI);
      for (let i = 0; i < archCount; i++) {
        const az = oz - d * 0.14 - (i / Math.max(1, archCount - 1)) * (d * 0.72);
        const arch = new THREE.Mesh(archGeo, trimMat);
        arch.position.set(ox, oy + h * 0.68, az);
        zone.group.add(arch);
      }

      // Mount the colossal Celestial Astrolabe Spire Vista beyond the Gale Sanctum
      this.buildCelestialSpireVista(zone, world, { w, h, d, floorY });
    }
  }

  static _createSculptedPillarGeometry(totalH) {
    const parts = [];

    const plinth = new THREE.CylinderGeometry(0.50, 0.56, 0.44, 8);
    plinth.translate(0, 0.22, 0);
    parts.push(plinth);

    const baseBevel = new THREE.CylinderGeometry(0.39, 0.48, 0.26, 8);
    baseBevel.translate(0, 0.57, 0);
    parts.push(baseBevel);

    const lowerRing = new THREE.CylinderGeometry(0.41, 0.41, 0.12, 8);
    lowerRing.translate(0, 0.76, 0);
    parts.push(lowerRing);

    const shaftH = Math.max(1.0, totalH - 1.48);
    const shaft = new THREE.CylinderGeometry(0.31, 0.36, shaftH, 8);
    shaft.translate(0, 0.82 + shaftH * 0.5, 0);
    parts.push(shaft);

    const upperRing = new THREE.CylinderGeometry(0.39, 0.34, 0.22, 8);
    upperRing.translate(0, totalH - 0.55, 0);
    parts.push(upperRing);

    const capital = new THREE.CylinderGeometry(0.54, 0.44, 0.44, 8);
    capital.translate(0, totalH - 0.22, 0);
    parts.push(capital);

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return merged;
  }

  static _createSculptedTrunkGeometry() {
    const geo = new THREE.CylinderGeometry(0.46, 1.15, 1.0, 9, 6);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const flare = y < 0.22 ? 1.0 + Math.pow(1.0 - y / 0.22, 2.0) * 0.38 : 1.0;
      const swayX = Math.sin(y * Math.PI * 1.4) * 0.14;
      const swayZ = Math.cos(y * Math.PI * 1.1) * 0.08;
      pos.setXYZ(i, pos.getX(i) * flare + swayX, y, pos.getZ(i) * flare + swayZ);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  static _createFernClusterGeometry() {
    const positions = [];
    const uvs = [];
    const indices = [];
    let vOff = 0;

    const frondCount = 7;
    const segs = 3;

    for (let i = 0; i < frondCount; i++) {
      const ang = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.26;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const px = -sin;
      const pz = cos;

      const len = 0.72 + (i % 3) * 0.16;
      const archH = 0.46 + (i % 2) * 0.14;
      const halfW = 0.28 + (i % 2) * 0.05;

      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const r = t * len;
        const y = Math.sin(t * Math.PI * 0.78) * archH + 0.02;
        const cx = cos * r;
        const cz = sin * r;

        positions.push(
          cx - px * halfW, y, cz - pz * halfW,
          cx + px * halfW, y, cz + pz * halfW
        );
        uvs.push(0, t, 1, t);
      }

      for (let s = 0; s < segs; s++) {
        const row0 = vOff + s * 2;
        const row1 = row0 + 2;
        indices.push(row0, row0 + 1, row1 + 1, row0, row1 + 1, row1);
      }
      vOff += (segs + 1) * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  static _createTallGrassClusterGeometry() {
    const positions = [];
    const uvs = [];
    const indices = [];
    let vOff = 0;

    const cards = 3;
    const halfW = 0.36;
    const height = 0.62;

    for (let i = 0; i < cards; i++) {
      const ang = (i / cards) * Math.PI + 0.2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const ox = -sin * 0.03 * (i - 1);
      const oz = cos * 0.03 * (i - 1);
      const bend = 0.06 * (i % 2 === 0 ? 1 : -1);

      const b0x = ox - cos * halfW;
      const b0z = oz - sin * halfW;
      const b1x = ox + cos * halfW;
      const b1z = oz + sin * halfW;

      const t0x = b0x - sin * bend;
      const t0z = b0z + cos * bend;
      const t1x = b1x - sin * bend;
      const t1z = b1z + cos * bend;

      positions.push(
        b0x, 0.0, b0z,
        b1x, 0.0, b1z,
        t1x, height, t1z,
        t0x, height, t0z
      );
      uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  static _createMushroomClusterGeometry() {
    const parts = [];
    const specs = [
      { x: 0.0,   z: 0.0,   h: 0.22, r: 0.11 },
      { x: 0.12,  z: 0.07,  h: 0.15, r: 0.075 },
      { x: -0.09, z: 0.09,  h: 0.12, r: 0.06 },
    ];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const stem = new THREE.CylinderGeometry(sp.r * 0.24, sp.r * 0.34, sp.h, 6);
      stem.translate(sp.x, sp.h * 0.5, sp.z);
      const cap = new THREE.ConeGeometry(sp.r, sp.r * 0.82, 7);
      cap.translate(sp.x, sp.h + sp.r * 0.26, sp.z);
      parts.push(stem, cap);
    }
    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return merged;
  }

  static _createVolumetricCanopyGeometry() {
    const half = 3.4;
    const pos = [];
    const uvs = [];
    const idx = [];
    let vOff = 0;

    const addQuad = (rotX, rotY, rotZ, yOff) => {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ));
      const corners = [
        new THREE.Vector3(-half, -half, 0),
        new THREE.Vector3(half, -half, 0),
        new THREE.Vector3(half, half, 0),
        new THREE.Vector3(-half, half, 0),
      ];
      for (const c of corners) {
        c.applyMatrix4(m);
        pos.push(c.x, c.y + yOff, c.z);
      }
      uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    };

    addQuad(Math.PI * 0.48, 0, 0, 0.30);
    addQuad(0.28, 0.4, 0.15, -0.28);
    addQuad(-0.28, Math.PI * 0.55, -0.15, -0.18);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------------------------------------------------------------------
  // STRICT AUTOMATED SOLVABILITY, DOORWAY CLEARANCE & ANTI-SKIP AUDITOR
  // ---------------------------------------------------------------------------

  static validateZone(zone, world) {
    const warnings = [];
    const code = zone.meta?.code || `Z${zone.zoneIndex}`;
    const label = `${code} (${zone.meta?.title || ''})`;
    const raycaster = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);
    const allRayMeshes = world.physics.getAllRaycastMeshes();
    const allLaserMeshes = world.physics.getAllLaserMeshes();

    // 1. Wayshrine Spawn Clearance & Solid Floor Support
    if (zone.wayshrines.length === 0) {
      warnings.push('Missing Checkpoint Wayshrine');
    } else {
      const sp = zone.spawnPos;
      const spawnBox = new THREE.Box3(
        new THREE.Vector3(sp.x - PHYSICS.PLAYER_HALF_W, sp.y + 0.05, sp.z - PHYSICS.PLAYER_HALF_W),
        new THREE.Vector3(sp.x + PHYSICS.PLAYER_HALF_W, sp.y + PHYSICS.PLAYER_HEIGHT, sp.z + PHYSICS.PLAYER_HALF_W)
      );
      if (world.physics.checkBoxOverlap(spawnBox, true, zone.zoneId)) {
        warnings.push(
          `Wayshrine spawn (${(sp.x - zone.origin.x).toFixed(1)}, ${(sp.y - zone.origin.y).toFixed(1)}, ${(sp.z - zone.origin.z).toFixed(1)}) overlaps solid geometry`
        );
      }

      raycaster.set(new THREE.Vector3(sp.x, sp.y + 0.35, sp.z), downDir);
      raycaster.far = 1.25;
      if (raycaster.intersectObjects(allRayMeshes, false).length === 0) {
        warnings.push('Wayshrine spawn has no solid floor support beneath it');
      }
    }

    // 2. Entry Airlock & Exit Gate Approach Clearance
    const boxOverlaps = (a, b, eps = 0.02) =>
      a.min.x < b.max.x - eps && a.max.x > b.min.x + eps &&
      a.min.y < b.max.y - eps && a.max.y > b.min.y + eps &&
      a.min.z < b.max.z - eps && a.max.z > b.min.z + eps;

    const solidZoneCols = world.physics.colliders.filter(
      (c) => c.zoneId === zone.zoneId && c.solid
    );
    const entryDoorCol = zone.entryAirlockDoor?._colliderEntry || null;
    const exitDoorCol = zone.exitDoor?._colliderEntry || null;

    if (zone.zoneIndex > 0 && zone.entryAirlockDoor) {
      const o = zone.origin;
      const entryProbe = new THREE.Box3(
        new THREE.Vector3(o.x - 0.55, o.y + 0.40, o.z - 1.15),
        new THREE.Vector3(o.x + 0.55, o.y + 1.85, o.z - 0.34)
      );
      if (solidZoneCols.some((c) => c !== entryDoorCol && boxOverlaps(entryProbe, c.box))) {
        warnings.push('Entry archway is obstructed by solid geometry');
      }
    }

    if (zone.exitDoor) {
      const ep = zone.exitDoor.position;
      const exitProbe = new THREE.Box3(
        new THREE.Vector3(ep.x - 0.55, ep.y + 0.45, ep.z + 0.38),
        new THREE.Vector3(ep.x + 0.55, ep.y + 1.85, ep.z + 2.20)
      );
      if (solidZoneCols.some((c) => c !== exitDoorCol && boxOverlaps(exitProbe, c.box))) {
        warnings.push('Exit gate approach is obstructed by solid geometry');
      }
    }

    // 3. Channel Producer-Consumer Graph Integrity
    const consumed = new Set();
    for (const d of zone.doors) for (const ch of d.requiredChannels) consumed.add(ch);
    for (const p of zone.platforms) if (p.channelId) consumed.add(p.channelId);
    for (const cd of zone.chronosDomes) if (cd.channelId) consumed.add(cd.channelId);
    for (const ac of zone.aetherCurrents) if (ac.channelId) consumed.add(ac.channelId);
    if (zone.heartwoodCore) for (const ch of zone.heartwoodCore.requiredChannels) consumed.add(ch);

    const produced = new Set([
      ...zone.buttons.map((b) => b.channelId),
      ...zone.receivers.map((r) => r.channelId),
    ]);

    for (const req of consumed) {
      if (!produced.has(req)) warnings.push(`Required channel "${req}" has no Pedestal or Receiver`);
    }
    for (const prod of produced) {
      if (!consumed.has(prod)) warnings.push(`Orphaned switch on channel "${prod}"`);
    }

    // 4. Emitter, Sunbeam & Aether Aperture Clearance
    for (let i = 0; i < zone.emitters.length; i++) {
      const em = zone.emitters[i];
      const start = em.position.clone().addScaledVector(em.direction, 0.35);
      raycaster.set(start, em.direction);
      raycaster.far = 1.05;
      if (raycaster.intersectObjects(allLaserMeshes, false).length > 0) {
        warnings.push(`SolarEmitter #${i} obstructed within 1.05m`);
      }
    }
    for (let i = 0; i < zone.bridges.length; i++) {
      const br = zone.bridges[i];
      const start = br.position.clone().addScaledVector(br.direction, 0.35);
      raycaster.set(start, br.direction);
      raycaster.far = 1.05;
      if (raycaster.intersectObjects(allRayMeshes, false).length > 0) {
        warnings.push(`SunbeamBridge #${i} obstructed within 1.05m`);
      }
    }
    for (let i = 0; i < zone.aetherCurrents.length; i++) {
      const ac = zone.aetherCurrents[i];
      const start = ac.position.clone().addScaledVector(ac.direction, 0.35);
      raycaster.set(start, ac.direction);
      raycaster.far = 1.05;
      if (raycaster.intersectObjects(allLaserMeshes, false).length > 0) {
        warnings.push(`AetherCurrent #${i} obstructed within 1.05m`);
      }
    }

    // 5. Moonstone Minimum Rift Footprint Audit
    const riftSlabs = [];
    const sizeTmp = new THREE.Vector3();
    for (let i = 0; i < world.physics.colliders.length; i++) {
      const col = world.physics.colliders[i];
      if (col.zoneId !== zone.zoneId || !(col.riftable || col.portalable) || !col.mesh) continue;

      col.box.getSize(sizeTmp);
      const dims = [sizeTmp.x, sizeTmp.y, sizeTmp.z].sort((a, b) => b - a);
      if (dims[0] < AUDIT_LIMITS.MIN_RIFT_SLAB_LONG || dims[1] < AUDIT_LIMITS.MIN_RIFT_SLAB_SHORT) {
        const c = new THREE.Vector3();
        col.box.getCenter(c);
        warnings.push(
          `Undersized Moonstone (${dims[0].toFixed(2)}x${dims[1].toFixed(2)}m) at (${(c.x - zone.origin.x).toFixed(1)}, ${(c.y - zone.origin.y).toFixed(1)}, ${(c.z - zone.origin.z).toFixed(1)})`
        );
      }

      const center = new THREE.Vector3();
      col.box.getCenter(center);
      riftSlabs.push({ col, center });
    }

    // 6. Non-Portal Jump Physics Envelope Proof
    const jumpChecks = zone._jumpChecks || [];
    for (let i = 0; i < jumpChecks.length; i++) {
      const jc = jumpChecks[i];
      const dx = jc.to.x - jc.from.x;
      const dz = jc.to.z - jc.from.z;
      const dy = jc.to.y - jc.from.y;
      const horiz = Math.hypot(dx, dz);

      if (dy > AUDIT_LIMITS.MAX_SAFE_VERT_JUMP) {
        warnings.push(`Jump "${jc.label}" exceeds vertical cap (${dy.toFixed(2)}m > ${AUDIT_LIMITS.MAX_SAFE_VERT_JUMP}m)`);
        continue;
      }

      const disc = PHYSICS.PLAYER_JUMP * PHYSICS.PLAYER_JUMP - 2 * PHYSICS.GRAVITY * dy;
      if (disc < 0) {
        warnings.push(`Jump "${jc.label}" is mathematically impossible (dy=${dy.toFixed(2)}m)`);
        continue;
      }

      const airtime = (PHYSICS.PLAYER_JUMP + Math.sqrt(disc)) / PHYSICS.GRAVITY;
      const maxReach = PHYSICS.PLAYER_SPEED * airtime;
      const safeReach = dy >= -0.05
        ? Math.min(AUDIT_LIMITS.MAX_SAFE_FLAT_JUMP, maxReach * AUDIT_LIMITS.JUMP_REACH_SAFETY_RATIO)
        : maxReach * AUDIT_LIMITS.JUMP_REACH_SAFETY_RATIO;

      if (horiz > safeReach) {
        warnings.push(
          `Jump "${jc.label}" exceeds safe reach (${horiz.toFixed(2)}m > ${safeReach.toFixed(2)}m safe / ${maxReach.toFixed(2)}m max)`
        );
      }
    }

    // 7. Momentum Fling Parabolic Proof
    const flingChecks = zone._flingChecks || [];
    for (let i = 0; i < flingChecks.length; i++) {
      const fc = flingChecks[i];
      const vFall = Math.min(PHYSICS.MAX_FALL_SPEED, Math.sqrt(2 * PHYSICS.GRAVITY * Math.max(0.5, fc.dropHeight)));
      const outSpeed = Math.min(30.0, Math.max(8.6, vFall * PHYSICS.RIFT_FLING_COMPENSATION));
      const outVy = outSpeed > 9.5 ? Math.min(5.6, outSpeed * 0.30) : 2.5;

      const disc = outVy * outVy - 2 * PHYSICS.GRAVITY * fc.exitToLandDeltaY;
      if (disc < 0) {
        warnings.push(`Fling "${fc.label}" cannot reach landing elevation (dy=${fc.exitToLandDeltaY.toFixed(2)}m)`);
        continue;
      }

      const flightTime = (outVy + Math.sqrt(disc)) / PHYSICS.GRAVITY;
      const theoreticalReach = outSpeed * flightTime + 1.04;
      const safeReach = theoreticalReach * AUDIT_LIMITS.FLING_REACH_SAFETY_RATIO;

      if (fc.horizGap > safeReach) {
        warnings.push(
          `Fling "${fc.label}" gap ${fc.horizGap.toFixed(2)}m exceeds safe reach ${safeReach.toFixed(2)}m (theoretical ${theoreticalReach.toFixed(2)}m)`
        );
      }
    }

    // 8. Carryable Relic & Prism Anti-Softlock Spawn Audit
    const auditCarry = (list, kind) => {
      for (let i = 0; i < list.length; i++) {
        const obj = list[i];
        const p = obj.position;
        const box = new THREE.Box3(
          new THREE.Vector3(p.x - obj.halfW * 0.92, p.y + 0.05, p.z - obj.halfW * 0.92),
          new THREE.Vector3(p.x + obj.halfW * 0.92, p.y + obj.height * 0.92, p.z + obj.halfW * 0.92)
        );
        if (world.physics.checkBoxOverlap(box, true, zone.zoneId)) {
          warnings.push(`${kind} #${i} spawn overlaps solid geometry`);
        }
        raycaster.set(new THREE.Vector3(p.x, p.y + 0.35, p.z), downDir);
        raycaster.far = 2.0;
        if (raycaster.intersectObjects(allRayMeshes, false).length === 0) {
          warnings.push(`${kind} #${i} spawn has no floor beneath it`);
        }
      }
    };
    auditCarry(zone.cubes, 'RunicRelic');
    auditCarry(zone.prisms, 'ResonancePrism');

    // 9. Death Plane Safety Check
    if (zone.localDeathY >= zone._lowestWalkableLocalY - 1.5) {
      warnings.push(
        `localDeathY (${zone.localDeathY.toFixed(1)}) is too close to lowest walkable surface (${zone._lowestWalkableLocalY.toFixed(1)})`
      );
    }

    // 10. Anti-Portal-Skip LOS Audit
    const hasTraversalMechanic =
      zone.platforms.length > 0 ||
      zone.bridges.length > 0 ||
      zone.aetherCurrents.length > 0 ||
      zone.chronosDomes.length > 0;

    if (hasTraversalMechanic && zone.exitDoor && riftSlabs.length >= 2) {
      const sp = zone.spawnPos;
      const exitPos = zone.exitDoor.position;
      const entrySlabs = riftSlabs.filter((s) => s.center.distanceTo(sp) < 13.5);
      const exitSlabs = riftSlabs.filter(
        (s) => s.center.distanceTo(exitPos) < 13.5 && s.center.z < sp.z - 12.0
      );

      const dir = new THREE.Vector3();
      for (let a = 0; a < entrySlabs.length; a++) {
        const eSlab = entrySlabs[a];
        for (let b = 0; b < exitSlabs.length; b++) {
          const xSlab = exitSlabs[b];
          if (eSlab === xSlab) continue;
          dir.subVectors(xSlab.center, eSlab.center);
          const dist = dir.length();
          if (dist < 10.0) continue;
          dir.multiplyScalar(1 / dist);

          const probeStart = eSlab.center.clone().addScaledVector(dir, 0.45);
          raycaster.set(probeStart, dir);
          raycaster.far = dist - 0.9;
          const hits = raycaster.intersectObjects(allRayMeshes, false);
          if (hits.length === 0) {
            warnings.push(
              `Portal-skip LOS: (${(eSlab.center.x - zone.origin.x).toFixed(1)},${(eSlab.center.y - zone.origin.y).toFixed(1)},${(eSlab.center.z - zone.origin.z).toFixed(1)}) -> (${(xSlab.center.x - zone.origin.x).toFixed(1)},${(xSlab.center.y - zone.origin.y).toFixed(1)},${(xSlab.center.z - zone.origin.z).toFixed(1)})`
            );
          }
        }
      }
    }

    zone.validationWarnings = warnings;

    if (world.profiler && typeof world.profiler.recordZoneValidation === 'function') {
      world.profiler.recordZoneValidation(code, warnings);
    }

    if (warnings.length > 0) {
      console.warn(`[VERDANT RIFT Zone Validator] ${label}:`, warnings);
    }

    return warnings;
  }

  static _createOverlookFallbackSpec(zoneIndex) {
    const meta = WORLD_MAP[zoneIndex] || WORLD_MAP[3];
    return {
      quote: `${meta.chapterLabel}: ${meta.chapterName} awaits just ahead along the expedition trail.`,
      localDeathY: -10,
      exitAnchor: new THREE.Vector3(0, 0, -34),
      buildGeometry(ctx) {
        ctx.shell({
          w: 22,
          h: 13.5,
          d: 26,
          floorStyle: 'floor',
          southArch: { x: 0, y: 0, w: 3.6, h: 4.0 },
          northArch: null,
        });
        ctx.box(-8.85, 2.4, -7.2, 0.3, 4.4, 5.2, 'white');
        ctx.box(8.85, 5.4, -22.5, 0.3, 4.4, 5.2, 'white');
        ctx.box(0, 0.7, -18.5, 10.0, 1.4, 5.0, 'dark');
        ctx.box(0, 0.35, -14.8, 5.2, 0.7, 2.4, 'dark');
      },
      buildEntities(ctx) {
        ctx.setEntryAirlock(0, 0, 0);
        ctx.addWayshrine(0, 0, -5.2, {
          spawnOffset: new THREE.Vector3(0, 0.1, 2.0),
          activationRadius: 3.4,
        });
      },
      buildForest(ctx) {
        ctx.forest({ w: 22, h: 13.5, d: 26, floorY: 0, hasFerns: true, treeCount: 24 });
      },
    };
  }
}