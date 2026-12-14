import * as THREE from 'three';
import { PHYSICS } from './Constants.js';

/**
 * Verdant Rift v6.0 — Deterministic Sub-Stepped 3D AABB Physics Solver (Zero-Allocation).
 * - 100% IP-clean: zero gel pads or Valve mechanics; focused strictly on spatial rifts,
 *   Chronos time-dilation lift carrying, and solid-clipped Aether Current streams.
 * - Zone-tagged static & dynamic colliders (`removeZone(zoneId)`) for stutter-free streaming.
 * - Silky-smooth Chronos Lift carry sync: applies each lift's exact time-scaled per-frame
 *   `col.delta` directly to standing bodies with zero player jitter.
 * - Responsive Aether Current transport: neutralizes gravity, gently centers bodies, allows
 *   lateral WASD/Left-Stick steering, honors Space/A exit-boost cooldown, and resolves full
 *   sub-stepped AABB collisions so streams can never push entities into geometry.
 */
// Largest sideways correction the solver will make in one go (see _resolveHorizontal).
const MAX_SIDE_PUSH = 1.0;

export class PhysicsWorld {
  constructor() {
    this.colliders = [];
    this.dynamicMap = new Map();
    this.dynamicZoneMap = new Map();
    this.raycastMeshes = [];
    this.laserMeshes = [];
    this.lastSubsteps = 4;

    // Pre-allocated scratch buffers (zero per-frame GC allocations)
    this._allCollidersBuf = [];
    this._raycastMeshesBuf = [];
    this._laserMeshesBuf = [];
    this._bodyBox = new THREE.Box3();
    this._probeBox = new THREE.Box3();
    this._testBox = new THREE.Box3();
    this._startPos = new THREE.Vector3();
    this._carriedDelta = new THREE.Vector3();
    this._aetherSample = {
      active: false,
      dir: new THREE.Vector3(),
      centerOffset: new THREE.Vector3(),
      speed: PHYSICS.AETHER_STREAM_SPEED,
      stream: null,
    };
    this._aetherTargetVel = new THREE.Vector3();
    this._aetherLateral = new THREE.Vector3();
    this._candidates = [
      { axis: 'x', d: 0 },
      { axis: 'x', d: 0 },
      { axis: 'y', d: 0 },
      { axis: 'y', d: 0 },
      { axis: 'z', d: 0 },
      { axis: 'z', d: 0 },
    ];
  }

  clear() {
    this.colliders.length = 0;
    this.dynamicMap.clear();
    this.dynamicZoneMap.clear();
    this.raycastMeshes.length = 0;
    this.laserMeshes.length = 0;
  }

  /**
   * Surgically removes all static & dynamic colliders tagged with `zoneId` in-place
   * (zero array allocations) while leaving the active/next zone untouched.
   */
  removeZone(zoneId) {
    if (zoneId === null || zoneId === undefined) return;

    let write = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      const col = this.colliders[i];
      if (col.zoneId !== zoneId) {
        this.colliders[write++] = col;
      }
    }
    this.colliders.length = write;

    this.raycastMeshes.length = 0;
    this.laserMeshes.length = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      const col = this.colliders[i];
      if (col.mesh && col.solid) {
        this.raycastMeshes.push(col.mesh);
        if (!col.isGlass) this.laserMeshes.push(col.mesh);
      }
    }

    for (const [owner, ownerZoneId] of this.dynamicZoneMap.entries()) {
      if (ownerZoneId === zoneId) {
        this.dynamicMap.delete(owner);
        this.dynamicZoneMap.delete(owner);
      }
    }
  }

  setDynamicColliders(owner, entries, zoneId = null) {
    if (!entries || entries.length === 0) {
      this.dynamicMap.delete(owner);
      if (zoneId === null) this.dynamicZoneMap.delete(owner);
    } else {
      this.dynamicMap.set(owner, entries);
      if (zoneId !== null) {
        this.dynamicZoneMap.set(owner, zoneId);
      }
    }
  }

  _allColliders() {
    if (this.dynamicMap.size === 0) return this.colliders;
    const out = this._allCollidersBuf;
    out.length = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      out.push(this.colliders[i]);
    }
    for (const list of this.dynamicMap.values()) {
      for (let i = 0; i < list.length; i++) {
        out.push(list[i]);
      }
    }
    return out;
  }

  getAllRaycastMeshes() {
    if (this.dynamicMap.size === 0) return this.raycastMeshes;
    const out = this._raycastMeshesBuf;
    out.length = 0;
    for (let i = 0; i < this.raycastMeshes.length; i++) {
      out.push(this.raycastMeshes[i]);
    }
    for (const list of this.dynamicMap.values()) {
      for (let i = 0; i < list.length; i++) {
        if (list[i].solid && list[i].mesh) out.push(list[i].mesh);
      }
    }
    return out;
  }

  /** Solid opaque raycast meshes for Solar Beams & Stalker Bloom LOS (ignores crystal glass) */
  getAllLaserMeshes() {
    if (this.dynamicMap.size === 0) return this.laserMeshes;
    const out = this._laserMeshesBuf;
    out.length = 0;
    for (let i = 0; i < this.laserMeshes.length; i++) {
      out.push(this.laserMeshes[i]);
    }
    for (const list of this.dynamicMap.values()) {
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        if (entry.solid && !entry.isGlass && entry.mesh) {
          out.push(entry.mesh);
        }
      }
    }
    return out;
  }

  addBox(cx, cy, cz, sx, sy, sz, mesh, opts = {}) {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const box = new THREE.Box3(
      new THREE.Vector3(cx - hx, cy - hy, cz - hz),
      new THREE.Vector3(cx + hx, cy + hy, cz + hz)
    );

    const zoneId = opts.zoneId !== undefined ? opts.zoneId : null;
    const isRiftable = Boolean(opts.riftable ?? opts.portalable);
    const entry = {
      box,
      mesh,
      zoneId,
      riftable: isRiftable,
      portalable: isRiftable, // [TEMP SHIM — removed in Milestone 6.3]
      isHazard: Boolean(opts.isHazard),
      isGlass: Boolean(opts.isGlass),
      isBridge: Boolean(opts.isBridge),
      solid: opts.solid !== false,
      delta: null,
    };

    if (mesh) {
      mesh.userData.riftable = isRiftable;
      mesh.userData.portalable = isRiftable; // [TEMP SHIM]
      mesh.userData.collider = entry;
      mesh.userData.zoneId = zoneId;
      if (entry.solid) {
        this.raycastMeshes.push(mesh);
        if (!entry.isGlass) this.laserMeshes.push(mesh);
      }
    }

    this.colliders.push(entry);
    return entry;
  }

  /** Used by ZoneBuilder.validateZone() to verify spawn/relic clearance */
  checkBoxOverlap(testBox, ignoreHazard = true, onlyZoneId = null) {
    const colliders = this._allColliders();
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!col.solid) continue;
      if (ignoreHazard && col.isHazard) continue;
      if (onlyZoneId !== null && col.zoneId !== onlyZoneId) continue;
      if (this._overlaps(testBox, col.box, 0.01, 0.01, 0.01)) {
        return col;
      }
    }
    return null;
  }

  /** Smoothly moves a held Runic Relic or Resonance Prism while pushing cleanly out of walls */
  constrainHeldBody(body, desiredPos, minY, lerpAlpha = 1.0) {
    body.position.lerp(desiredPos, lerpAlpha);
    if (body.position.y < minY) body.position.y = minY;
    this.resolveStaticOverlaps(body);
  }

  _fillBodyBox(body, outBox) {
    const p = body.position;
    const hw = body.halfW;
    outBox.min.set(p.x - hw, p.y, p.z - hw);
    outBox.max.set(p.x + hw, p.y + body.height, p.z + hw);
    return outBox;
  }

  _overlaps(a, b, insetX = 0, insetY = 0, insetZ = 0) {
    return (
      a.min.x + insetX < b.max.x &&
      a.max.x - insetX > b.min.x &&
      a.min.y + insetY < b.max.y &&
      a.max.y - insetY > b.min.y &&
      a.min.z + insetZ < b.max.z &&
      a.max.z - insetZ > b.min.z
    );
  }

  /**
   * Carries standing bodies using each Stone Shuttle's exact time-scaled per-frame `col.delta`
   * so standing on a 0.25x Chronos-slowed lift feels silky-smooth with zero jitter.
   */
  _carryOnMovingPlatforms(body, colliders) {
    this._carriedDelta.set(0, 0, 0);
    const bMinX = body.position.x - body.halfW + 0.02;
    const bMaxX = body.position.x + body.halfW - 0.02;
    const bMinZ = body.position.z - body.halfW + 0.02;
    const bMaxZ = body.position.z + body.halfW - 0.02;

    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!col.solid || !col.delta) continue;

      const prevMinX = col.box.min.x - col.delta.x;
      const prevMaxX = col.box.max.x - col.delta.x;
      const prevMinZ = col.box.min.z - col.delta.z;
      const prevMaxZ = col.box.max.z - col.delta.z;
      const prevTopY = col.box.max.y - col.delta.y;

      const horizOverlap =
        bMinX < prevMaxX && bMaxX > prevMinX && bMinZ < prevMaxZ && bMaxZ > prevMinZ;
      if (!horizOverlap) continue;

      if (Math.abs(body.position.y - prevTopY) > 0.18) continue;

      body.position.x += col.delta.x;
      body.position.z += col.delta.z;
      this._carriedDelta.set(col.delta.x, col.delta.y, col.delta.z);

      if (body.grounded && body.velocity.y <= 0.15) {
        body.position.y = col.box.max.y;
      } else if (col.delta.y > 0) {
        body.position.y = Math.max(body.position.y, col.box.max.y);
      }
      return;
    }
  }

  /**
   * Applies directional Aether Current transport force, gentle radial centering pull,
   * and responsive lateral movement steering while honoring exit-boost cooldown.
   */
  _applyAetherCurrent(body, sdt, world) {
    if (body.aetherCooldown > 0) {
      body.inAether = false;
      return false;
    }
    if (typeof world.sampleAetherCurrent !== 'function') {
      body.inAether = false;
      return false;
    }

    const sample = this._aetherSample;
    sample.active = false;
    world.sampleAetherCurrent(body, sample);

    if (!sample.active) {
      body.inAether = false;
      return false;
    }

    const wasInAether = Boolean(body.inAether);
    body.inAether = true;
    body.grounded = false;

    if (!wasInAether && body === world.player) {
      world.audio.play('aether_ride');
      if (typeof world.triggerReactiveLine === 'function') {
        world.triggerReactiveLine('react_aether_first');
      }
    }

    const target = this._aetherTargetVel
      .copy(sample.dir)
      .multiplyScalar(sample.speed)
      .addScaledVector(sample.centerOffset, 5.2);

    if (body.wishDir && body.wishDir.lengthSq() > 0.001) {
      const along = body.wishDir.dot(sample.dir);
      this._aetherLateral.copy(body.wishDir).addScaledVector(sample.dir, -along);
      if (this._aetherLateral.lengthSq() > 0.001) {
        this._aetherLateral.normalize().multiplyScalar(3.8);
        target.add(this._aetherLateral);
      }
    }

    const blend = Math.min(1, sdt * 9.5);
    body.velocity.lerp(target, blend);
    return true;
  }

  /**
   * Steps a physics body forward by `dt * timeScale`.
   * Player always steps at `timeScale = 1.0`; Relics, Prisms, and Blooms slow to `0.25x` inside Chronos Domes.
   */
  stepBody(body, dt, world, allowRifts = true, timeScale = 1.0) {
    const colliders = this._allColliders();
    this._startPos.copy(body.position);

    if (body.aetherCooldown > 0) {
      body.aetherCooldown = Math.max(0, body.aetherCooldown - dt);
    }

    const effDt = dt * timeScale;
    if (effDt <= 1e-6) {
      body.actualSpeed = 0;
      body.motionSpeed = 0;
      return;
    }

    this._carryOnMovingPlatforms(body, colliders);

    const speed = body.velocity.length();
    const substeps = Math.max(4, Math.min(18, Math.ceil((speed * effDt) / 0.075)));
    this.lastSubsteps = substeps;
    const sdt = effDt / substeps;

    const wasGrounded = body.grounded;
    let landedThisFrame = false;
    let strongestImpact = 0;
    let transited = false;

    const deathY = typeof world.getDeathY === 'function' ? world.getDeathY(body) : -12;

    body.grounded = false;
    body.onGel = null; // Safe null reset while legacy PlayerController awaits Step 4.3

    for (let s = 0; s < substeps; s++) {
      const ridingAether = this._applyAetherCurrent(body, sdt, world);

      if (body.useGravity && !ridingAether) {
        body.velocity.y = Math.max(
          -PHYSICS.MAX_FALL_SPEED,
          body.velocity.y - PHYSICS.GRAVITY * sdt
        );
      }

      const riftCooldown = body.riftCooldown ?? body.portalCooldown ?? 0;
      const riftA = world.primaryRift || world.greenPortal;
      const riftB = world.secondaryRift || world.yellowPortal;

      if (allowRifts && riftCooldown <= 0 && riftA && riftB) {
        if (this._tryRiftTransit(body, riftA, riftB, world)) {
          transited = true;
          break;
        }
      }

      const prevVy = body.velocity.y;
      body.position.y += body.velocity.y * sdt;
      const landed = this._resolveY(body, colliders);
      if (landed && !wasGrounded) {
        landedThisFrame = true;
        strongestImpact = Math.max(strongestImpact, Math.abs(prevVy));
      }

      body.position.x += body.velocity.x * sdt;
      this._resolveHorizontal(body, 'x', colliders);

      body.position.z += body.velocity.z * sdt;
      this._resolveHorizontal(body, 'z', colliders);

      if (body.position.y < deathY) {
        body.motionSpeed = 0;
        body.actualSpeed = 0;
        body.inAether = false;
        body.onHazard(world);
        return;
      }

      this._fillBodyBox(body, this._bodyBox);
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (col.isHazard && this._overlaps(this._bodyBox, col.box, 0.05, 0.02, 0.05)) {
          body.motionSpeed = 0;
          body.actualSpeed = 0;
          body.inAether = false;
          body.onHazard(world);
          return;
        }
      }
    }

    if (!transited && !body.grounded && !body.inAether && body.velocity.y <= 0.08) {
      this._fillBodyBox(body, this._probeBox);
      this._probeBox.min.y -= 0.08;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col.solid || col.isHazard) continue;
        if (this._overlaps(this._probeBox, col.box, 0.015, 0, 0.015)) {
          body.grounded = true;
          break;
        }
      }
    }

    if (transited) {
      body.actualSpeed = body.velocity.length();
      body.motionSpeed = body.actualSpeed;
    } else if (dt > 1e-5) {
      const dx = body.position.x - this._startPos.x;
      const dy = body.position.y - this._startPos.y;
      const dz = body.position.z - this._startPos.z;
      body.actualSpeed = Math.hypot(dx, dy, dz) / dt;

      const sdx = dx - this._carriedDelta.x;
      const sdy = dy - this._carriedDelta.y;
      const sdz = dz - this._carriedDelta.z;
      body.motionSpeed = Math.hypot(sdx, sdy, sdz) / dt;
    }

    if (landedThisFrame && strongestImpact > 3.0 && typeof body.onLand === 'function') {
      body.onLand(strongestImpact, world);
    }
  }

  _tryRiftTransit(body, riftA, riftB, world) {
    const checkA = typeof riftA.shouldTransit === 'function'
      ? riftA.shouldTransit(body)
      : riftA.shouldTeleport(body);
    if (checkA) {
      if (typeof riftA.transitBody === 'function') riftA.transitBody(body, riftB, world);
      else riftA.teleportBody(body, riftB, world);
      this._settleAfterTransit(body, riftB);
      return true;
    }

    const checkB = typeof riftB.shouldTransit === 'function'
      ? riftB.shouldTransit(body)
      : riftB.shouldTeleport(body);
    if (checkB) {
      if (typeof riftB.transitBody === 'function') riftB.transitBody(body, riftA, world);
      else riftB.teleportBody(body, riftA, world);
      this._settleAfterTransit(body, riftA);
      return true;
    }
    return false;
  }

  /**
   * After a rift places a body at its exit, make sure it does not start inside geometry.
   * The generic solver picks the smallest push on any axis, which for a body that emerged
   * a little below a ledge or into a thin floor can shove it DOWN through the floor and out
   * of the map. Here we prefer: step up onto what is underfoot, duck under a low ceiling,
   * then slide out along the exit normal. Zero allocations.
   */
  _settleAfterTransit(body, destRift) {
    const colliders = this._allColliders();
    const n = destRift && destRift.normal;
    for (let iter = 0; iter < 24; iter++) {
      this._fillBodyBox(body, this._bodyBox);
      let hit = null;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col.solid || col.isHazard) continue;
        if (this._overlaps(this._bodyBox, col.box, 0.002, 0.002, 0.002)) {
          hit = col;
          break;
        }
      }
      if (!hit) return;

      const stepUp = hit.box.max.y - body.position.y;
      if (stepUp > 0 && stepUp <= 1.0 && (!n || n.y > -0.5)) {
        body.position.y = hit.box.max.y + 0.001;
        if (body.velocity && body.velocity.y < 0) body.velocity.y = 0;
        continue;
      }
      const duck = this._bodyBox.max.y - hit.box.min.y;
      if (duck > 0 && duck <= 0.6 && hit.box.min.y > body.position.y + 0.3) {
        body.position.y = hit.box.min.y - body.height - 0.001;
        continue;
      }
      if (n) {
        body.position.addScaledVector(n, 0.08);
      } else {
        break;
      }
    }
    this.resolveStaticOverlaps(body);
  }

  _resolveY(body, colliders) {
    this._fillBodyBox(body, this._bodyBox);
    let landed = false;

    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!col.solid || col.isHazard) continue;
      if (!this._overlaps(this._bodyBox, col.box, 0.014, 0, 0.014)) continue;

      const penFloor = col.box.max.y - this._bodyBox.min.y;
      const penCeil = this._bodyBox.max.y - col.box.min.y;

      // A deep vertical overlap with a moving shuttle is not a landing or a head bump: the
      // shuttle slid into the body from the side. Snapping up onto it, or down by the shuttle's
      // depth (which buries the body in the floor so the horizontal solver shoves it out of the
      // map), are both wrong. Leave it to the horizontal pass, which nudges the body aside.
      if (col.delta && Math.min(penFloor, penCeil) > 0.45) continue;

      if (penFloor <= penCeil) {
        body.position.y = col.box.max.y;
        if (body.velocity.y <= 0) {
          body.velocity.y = 0;
          body.grounded = true;
          landed = true;
        }
      } else {
        body.position.y = col.box.min.y - body.height;
        if (body.velocity.y > 0) {
          body.velocity.y = 0;
        }
      }
      this._fillBodyBox(body, this._bodyBox);
    }
    return landed;
  }

  _resolveHorizontal(body, axis, colliders) {
    this._fillBodyBox(body, this._bodyBox);

    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!col.solid || col.isHazard) continue;
      if (!this._overlaps(this._bodyBox, col.box, 0, 0.032, 0)) continue;

      const maxStep = col.isBridge ? PHYSICS.BRIDGE_STEP_HEIGHT : PHYSICS.STEP_HEIGHT;
      const stepHeight = col.box.max.y - body.position.y;
      if (body.grounded && stepHeight > 0 && stepHeight <= maxStep) {
        this._testBox.copy(this._bodyBox);
        this._testBox.min.y += stepHeight + 0.01;
        this._testBox.max.y += stepHeight + 0.01;

        let blockedAbove = false;
        for (let j = 0; j < colliders.length; j++) {
          const c = colliders[j];
          if (c.solid && !c.isHazard && c !== col && this._overlaps(this._testBox, c.box, 0.01, 0.01, 0.01)) {
            blockedAbove = true;
            break;
          }
        }
        if (!blockedAbove) {
          body.position.y = col.box.max.y;
          this._fillBodyBox(body, this._bodyBox);
          continue;
        }
      }

      // Push the body out along the shallower horizontal axis only. Without this, a body that
      // grazes the edge of a wide slab (stepping off a balcony, or a moving shuttle clipping it)
      // is shoved along the other axis across the slab's whole width, often out of the map.
      // A real push is never more than a substep of motion, so a huge one is always a glitch.
      const penX = Math.min(this._bodyBox.max.x - col.box.min.x, col.box.max.x - this._bodyBox.min.x);
      const penZ = Math.min(this._bodyBox.max.z - col.box.min.z, col.box.max.z - this._bodyBox.min.z);
      if (axis === 'x' ? penZ < penX : penX <= penZ) continue;
      if (Math.min(penX, penZ) > MAX_SIDE_PUSH) continue;

      if (axis === 'x') {
        const penRight = this._bodyBox.max.x - col.box.min.x;
        const penLeft = col.box.max.x - this._bodyBox.min.x;
        body.position.x = penRight < penLeft ? col.box.min.x - body.halfW : col.box.max.x + body.halfW;
        body.velocity.x = 0;
      } else {
        const penFront = this._bodyBox.max.z - col.box.min.z;
        const penBack = col.box.max.z - this._bodyBox.min.z;
        body.position.z = penFront < penBack ? col.box.min.z - body.halfW : col.box.max.z + body.halfW;
        body.velocity.z = 0;
      }
      this._fillBodyBox(body, this._bodyBox);
    }
  }

  resolveStaticOverlaps(body) {
    const colliders = this._allColliders();
    const cands = this._candidates;

    for (let iter = 0; iter < 6; iter++) {
      this._fillBodyBox(body, this._bodyBox);
      let moved = false;

      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col.solid || col.isHazard || !this._overlaps(this._bodyBox, col.box, 0.002, 0.002, 0.002)) {
          continue;
        }
        cands[0].d = col.box.max.x - this._bodyBox.min.x;
        cands[1].d = col.box.min.x - this._bodyBox.max.x;
        cands[2].d = col.box.max.y - this._bodyBox.min.y;
        cands[3].d = col.box.min.y - this._bodyBox.max.y;
        cands[4].d = col.box.max.z - this._bodyBox.min.z;
        cands[5].d = col.box.min.z - this._bodyBox.max.z;

        let bestIdx = 0;
        let bestAbs = Math.abs(cands[0].d);
        for (let k = 1; k < 6; k++) {
          const a = Math.abs(cands[k].d);
          if (a < bestAbs) {
            bestAbs = a;
            bestIdx = k;
          }
        }
        body.position[cands[bestIdx].axis] += cands[bestIdx].d;
        moved = true;
        break;
      }
      if (!moved) break;
    }
  }
}