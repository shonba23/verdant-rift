import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Entity } from './Entity.js';
import {
  getStoneMaterial,
  getVerdigrisMaterial,
  getWoodMaterial,
  getRuneGlowMaterial,
  getPlateTopTextures,
  getSoftDotTexture,
  applyBoxProjectionUVs,
} from '../core/ConceptKit.js';
import { PHYSICS, COLORS, getActivePalette } from '../core/Constants.js';

/**
 * Verdant Rift v6.4 — IP-Clean Sanctuary World Entities.
 *  - Live Colorblind Palette sync via lightweight reference check (`world.activePalette`)
 *    so switching palettes in Settings updates every spawned Pedestal, Conduit, Solar Beam,
 *    Receiver, Purge Veil, and Gate immediately without reloading the zone.
 *  - Seamless opt-in `.glb` drop-in hooks (`runic_relic`, `wayshrine`, `lore_monolith`)
 *    via `AssetManager` with sculpted procedural fallbacks.
 *  - Strictly live / momentary `SunstonePedestal` and non-latching `SanctuaryGate` defaults
 *    with doorway anti-crush push safety and solid collider re-lock.
 *  - Zero per-frame heap allocations in hot update loops and pooled Solar Beam ray-tracing.
 */

// -----------------------------------------------------------------------------
// 1. RUNIC RELIC — Carryable Carved Sanctuary Artifact
// -----------------------------------------------------------------------------
export class RunicRelic extends Entity {
  constructor(spawnPos, textures, assets = null) {
    super(spawnPos);
    this.spawnPos = spawnPos.clone();
    this.velocity = new THREE.Vector3();
    this.halfW = 0.42;
    this.height = 0.84;
    this.useGravity = true;
    this.grounded = false;
    this.held = false;
    this.isPrism = false;

    this.portalCooldown = 0;
    this.riftCooldown = 0;
    this.aetherCooldown = 0;
    this.inAether = false;
    this.actualSpeed = 0;
    this.motionSpeed = 0;
    this.zoneId = null;

    this._bbox = new THREE.Box3();
    this._bboxMin = new THREE.Vector3();
    this._bboxMax = new THREE.Vector3();
    this._tmpCenter = new THREE.Vector3();
    this._lastPalette = null;
    this._glbAttached = false;
    this._pulsePhase = Math.random() * Math.PI * 2;

    this._buildMesh(textures);
    if (assets) this._tryAttachGlb(assets);
  }

  _buildMesh(textures) {
    this.mesh = new THREE.Group();
    this.proceduralPivot = new THREE.Group();
    this.mesh.add(this.proceduralPivot);

    const cubeMat = textures.get('cube');
    const bronzeMat = textures.get('bronze');

    // Carved stone relic core
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.76), cubeMat);
    body.castShadow = true;
    body.receiveShadow = true;
    this.proceduralPivot.add(body);

    // Sculpted beveled bronze corner brackets (8 corners)
    const cornerGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const offsets = [-0.31, 0.31];
    for (let ix = 0; ix < 2; ix++) {
      for (let iy = 0; iy < 2; iy++) {
        for (let iz = 0; iz < 2; iz++) {
          const cap = new THREE.Mesh(cornerGeo, bronzeMat);
          cap.position.set(offsets[ix], offsets[iy], offsets[iz]);
          cap.castShadow = true;
          this.proceduralPivot.add(cap);
        }
      }
    }

    // Recessed glowing sanctuary rune band wrapping the relic
    this.glowMat = new THREE.MeshStandardMaterial({
      color: COLORS.GREEN,
      emissive: COLORS.GREEN,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.1,
    });

    const bandH = new THREE.Mesh(new THREE.BoxGeometry(0.81, 0.08, 0.81), this.glowMat);
    const bandV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.81, 0.81), this.glowMat);
    this.proceduralPivot.add(bandH, bandV);

    this.mesh.position.set(this.position.x, this.position.y + 0.42, this.position.z);
  }

  _tryAttachGlb(assets) {
    if (this._glbAttached || !assets?.cloneModel) return;
    const glb = assets.cloneModel('runic_relic');
    if (glb) {
      this._glbAttached = true;
      this.proceduralPivot.visible = false;
      this.mesh.add(glb);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    if (this.glowMat) {
      this.glowMat.color.setHex(palette.riftA);
      this.glowMat.emissive.setHex(palette.riftA);
    }
  }

  getCenter(out = this._tmpCenter) {
    return out.set(this.position.x, this.position.y + this.height * 0.5, this.position.z);
  }

  getBoundingBox() {
    const p = this.position;
    this._bboxMin.set(p.x - this.halfW, p.y, p.z - this.halfW);
    this._bboxMax.set(p.x + this.halfW, p.y + this.height, p.z + this.halfW);
    return this._bbox.set(this._bboxMin, this._bboxMax);
  }

  respawn(world) {
    if (world.player && world.player.heldCube === this) {
      world.player.heldCube = null;
    }
    this.held = false;
    world.spawnBurst(this.getCenter(this._tmpCenter), this._lastPalette?.riftA ?? COLORS.GREEN, 14);
    this.position.copy(this.spawnPos);
    this.velocity.set(0, 0, 0);
    this.grounded = false;
    this.inAether = false;
    this.portalCooldown = 0.25;
    this.riftCooldown = 0.25;
    this.mesh.position.set(this.position.x, this.position.y + 0.42, this.position.z);
    world.audio.play('veil_fizzle');
  }

  onHazard(world) {
    this.respawn(world);
  }

  onTeleport(dest, world) {
    world.spawnBurst(this.getCenter(this._tmpCenter), dest.hexColor || COLORS.GREEN, 10);
  }

  onLand(impact, world) {
    if (impact > 4.2) world.audio.play('land');
  }

  update(dt, world) {
    if (!this._glbAttached && world.assets) this._tryAttachGlb(world.assets);
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    if (this.riftCooldown > 0) this.riftCooldown = Math.max(0, this.riftCooldown - dt);

    this._pulsePhase += dt * (this.held ? 5.2 : 2.2);
    if (this.glowMat) {
      this.glowMat.emissiveIntensity = (this.held ? 1.85 : 1.15) + Math.sin(this._pulsePhase) * 0.28;
    }

    if (!this.held) {
      const timeScale = typeof world.getTimeScaleAt === 'function'
        ? world.getTimeScaleAt(this.getCenter(this._tmpCenter))
        : 1.0;

      world.physics.stepBody(this, dt, world, true, timeScale);

      if (this.grounded) {
        const damp = Math.max(0, 1 - 10.5 * dt * timeScale);
        this.velocity.x *= damp;
        this.velocity.z *= damp;
      }
    }

    this.mesh.position.set(this.position.x, this.position.y + 0.42, this.position.z);
  }
}

// -----------------------------------------------------------------------------
// 2. SUNSTONE PEDESTAL — Strictly Live / Momentary Weight-Activated Channel Switch
// -----------------------------------------------------------------------------
// Floor button (pressure plate) geometry, shared by every pedestal.
const FLOOR_BUTTON_CORE_Y = 0.07; // core centre; top sits 0.08 m above the housing when idle
const FLOOR_BUTTON_TRAVEL = 0.1;
const FLOOR_BUTTON_WELL_MAT = new THREE.MeshStandardMaterial({ color: 0x1c1d1a, roughness: 0.9, metalness: 0.2 });
let floorButtonGeo = null;
function getFloorButtonGeometry() {
  if (floorButtonGeo) return floorButtonGeo;
  const flat = (g, y) => { g.rotateX(Math.PI * 0.5); g.translate(0, y, 0); return g; };
  // Square stone tile with a round opening for the plate
  const shape = new THREE.Shape();
  shape.moveTo(-0.96, -0.96);
  shape.lineTo(0.96, -0.96);
  shape.lineTo(0.96, 0.96);
  shape.lineTo(-0.96, 0.96);
  shape.lineTo(-0.96, -0.96);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.86, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const tile = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 32 });
  tile.rotateX(-Math.PI * 0.5);
  applyBoxProjectionUVs(tile, 2.0);
  const well = new THREE.CylinderGeometry(0.86, 0.86, 0.01, 40);
  well.translate(0, 0.005, 0);

  // Bronze housing: outer collar, coil band, retention ring, six riveted clamps
  const parts = [
    flat(new THREE.TorusGeometry(0.9, 0.06, 8, 48), 0.055),
    flat(new THREE.TorusGeometry(0.8, 0.028, 6, 48), 0.04),
    flat(new THREE.TorusGeometry(0.74, 0.04, 8, 48), 0.06),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const clamp = new THREE.BoxGeometry(0.17, 0.07, 0.36);
    clamp.translate(0, 0.075, 0.84);
    clamp.rotateY(a);
    const rivet = new THREE.CylinderGeometry(0.028, 0.028, 0.03, 8);
    rivet.translate(0, 0.12, 0.92);
    rivet.rotateY(a);
    parts.push(clamp, rivet);
  }
  const housing = mergeGeometries(parts.map((g) => g.toNonIndexed()), false);

  const core = new THREE.CylinderGeometry(0.7, 0.72, 0.1, 40);
  const statusRing = new THREE.TorusGeometry(0.715, 0.016, 6, 48);
  const glow = new THREE.PlaneGeometry(1.7, 1.7);
  floorButtonGeo = { tile, well, housing, core, statusRing, glow };
  return floorButtonGeo;
}

export class SunstonePedestal extends Entity {
  constructor(position, channelId, opts = {}) {
    super(position);
    this.channelId = channelId;
    this.wingFlag = opts.wingFlag || null;
    this.isActive = false;
    this.latched = false;
    this.pressAnim = 0;
    this.zoneId = null;
    this._lastPalette = null;
    this._burstPos = new THREE.Vector3();

    this._buildMesh();
  }

  _buildMesh() {
    // Concept sheet "Floor Buttons": 2 m stone tile, 1.4 m bronze-housed runic plate,
    // glowing core, 0.08 m proud when idle and 0.10 m of press travel.
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);
    const geo = getFloorButtonGeometry();

    const tile = new THREE.Mesh(geo.tile, getStoneMaterial());
    tile.receiveShadow = true;
    const well = new THREE.Mesh(geo.well, FLOOR_BUTTON_WELL_MAT);
    const housing = new THREE.Mesh(geo.housing, getVerdigrisMaterial());
    housing.castShadow = false;
    housing.receiveShadow = true;
    this.mesh.add(tile, well, housing);

    // Moving runic core plate (palette-tinted glow)
    const top = getPlateTopTextures();
    this.plateMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: top.map,
      emissive: COLORS.ANTLINE_OFF,
      emissiveMap: top.emissiveMap,
      emissiveIntensity: 0.6,
      roughness: 0.8,
      metalness: 0.05,
    });
    this.plate = new THREE.Mesh(geo.core, this.plateMat);
    this.plate.position.y = FLOOR_BUTTON_CORE_Y;
    this.plate.receiveShadow = true;
    this.mesh.add(this.plate);

    // Status channel ring inside the retention ring
    this.ringMat = new THREE.MeshBasicMaterial({ color: COLORS.YELLOW });
    this.ring = new THREE.Mesh(geo.statusRing, this.ringMat);
    this.ring.rotation.x = Math.PI * 0.5;
    this.ring.position.y = 0.062;
    this.mesh.add(this.ring);

    // Soft light bloom over the core while pressed
    this.glowMat = new THREE.MeshBasicMaterial({
      color: COLORS.YELLOW,
      map: getSoftDotTexture(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glow = new THREE.Mesh(geo.glow, this.glowMat);
    this.glow.rotation.x = -Math.PI * 0.5;
    this.glow.position.y = 0.09;
    this.glow.visible = false;
    this.mesh.add(this.glow);
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this._refreshColors();
  }

  _refreshColors() {
    const pal = this._lastPalette || getActivePalette('default');
    const col = this.isActive ? pal.conduitOn : pal.riftB;
    const plateCol = this.isActive ? pal.conduitOn : pal.conduitOff;
    this.plateMat.emissive.setHex(plateCol);
    this.plateMat.emissiveIntensity = this.isActive ? 2.4 : 0.7;
    this.ringMat.color.setHex(col);
    this.glowMat.color.setHex(plateCol);
  }

  _bodyPresses(body, world) {
    if (!body || body.held) return false;
    // Strictly ignore any Relic or Prism currently held in RiftHand
    if (world?.player && world.player.heldCube === body) return false;
    const dx = body.position.x - this.position.x;
    const dz = body.position.z - this.position.z;
    if (dx * dx + dz * dz > 1.18 * 1.18) return false;
    const dy = body.position.y - this.position.y;
    return dy >= -0.25 && dy <= 0.65;
  }

  update(dt, world) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    // Only Chapter VIII persistent Cathedral Wing flags latch; all standard pedestals are live/momentary
    if (this.wingFlag && world.isWingFlagSet(this.wingFlag)) {
      this.latched = true;
    }

    let pressed = Boolean(this.wingFlag && this.latched);
    if (!pressed && this._bodyPresses(world.player, world)) {
      pressed = true;
    }
    if (!pressed) {
      for (let i = 0; i < world.cubes.length; i++) {
        if (this._bodyPresses(world.cubes[i], world)) {
          pressed = true;
          break;
        }
      }
    }
    if (!pressed && world.prisms) {
      for (let i = 0; i < world.prisms.length; i++) {
        if (this._bodyPresses(world.prisms[i], world)) {
          pressed = true;
          break;
        }
      }
    }

    if (pressed !== this.isActive) {
      this.isActive = pressed;
      this._refreshColors();
      if (this.isActive) {
        world.audio.play('pedestal_on');
        this._burstPos.set(this.position.x, this.position.y + 0.35, this.position.z);
        world.spawnBurst(
          this._burstPos,
          (this._lastPalette || getActivePalette('default')).conduitOn,
          14
        );
        if (this.wingFlag && !this.latched) {
          this.latched = true;
          world.setWingFlag(this.wingFlag);
        }
      } else {
        world.audio.play('pedestal_off');
      }
    }

    const targetPress = this.isActive ? 1.0 : 0.0;
    this.pressAnim += (targetPress - this.pressAnim) * Math.min(1, dt * 14.0);
    this.plate.position.y = FLOOR_BUTTON_CORE_Y - this.pressAnim * FLOOR_BUTTON_TRAVEL;
    this.glowMat.opacity = this.pressAnim * 0.55;
    this.glow.visible = this.pressAnim > 0.02;
  }
}

// -----------------------------------------------------------------------------
// 3. WINDSTONE SIGIL — Directional Arcane Updraft Pad
// -----------------------------------------------------------------------------
export class WindstoneSigil extends Entity {
  constructor(position, launchVel) {
    super(position);
    this.launchVel = launchVel.clone();
    this.cooldown = 0;
    this.pulseAnim = 0;
    this.zoneId = null;
    this._lastPalette = null;
    this._burstPos = new THREE.Vector3();
    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x324036,
      roughness: 0.65,
      metalness: 0.25,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xa48a55,
      roughness: 0.32,
      metalness: 0.8,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.26, 0.14, 8), stoneMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    this.mesh.add(base);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.055, 8, 24), bronzeMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.14;
    this.mesh.add(rim);

    this.sigilMat = new THREE.MeshBasicMaterial({
      color: COLORS.AETHER,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    this.ringInner = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.68, 24), this.sigilMat);
    this.ringInner.rotation.x = -Math.PI * 0.5;
    this.ringInner.position.y = 0.155;
    this.mesh.add(this.ringInner);

    // Directional wind chevron pointing toward horizontal launch heading
    const horizLen = Math.hypot(this.launchVel.x, this.launchVel.z);
    if (horizLen > 0.2) {
      const yaw = Math.atan2(this.launchVel.x, this.launchVel.z);
      const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 3), this.sigilMat);
      chevron.rotation.x = Math.PI * 0.5;
      chevron.position.set(0, 0.17, 0.12);
      const arrowGroup = new THREE.Group();
      arrowGroup.rotation.y = yaw;
      arrowGroup.add(chevron);
      this.mesh.add(arrowGroup);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    if (this.sigilMat) this.sigilMat.color.setHex(palette.aether);
  }

  _tryLaunch(body, world) {
    if (!body || body.held) return false;
    const dx = body.position.x - this.position.x;
    const dz = body.position.z - this.position.z;
    if (dx * dx + dz * dz > 1.05 * 1.05) return false;
    const dy = body.position.y - this.position.y;
    if (dy < -0.2 || dy > 0.58) return false;

    body.velocity.copy(this.launchVel);
    body.position.y = this.position.y + 0.22;
    body.grounded = false;
    this.cooldown = 0.32;
    this.pulseAnim = 1.0;

    world.audio.play('windstone');
    this._burstPos.set(this.position.x, this.position.y + 0.4, this.position.z);
    world.spawnBurst(
      this._burstPos,
      (this._lastPalette || getActivePalette('default')).aether,
      16
    );
    return true;
  }

  update(dt, world) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.pulseAnim > 0) this.pulseAnim = Math.max(0, this.pulseAnim - dt * 3.2);

    this.ringInner.position.y = 0.155 + this.pulseAnim * 0.45;
    this.ringInner.scale.setScalar(1.0 + this.pulseAnim * 0.35);

    if (this.cooldown > 0) return;

    if (this._tryLaunch(world.player, world)) return;
    for (let i = 0; i < world.cubes.length; i++) {
      if (this._tryLaunch(world.cubes[i], world)) return;
    }
    if (world.prisms) {
      for (let i = 0; i < world.prisms.length; i++) {
        if (this._tryLaunch(world.prisms[i], world)) return;
      }
    }
  }
}

// -----------------------------------------------------------------------------
// 4. SOLAR EMITTER — Pooled Multi-Bounce Rift & Resonance Prism Beam
// -----------------------------------------------------------------------------
const MAX_BEAM_SEGMENTS = 10;

export class SolarEmitter extends Entity {
  constructor(position, direction) {
    super(position);
    this.direction = direction.clone().normalize();
    this.zoneId = null;
    this._lastPalette = null;

    this._raycaster = new THREE.Raycaster();
    this._ray = new THREE.Ray();
    this._segOrigin = new THREE.Vector3();
    this._segDir = new THREE.Vector3();
    this._segEnd = new THREE.Vector3();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpCenter = new THREE.Vector3();
    this._tmpRefractDir = new THREE.Vector3();
    this._tmpMat = new THREE.Matrix4();
    this._rotYPi = new THREE.Matrix4().makeRotationY(Math.PI);
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this._hitSphere = new THREE.Sphere();
    this._hitPt = new THREE.Vector3();
    this._visitedPrisms = new Set();

    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();

    const housing = new THREE.Group();
    housing.position.copy(this.position);
    housing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.direction);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x8d7548,
      roughness: 0.32,
      metalness: 0.82,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x26312a,
      roughness: 0.6,
      metalness: 0.4,
    });
    this.lensMat = new THREE.MeshBasicMaterial({ color: COLORS.LASER });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.28, 12), darkMat);
    base.rotation.x = Math.PI * 0.5;
    base.position.z = 0.08;
    housing.add(base);

    const nozzle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 18), bronzeMat);
    nozzle.position.z = 0.24;
    housing.add(nozzle);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), this.lensMat);
    lens.position.z = 0.22;
    housing.add(lens);

    this.mesh.add(housing);

    // Pre-allocated beam cylinder & core halo pool (zero per-frame allocations)
    const beamGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.0, 8);
    const haloGeo = new THREE.CylinderGeometry(0.095, 0.095, 1.0, 8);

    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: COLORS.LASER,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.segments = [];
    for (let i = 0; i < MAX_BEAM_SEGMENTS; i++) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(beamGeo, this.beamMat);
      const halo = new THREE.Mesh(haloGeo, this.haloMat);
      group.add(core, halo);
      group.visible = false;
      this.mesh.add(group);
      this.segments.push(group);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.lensMat.color.setHex(palette.solarBeam);
    this.haloMat.color.setHex(palette.solarBeam);
  }

  _raycastRift(origin, dir, rift, maxDist) {
    const denom = dir.dot(rift.normal);
    if (denom >= -0.05) return null;
    const t = this._tmpVecA.subVectors(rift.position, origin).dot(rift.normal) / denom;
    if (t <= 0.05 || t >= maxDist) return null;

    this._tmpVecB.copy(origin).addScaledVector(dir, t).sub(rift.position);
    const u = Math.abs(this._tmpVecB.dot(rift.right));
    const v = Math.abs(this._tmpVecB.dot(rift.up));
    if (u <= PHYSICS.RIFT_HALF_W * 0.94 && v <= PHYSICS.RIFT_HALF_H * 0.94) {
      return t;
    }
    return null;
  }

  _computePrismAutoAim(prismCenter, baseDir, world, outDir) {
    const snapCos = Math.cos(THREE.MathUtils.degToRad(PHYSICS.PRISM_SNAP_DEG));
    let bestCos = snapCos;
    outDir.copy(baseDir).normalize();

    const checkTarget = (pos) => {
      this._tmpVecA.subVectors(pos, prismCenter);
      const len = this._tmpVecA.length();
      if (len < 0.6 || len > 52) return;
      this._tmpVecA.multiplyScalar(1 / len);
      const dot = baseDir.dot(this._tmpVecA);
      if (dot > bestCos) {
        bestCos = dot;
        outDir.copy(this._tmpVecA);
      }
    };

    for (let i = 0; i < world.receivers.length; i++) {
      checkTarget(world.receivers[i].position);
    }
    for (let i = 0; i < world.turrets.length; i++) {
      const b = world.turrets[i];
      if (!b.tipped && !b.disabled) {
        this._tmpVecB.set(b.position.x, b.position.y + 0.96, b.position.z);
        checkTarget(this._tmpVecB);
      }
    }
    if (world.primaryRift && world.secondaryRift) {
      checkTarget(world.primaryRift.position);
      checkTarget(world.secondaryRift.position);
    }
    if (world.prisms) {
      for (let i = 0; i < world.prisms.length; i++) {
        const other = world.prisms[i];
        if (this._visitedPrisms.has(other)) continue;
        this._tmpVecB.set(other.position.x, other.position.y + 0.42, other.position.z);
        checkTarget(this._tmpVecB);
      }
    }
  }

  update(dt, world) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    for (let i = 0; i < MAX_BEAM_SEGMENTS; i++) {
      this.segments[i].visible = false;
    }

    const laserMeshes = world.physics.getAllLaserMeshes();
    const riftA = world.primaryRift || world.greenPortal;
    const riftB = world.secondaryRift || world.yellowPortal;
    const linked = Boolean(riftA && riftB);

    this._segOrigin.copy(this.position).addScaledVector(this.direction, 0.26);
    this._segDir.copy(this.direction);
    this._visitedPrisms.clear();

    for (let segIdx = 0; segIdx < MAX_BEAM_SEGMENTS; segIdx++) {
      const maxRange = 64.0;
      let bestDist = maxRange;
      let hitKind = 'none';
      let hitTarget = null;
      let hitExitRift = null;

      // 1. Static & dynamic opaque geometry (passes cleanly through crystal glass)
      this._raycaster.set(this._segOrigin, this._segDir);
      this._raycaster.far = bestDist;
      const geoHits = this._raycaster.intersectObjects(laserMeshes, false);
      if (geoHits.length > 0 && geoHits[0].distance < bestDist) {
        bestDist = geoHits[0].distance;
        hitKind = 'wall';
      }

      // 2. Runic Relics obstruct Solar Beams
      this._ray.set(this._segOrigin, this._segDir);
      for (let i = 0; i < world.cubes.length; i++) {
        const cube = world.cubes[i];
        const pt = this._ray.intersectBox(cube.getBoundingBox(), this._hitPt);
        if (pt) {
          const d = this._segOrigin.distanceTo(pt);
          if (d > 0.08 && d < bestDist) {
            bestDist = d;
            hitKind = 'cube';
          }
        }
      }

      // 3. Linked Spatial Rifts (forward beam through folded space)
      if (linked) {
        const tA = this._raycastRift(this._segOrigin, this._segDir, riftA, bestDist + 0.14);
        if (tA !== null && tA < bestDist + 0.14) {
          bestDist = tA;
          hitKind = 'rift';
          hitTarget = riftA;
          hitExitRift = riftB;
        }
        const tB = this._raycastRift(this._segOrigin, this._segDir, riftB, bestDist + 0.14);
        if (tB !== null && tB < bestDist + 0.14) {
          bestDist = tB;
          hitKind = 'rift';
          hitTarget = riftB;
          hitExitRift = riftA;
        }
      }

      // 4. Resonance Prisms (carryable refractive crystals with magnetic aim-assist)
      if (world.prisms) {
        for (let i = 0; i < world.prisms.length; i++) {
          const prism = world.prisms[i];
          if (this._visitedPrisms.has(prism)) continue;
          if (typeof prism.getCenter === 'function') prism.getCenter(this._tmpCenter);
          else this._tmpCenter.set(prism.position.x, prism.position.y + 0.42, prism.position.z);

          this._hitSphere.set(this._tmpCenter, prism.hitRadius || 0.68);
          const pt = this._ray.intersectSphere(this._hitSphere, this._hitPt);
          if (pt) {
            const d = this._segOrigin.distanceTo(pt);
            if (d > 0.1 && d < bestDist) {
              bestDist = d;
              hitKind = 'prism';
              hitTarget = prism;
            }
          }
        }
      }

      // 5. Solar Receivers
      for (let i = 0; i < world.receivers.length; i++) {
        const rec = world.receivers[i];
        this._hitSphere.set(rec.position, 0.72);
        const pt = this._ray.intersectSphere(this._hitSphere, this._hitPt);
        if (pt) {
          const d = this._segOrigin.distanceTo(pt);
          if (d < bestDist + 0.25) {
            bestDist = d;
            hitKind = 'receiver';
            hitTarget = rec;
          }
        }
      }

      // 6. Stalker Blooms (Solar Beams wither blooms)
      for (let i = 0; i < world.turrets.length; i++) {
        const bloom = world.turrets[i];
        if (bloom.tipped || bloom.disabled) continue;
        this._tmpCenter.set(bloom.position.x, bloom.position.y + 0.96, bloom.position.z);
        this._hitSphere.set(this._tmpCenter, 0.68);
        const pt = this._ray.intersectSphere(this._hitSphere, this._hitPt);
        if (pt) {
          const d = this._segOrigin.distanceTo(pt);
          if (d < bestDist) {
            bestDist = d;
            hitKind = 'bloom';
            hitTarget = bloom;
          }
        }
      }

      // Render active beam segment cleanly
      const segMesh = this.segments[segIdx];
      this._segEnd.copy(this._segOrigin).addScaledVector(this._segDir, bestDist);
      segMesh.position.addVectors(this._segOrigin, this._segEnd).multiplyScalar(0.5);
      segMesh.quaternion.setFromUnitVectors(this._upAxis, this._segDir);
      segMesh.scale.set(1, Math.max(0.05, bestDist), 1);
      segMesh.visible = true;

      // Resolve terminal or bounce interactions
      if (hitKind === 'receiver' && hitTarget) {
        if (typeof hitTarget.energize === 'function') hitTarget.energize();
        else hitTarget.hitThisFrame = true;
        break;
      }

      if (hitKind === 'bloom' && hitTarget) {
        if (typeof hitTarget.hitBySolarBeam === 'function') hitTarget.hitBySolarBeam(dt, world);
        else if (typeof hitTarget.hitByLaser === 'function') hitTarget.hitByLaser(dt, world);
        else if (typeof hitTarget.tipOver === 'function') hitTarget.tipOver(world);
        break;
      }

      if (hitKind === 'rift' && hitTarget && hitExitRift) {
        this._tmpMat.multiplyMatrices(hitExitRift.rigidMatrix, this._rotYPi);
        this._tmpMat.multiply(hitTarget.rigidMatrixInverse);

        this._segOrigin.copy(this._segEnd).applyMatrix4(this._tmpMat);
        this._segDir.transformDirection(this._tmpMat).normalize();
        this._segOrigin.addScaledVector(hitExitRift.normal, 0.08);
        continue;
      }

      if (hitKind === 'prism' && hitTarget) {
        this._visitedPrisms.add(hitTarget);
        if (typeof hitTarget.notifyBeamHit === 'function') hitTarget.notifyBeamHit(world);
        else {
          hitTarget.litThisFrame = true;
          hitTarget.isLit = true;
        }

        if (typeof hitTarget.getCenter === 'function') hitTarget.getCenter(this._tmpCenter);
        else this._tmpCenter.set(hitTarget.position.x, hitTarget.position.y + 0.42, hitTarget.position.z);

        if (typeof hitTarget.getRefractedDir === 'function') {
          hitTarget.getRefractedDir(world, this._tmpRefractDir, this._visitedPrisms);
        } else {
          const yaw = hitTarget.yaw || 0;
          this._tmpVecB.set(Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
          this._computePrismAutoAim(this._tmpCenter, this._tmpVecB, world, this._tmpRefractDir);
        }

        this._segOrigin.copy(this._tmpCenter).addScaledVector(this._tmpRefractDir, 0.48);
        this._segDir.copy(this._tmpRefractDir);
        continue;
      }

      break;
    }
  }
}

// -----------------------------------------------------------------------------
// 5. SOLAR RECEIVER — Light-Powered Sanctuary Channel Node
// -----------------------------------------------------------------------------
export class SolarReceiver extends Entity {
  constructor(position, normal, channelId, opts = {}) {
    super(position);
    this.normal = normal.clone().normalize();
    this.channelId = channelId;
    this.wingFlag = opts.wingFlag || null;
    this.isActive = false;
    this.latched = false;
    this.hitThisFrame = false;
    this._holdTimer = 0;
    this.zoneId = null;
    this._lastPalette = null;

    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.normal);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x2e3a32,
      roughness: 0.62,
      metalness: 0.3,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x9b8252,
      roughness: 0.3,
      metalness: 0.82,
    });

    const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.24, 12), stoneMat);
    cradle.rotation.x = Math.PI * 0.5;
    cradle.position.z = 0.08;
    this.mesh.add(cradle);

    this.ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 8, 22), bronzeMat);
    this.ringMesh.position.z = 0.22;
    this.mesh.add(this.ringMesh);

    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x44382a,
      emissive: 0x2a1a10,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.2,
    });
    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), this.coreMat);
    this.core.position.z = 0.26;
    this.mesh.add(this.core);
  }

  energize() {
    this.hitThisFrame = true;
    this._holdTimer = 0.14;
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this._refreshVisual();
  }

  _refreshVisual() {
    const pal = this._lastPalette || getActivePalette('default');
    const col = this.isActive ? pal.conduitOn : pal.conduitOff;
    this.coreMat.color.setHex(col);
    this.coreMat.emissive.setHex(col);
    this.coreMat.emissiveIntensity = this.isActive ? 2.1 : 0.32;
  }

  update(dt, world) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (this.wingFlag && world.isWingFlagSet(this.wingFlag)) {
      this.latched = true;
    }

    if (this.hitThisFrame) {
      this._holdTimer = 0.14;
      this.hitThisFrame = false;
    } else if (this._holdTimer > 0) {
      this._holdTimer = Math.max(0, this._holdTimer - dt);
    }

    const nextActive = this.latched || this._holdTimer > 0;
    if (nextActive !== this.isActive) {
      this.isActive = nextActive;
      this._refreshVisual();
      if (this.isActive) {
        world.audio.play('chime');
        world.spawnBurst(
          this.position,
          (this._lastPalette || getActivePalette('default')).conduitOn,
          16
        );
        if (this.wingFlag && !this.latched) {
          this.latched = true;
          world.setWingFlag(this.wingFlag);
        }
      }
    }

    this.core.rotation.z += dt * (this.isActive ? 3.4 : 0.6);
    this.ringMesh.rotation.z -= dt * (this.isActive ? 1.8 : 0.25);
  }
}

// -----------------------------------------------------------------------------
// 6. SANCTUARY GATE — Carved Split Stone Door (Momentary by Default + Anti-Crush)
// -----------------------------------------------------------------------------
export class SanctuaryGate extends Entity {
  constructor(position, requiredChannels = [], opts = {}) {
    super(position);
    this.requiredChannels = Array.isArray(requiredChannels) ? requiredChannels : [];
    this.isExitGate = Boolean(opts.isExitGate);
    this.isGreatSeal = Boolean(opts.isGreatSeal);
    // Strictly momentary (non-latching) by default; only explicitly opt-in progression gates latch
    this.latchOpen = Boolean(opts.latchOpen);

    this.doorW = this.isGreatSeal ? 3.6 : (opts.width || 2.8);
    this.doorH = this.isGreatSeal ? 4.0 : (opts.height || 3.2);
    this._leafW = this.doorW * 0.5;
    this._openTravel = this._leafW + 0.16;

    this.openAnim = 0;
    this.isActive = false;
    this.unlockedOnce = false;
    this.forceClosed = false;
    this.zoneId = null;
    this._lastPalette = null;
    this._colliderRegistered = false;
    this._antiCrushTimer = 0;

    this._colliderEntry = {
      box: new THREE.Box3(
        new THREE.Vector3(position.x - this.doorW * 0.5, position.y, position.z - 0.34),
        new THREE.Vector3(position.x + this.doorW * 0.5, position.y + this.doorH, position.z + 0.34)
      ),
      mesh: null,
      solid: true,
      riftable: false,
      portalable: false,
      isGlass: false,
      isHazard: false,
      zoneId: null,
    };

    // Slightly wider Z-envelope for smooth doorway anti-crush push-out while closing
    this._doorwaySafeBox = new THREE.Box3(
      new THREE.Vector3(position.x - this.doorW * 0.5 + 0.04, position.y - 0.1, position.z - 0.58),
      new THREE.Vector3(position.x + this.doorW * 0.5 - 0.04, position.y + this.doorH, position.z + 0.58)
    );

    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    // Concept sheet "Sanctuary Sliding Doors": stone block frame with bronze bands,
    // top bronze guide rail with roller hangers, two bronze-strapped wooden leaves that
    // slide sideways into the wall, an interlocking central seal and a rune band.
    const W = this.doorW;
    const H = this.doorH;
    const stoneMat = getStoneMaterial();
    const bronzeMat = getVerdigrisMaterial();

    const frameParts = [];
    const bronzeParts = [];
    const box = (list, w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      list.push(g.toNonIndexed());
    };

    // Jambs: stacked ashlar blocks of alternating width
    const jambW = 0.5;
    const blockH = H > 3.6 ? 0.66 : 0.58;
    for (const side of [-1, 1]) {
      let y = 0;
      let k = 0;
      while (y < H + 0.24 - 0.01) {
        const h = Math.min(blockH, H + 0.24 - y);
        const w = k % 2 === 0 ? jambW : jambW + 0.08;
        box(frameParts, w, h - 0.02, 0.8, side * (W * 0.5 + w * 0.5), y + h * 0.5, 0);
        y += h;
        k++;
      }
      // Bronze bands wrapping each jamb
      for (const fy of [0.16, 0.72]) {
        box(bronzeParts, jambW + 0.1, 0.12, 0.84, side * (W * 0.5 + jambW * 0.5), H * fy, 0);
      }
      // Plinth block
      box(frameParts, jambW + 0.22, 0.3, 0.96, side * (W * 0.5 + jambW * 0.5), 0.15, 0);
    }
    // Lintel course + cornice
    box(frameParts, W + jambW * 2 + 0.1, 0.5, 0.86, 0, H + 0.49, 0);
    box(frameParts, W + jambW * 2 + 0.4, 0.22, 1.0, 0, H + 0.85, 0);
    box(bronzeParts, W + jambW * 2 + 0.14, 0.1, 0.9, 0, H + 0.27, 0);
    // Top guide rail (both faces) and bottom runner track + threshold
    for (const fz of [-1, 1]) {
      box(bronzeParts, W + 0.6, 0.09, 0.07, 0, H + 0.1, fz * 0.25);
    }
    box(frameParts, W + 0.2, 0.05, 1.0, 0, 0.025, 0);
    box(bronzeParts, W + 0.2, 0.03, 0.12, 0, 0.065, 0);

    const frame = new THREE.Mesh(applyBoxProjectionUVs(mergeGeometries(frameParts, false), 1.2), stoneMat);
    frame.castShadow = true;
    frame.receiveShadow = true;
    const frameBronze = new THREE.Mesh(mergeGeometries(bronzeParts, false), bronzeMat);
    this.mesh.add(frame, frameBronze);

    // Status keystone crystal set into the lintel
    this.statusMat = new THREE.MeshBasicMaterial({ color: COLORS.YELLOW, side: THREE.DoubleSide });
    this.keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.statusMat);
    this.keystone.position.set(0, H + 0.52, 0.5);
    this.mesh.add(this.keystone);

    this.leftLeaf = this._buildLeaf(-1);
    this.leftLeaf.position.set(-this._leafW * 0.5, H * 0.5, 0);
    this.rightLeaf = this._buildLeaf(1);
    this.rightLeaf.position.set(this._leafW * 0.5, H * 0.5, 0);
    this.mesh.add(this.leftLeaf, this.rightLeaf);

    // Blocking raycast proxy attached cleanly to _colliderEntry
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(this.doorW, this.doorH, 0.38),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(0, this.doorH * 0.5, 0);
    this.mesh.add(proxy);
    this._colliderEntry.mesh = proxy;
  }

  /**
   * One wooden door leaf in its own local space (centre of the leaf at the origin).
   * side = -1 for the left leaf (seal on its +x edge), +1 for the right leaf.
   */
  _buildLeaf(side) {
    const lw = this._leafW;
    const H = this.doorH;
    const inner = -side * lw * 0.5; // x of the edge that meets the other leaf
    const outer = side * lw * 0.5;
    const group = new THREE.Group();

    const slab = new THREE.Mesh(new THREE.BoxGeometry(lw, H, 0.28), getWoodMaterial());
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const parts = [];
    const box = (w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      parts.push(g.toNonIndexed());
    };
    // Edge stiles and horizontal straps (proud on both faces)
    box(0.13, H, 0.32, inner + side * 0.065, 0, 0);
    box(0.13, H, 0.32, outer - side * 0.065, 0, 0);
    for (const fy of [-0.44, -0.12, 0.2, 0.44]) {
      box(lw, 0.13, 0.32, 0, H * fy, 0);
    }
    // Rivets along the straps
    for (const fy of [-0.44, -0.12, 0.2, 0.44]) {
      for (let i = 1; i < 4; i++) {
        const rx = outer - side * (lw * i) / 4;
        for (const fz of [-1, 1]) {
          const r = new THREE.CylinderGeometry(0.03, 0.03, 0.03, 6);
          r.rotateX(Math.PI * 0.5);
          r.translate(rx, H * fy, fz * 0.17);
          parts.push(r.toNonIndexed());
        }
      }
    }
    // Hanger straps up into the guide rail, with roller wheels
    for (const fx of [0.28, 0.72]) {
      const hx = outer - side * lw * fx;
      for (const fz of [-1, 1]) {
        box(0.14, 0.36, 0.05, hx, H * 0.5 + 0.02, fz * 0.18);
        const wheel = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12);
        wheel.rotateX(Math.PI * 0.5);
        wheel.translate(hx, H * 0.5 + 0.12, fz * 0.22);
        parts.push(wheel.toNonIndexed());
      }
    }
    // Half of the interlocking central seal
    const sealR = Math.min(0.62, lw * 0.42);
    const sealY = -H * 0.04;
    const seal = new THREE.CylinderGeometry(sealR, sealR, 0.36, 24, 1, false, 0, Math.PI);
    seal.rotateX(Math.PI * 0.5);
    if (side < 0) seal.rotateZ(Math.PI); // left leaf holds the x <= 0 half
    seal.translate(inner, sealY, 0);
    parts.push(seal.toNonIndexed());
    // Flush pull
    box(0.09, 0.36, 0.3, outer - side * 0.34, -H * 0.12, 0);

    group.add(new THREE.Mesh(mergeGeometries(parts, false), getVerdigrisMaterial()));

    // Glowing seal ring half (palette status colour) on both faces
    const ringGeo = new THREE.RingGeometry(sealR * 0.56, sealR * 0.68, 20, 1,
      side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, Math.PI);
    for (const fz of [-1, 1]) {
      const ring = new THREE.Mesh(ringGeo, this.statusMat);
      ring.position.set(inner, sealY, fz * 0.185);
      group.add(ring);
    }
    // Rune band between the straps
    const runeGeo = new THREE.PlaneGeometry(lw - 0.36, 0.16);
    const runeMat = getRuneGlowMaterial(0x58d8e8);
    for (const fz of [-1, 1]) {
      const band = new THREE.Mesh(runeGeo, runeMat);
      band.position.set(0, H * 0.04 + 0.1, fz * 0.145);
      if (fz < 0) band.rotation.y = Math.PI;
      group.add(band);
    }
    return group;
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.statusMat.color.setHex(this.isActive ? palette.conduitOn : palette.riftB);
  }

  sealShut(world) {
    this.forceClosed = true;
    this.isActive = false;
    this.latchOpen = false;
    this._colliderEntry.solid = true;
    if (world?.audio) world.audio.play('gate_seal');
  }

  /**
   * Gently pushes the player or any loose Relic/Prism out of the closing door plane
   * so nothing can ever get trapped inside the re-locked gate collider.
   *
   * @returns {boolean} True if a body is still overlapping the inner door box
   */
  _applyDoorwayAntiCrush(dt, world) {
    let overlappingInner = false;
    const doorZ = this.position.z;

    const pushBodyClear = (body, halfW) => {
      if (!body || body.held) return;
      const box = typeof body.getBoundingBox === 'function' ? body.getBoundingBox() : null;
      if (!box || !box.intersectsBox(this._doorwaySafeBox)) return;

      const sign = body.position.z >= doorZ ? 1 : -1;
      const clearZ = doorZ + sign * (0.36 + halfW + 0.14);
      const deltaZ = clearZ - body.position.z;
      const maxStep = 5.4 * dt;

      if (Math.abs(deltaZ) <= maxStep) {
        body.position.z = clearZ;
      } else {
        body.position.z += Math.sign(deltaZ) * maxStep;
      }

      if (body.velocity && body.velocity.z * sign < 0) {
        body.velocity.z = 0;
      }

      const updatedBox = typeof body.getBoundingBox === 'function' ? body.getBoundingBox() : null;
      if (updatedBox && updatedBox.intersectsBox(this._colliderEntry.box)) {
        overlappingInner = true;
      }
    };

    if (world.player) {
      pushBodyClear(world.player, PHYSICS.PLAYER_HALF_W || 0.35);
    }
    if (world.cubes) {
      for (let i = 0; i < world.cubes.length; i++) {
        pushBodyClear(world.cubes[i], world.cubes[i].halfW || 0.42);
      }
    }
    if (world.prisms) {
      for (let i = 0; i < world.prisms.length; i++) {
        pushBodyClear(world.prisms[i], world.prisms[i].halfW || 0.42);
      }
    }

    return overlappingInner;
  }

  update(dt, world) {
    const safeDt = Math.min(0.05, Math.max(0, dt));

    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (!this._colliderRegistered) {
      this._colliderRegistered = true;
      this._colliderEntry.zoneId = this.zoneId;
      world.physics.setDynamicColliders(this, [this._colliderEntry], this.zoneId);
    }

    let shouldOpen = false;
    if (!this.forceClosed) {
      if (this.latchOpen && this.unlockedOnce) {
        shouldOpen = true;
      } else if (this.requiredChannels.length === 0) {
        // Proximity-opening gate (Prologue Trial I & II)
        const dist = world.player.position.distanceTo(this.position);
        shouldOpen = dist < 7.2;
      } else {
        shouldOpen = true;
        for (let i = 0; i < this.requiredChannels.length; i++) {
          if (!world.isChannelActive(this.requiredChannels[i], this.zoneId)) {
            shouldOpen = false;
            break;
          }
        }
      }
    }

    if (shouldOpen !== this.isActive) {
      this.isActive = shouldOpen;
      const pal = this._lastPalette || getActivePalette('default');
      this.statusMat.color.setHex(this.isActive ? pal.conduitOn : pal.riftB);

      if (this.isActive) {
        const firstUnlock = !this.unlockedOnce;
        this.unlockedOnce = true;
        this._antiCrushTimer = 0;
        world.audio.play(this.isGreatSeal ? 'great_seal' : 'gate_open');
        if (this.isExitGate && firstUnlock && typeof world.onExitDoorUnlocked === 'function') {
          world.onExitDoorUnlocked(this.zoneId);
        }
      } else {
        this._antiCrushTimer = 0;
        world.audio.play('gate_seal');
      }
    }

    const speed = this.isGreatSeal ? 0.74 : 2.1;
    const target = this.isActive ? 1.0 : 0.0;

    // Anti-crush safety while closing: gently clear doorway and pause collider re-lock briefly
    let doorwayBlocked = false;
    if (!this.isActive && (this.openAnim > 0.005 || !this._colliderEntry.solid)) {
      doorwayBlocked = this._applyDoorwayAntiCrush(safeDt, world);
      if (doorwayBlocked) {
        this._antiCrushTimer += safeDt;
      } else {
        this._antiCrushTimer = 0;
      }
    } else {
      this._antiCrushTimer = 0;
    }

    const holdForAntiCrush = doorwayBlocked && this._antiCrushTimer < 0.55;
    if (this.openAnim < target) {
      this.openAnim = Math.min(target, this.openAnim + safeDt * speed);
    } else if (this.openAnim > target) {
      const nextAnim = Math.max(target, this.openAnim - safeDt * speed * 1.4);
      this.openAnim = holdForAntiCrush ? Math.max(0.32, nextAnim) : nextAnim;
    }

    // Smooth ease-in-out slide
    const eased = this.openAnim * this.openAnim * (3 - 2 * this.openAnim);
    this.leftLeaf.position.x = -this._leafW * 0.5 - eased * this._openTravel;
    this.rightLeaf.position.x = this._leafW * 0.5 + eased * this._openTravel;

    // Re-enable solid collider cleanly once leaves close past threshold and doorway is clear
    this._colliderEntry.solid = eased < 0.78 && !holdForAntiCrush;

    this.keystone.rotation.y += safeDt * (this.isActive ? 2.4 : 0.6);
  }
}

// -----------------------------------------------------------------------------
// 7. LEY CONDUIT — Luminous Floor Energy Channel Line
// -----------------------------------------------------------------------------
export class LeyConduit extends Entity {
  constructor(points, channelId) {
    super(points[0] || new THREE.Vector3());
    this.points = points;
    this.channelId = channelId;
    this.isActive = false;
    this.zoneId = null;
    this._lastPalette = null;
    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mat = new THREE.MeshBasicMaterial({ color: COLORS.ANTLINE_OFF });

    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();

    for (let i = 0; i < this.points.length - 1; i++) {
      const a = this.points[i];
      const b = this.points[i + 1];
      const dist = a.distanceTo(b);
      if (dist < 0.02) continue;

      dir.subVectors(b, a).multiplyScalar(1 / dist);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, dist), this.mat);
      seg.position.addVectors(a, b).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      this.mesh.add(seg);

      // Subtle glowing conduit waypoint pip at segment joints
      if (i > 0) {
        const node = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.032, 6), this.mat);
        node.position.copy(a);
        node.quaternion.setFromUnitVectors(up, up);
        this.mesh.add(node);
      }
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.mat.color.setHex(this.isActive ? palette.conduitOn : palette.conduitOff);
  }

  update(dt, world, time = 0) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    const active = world.isChannelActive(this.channelId, this.zoneId);
    if (active !== this.isActive) {
      this.isActive = active;
      const pal = this._lastPalette || getActivePalette('default');
      this.mat.color.setHex(this.isActive ? pal.conduitOn : pal.conduitOff);
    }

    if (this.isActive) {
      this.mesh.position.y = Math.sin(time * 5.0) * 0.004;
    } else if (this.mesh.position.y !== 0) {
      this.mesh.position.y = 0;
    }
  }
}

// -----------------------------------------------------------------------------
// 8. PURGE VEIL — Rift-Dispelling Sanctuary Mist Curtain
// -----------------------------------------------------------------------------
export class PurgeVeil extends Entity {
  constructor(cx, cy, cz, w, h, d = 0.3, opts = {}) {
    super(new THREE.Vector3(cx, cy, cz));
    this.width = w;
    this.height = h;
    this.depth = d;
    this.isCorridorThreshold = Boolean(opts.isCorridorThreshold);
    this.zoneId = null;
    this._lastPalette = null;
    this._playerInside = false;

    this.box = new THREE.Box3(
      new THREE.Vector3(cx - w * 0.5, cy - h * 0.5, cz - Math.max(0.28, d * 0.5)),
      new THREE.Vector3(cx + w * 0.5, cy + h * 0.5, cz + Math.max(0.28, d * 0.5))
    );

    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    this.veilMat = new THREE.MeshBasicMaterial({
      color: COLORS.FIZZLER,
      transparent: true,
      opacity: this.isCorridorThreshold ? 0.16 : 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.curtain = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), this.veilMat);
    this.mesh.add(this.curtain);

    // Sculpted bronze-stone veil emitter pylons flanking both ends
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x5c503a,
      roughness: 0.42,
      metalness: 0.72,
    });
    const pylonGeo = new THREE.BoxGeometry(0.24, this.height, 0.34);
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.x = side * (this.width * 0.5 - 0.1);
      this.mesh.add(pylon);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this.veilMat.color.setHex(palette.aether);
  }

  update(dt, world, time = 0) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    const baseAlpha = this.isCorridorThreshold ? 0.14 : 0.22;
    this.veilMat.opacity = baseAlpha + Math.sin(time * 4.4) * 0.04;

    // 1. Player crossing the Purge Veil dispels active rifts & vaporizes carried Relics/Prisms
    const playerInside = world.player.getBoundingBox().intersectsBox(this.box);
    if (playerInside && !this._playerInside) {
      const hadRifts = Boolean(world.primaryRift || world.secondaryRift);
      const heldItem = world.player.heldCube;

      if (hadRifts) {
        world.clearRifts(false);
      }
      if (heldItem && typeof heldItem.respawn === 'function') {
        heldItem.respawn(world);
        if (!this.isCorridorThreshold) {
          world.triggerReactiveLine('err_veil', true);
        }
      } else if (hadRifts && !this.isCorridorThreshold) {
        world.triggerReactiveLine('err_veil');
      }
    }
    this._playerInside = playerInside;

    // 2. Loose Relics & Resonance Prisms crossing the Veil return to their spawn plinths
    for (let i = 0; i < world.cubes.length; i++) {
      const cube = world.cubes[i];
      if (!cube.held && cube.getBoundingBox().intersectsBox(this.box)) {
        cube.respawn(world);
      }
    }
    if (world.prisms) {
      for (let i = 0; i < world.prisms.length; i++) {
        const prism = world.prisms[i];
        if (!prism.held && prism.getBoundingBox().intersectsBox(this.box)) {
          prism.respawn(world);
        }
      }
    }
  }
}

// -----------------------------------------------------------------------------
// 9. WAYSHRINE — Physical Journey Checkpoint Beacon
// -----------------------------------------------------------------------------
export class Wayshrine extends Entity {
  constructor(position, opts = {}) {
    super(position);
    this.zoneIndex = opts.zoneIndex ?? 0;
    this.wayshrineId = opts.wayshrineId || `ws_${this.zoneIndex}`;
    this.spawnPos = (opts.spawnPos || position.clone().add(new THREE.Vector3(0, 0.1, 2.0))).clone();
    this.spawnYaw = opts.spawnYaw ?? 0;
    this.activationRadius = opts.activationRadius ?? 3.1;
    this.lit = false;
    this.zoneId = null;
    this._lastPalette = null;
    this._glbAttached = false;
    this._burstPos = new THREE.Vector3();

    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    this.plinthPivot = new THREE.Group();
    this.mesh.add(this.plinthPivot);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x3b483d,
      roughness: 0.7,
      metalness: 0.2,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xa68c56,
      roughness: 0.3,
      metalness: 0.82,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.96, 0.32, 8), stoneMat);
    base.position.y = 0.16;
    base.castShadow = true;
    base.receiveShadow = true;

    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.15, 8), stoneMat);
    column.position.y = 0.88;
    column.castShadow = true;

    const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 20), bronzeMat);
    cradle.rotation.x = Math.PI * 0.5;
    cradle.position.y = 1.5;

    this.plinthPivot.add(base, column, cradle);

    // Floating Beacon Crystal & Orbiting Halo Ring
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: COLORS.YELLOW,
      emissive: COLORS.YELLOW,
      emissiveIntensity: 0.7,
      roughness: 0.14,
      metalness: 0.15,
    });
    this.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), this.crystalMat);
    this.crystal.scale.set(0.85, 1.55, 0.85);
    this._crystalY = 2.02;
    this.crystal.position.y = this._crystalY;
    this.mesh.add(this.crystal);

    this.haloMat = new THREE.MeshBasicMaterial({
      color: COLORS.GREEN,
      transparent: true,
      opacity: 0.52,
    });
    this.haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.026, 8, 28), this.haloMat);
    this.haloRing.position.y = 2.02;
    this.mesh.add(this.haloRing);
  }

  _tryAttachGlb(assets) {
    if (this._glbAttached || !assets?.cloneModel) return;
    const glb = assets.cloneModel('wayshrine');
    if (glb) {
      this._glbAttached = true;
      this.plinthPivot.visible = false;
      this.mesh.add(glb);
      // The Meshy shrine carries its own crystal inside a bronze ring at ~1.69 m.
      // Sit the glowing state crystal over it (slightly larger, so it shows the
      // lit / unlit colour) and let the halo orbit the model's ring.
      this._crystalY = 1.69;
      this.crystal.scale.set(0.75, 1.35, 0.75);
      this.crystal.position.y = this._crystalY;
      this.haloRing.position.y = this._crystalY;
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this._refreshGlow();
  }

  _refreshGlow() {
    const pal = this._lastPalette || getActivePalette('default');
    const col = this.lit ? pal.riftA : pal.riftB;
    this.crystalMat.color.setHex(col);
    this.crystalMat.emissive.setHex(col);
    this.crystalMat.emissiveIntensity = this.lit ? 2.15 : 0.65;
    this.haloMat.color.setHex(col);
    this.haloMat.opacity = this.lit ? 0.85 : 0.34;
  }

  ignite(world, silent = false) {
    const firstIgnition = !this.lit;
    this.lit = true;
    this._refreshGlow();

    if (!silent) {
      this._burstPos.set(this.position.x, this.position.y + 2.0, this.position.z);
      world.spawnBurst(
        this._burstPos,
        (this._lastPalette || getActivePalette('default')).riftA,
        24
      );
      if (typeof world.onWayshrineReached === 'function') {
        world.onWayshrineReached(this, firstIgnition);
      }
    }
  }

  update(dt, world, time = 0) {
    if (!this._glbAttached && world.assets) this._tryAttachGlb(world.assets);
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    this.crystal.rotation.y += dt * (this.lit ? 1.65 : 0.75);
    this.crystal.position.y = this._crystalY + Math.sin(time * 2.4) * (this._glbAttached ? 0.03 : 0.08);
    this.haloRing.rotation.z += dt * (this.lit ? 1.2 : 0.45);
    this.haloRing.rotation.x = 0.42 + Math.sin(time * 1.5) * 0.18;

    if (!this.lit) {
      const dx = world.player.position.x - this.position.x;
      const dz = world.player.position.z - this.position.z;
      const dy = Math.abs(world.player.position.y - this.position.y);
      if (dx * dx + dz * dz <= this.activationRadius * this.activationRadius && dy < 2.4) {
        this.ignite(world, false);
      }
    }
  }
}

// -----------------------------------------------------------------------------
// 10. LORE MONOLITH — Optional Interactive Memory Echo Stele
// -----------------------------------------------------------------------------
export class LoreMonolith extends Entity {
  constructor(position, loreId, yaw = 0) {
    super(position);
    this.loreId = loreId;
    this.yaw = yaw;
    this.discovered = false;
    this.interactRadius = 3.2;
    this.warmRadius = 6.8;
    this.zoneId = null;
    this._lastPalette = null;
    this._glbAttached = false;
    this._warmBlend = 0;
    this._burstPos = new THREE.Vector3();

    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    this.stelePivot = new THREE.Group();
    this.mesh.add(this.stelePivot);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x333f36,
      roughness: 0.68,
      metalness: 0.22,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x9e8452,
      roughness: 0.34,
      metalness: 0.78,
    });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.78), stoneMat);
    plinth.position.y = 0.13;
    plinth.receiveShadow = true;

    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 2.35, 6), stoneMat);
    obelisk.position.y = 1.42;
    obelisk.castShadow = true;
    obelisk.receiveShadow = true;

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 6), bronzeMat);
    cap.position.y = 2.78;

    this.stelePivot.add(plinth, obelisk, cap);

    // Carved luminescent inscription strip + orbiting Memory Halo
    this.glyphMat = new THREE.MeshStandardMaterial({
      color: COLORS.YELLOW,
      emissive: COLORS.YELLOW,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.1,
    });
    this.glyphStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.52, 0.56), this.glyphMat);
    this.glyphStrip.position.y = 1.5;
    this.mesh.add(this.glyphStrip);

    this.haloMat = new THREE.MeshBasicMaterial({
      color: COLORS.YELLOW,
      transparent: true,
      opacity: 0.42,
    });
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.022, 8, 28), this.haloMat);
    this.halo.position.y = 1.85;
    this.mesh.add(this.halo);
  }

  _tryAttachGlb(assets) {
    if (this._glbAttached || !assets?.cloneModel) return;
    const glb = assets.cloneModel('lore_monolith');
    if (glb) {
      this._glbAttached = true;
      this.stelePivot.visible = false;
      this.mesh.add(glb);
      // The Meshy monolith has its own carved rune strip and a bronze ring at ~1.75 m:
      // drop the box strip and let the memory halo circle just outside that ring.
      this.glyphStrip.visible = false;
      this.halo.position.y = 1.75;
      this.halo.scale.setScalar(1.12);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
    this._applyColors();
  }

  _applyColors() {
    const pal = this._lastPalette || getActivePalette('default');
    const hex = this.discovered ? pal.riftA : pal.prism;
    this.glyphMat.color.setHex(hex);
    this.glyphMat.emissive.setHex(hex);
    this.haloMat.color.setHex(hex);
  }

  activate(world) {
    this.discovered = true;
    this._applyColors();
    this._burstPos.set(this.position.x, this.position.y + 1.85, this.position.z);
    world.spawnBurst(
      this._burstPos,
      (this._lastPalette || getActivePalette('default')).prism,
      18
    );
    if (typeof world.onLoreDiscovered === 'function') {
      world.onLoreDiscovered(this.loreId);
    }
  }

  interact(world) {
    this.activate(world);
  }

  update(dt, world, time = 0) {
    if (!this._glbAttached && world.assets) this._tryAttachGlb(world.assets);
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    if (!this.discovered && typeof world.isLoreDiscovered === 'function' && world.isLoreDiscovered(this.loreId)) {
      this.discovered = true;
      this._applyColors();
    }

    const dist = world.player.position.distanceTo(this.position);
    const targetWarm = dist < this.warmRadius ? 1.0 : 0.0;
    this._warmBlend += (targetWarm - this._warmBlend) * Math.min(1, dt * 4.5);

    this.glyphMat.emissiveIntensity = 0.72 + this._warmBlend * 1.45 + Math.sin(time * 2.8) * 0.14;
    this.haloMat.opacity = 0.3 + this._warmBlend * 0.55;
    this.halo.rotation.z += dt * (0.55 + this._warmBlend * 1.35);
    this.halo.rotation.x = 0.5 + Math.sin(time * 1.6) * 0.22;
  }
}

// -----------------------------------------------------------------------------
// 11. RUNE LANTERN — Zero-PointLight Proximity-Reactive Sanctuary Brazier
// -----------------------------------------------------------------------------
export class RuneLantern extends Entity {
  constructor(position, colorHex = COLORS.LANTERN) {
    super(position);
    this.colorHex = colorHex;
    this.zoneId = null;
    this._warmth = 0.35;
    this._phase = Math.random() * Math.PI * 2;
    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x6e5c3e,
      roughness: 0.42,
      metalness: 0.74,
    });

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.78, 6), bronzeMat);
    post.position.y = 0.39;
    this.mesh.add(post);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 6), bronzeMat);
    cap.position.y = 1.05;
    this.mesh.add(cap);

    this.flameMat = new THREE.MeshStandardMaterial({
      color: this.colorHex,
      emissive: this.colorHex,
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });
    this.flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.flameMat);
    this.flame.position.y = 0.88;
    this.mesh.add(this.flame);

    this.auraMat = new THREE.MeshBasicMaterial({
      color: this.colorHex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.aura = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), this.auraMat);
    this.aura.position.y = 0.88;
    this.mesh.add(this.aura);
  }

  update(dt, world, time = 0) {
    const dist = world.player.position.distanceTo(this.position);
    const target = dist < 8.5 ? 1.0 : 0.35;
    this._warmth += (target - this._warmth) * Math.min(1, dt * 3.8);

    const flicker = 0.92 + Math.sin(time * 5.2 + this._phase) * 0.08;
    this.flameMat.emissiveIntensity = (0.65 + this._warmth * 1.75) * flicker;
    this.auraMat.opacity = (0.1 + this._warmth * 0.26) * flicker;
    this.flame.rotation.y += dt * (0.9 + this._warmth * 1.4);
  }
}

// -----------------------------------------------------------------------------
// 12. HEARTWOOD CORE — Chapter VIII 3-Wing Cathedral Grand Finale Altar
// -----------------------------------------------------------------------------
export class HeartwoodCore extends Entity {
  constructor(position, requiredChannels = ['W', 'E', 'N']) {
    super(position);
    this.requiredChannels = requiredChannels;
    this.isReady = false;
    this.awakened = false;
    this.interactRadius = 3.6;
    this.zoneId = null;
    this._lastPalette = null;
    this._readyAnnounced = false;
    this._wingCrystals = [];
    this._burstPos = new THREE.Vector3();
    this._buildMesh();
  }

  _buildMesh() {
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xa68c56,
      roughness: 0.26,
      metalness: 0.86,
    });

    const cradle = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 0.42, 12), bronzeMat);
    cradle.position.y = 0.21;
    this.mesh.add(cradle);

    this.outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.06, 10, 32), bronzeMat);
    this.outerRing.position.y = 1.65;
    this.mesh.add(this.outerRing);

    this.coreMat = new THREE.MeshStandardMaterial({
      color: COLORS.YELLOW,
      emissive: COLORS.YELLOW,
      emissiveIntensity: 0.75,
      roughness: 0.12,
      metalness: 0.2,
    });
    this.seed = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), this.coreMat);
    this.seed.scale.set(0.85, 1.35, 0.85);
    this.seed.position.y = 1.65;
    this.mesh.add(this.seed);

    // 3 Orbiting Wing-Resonance Crystals (one per Cathedral Wing: W, E, N)
    for (let i = 0; i < this.requiredChannels.length; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: COLORS.ANTLINE_OFF,
        emissive: COLORS.ANTLINE_OFF,
        emissiveIntensity: 0.4,
        roughness: 0.16,
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat);
      this.mesh.add(gem);
      this._wingCrystals.push({
        channelId: this.requiredChannels[i],
        mesh: gem,
        mat,
        lit: false,
      });
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this._lastPalette = palette;
  }

  awaken(world) {
    if (!this.isReady || this.awakened) return false;
    this.awakened = true;
    const pal = this._lastPalette || getActivePalette('default');
    this.coreMat.color.setHex(pal.riftA);
    this.coreMat.emissive.setHex(pal.riftA);
    this.coreMat.emissiveIntensity = 3.2;

    this._burstPos.set(this.position.x, this.position.y + 1.8, this.position.z);
    world.spawnBurst(this._burstPos, pal.riftA, 48);
    world.spawnBurst(this._burstPos, pal.riftB, 36);
    if (typeof world.triggerHeartwoodEnding === 'function') {
      world.triggerHeartwoodEnding();
    }
    return true;
  }

  activate(world) {
    return this.awaken(world);
  }

  interact(world) {
    return this.awaken(world);
  }

  update(dt, world, time = 0) {
    if (world.activePalette && world.activePalette !== this._lastPalette) {
      this.setPalette(world.activePalette);
    }

    const pal = this._lastPalette || getActivePalette('default');
    let allLit = true;

    for (let i = 0; i < this._wingCrystals.length; i++) {
      const wc = this._wingCrystals[i];
      wc.lit = world.isChannelActive(wc.channelId, this.zoneId);
      if (!wc.lit) allLit = false;

      const col = wc.lit ? pal.conduitOn : pal.conduitOff;
      wc.mat.color.setHex(col);
      wc.mat.emissive.setHex(col);
      wc.mat.emissiveIntensity = wc.lit ? 2.2 : 0.35;

      const ang = time * (this.isReady ? 1.8 : 0.85) + (i / this._wingCrystals.length) * Math.PI * 2;
      wc.mesh.position.set(
        Math.cos(ang) * 1.15,
        1.65 + Math.sin(time * 2.2 + i) * 0.16,
        Math.sin(ang) * 1.15
      );
      wc.mesh.rotation.y += dt * 2.2;
    }

    this.isReady = allLit;
    if (this.isReady && !this._readyAnnounced) {
      this._readyAnnounced = true;
      world.triggerReactiveLine('react_heartwood_ready');
    }

    const coreCol = this.awakened || this.isReady ? pal.riftA : pal.riftB;
    this.coreMat.color.setHex(coreCol);
    this.coreMat.emissive.setHex(coreCol);
    if (!this.awakened) {
      this.coreMat.emissiveIntensity = this.isReady ? 2.1 + Math.sin(time * 4.0) * 0.4 : 0.75;
    }

    this.seed.rotation.y += dt * (this.awakened ? 4.5 : this.isReady ? 2.0 : 0.7);
    this.seed.position.y = (this.awakened ? 2.45 : 1.65) + Math.sin(time * 2.4) * 0.12;
    this.outerRing.rotation.y -= dt * (this.isReady ? 1.4 : 0.45);
    this.outerRing.rotation.x = 0.35 + Math.sin(time * 1.1) * 0.25;
  }
}