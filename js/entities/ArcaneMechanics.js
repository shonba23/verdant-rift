import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Entity } from './Entity.js';
import { PHYSICS, COLORS, getActivePalette } from '../core/Constants.js';
import { getStoneMaterial, getSoftDotTexture, getMonolithRuneTexture } from '../core/ConceptKit.js';

const MAX_BRIDGE_SEGMENTS = 4;
const MAX_AETHER_SEGMENTS = 4;
const FLYING_PETAL_COUNT = 12;
// Blooms guard their own courtyard. A longer reach let them snipe players in neighbouring rooms
// through archways (Trial V mezzanine Bloom hit the entry atrium from ~22 m away).
const BLOOM_SIGHT_RANGE = 16.0;

// Wayshrines are sanctuaries: Blooms never fire at a player standing inside a shrine's activation
// circle, so respawning can never drop you straight into a firing line.
function isInsideWayshrineSanctuary(p, world) {
  const shrines = world.wayshrines;
  if (!shrines) return false;
  for (let i = 0; i < shrines.length; i++) {
    const w = shrines[i];
    const r = w.activationRadius ?? 3.1;
    const dx = p.x - w.position.x, dz = p.z - w.position.z, dy = p.y - w.position.y;
    if (dx * dx + dz * dz <= r * r && Math.abs(dy) < 2.4) return true;
  }
  return false;
}

// Concept sheet "Slow-Motion Arena": a viscous, rippling, iridescent chrono membrane.
// Sum-of-sines wobble keeps it cheap (no noise textures) on the Performance preset.
const CHRONOS_VERTEX = `
  uniform float uTime;
  uniform float uWobble;
  uniform float uRadius;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    vec3 q = position / max(0.001, uRadius) * 2.6;
    float w = sin(q.x * 1.3 + uTime * 0.55) * sin(q.y * 1.1 - uTime * 0.42) * sin(q.z * 1.2 + uTime * 0.47);
    w += 0.45 * sin(q.x * 2.3 - q.z * 1.9 + uTime * 0.9);
    w += 0.25 * sin(q.y * 3.1 + q.z * 2.2 - uTime * 1.2);
    vec3 displaced = position + normal * w * uWobble;
    vLocalPos = displaced / max(0.001, uRadius);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormalView = normalize(normalMatrix * normalize(normal + vec3(w * 0.12)));
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CHRONOS_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uCyan;
  uniform float uActive;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 n = normalize(vNormalView);
    float ndotv = abs(dot(n, normalize(vViewDir)));
    float fresnel = pow(1.0 - ndotv, 2.0);

    // Slow swirling temporal refraction bands
    float ang = atan(vLocalPos.z, vLocalPos.x);
    float swirl = sin(vLocalPos.y * 4.2 + ang * 3.0 + uTime * 0.5 + sin(vLocalPos.x * 3.0 + uTime * 0.3) * 1.6);
    float swirl2 = sin(ang * 5.0 - vLocalPos.y * 6.0 - uTime * 0.35);

    // Thin-film iridescence (cyan -> violet -> teal)
    vec3 iri = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + fresnel * 0.8 + swirl * 0.12 + uTime * 0.02));
    vec3 base = mix(uCyan, uColor, 0.5 + 0.5 * swirl);
    vec3 col = mix(base, iri, 0.32);

    // Chronal lightning filaments crawling over the membrane
    float arcLine = 1.0 - abs(sin(vLocalPos.x * 7.0 + sin(vLocalPos.y * 9.0 + uTime * 1.9) * 1.4 + vLocalPos.z * 3.0 + uTime * 0.7));
    float arcs = pow(arcLine, 80.0) * smoothstep(0.6, 0.98, sin(uTime * 1.3 + vLocalPos.z * 4.0 + vLocalPos.y * 2.0)) * 0.7;

    // Soft wet highlights
    float spec = smoothstep(0.82, 0.97, n.y * 0.62 + n.x * 0.38) * 0.55;

    col += vec3(0.75, 0.95, 1.0) * (arcs * 1.4 + spec);
    float alpha = (0.05 + fresnel * 0.42 + (swirl2 * 0.5 + 0.5) * 0.05 + arcs * 0.55 + spec * 0.35) * uActive;
    if (alpha < 0.006) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Concept sheet "Slow-Motion Field Tunnel": golden-amber ribbed translucent conduit.
const CHRONOS_TUNNEL_VERTEX = `
  uniform float uTime;
  uniform float uRadius;
  uniform float uLength;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    float axial = position.y / max(0.001, uLength) + 0.5;
    float ang = atan(position.z, position.x);
    float ribs = sin(axial * uLength * 3.1 - uTime * 0.6) * 0.06;
    float wob = sin(ang * 3.0 + axial * 7.0 + uTime * 0.5) * 0.025 + sin(ang * 5.0 - uTime * 0.7 + axial * 3.0) * 0.015;
    float flare = pow(abs(axial * 2.0 - 1.0), 6.0) * 0.12;
    vec3 radial = normalize(vec3(position.x, 0.0, position.z));
    vec3 displaced = position + radial * uRadius * (ribs + wob + flare);
    vLocalPos = vec3(displaced.x / uRadius, axial, displaced.z / uRadius);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CHRONOS_TUNNEL_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uActive;
  uniform float uLength;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float fresnel = pow(1.0 - ndotv, 1.8);
    float ang = atan(vLocalPos.z, vLocalPos.x);
    float eddy = sin(ang * 4.0 + vLocalPos.y * uLength * 0.9 - uTime * 0.8 + sin(vLocalPos.y * 9.0 + uTime) * 1.2);
    float ribLine = smoothstep(0.7, 1.0, sin(vLocalPos.y * uLength * 3.1 - uTime * 0.6));
    float arcLine = 1.0 - abs(sin(ang * 6.0 + sin(vLocalPos.y * 14.0 + uTime * 1.7) * 1.3 + uTime * 0.5));
    float arcs = pow(arcLine, 70.0) * smoothstep(0.6, 0.98, sin(uTime * 1.1 + vLocalPos.y * 5.0)) * 0.6;
    vec3 col = mix(uColor, vec3(1.0, 0.93, 0.62), fresnel * 0.55 + ribLine * 0.3 + arcs);
    float endFade = smoothstep(0.0, 0.05, vLocalPos.y) * smoothstep(1.0, 0.95, vLocalPos.y);
    float alpha = (0.1 + fresnel * 0.42 + ribLine * 0.14 + (eddy * 0.5 + 0.5) * 0.05 + arcs * 0.5) * uActive * (0.55 + 0.45 * endFade);
    if (alpha < 0.006) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const CHRONOS_CYAN = 0x6fe9ff;
const CHRONOS_AMBER = 0xffa630;

function chronosRand(seed) {
  let s = Math.floor(Math.abs(seed) * 1000) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Frozen debris + suspended chronal motes, shared by domes and tunnels. */
function buildChronalSuspension(group, rand, count, placeFn, color) {
  const debrisGeo = new THREE.DodecahedronGeometry(1, 0);
  const debrisMat = getStoneMaterial();
  const debris = new THREE.InstancedMesh(debrisGeo, debrisMat, count.debris);
  const dummy = new THREE.Object3D();
  const v = new THREE.Vector3();
  for (let i = 0; i < count.debris; i++) {
    placeFn(rand, v);
    dummy.position.copy(v);
    dummy.rotation.set(rand() * 6, rand() * 6, rand() * 6);
    const sc = 0.08 + rand() * 0.2;
    dummy.scale.set(sc, sc * (0.6 + rand() * 0.6), sc);
    dummy.updateMatrix();
    debris.setMatrixAt(i, dummy.matrix);
  }
  debris.instanceMatrix.needsUpdate = true;
  group.add(debris);

  const pts = new Float32Array(count.motes * 3);
  for (let i = 0; i < count.motes; i++) {
    placeFn(rand, v);
    pts[i * 3] = v.x;
    pts[i * 3 + 1] = v.y;
    pts[i * 3 + 2] = v.z;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const pMat = new THREE.PointsMaterial({
    color,
    map: getSoftDotTexture(),
    size: 0.22,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(pGeo, pMat);
  group.add(motes);
  return { debris, motes, moteMat: pMat };
}

const AETHER_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AETHER_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uLength;
  varying vec2 vUv;

  void main() {
    float flowY = vUv.y * max(1.0, uLength * 0.45) - uTime * 2.4;
    float chevron = abs(fract(vUv.x * 4.0) - 0.5) * 2.0;
    float wave = sin((flowY - chevron * 0.45) * 6.28318);
    float streak = smoothstep(0.15, 0.92, wave);

    float spiral = smoothstep(0.45, 0.95, sin((vUv.y * max(1.0, uLength * 0.35) + vUv.x * 2.0 - uTime * 1.7) * 6.28318));
    float endFade = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);

    vec3 col = mix(uColor, vec3(0.96, 1.0, 0.86), streak * 0.48 + spiral * 0.25);
    float alpha = (0.14 + streak * 0.28 + spiral * 0.14) * endFade;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Verdant Rift v6.2.3 — IP-Clean Arcane & Sanctuary Puzzle Mechanics.
 */

// -----------------------------------------------------------------------------
// 1. STALKER BLOOM — Solid-Collision Botanical Sentinel + Multi-Stage Kill Animation
// -----------------------------------------------------------------------------
// How close to the wall a sideways Aether stream lets go of its rider (see AetherCurrent.sampleBody).
const AETHER_WALL_RELEASE = 1.2;

export class StalkerBloom extends Entity {
  static _sharedGeos = null;

  static _getSharedGeos() {
    if (!StalkerBloom._sharedGeos) {
      // --- Root base: flared trunk foot + sprawling gnarled roots (one merged mesh) ---
      const rootParts = [];
      const foot = new THREE.CylinderGeometry(0.07, 0.13, 0.24, 10);
      foot.translate(0, 0.12, 0);
      rootParts.push(foot);
      const ROOTS = 9;
      for (let i = 0; i < ROOTS; i++) {
        const a = (i / ROOTS) * Math.PI * 2 + Math.sin(i * 2.3) * 0.22;
        const reach = 0.42 + ((i * 37) % 11) / 11 * 0.2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const bend = Math.sin(i * 1.7) * 0.12;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(ca * 0.05, 0.16, sa * 0.05),
          new THREE.Vector3(ca * 0.17 - sa * bend * 0.3, 0.12, sa * 0.17 + ca * bend * 0.3),
          new THREE.Vector3(ca * reach * 0.6 - sa * bend, 0.06, sa * reach * 0.6 + ca * bend),
          new THREE.Vector3(ca * reach - sa * bend * 1.4, 0.008, sa * reach + ca * bend * 1.4),
        ]);
        const tube = new THREE.TubeGeometry(curve, 8, 0.03, 6, false);
        // taper roots toward their tips
        const pos = tube.attributes.position;
        const segs = 9;
        const ringSize = 7;
        for (let s = 0; s < segs; s++) {
          const t = s / (segs - 1);
          const c = curve.getPointAt(t);
          const k = 1.5 - t * 1.25;
          for (let r = 0; r < ringSize; r++) {
            const idx = s * ringSize + r;
            pos.setXYZ(
              idx,
              c.x + (pos.getX(idx) - c.x) * k,
              c.y + (pos.getY(idx) - c.y) * k,
              c.z + (pos.getZ(idx) - c.z) * k
            );
          }
        }
        tube.deleteAttribute('uv');
        rootParts.push(tube.toNonIndexed());
      }
      const rootsMerged = mergeGeometries(rootParts.map((g) => {
        const ng = g.index ? g.toNonIndexed() : g;
        if (ng.attributes.uv) ng.deleteAttribute('uv');
        return ng;
      }));
      rootsMerged.computeVertexNormals();

      // --- Curved S-stem rising into the head node ---
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.2, 0),
        new THREE.Vector3(0.07, 0.38, 0.02),
        new THREE.Vector3(-0.05, 0.6, -0.04),
        new THREE.Vector3(-0.05, 0.78, -0.02),
        new THREE.Vector3(0, 0.88, 0),
      ]);
      const stem = new THREE.TubeGeometry(stemCurve, 24, 0.048, 7, false);
      {
        const pos = stem.attributes.position;
        const ringSize = 8;
        for (let s = 0; s <= 24; s++) {
          const t = s / 24;
          const c = stemCurve.getPointAt(t);
          const k = 1.25 - t * 0.45;
          for (let r = 0; r < ringSize; r++) {
            const idx = s * ringSize + r;
            pos.setXYZ(
              idx,
              c.x + (pos.getX(idx) - c.x) * k,
              c.y + (pos.getY(idx) - c.y) * k,
              c.z + (pos.getZ(idx) - c.z) * k
            );
          }
        }
        stem.computeVertexNormals();
      }

      // --- Thorns along the stem (merged) ---
      const thornParts = [];
      const up = new THREE.Vector3(0, 1, 0);
      const tan = new THREE.Vector3();
      const side = new THREE.Vector3();
      const q = new THREE.Quaternion();
      for (let i = 0; i < 9; i++) {
        const t = 0.08 + (i / 9) * 0.84;
        const p = stemCurve.getPointAt(t);
        stemCurve.getTangentAt(t, tan);
        const ang = i * 2.4;
        side.set(Math.cos(ang), 0, Math.sin(ang)).addScaledVector(tan, -tan.dot(side)).normalize();
        side.addScaledVector(tan, 0.45).normalize();
        const thorn = new THREE.ConeGeometry(0.014, 0.075, 4);
        thorn.translate(0, 0.0375, 0);
        q.setFromUnitVectors(up, side);
        thorn.applyQuaternion(q);
        thorn.translate(p.x + side.x * 0.03, p.y + side.y * 0.03, p.z + side.z * 0.03);
        thornParts.push(thorn);
      }
      const thorns = mergeGeometries(thornParts.map((g) => g.toNonIndexed()));

      // --- Pointed serrated-looking leaves on short stalks (merged) ---
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, 0);
      leafShape.quadraticCurveTo(0.06, 0.05, 0.03, 0.15);
      leafShape.lineTo(0, 0.2);
      leafShape.lineTo(-0.03, 0.15);
      leafShape.quadraticCurveTo(-0.06, 0.05, 0, 0);
      const leafParts = [];
      const leafSpots = [
        [0.22, 0.6, 0.9], [0.4, 2.6, 0.8], [0.55, 4.4, 0.95], [0.72, 1.4, 0.7], [0.12, 5.6, 0.75],
      ];
      for (const [t, yawA, s] of leafSpots) {
        const leaf = new THREE.ShapeGeometry(leafShape, 3);
        // cup the leaf slightly along its midrib
        const lp = leaf.attributes.position;
        for (let v = 0; v < lp.count; v++) {
          const x = lp.getX(v);
          const y = lp.getY(v);
          lp.setZ(v, x * x * 6.0 - y * 0.25);
        }
        leaf.scale(s * 1.45, s * 1.45, s * 1.45);
        leaf.rotateX(-1.05);
        leaf.rotateY(yawA);
        const p = stemCurve.getPointAt(t);
        leaf.translate(p.x, p.y, p.z);
        leaf.deleteAttribute('uv');
        leafParts.push(leaf.index ? leaf.toNonIndexed() : leaf);
      }
      const leaves = mergeGeometries(leafParts);
      leaves.computeVertexNormals();

      // --- Head: spiky green seed pod cradling the eye core ---
      const pod = new THREE.SphereGeometry(0.15, 12, 9);
      pod.scale(1.0, 1.0, 0.82);
      const podSpikeParts = [];
      const fwd = new THREE.Vector3();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.3;
        fwd.set(Math.cos(a), Math.sin(a), 0.25).normalize();
        const spike = new THREE.ConeGeometry(0.022, 0.09, 4);
        spike.translate(0, 0.045, 0);
        q.setFromUnitVectors(up, fwd);
        spike.applyQuaternion(q);
        spike.translate(fwd.x * 0.135, fwd.y * 0.135, 0.03);
        podSpikeParts.push(spike.toNonIndexed());
      }
      const podSpikes = mergeGeometries(podSpikeParts);
      const lid = new THREE.TorusGeometry(0.112, 0.03, 6, 18);

      // --- Six broad pointed petals (cupped ellipsoid tapering to a tip) ---
      const petal = new THREE.SphereGeometry(0.5, 12, 10);
      {
        const pp = petal.attributes.position;
        for (let v = 0; v < pp.count; v++) {
          const x = pp.getX(v);
          const y = pp.getY(v);
          const z = pp.getZ(v);
          const ty = y + 0.5; // 0..1 base->tip
          const taper = ty > 0.55 ? 1 - (ty - 0.55) / 0.45 * 0.92 : 1;
          pp.setXYZ(v, x * 0.3 * taper, y * 0.48, z * 0.06 + ty * ty * 0.07 - Math.abs(x) * 0.07);
        }
        petal.computeVertexNormals();
      }
      const loosePetal = new THREE.ConeGeometry(0.15, 0.44, 4);
      loosePetal.scale(1.0, 1.0, 0.26);
      const eye = new THREE.SphereGeometry(0.105, 16, 12);
      const pupil = new THREE.SphereGeometry(0.036, 10, 8);
      pupil.scale(1, 1, 0.45);
      const beam = new THREE.CylinderGeometry(0.022, 0.022, 1.0, 6);
      const ring = new THREE.RingGeometry(0.22, 0.36, 28);
      // Low mossy soil mound the roots grip
      const base = new THREE.CylinderGeometry(0.2, 0.3, 0.05, 10);
      StalkerBloom._sharedGeos = {
        base, roots: rootsMerged, stem, thorns, leaves, pod, podSpikes, lid,
        petal, loosePetal, eye, pupil, beam, ring,
      };
    }
    return StalkerBloom._sharedGeos;
  }

  constructor(position, facingDir = new THREE.Vector3(0, 0, 1)) {
    super(position);
    this.facingDir = facingDir.clone();
    this.facingDir.y = 0;
    if (this.facingDir.lengthSq() < 1e-4) this.facingDir.set(0, 0, 1);
    this.facingDir.normalize();

    this.baseYaw = Math.atan2(this.facingDir.x, this.facingDir.z);
    this.currentYaw = this.baseYaw;
    this.zoneId = null;

    // Physics body contract
    this.velocity = new THREE.Vector3();
    this.halfW = 0.42;
    this.height = 0.72;
    this.useGravity = true;
    this.grounded = true;
    this.aetherCooldown = 0;
    this.inAether = false;
    this.actualSpeed = 0;
    this.motionSpeed = 0;

    // Solid dynamic AABB collider active while the plant is alive (mesh: null keeps laser/rift rays clean)
    this._colliderHalfW = 0.42;
    this._colliderHeight = 1.28;
    this._colliderRegistered = false;
    this._colliderEntry = {
      box: new THREE.Box3(),
      mesh: null,
      zoneId: null,
      solid: true,
      riftable: false,
      portalable: false,
      isGlass: false,
      isHazard: false,
      isBridge: false,
      delta: null,
    };

    this.state = 'idle';
    this.tipped = false;
    this.disabled = false;
    this.scorchTimer = 0;
    this._scorchHitThisFrame = false;
    this._lockTimer = 0;
    this._fireCooldown = 0;
    this._stillHintTimer = 0;

    // Multi-Stage Kill, Fluttering 3D Petals & Spore Dissolve State
    this._tipAnim = 0;
    this._deathElapsed = 0;
    this._knockbackYaw = this.baseYaw;
    this._bounces = 0;
    this._physicsSettled = false;
    this._dissolved = false;
    this._sporeAccum = 0;
    this._petalFloorY = position.y + 0.03;
    this._shotRecoil = 0;
    this._impactFlash = 0;
    this._defeatCause = 'strike';
    this._lastPalette = null;
    this._glbAttached = false;

    this._raycaster = new THREE.Raycaster();
    this._ray = new THREE.Ray();
    this._eyePos = new THREE.Vector3();
    this._targetPos = new THREE.Vector3();
    this._toPlayer = new THREE.Vector3();
    this._toPlayerFlat = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._hitPt = new THREE.Vector3();
    this._burstPos = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this._downAxis = new THREE.Vector3(0, -1, 0);

    this._petalAliveCol = new THREE.Color(0x6b243b);
    this._innerAliveCol = new THREE.Color(0xa13652);
    this._stemAliveCol = new THREE.Color(0x2f5a30);
    this._leafAliveCol = new THREE.Color(0x3f6b2c);
    this._wiltPetalCol = new THREE.Color(0x2b2520);
    this._wiltStemCol = new THREE.Color(0x24281e);
    this._scorchEmissiveCol = new THREE.Color(0xff5a1f);
    this._deadEyeCol = new THREE.Color(0x1f2622);

    this.flyingPetals = [];
    this._buildMesh();
    this._syncLiveCollider();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    const geos = StalkerBloom._getSharedGeos();

    const rootMat = new THREE.MeshStandardMaterial({
      color: 0x34452a,
      roughness: 0.76,
      metalness: 0.14,
    });
    this.stemMat = new THREE.MeshStandardMaterial({
      color: 0x2f5a30,
      roughness: 0.68,
      metalness: 0.08,
    });
    this.petalMat = new THREE.MeshStandardMaterial({
      color: 0x6b243b,
      emissive: 0x1a060e,
      emissiveIntensity: 0.35,
      roughness: 0.5,
      metalness: 0.1,
    });
    this.innerPetalMat = new THREE.MeshStandardMaterial({
      color: 0xa13652,
      emissive: 0x2c0a14,
      emissiveIntensity: 0.45,
      roughness: 0.44,
      metalness: 0.12,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: COLORS.YELLOW,
      emissive: COLORS.YELLOW,
      emissiveIntensity: 1.5,
      roughness: 0.14,
      metalness: 0.2,
    });

    this.thornMat = new THREE.MeshStandardMaterial({
      color: 0x3a2a1c,
      roughness: 0.6,
      metalness: 0.05,
    });
    this.leafMat = new THREE.MeshStandardMaterial({
      color: 0x3f6b2c,
      roughness: 0.62,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    this.pupilMat = new THREE.MeshStandardMaterial({
      color: 0x14090a,
      roughness: 0.2,
      metalness: 0.0,
    });

    this.knockbackPivot = new THREE.Group();
    this.mesh.add(this.knockbackPivot);

    this.tiltGroup = new THREE.Group();
    this.knockbackPivot.add(this.tiltGroup);

    this.proceduralPivot = new THREE.Group();
    this.tiltGroup.add(this.proceduralPivot);

    const roots = new THREE.Mesh(geos.roots, rootMat);
    roots.castShadow = true;
    roots.receiveShadow = true;
    this.proceduralPivot.add(roots);

    this.stemMesh = new THREE.Mesh(geos.stem, this.stemMat);
    this.stemMesh.castShadow = true;
    this.proceduralPivot.add(this.stemMesh);

    const thorns = new THREE.Mesh(geos.thorns, this.thornMat);
    thorns.castShadow = true;
    this.proceduralPivot.add(thorns);

    const leaves = new THREE.Mesh(geos.leaves, this.leafMat);
    leaves.castShadow = true;
    this.proceduralPivot.add(leaves);

    this.headPivot = new THREE.Group();
    this.headPivot.position.y = 0.98;
    this.headPivot.rotation.y = this.baseYaw;
    this.proceduralPivot.add(this.headPivot);

    // Spiky seed pod (head node) that cradles the eye core
    const pod = new THREE.Mesh(geos.pod, this.stemMat);
    pod.castShadow = true;
    this.headPivot.add(pod);
    const podSpikes = new THREE.Mesh(geos.podSpikes, this.thornMat);
    this.headPivot.add(podSpikes);

    this.petals = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const pHolder = new THREE.Group();
      pHolder.rotation.z = ang;

      const outer = new THREE.Mesh(geos.petal, this.petalMat);
      outer.position.set(0, 0.25, -0.02);
      outer.rotation.x = 0.58;
      outer.castShadow = true;
      pHolder.add(outer);

      const inner = new THREE.Mesh(geos.petal, this.innerPetalMat);
      inner.scale.set(0.62, 0.66, 0.8);
      inner.position.set(0, 0.19, 0.02);
      inner.rotation.z = Math.PI / 6;
      inner.rotation.x = 0.38;
      pHolder.add(inner);

      this.headPivot.add(pHolder);
      this.petals.push({ outer, inner, phase: i * 1.05 });
    }

    const lid = new THREE.Mesh(geos.lid, this.stemMat);
    lid.position.z = 0.09;
    this.headPivot.add(lid);

    // Eye core: its colour is the Bloom's state (scan / lock / fire / dead)
    this.eyeMesh = new THREE.Mesh(geos.eye, this.eyeMat);
    this.eyeMesh.position.z = 0.085;
    this.headPivot.add(this.eyeMesh);

    const pupil = new THREE.Mesh(geos.pupil, this.pupilMat);
    pupil.position.z = 0.185;
    this.headPivot.add(pupil);

    // Pre-pooled 12 detached 3D crimson petals that fly, flutter & land when the plant is killed
    this.loosePetalMat = new THREE.MeshStandardMaterial({
      color: 0xb83858,
      emissive: 0x3b0c18,
      emissiveIntensity: 0.45,
      roughness: 0.46,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < FLYING_PETAL_COUNT; i++) {
      const pm = new THREE.Mesh(geos.loosePetal, this.loosePetalMat);
      pm.visible = false;
      this.mesh.add(pm);
      this.flyingPetals.push({
        mesh: pm,
        wx: 0,
        wy: 0,
        wz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        phase: i * 0.85,
        landed: false,
      });
    }

    // Dual expanding kill shockwave rings (ground ring + mid-air impact flash ring)
    this.impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc864,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.impactRing = new THREE.Mesh(geos.ring, this.impactRingMat);
    this.impactRing.position.y = 0.95;
    this.impactRing.rotation.x = -Math.PI * 0.5;
    this.impactRing.visible = false;
    this.mesh.add(this.impactRing);

    this.impactRingTilt = new THREE.Mesh(geos.ring, this.impactRingMat);
    this.impactRingTilt.position.y = 0.95;
    this.impactRingTilt.rotation.set(0.55, 0.4, 0);
    this.impactRingTilt.visible = false;
    this.mesh.add(this.impactRingTilt);

    this.beamMat = new THREE.MeshBasicMaterial({
      color: COLORS.YELLOW,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamMesh = new THREE.Mesh(geos.beam, this.beamMat);
    this.beamMesh.visible = false;
    this.mesh.add(this.beamMesh);
  }

  _syncLiveCollider() {
    const hw = this._colliderHalfW;
    this._colliderEntry.zoneId = this.zoneId;
    this._colliderEntry.box.min.set(this.position.x - hw, this.position.y, this.position.z - hw);
    this._colliderEntry.box.max.set(
      this.position.x + hw,
      this.position.y + this._colliderHeight,
      this.position.z + hw
    );
  }

  _clearLiveCollider(world) {
    if (this._colliderRegistered && world?.physics) {
      world.physics.setDynamicColliders(this, [], this.zoneId);
      this._colliderRegistered = false;
    }
  }

  _tryAttachGlb(assets) {
    if (this._glbAttached || !assets?.cloneModel) return;
    const glb = assets.cloneModel('stalker_bloom');
    if (glb) {
      this._glbAttached = true;
      glb.rotation.y = this.baseYaw;
      this.proceduralPivot.visible = false;
      this.tiltGroup.add(glb);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
  }

  canUprootFrom(playerPos) {
    if (this.tipped || this.disabled) return false;
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > 2.95 * 2.95 || distSq < 0.04) return false;
    const dy = Math.abs(playerPos.y - this.position.y);
    if (dy > 1.8) return false;

    const invDist = 1 / Math.sqrt(distSq);
    const curFwdX = Math.sin(this.currentYaw);
    const curFwdZ = Math.cos(this.currentYaw);
    const dot = dx * invDist * curFwdX + dz * invDist * curFwdZ;
    return dot < -0.25;
  }

  onHazard(world) {
    if (this._dissolved) return;
    this._clearLiveCollider(world);
    this._dissolved = true;
    this._physicsSettled = true;
    this.velocity.set(0, 0, 0);
    if (this.mesh) this.mesh.visible = false;
    world.spawnBurst(this.position, 0x52f09c, 18);
    world.audio.play('veil_fizzle');
  }

  onLand(impact, world) {
    if (this._dissolved) return;
    world.audio.play('land');
    this._burstPos.set(this.position.x, this.position.y + 0.25, this.position.z);
    world.spawnBurst(this._burstPos, 0xc43d5e, Math.min(12, Math.max(4, Math.round(impact))));
    if (impact > 3.0 && this._bounces < 2) {
      this._bounces += 1;
      this.velocity.y = Math.min(4.4, impact * 0.32);
      this.velocity.x *= 0.55;
      this.velocity.z *= 0.55;
      this.grounded = false;
    }
  }

  _launchDetachedPetals(world, hitDir, cause) {
    // Single downward raycast to find true floor height under the Bloom (zero per-frame cost)
    this._burstPos.set(this.position.x, this.position.y + 0.6, this.position.z);
    this._raycaster.set(this._burstPos, this._downAxis);
    this._raycaster.far = 16.0;
    const floorHits = this._raycaster.intersectObjects(world.physics.getAllRaycastMeshes(), false);
    this._petalFloorY = floorHits.length > 0 ? floorHits[0].point.y + 0.03 : this.position.y + 0.03;

    const dirX = hitDir ? hitDir.x : 0;
    const dirZ = hitDir ? hitDir.z : 0;
    const isSolar = cause === 'solar';

    this.loosePetalMat.color.setHex(isSolar ? 0x6b2814 : 0xc93b5e);
    this.loosePetalMat.emissive.setHex(isSolar ? 0xff6a1a : 0x450d1c);
    this.loosePetalMat.emissiveIntensity = isSolar ? 1.4 : 0.5;

    for (let i = 0; i < this.flyingPetals.length; i++) {
      const pt = this.flyingPetals[i];
      const ang = (i / this.flyingPetals.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const radialSpeed = 2.0 + Math.random() * 2.8;
      const pushBoost = cause === 'rift' ? 4.2 : cause === 'strike' ? 2.6 : 0.8;

      pt.wx = this.position.x + Math.cos(ang) * 0.24;
      pt.wy = this.position.y + 0.92 + (Math.random() - 0.5) * 0.16;
      pt.wz = this.position.z + Math.sin(ang) * 0.24;

      pt.vx = Math.cos(ang) * radialSpeed + dirX * pushBoost;
      pt.vy = 2.6 + Math.random() * 3.4;
      pt.vz = Math.sin(ang) * radialSpeed + dirZ * pushBoost;

      pt.rx = (Math.random() - 0.5) * 11.0;
      pt.ry = (Math.random() - 0.5) * 11.0;
      pt.rz = (Math.random() - 0.5) * 11.0;
      pt.landed = false;

      pt.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      pt.mesh.scale.setScalar(0.85 + Math.random() * 0.4);
      pt.mesh.position.set(pt.wx - this.position.x, pt.wy - this.position.y, pt.wz - this.position.z);
      pt.mesh.visible = true;
    }
  }

  /**
   * Kills & launches the Stalker Bloom along `hitDir` with solid-collider release,
   * 3D petal detachment burst, real gravity + bounce, wilting death throes, and spore dissolve.
   */
  tipOver(world, hitDir = null, cause = 'strike') {
    if (this.tipped || this.disabled) return;
    this._clearLiveCollider(world);

    this.tipped = true;
    this.disabled = true;
    this.state = 'disabled';
    this._defeatCause = cause;
    this._tipAnim = 0;
    this._deathElapsed = 0;
    this._bounces = 0;
    this._physicsSettled = false;
    this.grounded = false;
    this._impactFlash = 1.0;
    this.beamMesh.visible = false;

    if (hitDir && (Math.abs(hitDir.x) > 0.01 || Math.abs(hitDir.z) > 0.01)) {
      this._knockbackYaw = Math.atan2(hitDir.x, hitDir.z);
    } else {
      this._knockbackYaw = this.currentYaw;
    }

    this.knockbackPivot.rotation.y = this._knockbackYaw;
    this.headPivot.rotation.y = this.currentYaw - this._knockbackYaw;

    // Physical knockback/fling velocity by kill method
    if (cause === 'rift') {
      if (hitDir) {
        if (Math.abs(hitDir.y) < 0.5) {
          this.velocity.set(hitDir.x * 7.2, 2.4, hitDir.z * 7.2);
        } else if (hitDir.y > 0.5) {
          this.velocity.set((Math.random() - 0.5) * 2.4, 8.2, (Math.random() - 0.5) * 2.4);
        } else {
          this.velocity.set((Math.random() - 0.5) * 1.4, -4.5, (Math.random() - 0.5) * 1.4);
        }
      } else {
        this.velocity.set(0, 2.0, 0);
      }
    } else if (cause === 'strike' && hitDir) {
      this.velocity.set(hitDir.x * 3.4, 2.8, hitDir.z * 3.4);
    } else if (cause === 'crush' && hitDir) {
      this.velocity.set(hitDir.x * 2.2, 1.8, hitDir.z * 2.2);
    } else {
      this.velocity.set(0, 1.2, 0);
    }

    // Detach & launch 12 physical 3D petals from the flower crown!
    this._launchDetachedPetals(world, hitDir, cause);

    const pal = this._lastPalette || getActivePalette('default');
    const ringHex = cause === 'solar' ? pal.solarBeam : pal.riftA;
    this.impactRingMat.color.setHex(ringHex);
    this.impactRing.visible = true;
    this.impactRingTilt.visible = true;

    world.audio.play('bloom_down');

    this._burstPos.set(this.position.x, this.position.y + 0.96, this.position.z);
    world.spawnBurst(this._burstPos, 0xc43d5e, 18);
    world.spawnBurst(this._burstPos, cause === 'solar' ? pal.solarBeam : pal.bloomScan, 14);
  }

  hitBySolarBeam(dt, world) {
    if (this.tipped || this.disabled) return;
    this._scorchHitThisFrame = true;
    this.scorchTimer += dt;
    this.eyeMat.emissiveIntensity = 3.2 + Math.sin(this.scorchTimer * 55) * 0.8;

    if (Math.random() < 0.55) {
      this._burstPos.set(
        this.position.x + (Math.random() - 0.5) * 0.32,
        this.position.y + 0.94 + (Math.random() - 0.5) * 0.2,
        this.position.z + (Math.random() - 0.5) * 0.32
      );
      world.spawnBurst(this._burstPos, (this._lastPalette || getActivePalette('default')).solarBeam, 3);
    }

    if (this.scorchTimer >= 0.38) {
      this.tipOver(world, null, 'solar');
    }
  }

  /** Kills the plant with a squash-burst if a heavy falling/thrown Relic or Prism slams into it */
  _checkObjectCrush(world) {
    const checkList = (list) => {
      if (!list) return false;
      for (let i = 0; i < list.length; i++) {
        const obj = list[i];
        if (obj.held) continue;
        const dx = this.position.x - obj.position.x;
        const dz = this.position.z - obj.position.z;
        const hDistSq = dx * dx + dz * dz;
        if (hDistSq > 1.05 * 1.05) continue;

        const dy = obj.position.y - this.position.y;
        if (dy < -0.2 || dy > 1.55) continue;

        const fallingOntoTop = dy > 0.65 && obj.velocity.y < -1.8;
        const fastSideHit = obj.velocity.lengthSq() > 3.2 * 3.2;
        if (fallingOntoTop || fastSideHit) {
          this._tmpDir.set(dx, 0, dz);
          if (this._tmpDir.lengthSq() > 1e-4) this._tmpDir.normalize();
          else this._tmpDir.copy(this.facingDir);
          this.tipOver(world, this._tmpDir, 'crush');
          return true;
        }
      }
      return false;
    };

    return checkList(world.cubes) || checkList(world.prisms);
  }

  _checkFloorRiftDrop(world) {
    const rifts = [world.primaryRift, world.secondaryRift];
    for (let i = 0; i < 2; i++) {
      const r = rifts[i];
      if (!r || r.normal.y < 0.8) continue;
      const dest = i === 0 ? world.secondaryRift : world.primaryRift;
      if (!dest) continue;

      const dx = this.position.x - r.position.x;
      const dz = this.position.z - r.position.z;
      const dy = Math.abs(this.position.y - r.position.y);
      if (dy < 0.55 && dx * dx + dz * dz < (PHYSICS.RIFT_HALF_W * 0.98) ** 2) {
        this._clearLiveCollider(world);
        this.position.copy(dest.position).addScaledVector(dest.normal, 0.92);
        if (Math.abs(dest.normal.y) < 0.5) {
          this.position.y -= 0.32;
        }
        world.physics.resolveStaticOverlaps(this);
        this.mesh.position.copy(this.position);

        world.spawnBurst(r.position, r.hexColor, 14);
        world.spawnBurst(dest.position, dest.hexColor, 18);
        world.audio.play('teleport');

        this.tipOver(world, dest.normal, 'rift');
        return true;
      }
    }
    return false;
  }

  _isBlockedByRelicOrPrism(origin, dir, maxDist, world) {
    this._ray.set(origin, dir);
    for (let i = 0; i < world.cubes.length; i++) {
      const pt = this._ray.intersectBox(world.cubes[i].getBoundingBox(), this._hitPt);
      if (pt && origin.distanceTo(pt) < maxDist - 0.15) return true;
    }
    if (world.prisms) {
      for (let i = 0; i < world.prisms.length; i++) {
        const pt = this._ray.intersectBox(world.prisms[i].getBoundingBox(), this._hitPt);
        if (pt && origin.distanceTo(pt) < maxDist - 0.15) return true;
      }
    }
    return false;
  }

  _updateFlyingPetals(dt, effDt, time, dissolveScale) {
    const floorY = this.grounded ? Math.min(this._petalFloorY, this.position.y + 0.03) : this._petalFloorY;

    for (let i = 0; i < this.flyingPetals.length; i++) {
      const pt = this.flyingPetals[i];
      if (!pt.mesh.visible) continue;

      if (!pt.landed) {
        // Gentle leaf-like air drag + fluttering sway under gravity
        pt.vy -= 10.5 * effDt;
        const airDrag = Math.exp(-1.8 * effDt);
        pt.vx *= airDrag;
        pt.vz *= airDrag;

        const flutter = Math.sin(time * 9.5 + pt.phase) * 0.55;
        pt.wx += (pt.vx + flutter) * effDt;
        pt.wy += pt.vy * effDt;
        pt.wz += (pt.vz + Math.cos(time * 8.2 + pt.phase) * 0.45) * effDt;

        pt.mesh.rotation.x += pt.rx * effDt;
        pt.mesh.rotation.y += pt.ry * effDt;
        pt.mesh.rotation.z += pt.rz * effDt;

        if (pt.wy <= floorY) {
          pt.wy = floorY;
          pt.landed = true;
          pt.mesh.rotation.x = Math.PI * 0.5;
        }
      }

      // Sync world-space petal coordinates relative to moving Bloom root (zero scene leaks!)
      pt.mesh.position.set(
        pt.wx - this.position.x,
        pt.wy - this.position.y,
        pt.wz - this.position.z
      );

      if (dissolveScale < 1.0) {
        pt.mesh.scale.setScalar(Math.max(0.01, dissolveScale));
        if (dissolveScale <= 0.02) pt.mesh.visible = false;
      }
    }
  }

  _updateDefeatedAnimation(dt, world, time) {
    if (this._dissolved) return;
    this.beamMesh.visible = false;

    const timeScale = typeof world.getTimeScaleAt === 'function'
      ? world.getTimeScaleAt(this.position)
      : 1.0;
    const effDt = dt * timeScale;

    // 1. Real gravity & collision stepping until settled on floor
    if (!this._physicsSettled) {
      world.physics.stepBody(this, dt, world, false, timeScale);
      if (this._dissolved) return;

      if (this.grounded) {
        const damp = Math.exp(-8.5 * effDt);
        this.velocity.x *= damp;
        this.velocity.z *= damp;
        if (
          this._tipAnim >= 1.0 &&
          Math.abs(this.velocity.x) < 0.04 &&
          Math.abs(this.velocity.z) < 0.04 &&
          Math.abs(this.velocity.y) < 0.04
        ) {
          this.velocity.set(0, 0, 0);
          this._physicsSettled = true;
        }
      }
      this.mesh.position.copy(this.position);
    }

    this._tipAnim = Math.min(1.0, this._tipAnim + effDt * 2.8);
    this._deathElapsed += effDt;
    this._impactFlash = Math.max(0, this._impactFlash - dt * 3.0);

    // 2. Stage 1 Impact Hit-Crunch Squash/Stretch + Stage 2 Collapse & Death Throes
    const t = this._tipAnim;
    let fallCurve;
    if (t < 0.62) {
      const u = t / 0.62;
      fallCurve = u * u * 1.04;
    } else {
      const u = (t - 0.62) / 0.38;
      fallCurve = 1.0 + Math.sin(u * Math.PI * 1.5) * Math.exp(-u * 3.4) * 0.14;
    }

    const crunch = this._deathElapsed < 0.12
      ? Math.sin((this._deathElapsed / 0.12) * Math.PI)
      : 0;
    const isCrush = this._defeatCause === 'crush';
    const squashY = isCrush ? (1.0 - crunch * 0.42) : (1.0 + crunch * 0.20);
    const squashXZ = isCrush ? (1.0 + crunch * 0.35) : (1.0 - crunch * 0.10);

    // Subtle dying calyx twitch at ~0.55s–0.95s before full stillness
    const spasm = this._deathElapsed > 0.45 && this._deathElapsed < 0.95
      ? Math.sin(this._deathElapsed * 36.0) * 0.09 * (1.0 - (this._deathElapsed - 0.45) / 0.5)
      : 0;

    // 3. Stage 3 Graceful Botanical Spore Dissolve (1.5s -> 2.6s after kill)
    let dissolveScale = 1.0;
    if (this._deathElapsed > 1.5) {
      const dT = Math.min(1.0, (this._deathElapsed - 1.5) / 1.1);
      dissolveScale = 1.0 - dT * dT;

      this._sporeAccum += dt * 16.0;
      if (this._sporeAccum >= 1.0 && dissolveScale > 0.12) {
        this._sporeAccum = 0;
        this._burstPos.set(
          this.position.x + (Math.random() - 0.5) * 0.7,
          this.position.y + 0.18 + Math.random() * 0.35,
          this.position.z + (Math.random() - 0.5) * 0.7
        );
        const pal = this._lastPalette || getActivePalette('default');
        world.spawnBurst(
          this._burstPos,
          this._defeatCause === 'solar' ? pal.solarBeam : pal.riftA,
          1
        );
      }

      if (dT >= 1.0) {
        this._dissolved = true;
        this._physicsSettled = true;
        this.mesh.visible = false;
        return;
      }
    }

    const airTumble = this.grounded ? 0 : Math.sin(this._deathElapsed * 6.8) * 0.24;
    this.tiltGroup.rotation.x = fallCurve * 1.44 + spasm;
    this.tiltGroup.rotation.z = Math.sin(t * Math.PI) * 0.20 + airTumble;
    this.tiltGroup.position.set(0, Math.min(1, fallCurve) * 0.24 * dissolveScale, 0);
    this.tiltGroup.scale.set(
      Math.max(0.01, squashXZ * dissolveScale),
      Math.max(0.01, squashY * dissolveScale),
      Math.max(0.01, squashXZ * dissolveScale)
    );

    // Outer petals tear off on impact (shrink swiftly as the 12 loose 3D petals fly outward!)
    const wiltProgress = Math.min(1.0, this._deathElapsed * 1.55);
    const outerTear = Math.max(0.01, 1.0 - Math.min(1.0, this._deathElapsed * 4.5));
    const curlInner = THREE.MathUtils.lerp(0.45, -0.52, wiltProgress);

    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i];
      p.outer.scale.set(outerTear, outerTear, outerTear * 0.38);
      p.outer.visible = outerTear > 0.04;
      p.inner.rotation.x = curlInner + spasm * 2.0;
    }

    this.petalMat.color.lerpColors(this._petalAliveCol, this._wiltPetalCol, wiltProgress);
    this.innerPetalMat.color.lerpColors(this._innerAliveCol, this._wiltPetalCol, wiltProgress);
    this.stemMat.color.lerpColors(this._stemAliveCol, this._wiltStemCol, wiltProgress);
    this.leafMat.color.lerpColors(this._leafAliveCol, this._wiltStemCol, wiltProgress);

    if (this._defeatCause === 'solar' && wiltProgress < 0.75) {
      this.innerPetalMat.emissive.copy(this._scorchEmissiveCol);
      this.innerPetalMat.emissiveIntensity = (1 - wiltProgress / 0.75) * 1.8;
    } else {
      this.innerPetalMat.emissiveIntensity = Math.max(0.02, (1 - wiltProgress) * 0.35);
    }

    const flicker = this._impactFlash > 0.05 ? (Math.sin(time * 60) > 0 ? this._impactFlash * 2.5 : 0.1) : 0.04;
    this.eyeMat.color.lerp(this._deadEyeCol, Math.min(1, dt * 6));
    this.eyeMat.emissive.lerp(this._deadEyeCol, Math.min(1, dt * 6));
    this.eyeMat.emissiveIntensity = flicker;

    // Animate 12 Detached Fluttering 3D Petals
    this._updateFlyingPetals(dt, effDt, time, dissolveScale);

    // Dual Expanding Kill Shockwave Rings
    if (this._impactFlash > 0.01) {
      const p = 1 - this._impactFlash;
      this.impactRing.visible = true;
      this.impactRing.position.y = 0.85 - p * 0.45;
      this.impactRing.scale.setScalar(0.8 + p * 4.2);

      this.impactRingTilt.visible = true;
      this.impactRingTilt.position.y = 0.92;
      this.impactRingTilt.scale.setScalar(0.6 + p * 3.4);

      this.impactRingMat.opacity = this._impactFlash * 0.86;
    } else {
      this.impactRing.visible = false;
      this.impactRingTilt.visible = false;
    }
  }

  update(dt, world, time = 0) {
    if (!this._glbAttached && world.assets) this._tryAttachGlb(world.assets);
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (this.tipped || this.disabled) {
      this._updateDefeatedAnimation(dt, world, time);
      return;
    }

    // Keep solid collision box active while the plant is alive
    this._syncLiveCollider();
    if (!this._colliderRegistered) {
      world.physics.setDynamicColliders(this, [this._colliderEntry], this.zoneId);
      this._colliderRegistered = true;
    }

    if (this._checkFloorRiftDrop(world)) return;
    if (this._checkObjectCrush(world)) return;

    this._eyePos.set(this.position.x, this.position.y + 0.98, this.position.z);
    const timeScale = typeof world.getTimeScaleAt === 'function'
      ? world.getTimeScaleAt(this._eyePos)
      : 1.0;
    const effDt = dt * timeScale;
    const pal = this._lastPalette || getActivePalette('default');

    const isScorching = this._scorchHitThisFrame;
    this._scorchHitThisFrame = false;
    if (!isScorching && this.scorchTimer > 0) {
      this.scorchTimer = Math.max(0, this.scorchTimer - dt * 1.4);
    }

    this._shotRecoil = Math.max(0, this._shotRecoil - dt * 5.8);

    const scorchRatio = Math.min(1, this.scorchTimer / 0.38);
    if (isScorching) {
      this.tiltGroup.rotation.z = Math.sin(time * 62) * 0.14 * (0.4 + scorchRatio);
      this.tiltGroup.rotation.x = Math.cos(time * 54) * 0.11 * (0.4 + scorchRatio);
      this.petalMat.emissive.copy(this._scorchEmissiveCol);
      this.petalMat.emissiveIntensity = 0.4 + scorchRatio * 1.9;
    } else {
      const sway = Math.sin(time * 1.9 * timeScale + this.position.x) * 0.032;
      this.tiltGroup.rotation.z += (sway - this.tiltGroup.rotation.z) * Math.min(1, dt * 8);
      this.tiltGroup.rotation.x += (-this._shotRecoil * 0.16 - this.tiltGroup.rotation.x) * Math.min(1, dt * 14);
      this.petalMat.emissive.setHex(0x1a060e);
      this.petalMat.emissiveIntensity = 0.35;
    }

    const p = world.player.position;
    this._targetPos.set(p.x, p.y + 1.18, p.z);
    this._toPlayer.subVectors(this._targetPos, this._eyePos);
    const dist = this._toPlayer.length();

    let canSeePlayer = false;
    if (dist > 0.35 && dist < BLOOM_SIGHT_RANGE && !isInsideWayshrineSanctuary(p, world)) {
      this._toPlayerFlat.set(this._toPlayer.x, 0, this._toPlayer.z).normalize();
      const coneDot = this._toPlayerFlat.dot(this.facingDir);
      if (coneDot > 0.42) {
        this._tmpDir.copy(this._toPlayer).multiplyScalar(1 / dist);
        this._raycaster.set(this._eyePos, this._tmpDir);
        this._raycaster.far = dist - 0.25;
        const geoHits = this._raycaster.intersectObjects(world.physics.getAllLaserMeshes(), false);
        if (geoHits.length === 0 && !this._isBlockedByRelicOrPrism(this._eyePos, this._tmpDir, dist, world)) {
          canSeePlayer = true;
        }
      }
    }

    if (!canSeePlayer) {
      this.state = 'idle';
      this._lockTimer = Math.max(0, this._lockTimer - effDt * 2.2);
      this._stillHintTimer = 0;

      const sweepYaw = this.baseYaw + Math.sin(time * 0.85 * timeScale) * 0.26;
      this.currentYaw += (sweepYaw - this.currentYaw) * Math.min(1, effDt * 3.5);
      this.headPivot.rotation.y = this.currentYaw;
      this.headPivot.position.set(0, 0.98 + Math.sin(time * 2.4 * timeScale) * 0.014, 0);

      for (let i = 0; i < this.petals.length; i++) {
        const pt = this.petals[i];
        const idleBreath = 0.56 + Math.sin(time * 2.2 * timeScale + pt.phase) * 0.06 + (isScorching ? Math.sin(time * 48 + pt.phase) * 0.22 : 0);
        pt.outer.rotation.x += (idleBreath - pt.outer.rotation.x) * Math.min(1, dt * 8);
      }

      this.eyeMat.color.setHex(pal.bloomScan);
      this.eyeMat.emissive.setHex(pal.bloomScan);
      this.eyeMat.emissiveIntensity = 1.1;
      this.beamMesh.visible = false;
      return;
    }

    const desiredYaw = Math.atan2(this._toPlayer.x, this._toPlayer.z);
    let yawDiff = desiredYaw - this.currentYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.currentYaw += yawDiff * Math.min(1, effDt * 6.5);
    this.headPivot.rotation.y = this.currentYaw;

    const playerMoving = (world.player.motionSpeed ?? 0) > PHYSICS.BLOOM_MOTION_THRESHOLD;

    if (playerMoving) {
      if (this.state === 'idle') {
        world.audio.play('bloom_alert');
      }
      this._lockTimer += effDt;
      this._stillHintTimer = 0;

      if (this._lockTimer >= 0.28) {
        this.state = 'firing';
        this._fireCooldown -= effDt;
        if (this._fireCooldown <= 0) {
          this._fireCooldown = 0.24;
          this._shotRecoil = 1.0;
          world.audio.play('bloom_shot');
          if (typeof world.player.takeDamage === 'function') {
            world.player.takeDamage(16, world, 'bloom');
          }
          world.spawnBurst(this._targetPos, pal.bloomFire, 6);
        }
      } else {
        this.state = 'tracking';
      }
    } else {
      this.state = 'tracking';
      this._lockTimer = Math.max(0, this._lockTimer - effDt * 3.0);
      this._stillHintTimer += dt;
      if (this._stillHintTimer > 1.25 && typeof world.triggerReactiveLine === 'function') {
        world.triggerReactiveLine('react_bloom_freeze');
      }
    }

    const isFiring = this.state === 'firing';
    const activeHex = isFiring ? pal.bloomFire : pal.bloomScan;

    this.eyeMat.color.setHex(activeHex);
    this.eyeMat.emissive.setHex(activeHex);
    this.eyeMat.emissiveIntensity = isFiring ? (2.8 + this._shotRecoil * 1.4) : 1.75;

    const kickBack = this._shotRecoil * 0.11;
    this.headPivot.position.set(
      -Math.sin(this.currentYaw) * kickBack,
      0.98 + this._shotRecoil * 0.04,
      -Math.cos(this.currentYaw) * kickBack
    );

    const petalFlare = (isFiring ? 0.94 : 0.66) + this._shotRecoil * 0.28;
    for (let i = 0; i < this.petals.length; i++) {
      const pt = this.petals[i];
      const twitch = isScorching ? Math.sin(time * 52 + pt.phase) * 0.24 : 0;
      pt.outer.rotation.x += (petalFlare + twitch - pt.outer.rotation.x) * Math.min(1, dt * 12);
    }

    this.beamMat.color.setHex(activeHex);
    this.beamMat.opacity = isFiring ? 0.85 : 0.36;
    this._tmpDir.copy(this._toPlayer).multiplyScalar(1 / dist);
    this.beamMesh.position.set(
      (this._eyePos.x + this._targetPos.x) * 0.5 - this.position.x,
      (this._eyePos.y + this._targetPos.y) * 0.5 - this.position.y,
      (this._eyePos.z + this._targetPos.z) * 0.5 - this.position.z
    );
    this.beamMesh.quaternion.setFromUnitVectors(this._upAxis, this._tmpDir);
    const bThick = isFiring ? (2.0 + this._shotRecoil * 1.2) : 1.0;
    this.beamMesh.scale.set(bThick, dist, bThick);
    this.beamMesh.visible = true;
  }
}

// -----------------------------------------------------------------------------
// 2. SUNBEAM BRIDGE — Rift-Routed Solid Light Walkway & Axis-Aware Aegis Shield
// -----------------------------------------------------------------------------
export class SunbeamBridge extends Entity {
  constructor(origin, direction, width = 3.0) {
    super(origin);
    this.direction = direction.clone().normalize();
    this.width = width;
    this.thickness = 0.2;
    this.zoneId = null;
    this._lastPalette = null;

    this._raycaster = new THREE.Raycaster();
    this._segOrigin = new THREE.Vector3();
    this._segDir = new THREE.Vector3();
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();

    this._activeColliders = [];
    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();

    const housing = new THREE.Group();
    housing.position.copy(this.position);
    housing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.direction);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x9b8252,
      roughness: 0.3,
      metalness: 0.84,
    });
    this.stripMat = new THREE.MeshBasicMaterial({ color: COLORS.BRIDGE });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(this.width + 0.32, 0.34, 0.26), bronzeMat);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(this.width, 0.14, 0.3), this.stripMat);
    housing.add(frame, slit);
    this.mesh.add(housing);

    this.bridgeMat = new THREE.MeshStandardMaterial({
      color: COLORS.BRIDGE,
      emissive: COLORS.BRIDGE,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.64,
      roughness: 0.14,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });

    const unitGeo = new THREE.BoxGeometry(1, 1, 1);
    this.segments = [];
    for (let i = 0; i < MAX_BRIDGE_SEGMENTS; i++) {
      const segMesh = new THREE.Mesh(unitGeo, this.bridgeMat);
      segMesh.visible = false;
      this.mesh.add(segMesh);

      this.segments.push({
        mesh: segMesh,
        collider: {
          box: new THREE.Box3(),
          mesh: segMesh,
          zoneId: null,
          solid: true,
          riftable: false,
          portalable: false,
          isGlass: false,
          isHazard: false,
          isBridge: true,
          delta: null,
        },
      });
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.stripMat.color.setHex(palette.sunbeam);
    this.bridgeMat.color.setHex(palette.sunbeam);
    this.bridgeMat.emissive.setHex(palette.sunbeam);
  }

  _raycastRift(origin, dir, rift, maxDist) {
    const denom = dir.dot(rift.normal);
    if (denom >= -0.05) return null;
    const t = this._tmpA.subVectors(rift.position, origin).dot(rift.normal) / denom;
    if (t <= 0.05 || t >= maxDist) return null;

    this._tmpB.copy(origin).addScaledVector(dir, t).sub(rift.position);
    const u = Math.abs(this._tmpB.dot(rift.right));
    const v = Math.abs(this._tmpB.dot(rift.up));
    if (u <= PHYSICS.RIFT_HALF_W * 0.96 && v <= PHYSICS.RIFT_HALF_H * 0.96) {
      return t;
    }
    return null;
  }

  _pickVerticalShieldAxisZ(world, origin, exitRift) {
    let nearestBloom = null;
    let nearestDistSq = 22.0 * 22.0;

    if (world.turrets) {
      for (let i = 0; i < world.turrets.length; i++) {
        const b = world.turrets[i];
        if (b.tipped || b.disabled) continue;
        if (this.zoneId !== null && b.zoneId !== this.zoneId) continue;
        const dx = b.position.x - origin.x;
        const dz = b.position.z - origin.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < nearestDistSq) {
          nearestDistSq = dSq;
          nearestBloom = b;
        }
      }
    }

    if (nearestBloom) {
      return Math.abs(nearestBloom.position.x - origin.x) > Math.abs(nearestBloom.position.z - origin.z);
    }

    if (exitRift && typeof exitRift.placedYaw === 'number') {
      return Math.abs(Math.sin(exitRift.placedYaw)) > Math.abs(Math.cos(exitRift.placedYaw));
    }

    return false;
  }

  update(dt, world, time = 0) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    this.bridgeMat.emissiveIntensity = 0.85 + Math.sin(time * 4.2) * 0.14;

    world.physics.setDynamicColliders(this, [], this.zoneId);
    this._activeColliders.length = 0;

    for (let i = 0; i < MAX_BRIDGE_SEGMENTS; i++) {
      this.segments[i].mesh.visible = false;
    }

    const rayMeshes = world.physics.getAllRaycastMeshes();
    const riftA = world.primaryRift;
    const riftB = world.secondaryRift;
    const linked = Boolean(riftA && riftB);

    this._segOrigin.copy(this.position).addScaledVector(this.direction, 0.18);
    this._segDir.copy(this.direction);
    let activeExitRift = null;

    for (let s = 0; s < MAX_BRIDGE_SEGMENTS; s++) {
      let bestDist = 48.0;
      let hitRift = null;
      let exitRift = null;

      this._raycaster.set(this._segOrigin, this._segDir);
      this._raycaster.far = bestDist;
      const hits = this._raycaster.intersectObjects(rayMeshes, false);
      if (hits.length > 0 && hits[0].distance < bestDist) {
        bestDist = hits[0].distance;
      }

      if (linked) {
        const tA = this._raycastRift(this._segOrigin, this._segDir, riftA, bestDist + 0.18);
        if (tA !== null && tA < bestDist + 0.18) {
          bestDist = tA;
          hitRift = riftA;
          exitRift = riftB;
        }
        const tB = this._raycastRift(this._segOrigin, this._segDir, riftB, bestDist + 0.18);
        if (tB !== null && tB < bestDist + 0.18) {
          bestDist = tB;
          hitRift = riftB;
          exitRift = riftA;
        }
      }

      if (bestDist < 0.25) break;

      const slot = this.segments[s];
      const segMesh = slot.mesh;

      const isVertical = Math.abs(this._segDir.y) > 0.7;
      let sx;
      let sy;
      let sz;

      if (isVertical) {
        const alignAlongZ = this._pickVerticalShieldAxisZ(world, this._segOrigin, activeExitRift);
        sx = alignAlongZ ? this.thickness : this.width;
        sy = bestDist;
        sz = alignAlongZ ? this.width : this.thickness;
        segMesh.quaternion.identity();
      } else if (Math.abs(this._segDir.x) > Math.abs(this._segDir.z)) {
        sx = bestDist;
        sy = this.thickness;
        sz = this.width;
        segMesh.quaternion.identity();
      } else {
        sx = this.width;
        sy = this.thickness;
        sz = bestDist;
        segMesh.quaternion.identity();
      }

      const cx = this._segOrigin.x + this._segDir.x * bestDist * 0.5;
      const cy = this._segOrigin.y + this._segDir.y * bestDist * 0.5;
      const cz = this._segOrigin.z + this._segDir.z * bestDist * 0.5;

      segMesh.position.set(cx, cy, cz);
      segMesh.scale.set(sx, sy, sz);
      segMesh.visible = true;

      const col = slot.collider;
      col.zoneId = this.zoneId;
      col.box.min.set(cx - sx * 0.5, cy - sy * 0.5, cz - sz * 0.5);
      col.box.max.set(cx + sx * 0.5, cy + sy * 0.5, cz + sz * 0.5);
      this._activeColliders.push(col);

      if (hitRift && exitRift) {
        activeExitRift = exitRift;
        this._segOrigin.copy(exitRift.position).addScaledVector(exitRift.normal, 0.12);
        this._segDir.copy(exitRift.normal).normalize();
        continue;
      }

      break;
    }

    if (this._activeColliders.length > 0) {
      world.physics.setDynamicColliders(this, this._activeColliders, this.zoneId);
    }
  }
}

// -----------------------------------------------------------------------------
// 3. STONE SHUTTLE — Chronos-Scaled Moving Sanctuary Lift
// -----------------------------------------------------------------------------
export class StoneShuttle extends Entity {
  constructor(startPos, endPos, sizeVec3, speed, textures, channelId = null, opts = {}) {
    super(startPos);
    this.startPos = startPos.clone();
    this.endPos = endPos.clone();
    this.size = sizeVec3.clone();
    this.speed = speed;
    this.channelId = channelId;
    this.motionMode = opts.motionMode || 'smooth';
    this.phase = opts.initialPhase || 0;
    this.zoneId = null;

    this._prevPos = startPos.clone();
    this._delta = new THREE.Vector3();
    this._lastPalette = null;
    this._colliderEntry = {
      box: new THREE.Box3(),
      mesh: null,
      zoneId: null,
      solid: true,
      riftable: false,
      portalable: false,
      isGlass: false,
      isHazard: false,
      isBridge: false,
      delta: this._delta,
    };

    this._buildMesh(textures);
    this._syncCollider();
  }

  _buildMesh(textures) {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    const deckMat = textures.get('platform');
    const bronzeMat = textures.get('bronze');

    this.deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(this.size.x, this.size.y, this.size.z),
      deckMat
    );
    this.deckMesh.castShadow = true;
    this.deckMesh.receiveShadow = true;
    this.mesh.add(this.deckMesh);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(this.size.x * 0.92, 0.14, this.size.z * 0.92),
      bronzeMat
    );
    trim.position.y = -this.size.y * 0.5 - 0.06;
    this.mesh.add(trim);

    this.statusMat = new THREE.MeshStandardMaterial({
      color: COLORS.ANTLINE_ON,
      emissive: COLORS.ANTLINE_ON,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(this.size.x * 0.52, 0.08, this.size.z * 0.52),
      this.statusMat
    );
    core.position.y = -this.size.y * 0.5 - 0.14;
    this.mesh.add(core);

    this._colliderEntry.mesh = this.deckMesh;
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
  }

  _syncCollider() {
    const hx = this.size.x * 0.5;
    const hy = this.size.y * 0.5;
    const hz = this.size.z * 0.5;
    this._colliderEntry.box.min.set(this.position.x - hx, this.position.y - hy, this.position.z - hz);
    this._colliderEntry.box.max.set(this.position.x + hx, this.position.y + hy, this.position.z + hz);
  }

  _wouldCrush(world) {
    const hx = this.size.x * 0.5 - 0.02;
    const hz = this.size.z * 0.5 - 0.02;
    const newBottom = this.position.y - this.size.y * 0.5;
    const prevBottom = this._prevPos.y - this.size.y * 0.5;
    const hits = (minX, maxX, minZ, maxZ, top) =>
      maxX > this.position.x - hx && minX < this.position.x + hx &&
      maxZ > this.position.z - hz && minZ < this.position.z + hz &&
      top > newBottom && top <= prevBottom + 0.05;
    const p = world.player;
    if (p && p.position) {
      const w = p.halfW ?? 0.42;
      if (hits(p.position.x - w, p.position.x + w, p.position.z - w, p.position.z + w, p.position.y + (p.height || 1.8))) return true;
    }
    const cubes = world.cubes || [];
    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];
      if (c.held || c.isHeld || typeof c.getBoundingBox !== 'function') continue;
      const b = c.getBoundingBox();
      if (hits(b.min.x, b.max.x, b.min.z, b.max.z, b.max.y)) return true;
    }
    return false;
  }

  update(dt, world) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    const pal = this._lastPalette || getActivePalette('default');
    const powered = !this.channelId || world.isChannelActive(this.channelId, this.zoneId);
    const timeScale = typeof world.getTimeScaleAt === 'function'
      ? world.getTimeScaleAt(this.position)
      : 1.0;

    this._prevPos.copy(this.position);

    if (powered) {
      const prevPhase = this.phase;
      this.phase += dt * this.speed * timeScale;
      let t;
      if (this.motionMode === 'linear') {
        const cyc = ((this.phase % 2.0) + 2.0) % 2.0;
        t = cyc <= 1.0 ? cyc : 2.0 - cyc;
      } else {
        t = (1.0 - Math.cos(this.phase * Math.PI)) * 0.5;
      }
      this.position.lerpVectors(this.startPos, this.endPos, t);
      // Crush safety: a descending shuttle holds still while anything stands underneath it.
      if (this.position.y < this._prevPos.y && this._wouldCrush(world)) {
        this.phase = prevPhase;
        this.position.copy(this._prevPos);
      }
    }

    this._delta.subVectors(this.position, this._prevPos);
    this.mesh.position.copy(this.position);
    this._syncCollider();
    this._colliderEntry.zoneId = this.zoneId;
    world.physics.setDynamicColliders(this, [this._colliderEntry], this.zoneId);

    const glowHex = !powered
      ? pal.conduitOff
      : timeScale < 0.8
        ? pal.chronos
        : pal.conduitOn;
    this.statusMat.color.setHex(glowHex);
    this.statusMat.emissive.setHex(glowHex);
    this.statusMat.emissiveIntensity = powered ? (timeScale < 0.8 ? 2.1 : 1.25) : 0.35;
  }
}

// -----------------------------------------------------------------------------
// 4. RESONANCE PRISM — Leak-Free, Precision-Placeable Refractive Crystal
// -----------------------------------------------------------------------------
export class ResonancePrism extends Entity {
  static _sharedParts = null;
  static _verdigrisMat = null;
  static _stoneMat = null;

  constructor(spawnPos, textures, initialYaw = 0, assets = null) {
    super(spawnPos);
    this.spawnPos = spawnPos.clone();
    this.initialYaw = initialYaw;
    this.yaw = initialYaw;
    this.velocity = new THREE.Vector3();

    this.halfW = 0.42;
    this.height = 0.84;
    this.hitRadius = 0.68;
    this.useGravity = true;
    this.grounded = false;
    this.held = false;
    this.isPrism = true;

    this.portalCooldown = 0;
    this.riftCooldown = 0;
    this.aetherCooldown = 0;
    this.inAether = false;
    this.actualSpeed = 0;
    this.motionSpeed = 0;
    this.zoneId = null;

    this.isLit = false;
    this.litThisFrame = false;
    this._wasLockedOn = false;
    this._lastPalette = null;
    this._glbAttached = false;

    this._bbox = new THREE.Box3();
    this._tmpCenter = new THREE.Vector3();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpBaseDir = new THREE.Vector3();

    this._buildMesh(textures);
    if (assets) this._tryAttachGlb(assets);
  }

  static _getSharedParts() {
    if (ResonancePrism._sharedParts) return ResonancePrism._sharedParts;
    const merge = (parts) => {
      const g = mergeGeometries(parts.map((p) => {
        const n = p.index ? p.toNonIndexed() : p;
        if (n.attributes.uv) n.deleteAttribute('uv');
        return n;
      }));
      g.computeVertexNormals();
      return g;
    };

    // Stone floor disc
    const stone = new THREE.CylinderGeometry(0.42, 0.42, 0.03, 28);
    stone.translate(0, -0.405, 0);

    // Bronze dial base, stepped plinth, neck and yoke (one merged bronze mesh)
    const baseParts = [];
    const dial = new THREE.CylinderGeometry(0.31, 0.335, 0.05, 32);
    dial.translate(0, -0.365, 0);
    baseParts.push(dial);
    const step = new THREE.CylinderGeometry(0.17, 0.22, 0.04, 24);
    step.translate(0, -0.32, 0);
    baseParts.push(step);
    const neck = new THREE.CylinderGeometry(0.035, 0.06, 0.07, 12);
    neck.translate(0, -0.27, 0);
    baseParts.push(neck);
    const yoke = new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10);
    yoke.translate(0, 0.33, 0);
    baseParts.push(yoke);
    const yokeCap = new THREE.SphereGeometry(0.03, 8, 6);
    yokeCap.translate(0, 0.36, 0);
    baseParts.push(yokeCap);
    // Side pivots linking the outer ring to the equator band
    for (const sx of [-1, 1]) {
      const pin = new THREE.CylinderGeometry(0.026, 0.026, 0.07, 10);
      pin.rotateZ(Math.PI * 0.5);
      pin.translate(sx * 0.27, 0, 0);
      baseParts.push(pin);
      const knob = new THREE.CylinderGeometry(0.034, 0.034, 0.03, 12);
      knob.rotateZ(Math.PI * 0.5);
      knob.translate(sx * 0.315, 0, 0);
      baseParts.push(knob);
    }
    // Outer gimbal ring (faces the beam, so the output stays clear) + rivets
    const outer = new THREE.TorusGeometry(0.3, 0.02, 8, 44);
    baseParts.push(outer);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
      for (const sz of [-1, 1]) {
        const rivet = new THREE.SphereGeometry(0.009, 5, 4);
        rivet.translate(Math.cos(a) * 0.3, Math.sin(a) * 0.3, sz * 0.02);
        baseParts.push(rivet);
      }
    }
    // Equator band (open short cylinder) with lens-port collars front and back
    const band = new THREE.CylinderGeometry(0.245, 0.245, 0.05, 40, 1, true);
    baseParts.push(band);
    for (const sz of [-1, 1]) {
      const collar = new THREE.TorusGeometry(0.042, 0.014, 6, 16);
      collar.translate(0, 0, sz * 0.25);
      baseParts.push(collar);
    }
    // Aiming arrow on the -Z output side: shaft + flat arrowhead
    const shaft = new THREE.CylinderGeometry(0.016, 0.016, 0.1, 8);
    shaft.rotateX(Math.PI * 0.5);
    shaft.translate(0, 0, -0.31);
    baseParts.push(shaft);
    const head = new THREE.ConeGeometry(0.075, 0.13, 4);
    head.scale(1, 1, 0.3);
    head.rotateX(-Math.PI * 0.5);
    head.rotateZ(Math.PI * 0.25);
    head.translate(0, 0, -0.42);
    baseParts.push(head);
    const bronze = merge(baseParts);

    // Verdigris accents: dial degree ring + ticks, inner gimbal ring, band trim
    const verdParts = [];
    const dialRing = new THREE.TorusGeometry(0.27, 0.01, 6, 40);
    dialRing.rotateX(Math.PI * 0.5);
    dialRing.translate(0, -0.338, 0);
    verdParts.push(dialRing);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const len = i % 3 === 0 ? 0.035 : 0.018;
      const tick = new THREE.BoxGeometry(0.006, 0.006, len);
      tick.translate(0, 0, 0.3 - len * 0.5);
      tick.rotateY(a);
      tick.translate(0, -0.338, 0);
      verdParts.push(tick);
    }
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.BoxGeometry(0.012, 0.008, 0.1);
      spoke.translate(0, 0, 0.21);
      spoke.rotateY(i * Math.PI * 0.5 + Math.PI * 0.25);
      spoke.translate(0, -0.336, 0);
      verdParts.push(spoke);
    }
    for (const sy of [-1, 1]) {
      const trim = new THREE.TorusGeometry(0.247, 0.006, 4, 40);
      trim.rotateX(Math.PI * 0.5);
      trim.translate(0, sy * 0.025, 0);
      verdParts.push(trim);
    }
    const verdigris = merge(verdParts);

    // Inner gimbal ring (rotates slowly around Y; spins up when lit)
    const inner = new THREE.TorusGeometry(0.215, 0.016, 8, 36);
    inner.rotateY(Math.PI * 0.5);

    // Hexagonal crystal: prism body with pointed caps
    const body = new THREE.CylinderGeometry(0.075, 0.075, 0.2, 6);
    const capTop = new THREE.ConeGeometry(0.075, 0.1, 6);
    capTop.translate(0, 0.15, 0);
    const capBot = new THREE.ConeGeometry(0.075, 0.1, 6);
    capBot.rotateX(Math.PI);
    capBot.translate(0, -0.15, 0);
    const crystal = mergeGeometries([body, capTop, capBot].map((g) => g.toNonIndexed()));
    crystal.computeVertexNormals();

    // Glowing parts: lens glass front/back + rune plates on the arrowhead
    const glowParts = [];
    for (const sz of [-1, 1]) {
      const glass = new THREE.CircleGeometry(0.036, 14);
      if (sz < 0) glass.rotateY(Math.PI);
      glass.translate(0, 0, sz * 0.252);
      glowParts.push(glass);
    }
    for (const sx of [-1, 1]) {
      const rune = new THREE.ConeGeometry(0.05, 0.085, 3);
      rune.scale(1, 1, 0.08);
      rune.rotateX(-Math.PI * 0.5);
      rune.rotateZ(Math.PI * 0.25);
      rune.translate(sx * 0.016, sx * 0.016, -0.415);
      glowParts.push(rune);
    }
    const glow = merge(glowParts);

    ResonancePrism._sharedParts = { stone, bronze, verdigris, inner, crystal, glow };
    return ResonancePrism._sharedParts;
  }

  _buildMesh(textures) {
    this.mesh = new THREE.Group();
    this.proceduralPivot = new THREE.Group();
    this.mesh.add(this.proceduralPivot);

    const parts = ResonancePrism._getSharedParts();
    const bronzeMat = textures.get('bronze');
    const sharedCrystal = textures.get('prismCrystal');

    this.coreMat = sharedCrystal.clone();
    this.coreMat.userData = { ...sharedCrystal.userData, shared: false };

    if (!ResonancePrism._verdigrisMat) {
      ResonancePrism._verdigrisMat = new THREE.MeshStandardMaterial({
        color: 0x4f8f7c,
        roughness: 0.72,
        metalness: 0.35,
      });
      ResonancePrism._verdigrisMat.userData.shared = true;
      ResonancePrism._stoneMat = new THREE.MeshStandardMaterial({
        color: 0x6a675e,
        roughness: 0.92,
        metalness: 0.02,
      });
      ResonancePrism._stoneMat.userData.shared = true;
    }

    const stone = new THREE.Mesh(parts.stone, ResonancePrism._stoneMat);
    stone.receiveShadow = true;

    const frame = new THREE.Mesh(parts.bronze, bronzeMat);
    frame.castShadow = true;
    frame.receiveShadow = true;

    const verdigris = new THREE.Mesh(parts.verdigris, ResonancePrism._verdigrisMat);

    this.innerRing = new THREE.Mesh(parts.inner, ResonancePrism._verdigrisMat);
    this.innerRing.castShadow = true;

    this.crystal = new THREE.Mesh(parts.crystal, this.coreMat);
    this.crystal.castShadow = true;

    this.pointerMat = new THREE.MeshBasicMaterial({ color: COLORS.PRISM, side: THREE.DoubleSide });
    const glow = new THREE.Mesh(parts.glow, this.pointerMat);

    this.proceduralPivot.add(stone, frame, verdigris, this.innerRing, this.crystal, glow);
    this.mesh.position.set(this.position.x, this.position.y + 0.42, this.position.z);
    this.mesh.rotation.y = this.yaw;
  }

  _tryAttachGlb(assets) {
    if (this._glbAttached || !assets?.cloneModel) return;
    const glb = assets.cloneModel('resonance_prism');
    if (glb) {
      this._glbAttached = true;
      this.proceduralPivot.visible = false;
      this.mesh.add(glb);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.coreMat.color.setHex(palette.prism);
    this.coreMat.emissive.setHex(palette.prism);
    this.pointerMat.color.setHex(palette.prism);
  }

  rotateBy(deltaRad, world = null) {
    this.yaw += deltaRad;
    this.mesh.rotation.y = this.yaw;
    if (world?.audio && Math.abs(deltaRad) > 0.08) {
      world.audio.play('prism_rotate');
    }
  }

  placeCleanly(targetPos, yaw, world) {
    this.held = false;
    this.position.copy(targetPos);
    this.velocity.set(0, 0, 0);
    if (typeof yaw === 'number') this.yaw = yaw;
    world.physics.resolveStaticOverlaps(this);
    this.mesh.position.set(this.position.x, this.position.y + 0.42, this.position.z);
    this.mesh.rotation.y = this.yaw;
  }

  getCenter(out = this._tmpCenter) {
    return out.set(this.position.x, this.position.y + 0.42, this.position.z);
  }

  getBoundingBox() {
    const p = this.position;
    return this._bbox.set(
      new THREE.Vector3(p.x - this.halfW, p.y, p.z - this.halfW),
      new THREE.Vector3(p.x + this.halfW, p.y + this.height, p.z + this.halfW)
    );
  }

  notifyBeamHit(world) {
    this.litThisFrame = true;
    if (!this.isLit) {
      this.isLit = true;
      if (world?.audio) world.audio.play('prism_align');
      if (typeof world?.triggerReactiveLine === 'function') {
        world.triggerReactiveLine('react_prism_first');
      }
    }
  }

  getRefractedDir(world, outDir, visitedSet = null) {
    const center = this.getCenter(this._tmpCenter);
    this._tmpBaseDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    outDir.copy(this._tmpBaseDir);

    const snapCos = Math.cos(THREE.MathUtils.degToRad(PHYSICS.PRISM_SNAP_DEG));
    let bestCos = snapCos;
    let locked = false;

    const consider = (pos) => {
      this._tmpVecA.subVectors(pos, center);
      const len = this._tmpVecA.length();
      if (len < 0.65 || len > 52) return;
      this._tmpVecA.multiplyScalar(1 / len);
      const dot = this._tmpBaseDir.dot(this._tmpVecA);
      if (dot > bestCos) {
        bestCos = dot;
        outDir.copy(this._tmpVecA);
        locked = true;
      }
    };

    for (let i = 0; i < world.receivers.length; i++) {
      consider(world.receivers[i].position);
    }
    for (let i = 0; i < world.turrets.length; i++) {
      const b = world.turrets[i];
      if (!b.tipped && !b.disabled) {
        this._tmpVecB.set(b.position.x, b.position.y + 0.96, b.position.z);
        consider(this._tmpVecB);
      }
    }
    if (world.primaryRift && world.secondaryRift) {
      consider(world.primaryRift.position);
      consider(world.secondaryRift.position);
    }
    if (world.prisms) {
      for (let i = 0; i < world.prisms.length; i++) {
        const other = world.prisms[i];
        if (other === this || (visitedSet && visitedSet.has(other))) continue;
        this._tmpVecB.set(other.position.x, other.position.y + 0.42, other.position.z);
        consider(this._tmpVecB);
      }
    }

    if (locked && !this._wasLockedOn && this.litThisFrame && world?.audio) {
      world.audio.play('prism_align');
    }
    this._wasLockedOn = locked;
    return outDir;
  }

  respawn(world) {
    if (world.player && world.player.heldCube === this) {
      world.player.heldCube = null;
    }
    this.held = false;
    world.spawnBurst(this.getCenter(this._tmpCenter), (this._lastPalette || getActivePalette('default')).prism, 14);
    this.position.copy(this.spawnPos);
    this.velocity.set(0, 0, 0);
    this.yaw = this.initialYaw;
    this.grounded = false;
    this.inAether = false;
    this.portalCooldown = 0.25;
    this.riftCooldown = 0.25;
    this.mesh.position.set(this.position.x, this.position.y + 0.42, this.position.z);
    this.mesh.rotation.y = this.yaw;
    world.audio.play('veil_fizzle');
  }

  onHazard(world) {
    this.respawn(world);
  }

  onTeleport(dest, world) {
    world.spawnBurst(this.getCenter(this._tmpCenter), dest.hexColor || COLORS.PRISM, 12);
  }

  onLand(impact, world) {
    if (impact > 4.2) world.audio.play('land');
  }

  update(dt, world, time = 0) {
    if (!this._glbAttached && world.assets) this._tryAttachGlb(world.assets);
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    if (this.riftCooldown > 0) this.riftCooldown = Math.max(0, this.riftCooldown - dt);

    if (!this.held) {
      const timeScale = typeof world.getTimeScaleAt === 'function'
        ? world.getTimeScaleAt(this.getCenter(this._tmpCenter))
        : 1.0;

      world.physics.stepBody(this, dt, world, true, timeScale);

      if (this.grounded) {
        const damp = Math.max(0, 1 - 12.0 * dt * timeScale);
        this.velocity.x *= damp;
        this.velocity.z *= damp;
      }
    }

    this.isLit = this.litThisFrame;
    this.litThisFrame = false;

    this.coreMat.emissiveIntensity = this.isLit
      ? 2.25 + Math.sin(time * 9.0) * 0.3
      : 0.62 + Math.sin(time * 2.6) * 0.12;
    this.crystal.rotation.y += dt * (this.isLit ? 3.2 : 0.75);
    if (this.innerRing) this.innerRing.rotation.y += dt * (this.isLit ? 1.6 : 0.3);

    this.mesh.position.set(this.position.x, this.position.y + 0.42, this.position.z);
    this.mesh.rotation.y = this.yaw;
  }
}

// -----------------------------------------------------------------------------
// 5. CHRONOS DOME — Localized 0.25x Time-Dilation Sanctuary Field
// -----------------------------------------------------------------------------
export class ChronosDome extends Entity {
  constructor(centerPos, radius = 5.5, channelId = null, opts = {}) {
    super(centerPos);
    this._opts = opts;
    this.radius = radius;
    this.radiusSq = radius * radius;
    this.channelId = channelId;
    this.isActive = !channelId;
    this.timeScale = this.isActive ? PHYSICS.CHRONOS_TIME_SCALE : 1.0;
    this.zoneId = null;

    this._activeBlend = this.isActive ? 1.0 : 0.0;
    this._playerInside = false;
    this._lastPalette = null;
    this._buildMesh();
  }

  _buildMesh() {
    // Concept sheet "Slow-Motion Arena": iridescent chrono-blob membrane, frozen debris and
    // motes, a runic floor ring and four Sanctuary anchor monoliths (field generators).
    // Dormant: monoliths dim, no membrane. Active: the membrane swells out from the centre.
    const r = this.radius;
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    const pal = getActivePalette('default');
    this.shellMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(pal.chronos) },
        uCyan: { value: new THREE.Color(CHRONOS_CYAN) },
        uActive: { value: this._activeBlend },
        uWobble: { value: r * 0.035 },
        uRadius: { value: r },
      },
      vertexShader: CHRONOS_VERTEX,
      fragmentShader: CHRONOS_FRAGMENT,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.shell = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), this.shellMat);
    this.mesh.add(this.shell);

    // Frozen debris + chronal motes, slowly turning inside the field
    this.suspension = new THREE.Group();
    const rand = chronosRand(this.position.x * 3.1 + this.position.z * 7.7 + r);
    const parts = buildChronalSuspension(this.suspension, rand, { debris: 12, motes: 70 }, (rr, out) => {
      const u = rr() * 2 - 1;
      const th = rr() * Math.PI * 2;
      const rad = r * 0.82 * Math.cbrt(0.15 + rr() * 0.85);
      const s = Math.sqrt(1 - u * u);
      out.set(Math.cos(th) * s * rad, Math.abs(u) * rad * 0.9 + 0.3, Math.sin(th) * s * rad);
    }, CHRONOS_CYAN);
    this.moteMat = parts.moteMat;
    this.mesh.add(this.suspension);

    // Runic floor rings on the field's equator plane
    this.ringMat = new THREE.MeshBasicMaterial({
      color: CHRONOS_CYAN,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.groundRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 64), this.ringMat);
    this.groundRing.rotation.x = Math.PI * 0.5;
    this.groundRing.position.y = 0.06;
    this.innerRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.035, 6, 48), this.ringMat);
    this.innerRing.rotation.x = Math.PI * 0.5;
    this.innerRing.position.y = 0.06;
    this.mesh.add(this.groundRing, this.innerRing);

    // Four anchor monoliths just outside the membrane
    if (!ChronosDome._monolithGeo) {
      const shaft = new THREE.CylinderGeometry(0.2, 0.32, 2.0, 4, 1);
      shaft.rotateY(Math.PI * 0.25);
      shaft.translate(0, 1.0, 0);
      const cap = new THREE.ConeGeometry(0.22, 0.45, 4);
      cap.rotateY(Math.PI * 0.25);
      cap.translate(0, 2.22, 0);
      const foot = new THREE.BoxGeometry(0.7, 0.24, 0.7);
      foot.translate(0, 0.12, 0);
      ChronosDome._monolithGeo = mergeGeometries([shaft.toNonIndexed(), cap.toNonIndexed(), foot.toNonIndexed()], false);
      ChronosDome._runeFaceGeo = new THREE.PlaneGeometry(0.26, 1.3);
      ChronosDome._runeFaceGeo.translate(0, 1.05, 0);
    }
    this.monolithRuneMat = new THREE.MeshBasicMaterial({
      color: CHRONOS_CYAN,
      map: getMonolithRuneTexture(),
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.monoliths = new THREE.Group();
    const stoneMat = getStoneMaterial();
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI * 0.25 + (i * Math.PI) / 2;
      const m = new THREE.Group();
      m.position.set(Math.cos(ang) * r * 1.04, 0, Math.sin(ang) * r * 1.04);
      m.rotation.y = -ang - Math.PI * 0.5;
      const body = new THREE.Mesh(ChronosDome._monolithGeo, stoneMat);
      body.castShadow = true;
      const face = new THREE.Mesh(ChronosDome._runeFaceGeo, this.monolithRuneMat);
      face.position.z = 0.24;
      m.add(body, face);
      this.monoliths.add(m);
    }
    this.mesh.add(this.monoliths);
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.shellMat.uniforms.uColor.value.setHex(palette.chronos);
  }

  containsPoint(pos) {
    if (!this.isActive) return false;
    const dx = pos.x - this.position.x;
    const dy = pos.y - this.position.y;
    const dz = pos.z - this.position.z;
    return dx * dx + dy * dy + dz * dz <= this.radiusSq;
  }

  _updateActivation(world) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }
    const nextActive = !this.channelId || world.isChannelActive(this.channelId, this.zoneId);
    if (nextActive !== this.isActive) {
      this.isActive = nextActive;
      this.timeScale = this.isActive ? PHYSICS.CHRONOS_TIME_SCALE : 1.0;
      world.audio.play(this.isActive ? 'chronos_enter' : 'chronos_exit');
    }
  }

  _updatePlayerInside(world) {
    const pInside = this.containsPoint(world.player.position);
    if (pInside !== this._playerInside) {
      this._playerInside = pInside;
      world.audio.play(pInside ? 'chronos_enter' : 'chronos_exit');
      if (pInside && typeof world.triggerReactiveLine === 'function') {
        world.triggerReactiveLine('react_chronos_first');
      }
    }
  }

  /** Stands each anchor monolith on the highest static floor below it (once). */
  _settleMonoliths(world) {
    this._monolithsSettled = true;
    const colliders = world.physics?.colliders;
    if (!colliders) return;
    const p = this.position;
    for (const m of this.monoliths.children) {
      const x = p.x + m.position.x;
      const z = p.z + m.position.z;
      let best = -Infinity;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c.solid || c.isHazard || (c.zoneId != null && this.zoneId != null && c.zoneId !== this.zoneId)) continue;
        const b = c.box;
        if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) continue;
        const top = b.max.y;
        if (top <= p.y + 0.4 && top >= p.y - this.radius && top > best) best = top;
      }
      if (best > -Infinity) m.position.y = best - p.y;
      else m.visible = false; // nothing to stand on: hide rather than float
    }
  }

  update(dt, world, time = 0) {
    this._updateActivation(world);
    if (!this._monolithsSettled) this._settleMonoliths(world);

    const targetBlend = this.isActive ? 1.0 : 0.0;
    this._activeBlend += (targetBlend - this._activeBlend) * Math.min(1, dt * 3.2);
    const b = this._activeBlend;
    const visible = b > 0.02;

    this.shellMat.uniforms.uTime.value = time;
    this.shellMat.uniforms.uActive.value = b;
    this.shell.visible = visible;
    this.suspension.visible = visible;
    // Field expansion: the membrane swells out of the floor ring
    const grow = 1 - Math.pow(1 - b, 3);
    this.shell.scale.setScalar(0.3 + 0.7 * grow);
    this.suspension.scale.setScalar(0.3 + 0.7 * grow);
    this.moteMat.opacity = 0.85 * b;
    this.ringMat.opacity = 0.18 + 0.45 * b;
    this.monolithRuneMat.opacity = 0.22 + 0.78 * b + (visible ? Math.sin(time * 2.1) * 0.08 * b : 0);

    if (visible) {
      // Everything inside drifts at slow-motion speed
      this.suspension.rotation.y += dt * 0.05;
      this.innerRing.rotation.z -= dt * 0.08;
    }

    this._updatePlayerInside(world);
  }
}

/**
 * Concept sheet "Slow-Motion Field Tunnel": a pure translucent golden-amber energy conduit
 * (no physical frame). Same time-slowing behaviour as a Chronos Dome, but inside a tube.
 * Axis runs along local Z by default; `yaw` turns it around Y.
 */
export class ChronosTunnel extends ChronosDome {
  constructor(centerPos, length = 12, radius = 3, channelId = null, yaw = 0) {
    super(centerPos, radius, channelId, { length, yaw });
  }

  _buildMesh() {
    const { length = 12, yaw = 0 } = this._opts || {};
    this.length = length;
    this.yaw = yaw;
    this._axis = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this._tmp = new THREE.Vector3();
    const r = this.radius;

    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = yaw;

    this.shellMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(CHRONOS_AMBER) },
        uActive: { value: this._activeBlend },
        uRadius: { value: r },
        uLength: { value: length },
      },
      vertexShader: CHRONOS_TUNNEL_VERTEX,
      fragmentShader: CHRONOS_TUNNEL_FRAGMENT,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tube = new THREE.CylinderGeometry(r, r, length, 36, Math.max(8, Math.round(length * 2)), true);
    this.shell = new THREE.Mesh(tube, this.shellMat);
    this.shell.rotation.x = Math.PI * 0.5; // cylinder Y axis -> local Z
    this.mesh.add(this.shell);

    // Thickened intake rims at both ends
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffc860,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rimGeo = new THREE.TorusGeometry(r * 1.08, 0.09, 6, 48);
    this.groundRing = new THREE.Mesh(rimGeo, this.ringMat);
    this.groundRing.position.z = length * 0.5;
    this.innerRing = new THREE.Mesh(rimGeo, this.ringMat);
    this.innerRing.position.z = -length * 0.5;
    this.mesh.add(this.groundRing, this.innerRing);

    this.suspension = new THREE.Group();
    const rand = chronosRand(this.position.x * 5.3 + this.position.z * 2.9 + length);
    const parts = buildChronalSuspension(this.suspension, rand, { debris: 8, motes: 90 }, (rr, out) => {
      const th = rr() * Math.PI * 2;
      const rad = r * 0.9 * Math.sqrt(rr());
      out.set(Math.cos(th) * rad, Math.sin(th) * rad, (rr() - 0.5) * length * 0.95);
    }, 0xffc35a);
    this.moteMat = parts.moteMat;
    this.mesh.add(this.suspension);

    // No monoliths for the tunnel; keep the fields the base update touches.
    this.monolithRuneMat = { opacity: 0 };
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette; // amber is fixed; it reads in every colour-blind palette
  }

  containsPoint(pos) {
    if (!this.isActive) return false;
    const d = this._tmp.subVectors(pos, this.position);
    const along = d.dot(this._axis);
    if (Math.abs(along) > this.length * 0.5) return false;
    const radSq = d.lengthSq() - along * along;
    return radSq <= this.radiusSq;
  }

  update(dt, world, time = 0) {
    this._updateActivation(world);
    const targetBlend = this.isActive ? 1.0 : 0.0;
    this._activeBlend += (targetBlend - this._activeBlend) * Math.min(1, dt * 3.2);
    const b = this._activeBlend;
    const visible = b > 0.02;
    this.shellMat.uniforms.uTime.value = time;
    this.shellMat.uniforms.uActive.value = b;
    this.shell.visible = visible;
    this.suspension.visible = visible;
    this.groundRing.visible = this.innerRing.visible = visible;
    this.moteMat.opacity = 0.9 * b;
    this.ringMat.opacity = 0.5 * b;
    if (visible) {
      this.suspension.rotation.z += dt * 0.04;
      const pulse = 1 + Math.sin(time * 0.9) * 0.025;
      this.groundRing.scale.setScalar(pulse);
      this.innerRing.scale.setScalar(2 - pulse);
    }
    this._updatePlayerInside(world);
  }
}

// -----------------------------------------------------------------------------
// 6. AETHER CURRENT — Solid-Clipped, Rift-Routed Emerald-Gold Wind Stream
// -----------------------------------------------------------------------------
export class AetherCurrent extends Entity {
  constructor(origin, direction, radius = 1.65, opts = {}) {
    super(origin);
    this.direction = direction.clone().normalize();
    this.radius = radius;
    this.channelId = opts.channelId || null;
    this.speed = opts.speed || PHYSICS.AETHER_STREAM_SPEED;
    this.maxLength = opts.maxLength || 44.0;
    this.routedMaxLength = opts.routedMaxLength || 44.0;
    this.isActive = !this.channelId;
    this.zoneId = null;
    this._lastPalette = null;

    this._raycaster = new THREE.Raycaster();
    this._segOrigin = new THREE.Vector3();
    this._segDir = new THREE.Vector3();
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._bodyCenter = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    this.activeSegmentCount = 0;
    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();

    const emitterGroup = new THREE.Group();
    emitterGroup.position.copy(this.position);
    emitterGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.direction);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x9b8252,
      roughness: 0.3,
      metalness: 0.82,
    });
    this.emitterRing = new THREE.Mesh(new THREE.TorusGeometry(this.radius * 0.65, 0.08, 8, 24), bronzeMat);
    emitterGroup.add(this.emitterRing);
    this.mesh.add(emitterGroup);

    const pal = getActivePalette('default');
    const tubeGeo = new THREE.CylinderGeometry(this.radius, this.radius, 1.0, 18, 1, true);

    this.segments = [];
    for (let i = 0; i < MAX_AETHER_SEGMENTS; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(pal.aether) },
          uLength: { value: 10.0 },
        },
        vertexShader: AETHER_VERTEX,
        fragmentShader: AETHER_FRAGMENT,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const tube = new THREE.Mesh(tubeGeo, mat);
      tube.visible = false;
      this.mesh.add(tube);

      this.segments.push({
        mesh: tube,
        mat,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        length: 0,
      });
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    for (let i = 0; i < this.segments.length; i++) {
      this.segments[i].mat.uniforms.uColor.value.setHex(palette.aether);
    }
  }

  _raycastRift(origin, dir, rift, maxDist) {
    const denom = dir.dot(rift.normal);
    if (denom >= -0.05) return null;
    const t = this._tmpA.subVectors(rift.position, origin).dot(rift.normal) / denom;
    if (t <= 0.05 || t >= maxDist) return null;

    this._tmpB.copy(origin).addScaledVector(dir, t).sub(rift.position);
    const u = Math.abs(this._tmpB.dot(rift.right));
    const v = Math.abs(this._tmpB.dot(rift.up));
    if (u <= PHYSICS.RIFT_HALF_W * 1.1 && v <= PHYSICS.RIFT_HALF_H * 1.1) {
      return t;
    }
    return null;
  }

  sampleBody(body, outSample) {
    if (!this.isActive || this.activeSegmentCount === 0) return false;

    const p = body.position;
    this._bodyCenter.set(p.x, p.y + body.height * 0.5, p.z);
    const hitRad = this.radius + body.halfW * 0.45;
    const hitRadSq = hitRad * hitRad;

    // Check the downstream (rifted) legs first: a stream folded through rifts can cross its own
    // earlier leg, and a rider at the crossing must keep going the way the rift sent them
    // instead of being pulled back into the upstream leg and round the loop forever.
    for (let i = this.activeSegmentCount - 1; i >= 0; i--) {
      const seg = this.segments[i];
      this._tmpA.subVectors(this._bodyCenter, seg.start);
      const along = this._tmpA.dot(seg.dir);
      if (along < -0.35 || along > seg.length + 0.25) continue;
      // A sideways stream that runs into a wall (an arrival monolith) sets its rider down there
      // instead of pinning them against the stone until they jump out in front of the Blooms.
      // Vertical geysers keep carrying, so you can still hop off at the top.
      if (seg.endsAtWall && Math.abs(seg.dir.y) < 0.5 && along > seg.length - AETHER_WALL_RELEASE) continue;

      this._tmpB.copy(seg.start).addScaledVector(seg.dir, along);
      const radialDx = this._tmpB.x - this._bodyCenter.x;
      const radialDy = this._tmpB.y - this._bodyCenter.y;
      const radialDz = this._tmpB.z - this._bodyCenter.z;
      const radialSq = radialDx * radialDx + radialDy * radialDy + radialDz * radialDz;

      if (radialSq <= hitRadSq) {
        outSample.active = true;
        outSample.dir.copy(seg.dir);
        outSample.centerOffset.set(radialDx, radialDy, radialDz);
        outSample.speed = this.speed;
        outSample.stream = this;
        return true;
      }
    }
    return false;
  }

  update(dt, world, time = 0) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    this.isActive = !this.channelId || world.isChannelActive(this.channelId, this.zoneId);
    this.activeSegmentCount = 0;

    for (let i = 0; i < MAX_AETHER_SEGMENTS; i++) {
      this.segments[i].mesh.visible = false;
    }

    this.emitterRing.rotation.z += dt * (this.isActive ? 2.4 : 0.35);
    if (!this.isActive) return;

    const rayMeshes = world.physics.getAllLaserMeshes();
    const riftA = world.primaryRift;
    const riftB = world.secondaryRift;
    const linked = Boolean(riftA && riftB);

    this._segOrigin.copy(this.position).addScaledVector(this.direction, 0.15);
    this._segDir.copy(this.direction);

    for (let s = 0; s < MAX_AETHER_SEGMENTS; s++) {
      let bestDist = s === 0 ? this.maxLength : this.routedMaxLength;
      let hitRift = null;
      let exitRift = null;

      this._raycaster.set(this._segOrigin, this._segDir);
      this._raycaster.far = bestDist;
      const hits = this._raycaster.intersectObjects(rayMeshes, false);
      let hitWall = false;
      if (hits.length > 0 && hits[0].distance < bestDist) {
        bestDist = hits[0].distance;
        hitWall = true;
      }

      if (linked) {
        const tA = this._raycastRift(this._segOrigin, this._segDir, riftA, bestDist + 0.2);
        if (tA !== null && tA < bestDist + 0.2) {
          bestDist = tA;
          hitRift = riftA;
          exitRift = riftB;
          hitWall = false;
        }
        const tB = this._raycastRift(this._segOrigin, this._segDir, riftB, bestDist + 0.2);
        if (tB !== null && tB < bestDist + 0.2) {
          bestDist = tB;
          hitRift = riftB;
          exitRift = riftA;
          hitWall = false;
        }
      }

      if (bestDist < 0.3) break;

      const seg = this.segments[s];
      seg.start.copy(this._segOrigin);
      seg.dir.copy(this._segDir);
      seg.length = bestDist;
      seg.endsAtWall = hitWall;

      seg.mesh.position.copy(this._segOrigin).addScaledVector(this._segDir, bestDist * 0.5);
      seg.mesh.quaternion.setFromUnitVectors(this._upAxis, this._segDir);
      seg.mesh.scale.set(1, bestDist, 1);
      seg.mat.uniforms.uTime.value = time;
      seg.mat.uniforms.uLength.value = bestDist;
      seg.mesh.visible = true;
      this.activeSegmentCount += 1;

      if (hitRift && exitRift) {
        this._segOrigin.copy(exitRift.position).addScaledVector(exitRift.normal, 0.14);
        this._segDir.copy(exitRift.normal).normalize();
        continue;
      }

      break;
    }
  }
}