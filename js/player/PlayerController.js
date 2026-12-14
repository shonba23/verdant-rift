import * as THREE from 'three';
import {
  PHYSICS,
  RIFT_COLOR,
  STORAGE_KEYS,
  COMFORT_DEFAULTS,
} from '../core/Constants.js';
import { RiftHand } from './RiftHand.js';

/**
 * Verdant Rift v6.3.0 — First-Person Controller (F9 Gimbal Camera Smoothing driven by
 * unscaled rawDt, ~1.2° strafe roll, weighted jump/land feel, Chronos/Fling diegetic HUD
 * signals, world-space cast light hook, 110ms Coyote Time & 120ms Jump Buffering).
 */
export class PlayerController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.input = null;

    this.hand = new RiftHand(window.innerWidth / Math.max(1, window.innerHeight));
    this.gun = this.hand;
    this._palmNdc = new THREE.Vector2();
    this._muzzlePos = new THREE.Vector3();

    this.position = new THREE.Vector3(0, 0.1, -3.5);
    this.velocity = new THREE.Vector3();
    this.wishDir = new THREE.Vector3();
    this.spawnPos = this.position.clone();
    this.spawnYaw = 0;

    this.yaw = 0;
    this.pitch = 0;
    this._targetYaw = 0;
    this._targetPitch = 0;
    this.gimbalMode = false;
    this._rawLookDt = 0;

    this.halfW = PHYSICS.PLAYER_HALF_W;
    this.height = PHYSICS.PLAYER_HEIGHT;
    this.useGravity = true;
    this.grounded = false;

    this.portalCooldown = 0;
    this.riftCooldown = 0;
    this.aetherCooldown = 0;
    this.inAether = false;
    this.actualSpeed = 0;
    this.motionSpeed = 0;

    // Smooth diegetic HUD overlay signals (consumed by UIManager Step 4)
    this.chronosBlend = 0;
    this.flingStreakIntensity = 0;

    this.hp = 100;
    this.damageFlash = 0;
    this._regenDelay = 0;

    const savedSens = localStorage.getItem(STORAGE_KEYS.SENSITIVITY);
    this.sensitivity = savedSens !== null ? Math.max(0.4, Math.min(2.0, Number(savedSens) / 100)) : 1.0;

    const savedFov = Number(localStorage.getItem(STORAGE_KEYS.FOV));
    this.baseFov = Number.isFinite(savedFov) && savedFov >= COMFORT_DEFAULTS.minFov && savedFov <= COMFORT_DEFAULTS.maxFov
      ? savedFov
      : COMFORT_DEFAULTS.fov;
    this.currentFov = this.baseFov;

    const savedReduced = localStorage.getItem(STORAGE_KEYS.REDUCED_MOTION);
    this.reducedMotion = savedReduced === '1';
    this.hand.setReducedMotion(this.reducedMotion);

    const savedInvertY = localStorage.getItem(STORAGE_KEYS.INVERT_Y);
    this.invertY = savedInvertY === '1';

    this._coyoteTimer = 0;
    this._jumpBufferTimer = 0;

    this._bobTimer = 0;
    this._stepTimer = 0;
    this._landDip = 0;
    this._strafeRoll = 0;
    this._camKickPitch = 0;
    this._camKickRoll = 0;
    this._transitFovKick = 0;

    // "Alive" first-person camera: stride-synced bob & footfalls, idle breathing, spring landings,
    // banking into fast turns. Every term is zeroed by Reduced Motion.
    this._stridePhase = 0;      // advances PI per footstep; footfall lands on each multiple of PI
    this._bobAmp = 0;           // 0 idle .. 1 full walking speed (smoothed)
    this._stepThud = 0;         // short downward settle on every footfall
    this._landY = 0;            // spring-damped landing dip (metres, negative = down)
    this._landVel = 0;
    this._turnRoll = 0;
    this._lifeTime = 0;
    this._wasWalking = false;
    this.footstepCount = 0;     // polled by WorldStreamer for footfall glyphs + body animation
    this.footstepSide = 1;      // +1 right foot, -1 left foot

    this.heldCube = null;
    this._prismYawOffset = 0;
    this.aimingPortalable = false;
    this.canInteractCube = false;
    this.interactLabel = '';

    this._lastAimHit = null;
    this._focusedTarget = null;

    this.onFire = null;
    this.onInteract = null;

    this._raycaster = new THREE.Raycaster();
    this._bbox = new THREE.Box3();
    this._eyePos = new THREE.Vector3();
    this._aimDir = new THREE.Vector3();
    this._forwardXZ = new THREE.Vector3();
    this._rightXZ = new THREE.Vector3();
    this._desiredHoldPos = new THREE.Vector3();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpCenter = new THREE.Vector3();
    this._screenCenter = new THREE.Vector2(0, 0);

    this.camera.rotation.order = 'YXZ';
    this.syncCamera();
  }

  toggleGimbalMode() {
    this.gimbalMode = !this.gimbalMode;
    this._targetYaw = this.yaw;
    this._targetPitch = this.pitch;
    return this.gimbalMode;
  }

  setSensitivity(mult) {
    this.sensitivity = Math.max(0.4, Math.min(2.0, Number(mult) || 1.0));
  }

  setBaseFov(fov) {
    const clamped = Math.max(COMFORT_DEFAULTS.minFov, Math.min(COMFORT_DEFAULTS.maxFov, Number(fov) || 74));
    this.baseFov = clamped;
    if (this.reducedMotion) {
      this.currentFov = clamped;
      this.camera.fov = clamped;
      this.camera.updateProjectionMatrix();
    }
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    this.hand.setReducedMotion(this.reducedMotion);
    if (this.reducedMotion) {
      this._landDip = 0;
      this._landY = 0;
      this._landVel = 0;
      this._turnRoll = 0;
      this._stepThud = 0;
      this._strafeRoll = 0;
      this._camKickPitch = 0;
      this._camKickRoll = 0;
      this._transitFovKick = 0;
      this.flingStreakIntensity = 0;
      this.currentFov = this.baseFov;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
  }

  setInvertY(enabled) {
    this.invertY = Boolean(enabled);
  }

  setSpawn(pos, yaw = 0) {
    this.spawnPos.copy(pos);
    this.spawnYaw = yaw;
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    this.wishDir.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this._targetYaw = yaw;
    this._targetPitch = 0;
    this.hp = 100;
    this.damageFlash = 0;
    this._regenDelay = 0;
    this.grounded = false;
    this._coyoteTimer = 0;
    this._jumpBufferTimer = 0;
    this._camKickPitch = 0;
    this._camKickRoll = 0;
    this._transitFovKick = 0;
    this._landY = 0;
    this._landVel = 0;
    this._bobAmp = 0;
    this._stepThud = 0;
    this._turnRoll = 0;
    this.chronosBlend = 0;
    this.flingStreakIntensity = 0;
    this.inAether = false;
    this.aetherCooldown = 0;
    this.portalCooldown = 0.2;
    this.riftCooldown = 0.2;
    if (this.heldCube) {
      this.heldCube.held = false;
      this.heldCube = null;
    }
    this.syncCamera();
  }

  setSpawnPointOnly(pos, yaw = 0) {
    this.spawnPos.copy(pos);
    this.spawnYaw = yaw;
  }

  getBoundingBox() {
    const p = this.position;
    return this._bbox.set(
      new THREE.Vector3(p.x - this.halfW, p.y, p.z - this.halfW),
      new THREE.Vector3(p.x + this.halfW, p.y + this.height, p.z + this.halfW)
    );
  }

  syncCamera() {
    const motionScale = this.reducedMotion ? 0 : 1;
    const amp = this._bobAmp * motionScale;
    const phase = this._stridePhase;
    // Head rises mid-stride and settles on each footfall; weight shifts side to side once per two steps
    const bobY = (Math.abs(Math.sin(phase)) - 0.5) * 0.05 * amp;
    const bobX = Math.sin(phase) * 0.016 * amp;
    // Slow breathing when standing still (position + roll only, so the aim ray never drifts)
    const still = (1 - this._bobAmp) * motionScale;
    const breathY = Math.sin(this._lifeTime * 1.55) * 0.0045 * still;
    const breathRoll = Math.sin(this._lifeTime * 0.61) * 0.0016 * still;

    this.camera.position.set(
      this.position.x + Math.cos(this.yaw) * bobX,
      this.position.y + PHYSICS.EYE_HEIGHT + (bobY + breathY - this._stepThud * 0.007 + this._landY) * motionScale,
      this.position.z - Math.sin(this.yaw) * bobX
    );
    this.camera.rotation.set(
      this.pitch + this._camKickPitch * motionScale,
      this.yaw,
      (this._strafeRoll + this._camKickRoll + this._turnRoll - Math.sin(phase) * 0.0055 * amp + breathRoll) * motionScale
    );
    this.camera.updateMatrixWorld();
  }

  takeDamage(amount, world, source = 'hazard') {
    this.hp = Math.max(0, this.hp - amount);
    this.damageFlash = Math.min(0.92, this.damageFlash + 0.42);
    this._regenDelay = 2.6;

    if (typeof this.hand.triggerDamage === 'function') {
      this.hand.triggerDamage();
    }
    if (!this.reducedMotion) {
      this._camKickRoll += (Math.random() > 0.5 ? 1 : -1) * 0.022;
      this._camKickPitch += 0.014;
    }

    if (this.hp <= 0) {
      this._respawnAtWayshrine(world, source === 'bloom' ? 'err_bloom_death' : 'err_mire');
    }
  }

  _respawnAtWayshrine(world, reactiveLineId = 'err_mire') {
    world.audio.play('death');
    if (typeof world.triggerReactiveLine === 'function' && reactiveLineId) {
      world.triggerReactiveLine(reactiveLineId, true);
    }
    this.setSpawn(this.spawnPos, this.spawnYaw);
    this.damageFlash = 0.72;
  }

  onHazard(world) {
    this._respawnAtWayshrine(world, 'err_mire');
  }

  onLand(impact, world) {
    world.audio.play('land');
    if (typeof this.hand.triggerLand === 'function') {
      this.hand.triggerLand(impact);
    }
    if (!this.reducedMotion) {
      this._landDip = Math.min(0.20, impact * 0.012);
      // Knees absorb the fall: downward spring impulse + a little nod that eases straight back
      this._landVel = Math.min(this._landVel, -Math.min(2.4, 0.35 + impact * 0.11));
      this._camKickPitch -= Math.min(0.028, impact * 0.0016);
    }
    this._stridePhase = Math.floor(this._stridePhase / Math.PI) * Math.PI + Math.PI * 0.45;
  }

  /** Called by Rift.transitBody after it has already transformed position, velocity and view. */
  onRiftTransit(dest) {
    if (!this.reducedMotion) {
      this._transitFovKick = 6.5;
    }
    this.grounded = false;
    this._coyoteTimer = 0;
    this.syncCamera();
  }

  onTeleport(dest) {
    if (Math.abs(dest.normal.y) < 0.5) {
      this.yaw = Math.atan2(-dest.normal.x, -dest.normal.z);
      this._targetYaw = this.yaw;
    }
    if (typeof this.hand.triggerTransit === 'function') {
      this.hand.triggerTransit(dest.color);
    }
    if (!this.reducedMotion) {
      this._transitFovKick = 6.5;
    }
    this.syncCamera();
  }

  fireRift(color, world) {
    this._lastCastColor = color;
    this.hand.triggerFire(color);

    if (!this.reducedMotion) {
      const isPrimary = color === RIFT_COLOR.PRIMARY || color === RIFT_COLOR.GREEN;
      this._camKickPitch = Math.min(0.032, this._camKickPitch + 0.015);
      this._camKickRoll += (isPrimary ? -0.009 : 0.009);
    }

    this.camera.getWorldDirection(this._aimDir);
    this._eyePos.copy(this.camera.position);

    // Brief dynamic emerald/solar bounce light illuminating nearby mossy stone (Step 3 WorldStreamer hook)
    if (typeof world.triggerCastFlash === 'function') {
      world.triggerCastFlash(this._eyePos, color);
    }

    this._raycaster.set(this._eyePos, this._aimDir);
    this._raycaster.far = 90.0;
    const hits = this._raycaster.intersectObjects(world.physics.getAllRaycastMeshes(), false);

    if (hits.length === 0) {
      world.audio.play('rift_fail');
      if (typeof this.hand.triggerFizzle === 'function') this.hand.triggerFizzle();
      return false;
    }

    const hit = hits[0];
    const isRiftable = Boolean(hit.object.userData.riftable || hit.object.userData.portalable);
    // The shot leaves the gauntlet's palm: find where the palm sits on screen and start the
    // streak just in front of the camera along that screen ray (falls back to below the eye).
    let muzzle = null;
    if (typeof this.hand.getPalmNDC === 'function' && this.hand.getPalmNDC(this._palmNdc)) {
      this._muzzlePos.set(this._palmNdc.x, this._palmNdc.y, 0.5).unproject(this.camera)
        .sub(this._eyePos).normalize().multiplyScalar(0.9).add(this._eyePos);
      muzzle = this._muzzlePos;
    }
    world.spawnLaserFlash(muzzle || this._eyePos, hit.point, color, Boolean(muzzle));

    if (!isRiftable) {
      world.audio.play('rift_fail');
      if (typeof this.hand.triggerFizzle === 'function') this.hand.triggerFizzle();
      world.spawnBurst(hit.point, 0xd8e2d4, 6);
      return false;
    }

    const placed = world.tryPlaceRift(color, hit);
    if (placed) {
      const isPrimary = color === RIFT_COLOR.PRIMARY || color === RIFT_COLOR.GREEN;
      world.audio.play(isPrimary ? 'rift_primary' : 'rift_secondary');
      return true;
    }

    world.audio.play('rift_fail');
    if (typeof this.hand.triggerFizzle === 'function') this.hand.triggerFizzle();
    return false;
  }

  _formatPromptKey() {
    if (this.input?.activeDevice === 'gamepad') return '[X]';
    const keyLabel = this.input ? this.input.getBindLabel('interact') : 'E';
    return `[${keyLabel}]`;
  }

  _formatRotateHint() {
    if (this.input?.activeDevice === 'gamepad') return 'LB / RB';
    const left = this.input ? this.input.getBindLabel('rotateLeft') : 'Z';
    const right = this.input ? this.input.getBindLabel('rotateRight') : 'C';
    return `Wheel / ${left}-${right}`;
  }

  _scanInteractTarget(world) {
    this._focusedTarget = null;
    this.camera.getWorldDirection(this._aimDir);
    this._eyePos.copy(this.camera.position);

    if (world.heartwoodCore && world.heartwoodCore.isReady && !world.heartwoodCore.awakened) {
      const core = world.heartwoodCore;
      this._tmpCenter.set(core.position.x, core.position.y + 1.6, core.position.z);
      const dist = this._eyePos.distanceTo(this._tmpCenter);
      if (dist < core.interactRadius) {
        this._tmpVecA.subVectors(this._tmpCenter, this._eyePos).multiplyScalar(1 / Math.max(0.01, dist));
        if (this._tmpVecA.dot(this._aimDir) > 0.72) {
          this._focusedTarget = { kind: 'heartwood', entity: core };
          return;
        }
      }
    }

    if (world.loreMonoliths) {
      let bestLore = null;
      let bestDist = 3.5;
      for (let i = 0; i < world.loreMonoliths.length; i++) {
        const mono = world.loreMonoliths[i];
        this._tmpCenter.set(mono.position.x, mono.position.y + 1.55, mono.position.z);
        const d = this._eyePos.distanceTo(this._tmpCenter);
        if (d < bestDist) {
          this._tmpVecA.subVectors(this._tmpCenter, this._eyePos).multiplyScalar(1 / Math.max(0.01, d));
          if (this._tmpVecA.dot(this._aimDir) > 0.76) {
            bestDist = d;
            bestLore = mono;
          }
        }
      }
      if (bestLore) {
        this._focusedTarget = { kind: 'lore', entity: bestLore };
        return;
      }
    }

    if (this.heldCube) return;

    let bestCarry = null;
    let bestCarryKind = '';
    let bestScore = -1;

    const checkCarry = (list, kind) => {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.held) continue;
        this._tmpCenter.set(item.position.x, item.position.y + item.height * 0.5, item.position.z);
        const d = this._eyePos.distanceTo(this._tmpCenter);
        if (d > 3.65 || d < 0.2) continue;
        this._tmpVecA.subVectors(this._tmpCenter, this._eyePos).multiplyScalar(1 / d);
        const dot = this._tmpVecA.dot(this._aimDir);
        if (dot > 0.84) {
          const score = dot * 2.0 - d * 0.15;
          if (score > bestScore) {
            bestScore = score;
            bestCarry = item;
            bestCarryKind = kind;
          }
        }
      }
    };

    checkCarry(world.prisms, 'prism');
    checkCarry(world.cubes, 'relic');

    if (bestCarry) {
      this._focusedTarget = { kind: bestCarryKind, entity: bestCarry };
      return;
    }

    if (world.turrets) {
      for (let i = 0; i < world.turrets.length; i++) {
        const bloom = world.turrets[i];
        if (bloom.tipped || bloom.disabled) continue;
        if (typeof bloom.canUprootFrom === 'function' && !bloom.canUprootFrom(this.position)) {
          continue;
        }
        this._tmpCenter.set(bloom.position.x, bloom.position.y + 0.92, bloom.position.z);
        const d = this._eyePos.distanceTo(this._tmpCenter);
        if (d <= 3.0) {
          this._tmpVecA.subVectors(this._tmpCenter, this._eyePos).multiplyScalar(1 / Math.max(0.01, d));
          if (this._tmpVecA.dot(this._aimDir) > 0.70) {
            this._focusedTarget = { kind: 'bloom', entity: bloom };
            return;
          }
        }
      }
    }
  }

  toggleInteract(world) {
    this._scanInteractTarget(world);

    if (this._focusedTarget) {
      if (this._focusedTarget.kind === 'heartwood') {
        if (typeof this.hand.triggerInteractPulse === 'function') this.hand.triggerInteractPulse();
        this._focusedTarget.entity.awaken(world);
        return;
      }
      if (this._focusedTarget.kind === 'lore') {
        if (typeof this.hand.triggerInteractPulse === 'function') this.hand.triggerInteractPulse();
        this._focusedTarget.entity.activate(world);
        return;
      }
    }

    if (this.heldCube) {
      const item = this.heldCube;
      this.heldCube = null;

      if (item.isPrism && typeof item.placeCleanly === 'function') {
        item.placeCleanly(item.position, item.yaw, world);
      } else {
        item.held = false;
        this.camera.getWorldDirection(this._aimDir);
        const forwardPush = this._aimDir.y < -0.4 ? 0.0 : 0.75;
        item.velocity.set(
          this.velocity.x * 0.25 + this._aimDir.x * forwardPush,
          Math.max(-0.5, this._aimDir.y * 0.45),
          this.velocity.z * 0.25 + this._aimDir.z * forwardPush
        );
        world.physics.resolveStaticOverlaps(item);
      }

      if (typeof this.hand.triggerRelease === 'function') this.hand.triggerRelease();
      world.audio.play('pickup');
      return;
    }

    if (!this._focusedTarget) return;

    if (this._focusedTarget.kind === 'prism' || this._focusedTarget.kind === 'relic') {
      const item = this._focusedTarget.entity;
      item.held = true;
      item.velocity.set(0, 0, 0);
      this.heldCube = item;
      if (item.isPrism) {
        this._prismYawOffset = item.yaw - this.yaw;
      }
      if (typeof this.hand.triggerGrab === 'function') this.hand.triggerGrab();
      world.audio.play('pickup');
      return;
    }

    if (this._focusedTarget.kind === 'bloom') {
      const bloom = this._focusedTarget.entity;
      if (typeof bloom.canUprootFrom !== 'function' || bloom.canUprootFrom(this.position)) {
        this._tmpVecB.set(
          bloom.position.x - this.position.x,
          0,
          bloom.position.z - this.position.z
        );
        if (this._tmpVecB.lengthSq() > 1e-4) this._tmpVecB.normalize();

        if (typeof this.hand.triggerBloomStrike === 'function') {
          this.hand.triggerBloomStrike();
        }
        if (!this.reducedMotion) {
          this._camKickPitch -= 0.022;
          this._camKickRoll += 0.026;
          this._transitFovKick = Math.max(this._transitFovKick, 3.2);
        }
        bloom.tipOver(world, this._tmpVecB, 'strike');
      }
    }
  }

  _updateHeldAndPrismRotation(dt, world) {
    const wheelDelta = this.input
      ? this.input.rotateWheelStep * THREE.MathUtils.degToRad(PHYSICS.PRISM_WHEEL_STEP_DEG)
      : 0;
    const axisDelta = this.input
      ? this.input.rotateAxis * PHYSICS.PRISM_ROTATE_SPEED * dt
      : 0;
    const totalRotDelta = wheelDelta + axisDelta;
    const isDiscreteStep = Math.abs(wheelDelta) > 1e-4;

    if (this.heldCube) {
      const item = this.heldCube;
      this.camera.getWorldDirection(this._aimDir);
      this._eyePos.copy(this.camera.position);

      const holdDist = item.isPrism ? 2.15 : 2.1;
      this._desiredHoldPos
        .copy(this._eyePos)
        .addScaledVector(this._aimDir, holdDist);
      this._desiredHoldPos.y -= item.height * 0.5;

      this._raycaster.set(this._eyePos, this._aimDir);
      this._raycaster.far = holdDist + 0.45;
      const wallHits = this._raycaster.intersectObjects(world.physics.getAllRaycastMeshes(), false);
      if (wallHits.length > 0 && wallHits[0].distance < holdDist + 0.35) {
        const safeDist = Math.max(1.05, wallHits[0].distance - 0.55);
        this._desiredHoldPos.copy(this._eyePos).addScaledVector(this._aimDir, safeDist);
        this._desiredHoldPos.y -= item.height * 0.5;
      }

      const minY = this.position.y + 0.04;
      world.physics.constrainHeldBody(item, this._desiredHoldPos, minY, Math.min(1, dt * 18.0));

      if (item.isPrism) {
        if (Math.abs(totalRotDelta) > 1e-4) {
          this._prismYawOffset += totalRotDelta;
          if (typeof this.hand.triggerPrismRotate === 'function') {
            this.hand.triggerPrismRotate(totalRotDelta, isDiscreteStep);
          }
          if (isDiscreteStep && world.audio) {
            world.audio.play('prism_rotate');
          }
        }
        item.yaw = this.yaw + this._prismYawOffset;
        item.mesh.rotation.y = item.yaw;
      }
      return;
    }

    if (
      Math.abs(totalRotDelta) > 1e-4 &&
      this._focusedTarget &&
      this._focusedTarget.kind === 'prism' &&
      typeof this._focusedTarget.entity.rotateBy === 'function'
    ) {
      this._focusedTarget.entity.rotateBy(totalRotDelta, isDiscreteStep ? world : null);
      if (typeof this.hand.triggerPrismRotate === 'function') {
        this.hand.triggerPrismRotate(totalRotDelta, isDiscreteStep);
      }
    }
  }

  _updateAimAndPrompts(world) {
    this.camera.getWorldDirection(this._aimDir);
    this._eyePos.copy(this.camera.position);

    this._raycaster.set(this._eyePos, this._aimDir);
    this._raycaster.far = 90.0;
    const hits = this._raycaster.intersectObjects(world.physics.getAllRaycastMeshes(), false);
    this._lastAimHit = hits.length > 0 ? hits[0] : null;

    this.aimingPortalable = Boolean(
      this._lastAimHit &&
      (this._lastAimHit.object.userData.riftable || this._lastAimHit.object.userData.portalable)
    );

    if (typeof world.updatePreview === 'function') {
      const previewHex = this.hand.activeColorHex;
      world.updatePreview(this._lastAimHit, previewHex);
    }

    this._scanInteractTarget(world);

    const k = this._formatPromptKey();
    const rot = this._formatRotateHint();

    if (this._focusedTarget) {
      this.canInteractCube = true;
      switch (this._focusedTarget.kind) {
        case 'heartwood':
          this.interactLabel = `${k} Awaken the Heartwood Core`;
          break;
        case 'lore':
          this.interactLabel = this._focusedTarget.entity.discovered
            ? `${k} Replay Memory Echo`
            : `${k} Read Memory Echo`;
          break;
        case 'prism':
          this.interactLabel = `${k} Grasp Resonance Prism  (${rot} Rotate)`;
          break;
        case 'relic':
          this.interactLabel = `${k} Grasp Runic Relic`;
          break;
        case 'bloom':
          this.interactLabel = `${k} Strike & Uproot Stalker Bloom`;
          break;
      }
    } else if (this.heldCube) {
      this.canInteractCube = true;
      this.interactLabel = this.heldCube.isPrism
        ? `${k} Set Prism Cleanly  (${rot} Aim)`
        : `${k} Place Runic Relic`;
    } else {
      this.canInteractCube = false;
      this.interactLabel = '';
    }
  }

  update(dt, world) {
    // Guardrail 4: unscaled rawDt keeps mouse look & F9 gimbal panning silky in F10 slow-mo!
    const lookDt = this._rawLookDt > 0 ? this._rawLookDt : dt;

    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    if (this.riftCooldown > 0) this.riftCooldown = Math.max(0, this.riftCooldown - dt);

    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - lookDt * 1.9);
    }
    if (this.hp < 100) {
      if (this._regenDelay > 0) {
        this._regenDelay = Math.max(0, this._regenDelay - dt);
      } else {
        this.hp = Math.min(100, this.hp + dt * 18.0);
      }
    }

    let swayX = 0;
    let swayY = 0;
    let moveFwd = 0;
    let moveStrafe = 0;

    if (this.input) {
      const pitchSign = this.invertY ? -1 : 1;
      const dYaw = this.input.lookYawDelta;
      const dPitch = this.input.lookPitchDelta * pitchSign;

      if (this.gimbalMode) {
        // Silky director's gimbal pan (critically damped exponential smoothing on unscaled rawDt)
        this._targetYaw += dYaw;
        this._targetPitch = Math.max(
          -Math.PI * 0.485,
          Math.min(Math.PI * 0.485, this._targetPitch + dPitch)
        );
        const smooth = 1.0 - Math.exp(-8.5 * lookDt);
        const stepYaw = (this._targetYaw - this.yaw) * smooth;
        const stepPitch = (this._targetPitch - this.pitch) * smooth;
        this.yaw += stepYaw;
        this.pitch += stepPitch;
        swayX = -stepYaw * 0.36;
        swayY = -stepPitch * 0.36;
      } else {
        this.yaw += dYaw;
        this.pitch = Math.max(
          -Math.PI * 0.485,
          Math.min(Math.PI * 0.485, this.pitch + dPitch)
        );
        this._targetYaw = this.yaw;
        this._targetPitch = this.pitch;
        swayX = this.input.swayDeltaX;
        swayY = this.input.swayDeltaY;
      }

      moveFwd = this.input.moveForward;
      moveStrafe = this.input.moveStrafe;
    }

    this._forwardXZ.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._rightXZ.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this.wishDir.set(0, 0, 0);
    if (Math.abs(moveFwd) > 0.001) this.wishDir.addScaledVector(this._forwardXZ, moveFwd);
    if (Math.abs(moveStrafe) > 0.001) this.wishDir.addScaledVector(this._rightXZ, moveStrafe);
    const wishMag = this.wishDir.length();
    if (wishMag > 1.0) this.wishDir.multiplyScalar(1 / wishMag);

    const speedLimit = PHYSICS.PLAYER_SPEED;
    if (this.grounded && !this.inAether) {
      const targetVx = this.wishDir.x * speedLimit;
      const targetVz = this.wishDir.z * speedLimit;
      const accel = wishMag > 0.05 ? 16.5 : 13.5;
      const alpha = Math.min(1, dt * accel);
      this.velocity.x += (targetVx - this.velocity.x) * alpha;
      this.velocity.z += (targetVz - this.velocity.z) * alpha;
    } else if (!this.inAether && wishMag > 0.05) {
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      const airAccel = horizSpeed > speedLimit + 1.5 ? 12.0 : 22.0;
      const nx = this.velocity.x + this.wishDir.x * airAccel * dt;
      const nz = this.velocity.z + this.wishDir.z * airAccel * dt;
      const newHoriz = Math.hypot(nx, nz);
      const cap = Math.max(speedLimit, horizSpeed);
      if (newHoriz > cap && newHoriz > 1e-4) {
        const s = cap / newHoriz;
        this.velocity.x = nx * s;
        this.velocity.z = nz * s;
      } else {
        this.velocity.x = nx;
        this.velocity.z = nz;
      }
    }

    // 110ms Coyote Time + 120ms Jump Buffering + Aether Current Exit Boost
    if (this.grounded && !this.inAether) {
      this._coyoteTimer = PHYSICS.COYOTE_TIME;
    } else {
      this._coyoteTimer = Math.max(0, this._coyoteTimer - dt);
    }

    if (this.input?.jumpPressed) {
      if (this.inAether) {
        this.inAether = false;
        this.aetherCooldown = 0.36;
        this._coyoteTimer = 0;
        this._jumpBufferTimer = 0;
        this.velocity.y = Math.max(
          this.velocity.y * 0.35 + PHYSICS.AETHER_EXIT_BOOST,
          PHYSICS.AETHER_EXIT_BOOST
        );
        if (wishMag > 0.08) {
          this.velocity.x += this.wishDir.x * 4.4;
          this.velocity.z += this.wishDir.z * 4.4;
        }
        if (typeof this.hand.triggerJump === 'function') this.hand.triggerJump();
        world.audio.play('jump');
      } else {
        this._jumpBufferTimer = PHYSICS.JUMP_BUFFER;
      }
    } else if (this._jumpBufferTimer > 0) {
      this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - dt);
    }

    if (this._jumpBufferTimer > 0 && (this.grounded || this._coyoteTimer > 0) && !this.inAether) {
      this.velocity.y = PHYSICS.PLAYER_JUMP;
      this.grounded = false;
      this._coyoteTimer = 0;
      this._jumpBufferTimer = 0;
      if (typeof this.hand.triggerJump === 'function') this.hand.triggerJump();
      world.audio.play('jump');
    }

    world.physics.stepBody(this, dt, world, true, 1.0);

    // Smooth diegetic HUD overlay signals (Chronos periphery tint + high-speed fling wind streaks)
    const inChronos = typeof world.getTimeScaleAt === 'function'
      ? world.getTimeScaleAt(this.position) < 0.85
      : false;
    this.chronosBlend += ((inChronos ? 1.0 : 0.0) - this.chronosBlend) * Math.min(1, lookDt * 6.0);

    const totalSpd = this.velocity.length();
    const targetFling = this.reducedMotion
      ? 0
      : this.inAether
        ? 0.55
        : Math.max(0, Math.min(1.0, (totalSpd - 12.2) / 11.0));
    this.flingStreakIntensity += (targetFling - this.flingStreakIntensity) * Math.min(1, lookDt * 7.5);

    const horizSpd = Math.hypot(this.velocity.x, this.velocity.z);
    const isWalking = this.grounded && !this.inAether && horizSpd > 0.65;

    this._lifeTime += lookDt;
    const targetAmp = isWalking ? Math.min(1, horizSpd / PHYSICS.PLAYER_SPEED) : 0;
    this._bobAmp += (targetAmp - this._bobAmp) * Math.min(1, dt * (isWalking ? 7.0 : 5.0));
    if (isWalking) {
      if (!this._wasWalking) {
        // First footfall comes ~0.45 stride after setting off (matches the old step timer)
        this._stridePhase = Math.floor(this._stridePhase / Math.PI) * Math.PI + Math.PI * 0.55;
      }
      this._bobTimer += dt * (4.4 + horizSpd * 0.42);
      const prevStep = Math.floor(this._stridePhase / Math.PI);
      this._stridePhase += dt * (horizSpd / 2.2) * Math.PI; // one footstep per ~2.2 m stride
      if (Math.floor(this._stridePhase / Math.PI) !== prevStep) {
        world.audio.play('step');
        this.footstepCount++;
        this.footstepSide = -this.footstepSide;
        this._stepThud = 1.0;
        if (typeof this.hand.triggerStep === 'function') this.hand.triggerStep(this.footstepSide);
      }
      if (this._stridePhase > Math.PI * 4096) this._stridePhase -= Math.PI * 4096;
    }
    this._wasWalking = isWalking;
    this._stepThud = Math.max(0, this._stepThud - dt * 9.0);

    if (!this.reducedMotion) {
      this._landDip = Math.max(0, this._landDip - dt * 0.85);
      // Underdamped spring (k 150, c 15): dips, recovers, tiny overshoot
      this._landVel += (-150 * this._landY - 15 * this._landVel) * dt;
      this._landY += this._landVel * dt;
      if (Math.abs(this._landY) < 1e-5 && Math.abs(this._landVel) < 1e-4) { this._landY = 0; this._landVel = 0; }
      this._landY = Math.max(-0.16, Math.min(0.05, this._landY));
      // Bank gently into fast mouse turns (roll only: the crosshair stays put)
      const yawRate = lookDt > 0 ? (this.input?.lookYawDelta || 0) / Math.max(1 / 240, lookDt) : 0;
      const targetTurnRoll = Math.max(-0.02, Math.min(0.02, yawRate * 0.0042));
      this._turnRoll += (targetTurnRoll - this._turnRoll) * Math.min(1, lookDt * 6.0);
      const kickDecay = Math.exp(-13.5 * lookDt);
      this._camKickPitch *= kickDecay;
      this._camKickRoll *= kickDecay;
      this._transitFovKick *= Math.exp(-6.5 * lookDt);

      // Subtle ~1.2° (0.021 rad) velocity-based strafe roll
      const targetRoll = -moveStrafe * 0.021;
      this._strafeRoll += (targetRoll - this._strafeRoll) * Math.min(1, lookDt * 10.0);

      const speedBoost = this.inAether
        ? 8.0
        : Math.max(0, Math.min(11.0, (totalSpd - 9.2) * 0.72)) + this._bobAmp * 1.4;
      const targetFov = Math.min(
        COMFORT_DEFAULTS.maxFov + 8,
        this.baseFov + speedBoost + this._transitFovKick
      );
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, lookDt * 7.5);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
    }

    this.syncCamera();

    this._updateAimAndPrompts(world);
    this._updateHeldAndPrismRotation(dt, world);

    if (this.input) {
      const triggeredRift = this.input.getTriggeredRiftColor();
      if (triggeredRift) {
        this.fireRift(triggeredRift, world);
      }
      if (this.input.interactPressed) {
        this.toggleInteract(world);
      }
    }

    // Glow in the colour of the rift you are about to cast: the missing one first (emerald, then
    // solar), and once both are open, the one you cast last.
    if (typeof this.hand.setChargeColor === 'function') {
      const next = !world.primaryRift ? RIFT_COLOR.PRIMARY
        : !world.secondaryRift ? RIFT_COLOR.SECONDARY
          : (this._lastCastColor || RIFT_COLOR.PRIMARY);
      this.hand.setChargeColor(next);
    }

    // Named fields: the old positional call landed in the wrong RiftHand.update slots (walking
    // speed read as 0/1, land dip tinted the accent, holding a relic switched on reduced motion).
    this.hand.update(dt, {
      speed: horizSpd,
      grounded: this.grounded && !this.inAether,
      holding: Boolean(this.heldCube),
      reducedMotion: this.reducedMotion,
      aimValid: this.aimingPortalable,
      strafe: moveStrafe,
      forward: moveFwd,
      swayX,
      swayY,
      velY: this.velocity.y,
      inAether: this.inAether,
      stridePhase: this._stridePhase,
      bobAmp: this._bobAmp,
    });
  }
}