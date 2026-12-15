import * as THREE from 'three';
import {
  PHYSICS,
  RIFT_COLOR,
  FOREST_PALETTE,
  WORLD_MAP,
  TOTAL_ZONES,
  getActivePalette,
} from '../core/Constants.js';
import { Rift } from '../entities/Rift.js';
import { StalkerBloom } from '../entities/ArcaneMechanics.js';
import { ZoneBuilder } from './ZoneBuilder.js';
import { RiftWardenKit, RiftWardenAvatar, FootfallGlyphs } from '../player/RiftWarden.js';

const TEXTURE_SLOTS = [
  'map',
  'bumpMap',
  'roughnessMap',
  'emissiveMap',
  'normalMap',
  'metalnessMap',
  'alphaMap',
];

const SPORE_COUNT = 124;
const LEAF_COUNT = 38;
const BUTTERFLY_COUNT = 34;
const SHARD_COUNT = 30;
const BIRD_COUNT = 8;

const SPORE_VERTEX = `
  attribute float aPhase;
  attribute float aScale;
  uniform float uTime;
  varying float vGlint;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    // Sunlit pollen twinkle: softly pulses into HDR (> 1.18) as spores drift through sunbeams
    float wave = sin(uTime * 1.85 + aPhase) * 0.5 + 0.5;
    vGlint = pow(wave, 2.2);

    float dist = max(1.2, -mvPos.z);
    gl_PointSize = clamp(aScale * (215.0 / dist) * (0.82 + vGlint * 0.42), 2.0, 22.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPORE_FRAGMENT = `
  uniform vec3 uBaseColor;
  uniform vec3 uSunColor;
  varying float vGlint;

  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;

    float core = smoothstep(0.5, 0.04, r);
    float halo = pow(core, 1.6);

    // Peak glints clear the 1.05 HDR bloom threshold for soft sparkling sunlit pollen
    vec3 col = mix(uBaseColor * 0.85, uSunColor * 1.48, vGlint);
    float alpha = halo * (0.38 + vGlint * 0.54);
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Verdant Rift v6.3.0 — Continuous-World Streamer, Sunlit HDR Pollen Ecosystem,
 * Dynamic Cast Bounce Lighting & Player Echo Manager.
 */
export class WorldStreamer {
  constructor(scene, physics, textures, audio, player, ui, assets = null) {
    this.scene = scene;
    this.physics = physics;
    this.textures = textures;
    this.audio = audio;
    this.player = player;
    this.ui = ui;
    this.assets = assets;
    this.voice = null;
    this.activePalette = getActivePalette('default');

    if (this.player?.gun && typeof this.player.gun.applyTextures === 'function') {
      this.player.gun.applyTextures(this.textures);
    }

    this.vfxGroup = new THREE.Group();
    this.scene.add(this.vfxGroup);

    // Brief dynamic player-local cast light illuminating nearby mossy stone on spellcast
    this._castBounceLight = new THREE.PointLight(this.activePalette.riftA, 0, 9.5, 1.7);
    this._castBounceEnergy = 0;
    this.scene.add(this._castBounceLight);

    this._particleGeo = new THREE.OctahedronGeometry(0.056, 0);
    this._orbGeo = new THREE.SphereGeometry(0.1, 8, 8);
    this._streakGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.0, 6);
    this._rippleGeo = new THREE.RingGeometry(0.84, 0.98, 32);
    this._rippleGeo.scale(PHYSICS.RIFT_HALF_W, PHYSICS.RIFT_HALF_H, 1);
    this._particleMats = new Map();

    this._setupForestSpores();
    this._setupFallingLeaves();
    this._setupButterflies();
    this._setupFloatingShards();
    this._setupCanopyBirds();
    this._setupPlayerEcho();

    this._tmpNormal = new THREE.Vector3();
    this._tmpPos = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpBasis = new THREE.Matrix4();
    this._tmpStart = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this._spawnOrigin = new THREE.Vector3();

    this._nextZoneId = 1;
    this.zones = [];
    this.activeZone = null;
    this._pendingDisposeZones = [];
    this._streamingZoneIndex = -1;
    this._updatingZoneId = null;
    this._journeyRef = null;

    this.primaryRift = null;
    this.secondaryRift = null;
    this._buildPreviewRing();

    this.cubes = [];
    this.prisms = [];
    this.chronosDomes = [];
    this.aetherCurrents = [];
    this.turrets = [];
    this.bridges = [];
    this.platforms = [];
    this.buttons = [];
    this.faithPlates = [];
    this.emitters = [];
    this.receivers = [];
    this.antlines = [];
    this.fizzlers = [];
    this.doors = [];
    this.wayshrines = [];
    this.loreMonoliths = [];
    this.lanterns = [];
    this.heartwoodCore = null;

    this.particles = [];
    this.projectiles = [];
    this.ripples = [];

    this.particleScale = 1.0;
    this.bloomAlertState = 'none';
    this._menuShowcaseActive = false;

    this.onWayshrineLit = null;
    this.onWingFlagSet = null;
    this.onLoreDiscovered = null;
    this.onReactiveLine = null;
    this.onRiftCast = null;
    this.onPortalTransit = null;
    this.onJourneyComplete = null;
    this.speakLine = null;
  }

  /** Pulses a brief emerald/solar light illuminating nearby stone walls whenever the player casts */
  triggerCastFlash(worldPos, color) {
    if (!this._castBounceLight || this.particleScale < 0.4) return;
    const isPrimary = color === RIFT_COLOR.PRIMARY || color === RIFT_COLOR.GREEN;
    const hex = isPrimary ? this.activePalette.riftA : this.activePalette.riftB;
    this._castBounceLight.color.setHex(hex);
    this._castBounceLight.position.copy(worldPos);
    this._castBounceEnergy = 1.0;
    this._castBounceLight.intensity = 4.6;
  }

  /**
   * The player's body, forged like the gauntlet (see RiftWarden.js):
   *  - echo: full Rift Warden seen through rifts (layer 1, portal camera only)
   *  - first-person body: legs, belt, rune band seen by the main camera when looking down (layer 2)
   *  - footfall glyphs: a faint gold sigil blooms under each step
   */
  _setupPlayerEcho() {
    this._wardenKit = new RiftWardenKit();
    this._wardenKit.setAccent(this.activePalette.riftAAccent);
    this._echoCoreMat = this._wardenKit.core;

    this._echoAvatar = new RiftWardenAvatar(this._wardenKit, { variant: 'echo', layer: 1 });
    this._echoGroup = this._echoAvatar.group;
    this._echoGroup.visible = false;
    this.scene.add(this._echoGroup);

    this._fpAvatar = new RiftWardenAvatar(this._wardenKit, { variant: 'firstPerson', layer: 2 });
    this._fpAvatar.group.visible = false;
    this.scene.add(this._fpAvatar.group);
    if (this.player?.camera?.layers) this.player.camera.layers.enable(2);

    this._footGlyphs = new FootfallGlyphs(this._wardenKit, this.scene);
    this._lastFootstepCount = this.player?.footstepCount || 0;
    this._echoLastTime = null;
    this._echoGeos = [...this._echoAvatar.geometries, ...this._fpAvatar.geometries, this._footGlyphs.geometry];
    this._tmpEye = new THREE.Vector3();
  }

  /** Puts the sculpted Meshy gauntlet on the echo's right hand once the GLB has loaded. */
  setPlayerGauntletModel(glbRoot) {
    if (this._echoAvatar) this._echoAvatar.setGauntletModel(glbRoot);
  }

  /** Dresses the echo and the first-person body in the sculpted Rift Warden (makeClone() -> GLB root). */
  setPlayerBodyModel(makeClone) {
    if (typeof makeClone !== 'function') return;
    if (this._echoAvatar) this._echoAvatar.setBodyModel(makeClone());
    if (this._fpAvatar) this._fpAvatar.setBodyModel(makeClone());
  }

  syncPlayerEcho(visible, time = 0, live = true) {
    if (!this._echoAvatar) return;
    const dt = this._echoLastTime === null ? 0 : Math.max(0, Math.min(0.1, time - this._echoLastTime));
    this._echoLastTime = time;
    const P = this.player;
    const active = Boolean(P) && live;

    // The first-person body only belongs under the player's own eye: hide it in menus and
    // whenever a cinematic has taken the camera elsewhere.
    let fpVisible = false;
    if (active && P.camera) {
      const eyeY = P.position.y + PHYSICS.EYE_HEIGHT;
      const cam = P.camera.position;
      fpVisible = Math.abs(cam.x - P.position.x) < 0.35 && Math.abs(cam.z - P.position.z) < 0.35 && Math.abs(cam.y - eyeY) < 0.45;
    }

    const anim = {
      speed: P ? Math.hypot(P.velocity.x, P.velocity.z) : 0,
      stridePhase: P?._stridePhase,
      grounded: P ? P.grounded && !P.inAether : true,
      velY: P ? P.velocity.y : 0,
      holding: Boolean(P?.heldCube),
    };

    this._echoGroup.visible = Boolean(visible) && active;
    if (this._echoGroup.visible) this._echoAvatar.update(dt, P.position, P.yaw, anim);

    this._fpAvatar.group.visible = fpVisible;
    if (fpVisible) {
      // The sculpted body (cut at the shoulders) stands just behind the eye: a glance down finds chest, belt and boots
      anim.offsetBack = this._fpAvatar._bodyModel ? 0.28 : 0.1;
      this._fpAvatar.update(dt, P.position, P.yaw, anim);
    }

    if (this._footGlyphs) {
      if (active && P.footstepCount !== this._lastFootstepCount) {
        const side = P.footstepSide || 1;
        const rx = Math.cos(P.yaw) * 0.11 * side;
        const rz = -Math.sin(P.yaw) * 0.11 * side;
        this._footGlyphs.spawn(P.position.x + rx, P.position.y, P.position.z + rz, P.yaw);
      }
      this._lastFootstepCount = P ? P.footstepCount : 0;
      if (!active) this._footGlyphs.hideAll();
      else this._footGlyphs.update(dt);
    }
  }

  setPalette(palette) {
    if (!palette) return;
    this.activePalette = palette;

    if (this.primaryRift && typeof this.primaryRift.setPalette === 'function') {
      this.primaryRift.setPalette(palette);
    }
    if (this.secondaryRift && typeof this.secondaryRift.setPalette === 'function') {
      this.secondaryRift.setPalette(palette);
    }
    if (this._echoCoreMat) {
      this._echoCoreMat.color.setHex(palette.riftAAccent).multiplyScalar(1.45);
    }
    if (this.previewRing && this.previewRing.material) {
      this.previewRing.material.color.setHex(palette.riftA);
    }
  }

  _setupForestSpores() {
    const positions = new Float32Array(SPORE_COUNT * 3);
    const phases = new Float32Array(SPORE_COUNT);
    const scales = new Float32Array(SPORE_COUNT);
    this._sporeOff = new Float32Array(SPORE_COUNT * 3);
    this._sporePhase = phases;

    for (let i = 0; i < SPORE_COUNT; i++) {
      this._sporeOff[i * 3] = (Math.random() - 0.5) * 34;
      this._sporeOff[i * 3 + 1] = 0.4 + Math.random() * 13.5;
      this._sporeOff[i * 3 + 2] = (Math.random() - 0.5) * 36;
      phases[i] = Math.random() * Math.PI * 2;
      scales[i] = 0.38 + Math.random() * 0.48;
    }

    this._sporeGeo = new THREE.BufferGeometry();
    this._sporeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this._sporeGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this._sporeGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

    this._sporeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color(FOREST_PALETTE.SPORE_COLOR) },
        uSunColor: { value: new THREE.Color(0xfff6cf) },
      },
      vertexShader: SPORE_VERTEX,
      fragmentShader: SPORE_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._sporeMat.userData.shared = true;

    this._sporePoints = new THREE.Points(this._sporeGeo, this._sporeMat);
    this._sporePoints.frustumCulled = false;
    this.scene.add(this._sporePoints);
  }

  _setupFallingLeaves() {
    this._leafGeo = new THREE.PlaneGeometry(0.2, 0.28);
    const leafMat = this.textures.get('leaf');
    this._leafMesh = new THREE.InstancedMesh(this._leafGeo, leafMat, LEAF_COUNT);
    this._leafMesh.frustumCulled = false;

    this._leafDummy = new THREE.Object3D();
    this._leafOffX = new Float32Array(LEAF_COUNT);
    this._leafOffY = new Float32Array(LEAF_COUNT);
    this._leafOffZ = new Float32Array(LEAF_COUNT);
    this._leafSpeed = new Float32Array(LEAF_COUNT);
    this._leafPhase = new Float32Array(LEAF_COUNT);
    this._leafScale = new Float32Array(LEAF_COUNT);

    for (let i = 0; i < LEAF_COUNT; i++) {
      this._leafOffX[i] = (Math.random() - 0.5) * 30;
      this._leafOffY[i] = Math.random() * 14.0;
      this._leafOffZ[i] = (Math.random() - 0.5) * 32;
      this._leafSpeed[i] = 0.44 + Math.random() * 0.46;
      this._leafPhase[i] = Math.random() * Math.PI * 2;
      this._leafScale[i] = 0.72 + Math.random() * 0.65;
    }

    this.scene.add(this._leafMesh);
  }

  /** Levitating dark ruin shards drifting and bobbing high above courtyards (1 draw call). */
  _setupFloatingShards() {
    this._shardGeo = new THREE.IcosahedronGeometry(0.32, 0);
    const shardMat = this.textures.get('pebble');
    this._shardMesh = new THREE.InstancedMesh(this._shardGeo, shardMat, SHARD_COUNT);
    this._shardMesh.frustumCulled = false;
    this._shardMesh.castShadow = false;
    this._shardDummy = new THREE.Object3D();
    this._shardAngle = new Float32Array(SHARD_COUNT);
    this._shardRadius = new Float32Array(SHARD_COUNT);
    this._shardAlt = new Float32Array(SHARD_COUNT);
    this._shardPhase = new Float32Array(SHARD_COUNT);
    this._shardScaleX = new Float32Array(SHARD_COUNT);
    this._shardScaleY = new Float32Array(SHARD_COUNT);
    this._shardScaleZ = new Float32Array(SHARD_COUNT);
    for (let i = 0; i < SHARD_COUNT; i++) {
      this._shardAngle[i] = (i / SHARD_COUNT) * Math.PI * 2 + Math.random() * 0.4;
      this._shardRadius[i] = 9 + Math.random() * 16;
      this._shardAlt[i] = 7.5 + Math.random() * 9.0;
      this._shardPhase[i] = Math.random() * Math.PI * 2;
      const base = 0.45 + Math.random() * 1.4;
      this._shardScaleX[i] = base * (0.7 + Math.random() * 0.6);
      this._shardScaleY[i] = base * (1.0 + Math.random() * 1.2);
      this._shardScaleZ[i] = base * (0.7 + Math.random() * 0.6);
    }
    this.scene.add(this._shardMesh);
  }

  _setupButterflies() {
    this._butterflyGeo = new THREE.PlaneGeometry(0.32, 0.24, 2, 1);
    this._butterflyGeo.rotateX(-Math.PI * 0.5);

    const bMat = this.textures.get('butterfly');
    this._butterflyMesh = new THREE.InstancedMesh(this._butterflyGeo, bMat, BUTTERFLY_COUNT);
    this._butterflyMesh.frustumCulled = false;

    this._bfDummy = new THREE.Object3D();
    this._bfBaseX = new Float32Array(BUTTERFLY_COUNT);
    this._bfBaseY = new Float32Array(BUTTERFLY_COUNT);
    this._bfBaseZ = new Float32Array(BUTTERFLY_COUNT);
    this._bfRadius = new Float32Array(BUTTERFLY_COUNT);
    this._bfSpeed = new Float32Array(BUTTERFLY_COUNT);
    this._bfPhase = new Float32Array(BUTTERFLY_COUNT);
    this._bfScale = new Float32Array(BUTTERFLY_COUNT);

    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      this._bfBaseX[i] = (Math.random() - 0.5) * 26;
      this._bfBaseY[i] = 0.5 + Math.random() * 3.4; // low over the grass and meadow beds
      this._bfBaseZ[i] = (Math.random() - 0.5) * 28;
      this._bfRadius[i] = 1.1 + Math.random() * 2.4;
      this._bfSpeed[i] = (i % 2 === 0 ? 1 : -1) * (0.55 + Math.random() * 0.65);
      this._bfPhase[i] = Math.random() * Math.PI * 2;
      this._bfScale[i] = 0.75 + Math.random() * 0.55;
    }

    this.scene.add(this._butterflyMesh);
  }

  /**
   * Swaps the flat butterfly cards for shon's Meshy "Bioluminescent Sanctuary Butterfly" once the
   * GLB has loaded. The model has no texture, so wings get a glowing teal-to-cyan vertex tint.
   */
  _tryButterflyModel() {
    const parts = this.assets?.getInstancedParts?.('butterfly');
    if (!parts || parts.length === 0) return;
    this._bfModelReady = true;
    const geo = parts[0].geometry.clone();
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const halfX = Math.max(1e-4, (bb.max.x - bb.min.x) * 0.5);
    const p = geo.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const w = Math.min(1, Math.abs(p.getX(i)) / halfX);
      const wing = Math.min(1, Math.max(0, (w - 0.12) / 0.3));
      const tip = w * w;
      col[i * 3] = 0.06 + wing * (0.08 + tip * 0.45);
      col[i * 3 + 1] = 0.07 + wing * (0.5 + tip * 0.45);
      col[i * 3 + 2] = 0.09 + wing * (0.55 + tip * 0.4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.1,
      emissive: new THREE.Color(0x1aa89a),
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
    });
    this._butterflyMesh.geometry = geo;
    this._butterflyMesh.material = mat;
  }

  _setupCanopyBirds() {
    const verts = new Float32Array([
      0.0, 0.0, -0.32,  -1.15, 0.08, 0.22,  0.0, 0.0, 0.26,
      0.0, 0.0, -0.32,   0.0, 0.0, 0.26,    1.15, 0.08, 0.22,
    ]);
    this._birdGeo = new THREE.BufferGeometry();
    this._birdGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    this._birdGeo.computeVertexNormals();

    const birdMat = this.textures.get('bird');
    this._birdMesh = new THREE.InstancedMesh(this._birdGeo, birdMat, BIRD_COUNT);
    this._birdMesh.frustumCulled = false;

    this._birdDummy = new THREE.Object3D();
    this._birdRadius = new Float32Array(BIRD_COUNT);
    this._birdAlt = new Float32Array(BIRD_COUNT);
    this._birdSpeed = new Float32Array(BIRD_COUNT);
    this._birdPhase = new Float32Array(BIRD_COUNT);
    this._birdScale = new Float32Array(BIRD_COUNT);

    for (let i = 0; i < BIRD_COUNT; i++) {
      this._birdRadius[i] = 18.0 + (i % 4) * 7.5 + Math.random() * 4.0;
      this._birdAlt[i] = 24.0 + (i % 3) * 4.2 + Math.random() * 2.5;
      this._birdSpeed[i] = (i % 2 === 0 ? 1 : -1) * (0.14 + Math.random() * 0.09);
      this._birdPhase[i] = (i / BIRD_COUNT) * Math.PI * 2 + Math.random() * 0.5;
      this._birdScale[i] = 0.85 + Math.random() * 0.55;
    }

    this.scene.add(this._birdMesh);
  }

  _updateLivingAtmosphere(dt, time, centerPos) {
    if (typeof this.textures.updateWind === 'function') {
      this.textures.updateWind(time);
    }

    const showAmbient = this.particleScale > 0.25;
    const chId = this.activeZone?.meta?.chapterId ?? 1;
    const isUnderground = chId === 4;
    const isObservatory = chId === 5;
    const cx = centerPos.x;
    const cy = Math.floor(centerPos.y);
    const cz = centerPos.z;

    if (this._sporePoints && this._sporeMat) {
      this._sporePoints.visible = showAmbient;
      if (showAmbient) {
        this._sporeMat.uniforms.uTime.value = time;
        if (isUnderground) {
          this._sporeMat.uniforms.uBaseColor.value.setHex(0x46ffd4);
          this._sporeMat.uniforms.uSunColor.value.setHex(0xc4fff0);
        } else if (isObservatory) {
          this._sporeMat.uniforms.uBaseColor.value.setHex(0xb88cff);
          this._sporeMat.uniforms.uSunColor.value.setHex(0xffe6ba);
        } else {
          this._sporeMat.uniforms.uBaseColor.value.setHex(FOREST_PALETTE.SPORE_COLOR);
          this._sporeMat.uniforms.uSunColor.value.setHex(0xfff6cf);
        }

        const posAttr = this._sporeGeo.attributes.position;
        const arr = posAttr.array;
        for (let i = 0; i < SPORE_COUNT; i++) {
          const p = this._sporePhase[i];
          const idx = i * 3;
          arr[idx] = cx + this._sporeOff[idx] + Math.sin(time * 0.48 + p) * 0.82;
          arr[idx + 1] = cy + this._sporeOff[idx + 1] + Math.sin(time * 0.72 + p * 1.3) * 0.48;
          arr[idx + 2] = cz + this._sporeOff[idx + 2] + Math.cos(time * 0.42 + p * 0.8) * 0.82;
        }
        posAttr.needsUpdate = true;
      }
    }

    if (this._shardMesh) {
      const showShards = showAmbient && !isUnderground;
      this._shardMesh.visible = showShards;
      if (showShards) {
        const dummy = this._shardDummy;
        const drift = time * 0.035;
        for (let i = 0; i < SHARD_COUNT; i++) {
          const p = this._shardPhase[i];
          const a = this._shardAngle[i] + drift * (i % 2 === 0 ? 1 : -0.7);
          const r = this._shardRadius[i];
          dummy.position.set(
            cx + Math.cos(a) * r,
            cy + this._shardAlt[i] + Math.sin(time * 0.45 + p) * 0.6,
            cz + Math.sin(a) * r
          );
          dummy.rotation.set(time * 0.11 + p, time * 0.17 + p * 0.5, Math.sin(time * 0.2 + p) * 0.4);
          dummy.scale.set(this._shardScaleX[i], this._shardScaleY[i], this._shardScaleZ[i]);
          dummy.updateMatrix();
          this._shardMesh.setMatrixAt(i, dummy.matrix);
        }
        this._shardMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this._leafMesh) {
      const showLeaves = showAmbient && !isUnderground;
      this._leafMesh.visible = showLeaves;
      if (showLeaves) {
        const dummy = this._leafDummy;
        for (let i = 0; i < LEAF_COUNT; i++) {
          let oy = this._leafOffY[i] - this._leafSpeed[i] * dt;
          if (oy < -1.0) {
            oy = 13.0 + Math.random() * 2.5;
            this._leafOffX[i] = (Math.random() - 0.5) * 30;
            this._leafOffZ[i] = (Math.random() - 0.5) * 32;
          }
          this._leafOffY[i] = oy;

          const p = this._leafPhase[i];
          const swayX = Math.sin(time * 1.15 + p) * 0.85;
          const swayZ = Math.cos(time * 0.92 + p * 1.4) * 0.65;

          dummy.position.set(cx + this._leafOffX[i] + swayX, cy + oy, cz + this._leafOffZ[i] + swayZ);
          dummy.rotation.set(
            Math.sin(time * 1.6 + p) * 0.85,
            time * 0.7 + p,
            Math.cos(time * 1.3 + p) * 0.75
          );
          dummy.scale.setScalar(this._leafScale[i]);
          dummy.updateMatrix();
          this._leafMesh.setMatrixAt(i, dummy.matrix);
        }
        this._leafMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this._butterflyMesh) {
      if (!this._bfModelReady) this._tryButterflyModel();
      this._butterflyMesh.visible = showAmbient;
      if (showAmbient) {
        const dummy = this._bfDummy;
        for (let i = 0; i < BUTTERFLY_COUNT; i++) {
          const p = this._bfPhase[i];
          const spd = this._bfSpeed[i];
          const r = this._bfRadius[i];
          const ang = time * spd + p;
          const bx = cx + this._bfBaseX[i] + Math.cos(ang) * r;
          const bz = cz + this._bfBaseZ[i] + Math.sin(ang * 1.25) * r;
          const by = cy + this._bfBaseY[i] + Math.sin(time * 2.4 + p * 2.1) * 0.55;

          const vx = -Math.sin(ang) * spd;
          const vz = Math.cos(ang * 1.25) * spd * 1.25;
          const yaw = Math.atan2(vx, vz);

          dummy.position.set(bx, by, bz);
          dummy.rotation.set(0.18 * Math.sin(time * 3.0 + p), yaw, 0.22 * Math.cos(ang));
          dummy.scale.setScalar(this._bfScale[i]);
          // Wing beat for the Meshy model: fold the V of the wings in and out
          if (this._bfModelReady) dummy.scale.x *= 0.3 + 0.7 * Math.abs(Math.cos(time * 13.0 + p * 3.0));
          dummy.updateMatrix();
          this._butterflyMesh.setMatrixAt(i, dummy.matrix);
        }
        this._butterflyMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this._birdMesh) {
      const showBirds = showAmbient && !isUnderground;
      this._birdMesh.visible = showBirds;
      if (showBirds) {
        const dummy = this._birdDummy;
        for (let i = 0; i < BIRD_COUNT; i++) {
          const ang = time * this._birdSpeed[i] + this._birdPhase[i];
          const rad = this._birdRadius[i];
          const bx = cx + Math.cos(ang) * rad;
          const bz = cz - 10.0 + Math.sin(ang) * rad;
          const by = cy + this._birdAlt[i] + Math.sin(time * 0.45 + i) * 1.6;

          const dirSign = this._birdSpeed[i] >= 0 ? 1 : -1;
          const vx = -Math.sin(ang) * dirSign;
          const vz = Math.cos(ang) * dirSign;
          const yaw = Math.atan2(vx, vz);

          dummy.position.set(bx, by, bz);
          dummy.rotation.set(0, yaw, -0.24 * dirSign);
          dummy.scale.setScalar(this._birdScale[i]);
          dummy.updateMatrix();
          this._birdMesh.setMatrixAt(i, dummy.matrix);
        }
        this._birdMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  _updateAnimatedZoneProps(dt) {
    const speedScale = this.player?.reducedMotion ? 0.3 : 1.0;
    const step = dt * speedScale;
    for (let z = 0; z < this.zones.length; z++) {
      const props = this.zones[z].animatedProps;
      if (!props || props.length === 0) continue;
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!p.mesh) continue;
        if (p.rotSpeedX) p.mesh.rotation.x += p.rotSpeedX * step;
        if (p.rotSpeedY) p.mesh.rotation.y += p.rotSpeedY * step;
        if (p.rotSpeedZ) p.mesh.rotation.z += p.rotSpeedZ * step;
      }
    }
  }

  _buildPreviewRing() {
    const geo = new THREE.RingGeometry(0.92, 1.0, 40);
    geo.scale(PHYSICS.RIFT_HALF_W, PHYSICS.RIFT_HALF_H, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: this.activePalette.riftA,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.visible = false;
    this.vfxGroup.add(ring);
    this.previewRing = ring;
  }

  _getParticleMat(colorHex) {
    if (!this._particleMats.has(colorHex)) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorHex).multiplyScalar(1.42),
        toneMapped: false,
      });
      mat.userData.shared = true;
      this._particleMats.set(colorHex, mat);
    }
    return this._particleMats.get(colorHex);
  }

  _buildProtectedGeoSet() {
    const set = new Set([
      this._particleGeo,
      this._orbGeo,
      this._streakGeo,
      this._rippleGeo,
      this._sporeGeo,
      this._leafGeo,
      this._butterflyGeo,
      this._shardGeo,
      this._birdGeo,
      ...(this._echoGeos || []),
    ]);
    if (Rift._sharedGeos) {
      Object.values(Rift._sharedGeos).forEach((g) => set.add(g));
    }
    if (StalkerBloom._sharedGeos) {
      Object.values(StalkerBloom._sharedGeos).forEach((g) => set.add(g));
    }
    if (this.assets && typeof this.assets.getProtectedGeometries === 'function') {
      for (const g of this.assets.getProtectedGeometries()) {
        set.add(g);
      }
    }
    return set;
  }

  _createZoneInstance(zoneIndex, origin) {
    const zoneId = this._nextZoneId++;
    const meta = WORLD_MAP[zoneIndex] || WORLD_MAP[0];
    const group = new THREE.Group();
    this.scene.add(group);

    return {
      zoneIndex,
      zoneId,
      meta,
      origin: origin.clone(),
      exitAnchor: new THREE.Vector3(0, 0, -30),
      localDeathY: -10.5,
      spawnPos: origin.clone().add(new THREE.Vector3(0, 0.1, -3.5)),
      spawnYaw: 0,
      quote: '',
      preloadTriggerBox: null,
      group,
      animatedProps: [],
      cubes: [],
      prisms: [],
      chronosDomes: [],
      aetherCurrents: [],
      turrets: [],
      bridges: [],
      platforms: [],
      buttons: [],
      faithPlates: [],
      emitters: [],
      receivers: [],
      antlines: [],
      fizzlers: [],
      doors: [],
      wayshrines: [],
      loreMonoliths: [],
      lanterns: [],
      exitDoor: null,
      entryAirlockDoor: null,
      heartwoodCore: null,
      preloadStarted: false,
      nextZoneIndex: zoneIndex + 1 < TOTAL_ZONES ? zoneIndex + 1 : -1,
    };
  }

  addZoneEntity(zone, entity, listName) {
    entity.zoneId = zone.zoneId;
    if (zone[listName]) zone[listName].push(entity);
    if (entity.mesh) zone.group.add(entity.mesh);
    return entity;
  }

  _rebuildAggregatedLists() {
    this.cubes.length = 0;
    this.prisms.length = 0;
    this.chronosDomes.length = 0;
    this.aetherCurrents.length = 0;
    this.turrets.length = 0;
    this.bridges.length = 0;
    this.platforms.length = 0;
    this.buttons.length = 0;
    this.faithPlates.length = 0;
    this.emitters.length = 0;
    this.receivers.length = 0;
    this.antlines.length = 0;
    this.fizzlers.length = 0;
    this.doors.length = 0;
    this.wayshrines.length = 0;
    this.loreMonoliths.length = 0;
    this.lanterns.length = 0;
    this.heartwoodCore = null;

    for (let z = 0; z < this.zones.length; z++) {
      const zone = this.zones[z];
      for (let i = 0; i < zone.cubes.length; i++) this.cubes.push(zone.cubes[i]);
      for (let i = 0; i < zone.prisms.length; i++) this.prisms.push(zone.prisms[i]);
      for (let i = 0; i < zone.chronosDomes.length; i++) this.chronosDomes.push(zone.chronosDomes[i]);
      for (let i = 0; i < zone.aetherCurrents.length; i++) this.aetherCurrents.push(zone.aetherCurrents[i]);
      for (let i = 0; i < zone.turrets.length; i++) this.turrets.push(zone.turrets[i]);
      for (let i = 0; i < zone.bridges.length; i++) this.bridges.push(zone.bridges[i]);
      for (let i = 0; i < zone.platforms.length; i++) this.platforms.push(zone.platforms[i]);
      for (let i = 0; i < zone.buttons.length; i++) this.buttons.push(zone.buttons[i]);
      for (let i = 0; i < zone.faithPlates.length; i++) this.faithPlates.push(zone.faithPlates[i]);
      for (let i = 0; i < zone.emitters.length; i++) this.emitters.push(zone.emitters[i]);
      for (let i = 0; i < zone.receivers.length; i++) this.receivers.push(zone.receivers[i]);
      for (let i = 0; i < zone.antlines.length; i++) this.antlines.push(zone.antlines[i]);
      for (let i = 0; i < zone.fizzlers.length; i++) this.fizzlers.push(zone.fizzlers[i]);
      for (let i = 0; i < zone.doors.length; i++) this.doors.push(zone.doors[i]);
      for (let i = 0; i < zone.wayshrines.length; i++) this.wayshrines.push(zone.wayshrines[i]);
      for (let i = 0; i < zone.loreMonoliths.length; i++) this.loreMonoliths.push(zone.loreMonoliths[i]);
      for (let i = 0; i < zone.lanterns.length; i++) this.lanterns.push(zone.lanterns[i]);
      if (zone.heartwoodCore) this.heartwoodCore = zone.heartwoodCore;
    }
  }

  _disposeZone(zone) {
    if (!zone) return;

    if (this.primaryRift && this.primaryRift.zoneId === zone.zoneId) {
      this.primaryRift.dispose(this.vfxGroup);
      this.primaryRift = null;
    }
    if (this.secondaryRift && this.secondaryRift.zoneId === zone.zoneId) {
      this.secondaryRift.dispose(this.vfxGroup);
      this.secondaryRift = null;
    }

    if (this.player.heldCube && this.player.heldCube.zoneId === zone.zoneId) {
      this.player.heldCube.held = false;
      this.player.heldCube = null;
    }

    for (let i = 0; i < zone.bridges.length; i++) this.physics.setDynamicColliders(zone.bridges[i], []);
    for (let i = 0; i < zone.platforms.length; i++) this.physics.setDynamicColliders(zone.platforms[i], []);
    for (let i = 0; i < zone.doors.length; i++) this.physics.setDynamicColliders(zone.doors[i], []);
    for (let i = 0; i < zone.turrets.length; i++) this.physics.setDynamicColliders(zone.turrets[i], []);
    this.physics.removeZone(zone.zoneId);

    const protectedGeos = this._buildProtectedGeoSet();
    const disposedGeos = new Set();
    const disposedMats = new Set();
    const disposedTexs = new Set();

    zone.group.traverse((obj) => {
      if (!obj.isMesh && !obj.isPoints) return;
      // Instance attributes are owned by the batch, even when its geometry is shared.
      if (obj.isInstancedMesh) obj.dispose();
      if (obj.geometry && !protectedGeos.has(obj.geometry) && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || mat.userData?.shared || disposedMats.has(mat)) continue;
        for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
          const tex = mat[TEXTURE_SLOTS[s]];
          if (tex && !tex.userData?.shared && !disposedTexs.has(tex)) {
            tex.dispose();
            disposedTexs.add(tex);
          }
        }
        mat.dispose();
        disposedMats.add(mat);
      }
    });

    this.scene.remove(zone.group);

    const idx = this.zones.indexOf(zone);
    if (idx !== -1) this.zones.splice(idx, 1);
    this._rebuildAggregatedLists();
  }

  _clearAllZones() {
    this._pendingDisposeZones.length = 0;
    this._streamingZoneIndex = -1;
    this.clearRifts(true);
    this._clearTransientVFX();

    while (this.zones.length > 0) {
      this._disposeZone(this.zones[0]);
    }
    this.physics.clear();
    this.activeZone = null;
  }

  _clearTransientVFX() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      this.vfxGroup.remove(pr.orb, pr.streak);
      pr.streak.material.dispose();
    }
    this.projectiles.length = 0;

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      this.vfxGroup.remove(rp.mesh);
      rp.mesh.material.dispose();
    }
    this.ripples.length = 0;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      this.vfxGroup.remove(this.particles[i].mesh);
    }
    this.particles.length = 0;

    this._castBounceEnergy = 0;
    if (this._castBounceLight) this._castBounceLight.intensity = 0;
  }

  loadMenuShowcase() {
    this._clearAllZones();
    this._menuShowcaseActive = false;
    this.syncPlayerEcho(false, 0, false);

    const showcaseIdx = ZoneBuilder.hasZone(3) ? 3 : 0;
    const zone = this._createZoneInstance(showcaseIdx, this._spawnOrigin.set(0, 0, 0));
    ZoneBuilder.buildZoneImmediate(showcaseIdx, zone, this);
    this.zones.push(zone);
    this.activeZone = zone;
    this._rebuildAggregatedLists();
  }

  loadFromZone(zoneIndex, journeyState) {
    this._journeyRef = journeyState || null;
    this._clearAllZones();
    this._menuShowcaseActive = false;

    const zone = this._createZoneInstance(zoneIndex, this._spawnOrigin.set(0, 0, 0));
    ZoneBuilder.buildZoneImmediate(zoneIndex, zone, this);
    this.zones.push(zone);
    this.activeZone = zone;
    this._rebuildAggregatedLists();

    const ws = zone.wayshrines[0];
    if (ws) {
      ws.ignite(this, true);
      this.player.setSpawn(ws.spawnPos, ws.spawnYaw);
    } else {
      this.player.setSpawn(zone.spawnPos, zone.spawnYaw);
    }

    if (!this.voice && zone.quote && typeof this.ui.saySylva === 'function') {
      this.ui.saySylva(zone.quote);
    }
    if (typeof this.ui.showRegionBanner === 'function') {
      this.ui.showRegionBanner(zone.meta);
    }
  }

  restartAtWayshrine(journeyState = null) {
    const j = journeyState || this._journeyRef;
    const targetIdx = this.activeZone ? this.activeZone.zoneIndex : (j?.activeZoneIndex ?? 0);
    this.loadFromZone(targetIdx, j);
  }

  onExitDoorUnlocked(zoneId) {
    const zone = this.zones.find((z) => z.zoneId === zoneId);
    if (zone) this.preloadNextZone(zone);
  }

  preloadNextZone(fromZone) {
    if (!fromZone || fromZone.preloadStarted) return;
    const nextIdx = fromZone.nextZoneIndex;
    if (nextIdx < 0 || nextIdx >= TOTAL_ZONES) return;
    if (this._streamingZoneIndex === nextIdx) return;
    if (this.zones.some((z) => z.zoneIndex === nextIdx)) return;

    fromZone.preloadStarted = true;
    this._streamingZoneIndex = nextIdx;

    const nextOrigin = fromZone.origin.clone().add(fromZone.exitAnchor);
    const nextZone = this._createZoneInstance(nextIdx, nextOrigin);

    const runStages = async () => {
      try {
        ZoneBuilder.buildStageGeometry(nextIdx, nextZone, this);
        await new Promise((r) => requestAnimationFrame(r));
        if (!this.zones.includes(fromZone)) {
          this._disposeZone(nextZone);
          return;
        }

        ZoneBuilder.buildStageEntities(nextIdx, nextZone, this);
        this.zones.push(nextZone);
        this._rebuildAggregatedLists();
        await new Promise((r) => requestAnimationFrame(r));
        if (!this.zones.includes(nextZone)) return;

        ZoneBuilder.buildStageForest(nextIdx, nextZone, this);
        ZoneBuilder.validateZone(nextZone, this);
      } finally {
        if (this._streamingZoneIndex === nextIdx) {
          this._streamingZoneIndex = -1;
        }
      }
    };
    runStages();
  }

  onWayshrineReached(wayshrine, isFirstIgnition) {
    const newZone = this.zones.find((z) => z.zoneId === wayshrine.zoneId);
    if (!newZone) return;

    const prevZone = this.activeZone && this.activeZone.zoneId !== newZone.zoneId ? this.activeZone : null;
    this.activeZone = newZone;
    this.player.setSpawnPointOnly(wayshrine.spawnPos, wayshrine.spawnYaw);

    if (prevZone) {
      if (this.primaryRift && this.primaryRift.zoneId === prevZone.zoneId) {
        this.primaryRift.dispose(this.vfxGroup);
        this.primaryRift = null;
      }
      if (this.secondaryRift && this.secondaryRift.zoneId === prevZone.zoneId) {
        this.secondaryRift.dispose(this.vfxGroup);
        this.secondaryRift = null;
      }

      if (newZone.entryAirlockDoor) {
        newZone.entryAirlockDoor.sealShut(this);
      } else if (prevZone.exitDoor) {
        prevZone.exitDoor.sealShut(this);
      }
      this._pendingDisposeZones.push({ zone: prevZone, timer: 0.95 });
    }

    if (!this.voice && newZone.quote && typeof this.ui.saySylva === 'function') {
      this.ui.saySylva(newZone.quote);
    }

    if (typeof this.onWayshrineLit === 'function') {
      this.onWayshrineLit(newZone.zoneIndex, wayshrine.wayshrineId, isFirstIgnition);
    }
  }

  getTimeScaleAt(pos) {
    let scale = 1.0;
    for (let i = 0; i < this.chronosDomes.length; i++) {
      const dome = this.chronosDomes[i];
      if (dome.containsPoint(pos) && dome.timeScale < scale) {
        scale = dome.timeScale;
      }
    }
    return scale;
  }

  sampleAetherCurrent(body, outSample) {
    for (let i = 0; i < this.aetherCurrents.length; i++) {
      if (this.aetherCurrents[i].sampleBody(body, outSample)) {
        return true;
      }
    }
    return false;
  }

  isLoreDiscovered(loreId) {
    return Boolean(this._journeyRef?.discoveredLore?.includes(loreId));
  }

  triggerReactiveLine(lineId, forceReplay = false) {
    if (typeof this.onReactiveLine === 'function') {
      this.onReactiveLine(lineId, forceReplay);
    }
  }

  getDeathY() {
    if (!this.activeZone) return -12;
    let lowest = this.activeZone.origin.y + this.activeZone.localDeathY;
    for (let i = 0; i < this.zones.length; i++) {
      const candidate = this.zones[i].origin.y + this.zones[i].localDeathY;
      if (candidate < lowest) lowest = candidate;
    }
    return lowest;
  }

  isWingFlagSet(flagKey) {
    return Boolean(this._journeyRef?.wingFlags?.[flagKey]);
  }

  setWingFlag(flagKey) {
    if (this._journeyRef && this._journeyRef.wingFlags) {
      this._journeyRef.wingFlags[flagKey] = true;
    }
    if (typeof this.onWingFlagSet === 'function') {
      this.onWingFlagSet(flagKey);
    }
  }

  triggerHeartwoodEnding() {
    if (typeof this.onJourneyComplete === 'function') {
      setTimeout(() => this.onJourneyComplete(), 1600);
    }
  }

  isChannelActive(channelId, zoneId = null) {
    const scopeId = zoneId !== null ? zoneId : this._updatingZoneId;
    for (let i = 0; i < this.buttons.length; i++) {
      const b = this.buttons[i];
      if (b.channelId === channelId && b.isActive && (scopeId === null || b.zoneId === scopeId)) {
        return true;
      }
    }
    for (let i = 0; i < this.receivers.length; i++) {
      const r = this.receivers[i];
      if (r.channelId === channelId && r.isActive && (scopeId === null || r.zoneId === scopeId)) {
        return true;
      }
    }
    return false;
  }

  clearRifts(silent = false) {
    if (this.primaryRift) {
      if (!silent) this.spawnBurst(this.primaryRift.position, this.activePalette.riftA, 16);
      this.primaryRift.dispose(this.vfxGroup);
      this.primaryRift = null;
    }
    if (this.secondaryRift) {
      if (!silent) this.spawnBurst(this.secondaryRift.position, this.activePalette.riftB, 16);
      this.secondaryRift.dispose(this.vfxGroup);
      this.secondaryRift = null;
    }
    if (!silent) this.audio.play('veil_fizzle');
  }

  _computeClampedPlacement(hit, outPos, outNormal) {
    outNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
    outNormal.set(Math.round(outNormal.x), Math.round(outNormal.y), Math.round(outNormal.z)).normalize();

    const col = hit.object.userData.collider;
    outPos.copy(hit.point);

    if (col && col.box) {
      const box = col.box;
      const clampAxis = (axis, margin) => {
        const span = box.max[axis] - box.min[axis];
        if (span < margin * 2) {
          outPos[axis] = (box.min[axis] + box.max[axis]) * 0.5;
        } else {
          outPos[axis] = Math.max(box.min[axis] + margin, Math.min(box.max[axis] - margin, outPos[axis]));
        }
      };

      if (Math.abs(outNormal.x) > 0.5) {
        clampAxis('y', PHYSICS.RIFT_HALF_H);
        clampAxis('z', PHYSICS.RIFT_HALF_W);
      } else if (Math.abs(outNormal.z) > 0.5) {
        clampAxis('y', PHYSICS.RIFT_HALF_H);
        clampAxis('x', PHYSICS.RIFT_HALF_W);
      } else {
        clampAxis('x', PHYSICS.RIFT_HALF_W);
        clampAxis('z', PHYSICS.RIFT_HALF_H);
      }
    }

    outPos.addScaledVector(outNormal, 0.036);
  }

  updatePreview(hit, activeColorHex = null) {
    if (!this.previewRing) return;
    const canCast = Boolean(hit && (hit.object.userData.riftable || hit.object.userData.portalable));
    if (!canCast) {
      this.previewRing.visible = false;
      return;
    }

    this._computeClampedPlacement(hit, this._tmpPos, this._tmpNormal);
    if (Math.abs(this._tmpNormal.y) > 0.9) this._tmpUp.set(0, 0, -1);
    else this._tmpUp.set(0, 1, 0);

    this._tmpRight.crossVectors(this._tmpUp, this._tmpNormal).normalize();
    this._tmpUp.crossVectors(this._tmpNormal, this._tmpRight).normalize();

    this._tmpBasis.makeBasis(this._tmpRight, this._tmpUp, this._tmpNormal);
    this.previewRing.quaternion.setFromRotationMatrix(this._tmpBasis);
    this.previewRing.position.copy(this._tmpPos).addScaledVector(this._tmpNormal, 0.012);
    this.previewRing.material.color.setHex(activeColorHex ?? this.activePalette.riftA);
    this.previewRing.visible = true;
  }

  tryPlaceRift(color, hit) {
    this._computeClampedPlacement(hit, this._tmpPos, this._tmpNormal);
    const isPrimary = color === RIFT_COLOR.PRIMARY || color === RIFT_COLOR.GREEN;
    const other = isPrimary ? this.secondaryRift : this.primaryRift;
    if (other && other.normal.dot(this._tmpNormal) > 0.9 && other.position.distanceTo(this._tmpPos) < 1.85) {
      return false;
    }

    const old = isPrimary ? this.primaryRift : this.secondaryRift;
    if (old) old.dispose(this.vfxGroup);

    const rift = new Rift(color, this._tmpPos, this._tmpNormal, this.activePalette);
    rift.zoneId = hit.object.userData.zoneId ?? (this.activeZone ? this.activeZone.zoneId : null);
    rift.placedYaw = this.player?.yaw ?? 0;
    this.vfxGroup.add(rift.mesh);

    if (isPrimary) this.primaryRift = rift;
    else this.secondaryRift = rift;

    if (typeof this.onRiftCast === 'function') this.onRiftCast(color);
    const hex = isPrimary ? this.activePalette.riftA : this.activePalette.riftB;
    this.spawnBurst(rift.position, hex, 22);
    this.spawnEnergyRipple(rift.position, rift.normal, hex);
    return true;
  }

  spawnEnergyRipple(pos, normal, colorHex) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(1.55),
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this._rippleGeo, mat);

    if (Math.abs(normal.y) > 0.9) this._tmpUp.set(0, 0, -1);
    else this._tmpUp.set(0, 1, 0);
    this._tmpRight.crossVectors(this._tmpUp, normal).normalize();
    this._tmpUp.crossVectors(normal, this._tmpRight).normalize();

    this._tmpBasis.makeBasis(this._tmpRight, this._tmpUp, normal);
    mesh.quaternion.setFromRotationMatrix(this._tmpBasis);
    mesh.position.copy(pos).addScaledVector(normal, 0.05);
    this.vfxGroup.add(mesh);
    this.ripples.push({ mesh, life: 0.34, maxLife: 0.34 });
  }

  spawnLaserFlash(fromPos, toPos, color, exactStart = false) {
    // exactStart: fromPos is already the gauntlet's palm; otherwise drop a little below the eye
    this._tmpStart.set(fromPos.x, fromPos.y - (exactStart ? 0 : 0.16), fromPos.z);
    const isPrimary = color === RIFT_COLOR.PRIMARY || color === RIFT_COLOR.GREEN;
    const hex = isPrimary ? this.activePalette.riftA : this.activePalette.riftB;

    const orb = new THREE.Mesh(this._orbGeo, this._getParticleMat(hex));
    orb.position.copy(this._tmpStart);
    // From the palm the orb sits right in front of the camera: keep it a small spark
    if (exactStart) orb.scale.setScalar(0.3);
    this.vfxGroup.add(orb);

    const dist = Math.max(0.1, this._tmpStart.distanceTo(toPos));
    const streakMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(1.6),
      transparent: true,
      opacity: 0.84,
      toneMapped: false,
    });
    const streak = new THREE.Mesh(this._streakGeo, streakMat);
    streak.position.addVectors(this._tmpStart, toPos).multiplyScalar(0.5);
    this._tmpDir.subVectors(toPos, this._tmpStart).multiplyScalar(1 / dist);
    streak.quaternion.setFromUnitVectors(this._upAxis, this._tmpDir);
    streak.scale.set(exactStart ? 0.45 : 1, dist, exactStart ? 0.45 : 1);
    this.vfxGroup.add(streak);

    this.projectiles.push({
      orb,
      streak,
      start: this._tmpStart.clone(),
      end: toPos.clone(),
      t: 0,
      dur: 0.11,
    });
  }

  spawnBurst(pos, colorHex, count = 12) {
    const scaled = Math.max(1, Math.round(count * this.particleScale));
    const maxParticles = Math.round(180 * this.particleScale) + 20;
    const mat = this._getParticleMat(colorHex);

    for (let i = 0; i < scaled; i++) {
      if (this.particles.length >= maxParticles) {
        const oldest = this.particles.shift();
        this.vfxGroup.remove(oldest.mesh);
      }
      const mesh = new THREE.Mesh(this._particleGeo, mat);
      mesh.position.copy(pos);
      this.vfxGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 6.2,
        vy: Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 6.2,
        life: 0.28 + Math.random() * 0.22,
      });
    }
  }

  _updateTransientVFX(dt) {
    if (this._castBounceEnergy > 0 && this._castBounceLight) {
      this._castBounceEnergy = Math.max(0, this._castBounceEnergy - dt * 3.8);
      this._castBounceLight.intensity = this._castBounceEnergy * this._castBounceEnergy * 4.6;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt / pr.dur;
      const k = Math.min(1, pr.t);
      pr.orb.position.lerpVectors(pr.start, pr.end, k);
      pr.streak.material.opacity = (1 - k) * 0.84;
      if (pr.t >= 1) {
        this.vfxGroup.remove(pr.orb, pr.streak);
        pr.streak.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.life -= dt;
      const progress = 1 - Math.max(0, rp.life / rp.maxLife);
      rp.mesh.scale.setScalar(1.0 + progress * 0.85);
      rp.mesh.material.opacity = (1 - progress) * 0.90;
      if (rp.life <= 0) {
        this.vfxGroup.remove(rp.mesh);
        rp.mesh.material.dispose();
        this.ripples.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 11.5 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 2.1));
      if (pt.life <= 0) {
        this.vfxGroup.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  updateAmbient(dt, time) {
    this.syncPlayerEcho(false, time, false);
    this._updateLivingAtmosphere(dt, time, this._spawnOrigin.set(0, 1.5, -14));
    this._updateAnimatedZoneProps(dt);

    if (!this._menuShowcaseActive && this.activeZone && !this.primaryRift && !this.secondaryRift) {
      this._menuShowcaseActive = true;
      const isOverlook = this.activeZone.zoneIndex === 3;
      const gp = new Rift(
        RIFT_COLOR.PRIMARY,
        isOverlook ? new THREE.Vector3(-11.66, 5.4, -23.5) : new THREE.Vector3(-8.66, 2.4, -7.2),
        new THREE.Vector3(1, 0, 0),
        this.activePalette
      );
      const yp = new Rift(
        RIFT_COLOR.SECONDARY,
        isOverlook ? new THREE.Vector3(11.66, 9.4, -23.5) : new THREE.Vector3(8.66, 5.6, -25.2),
        new THREE.Vector3(-1, 0, 0),
        this.activePalette
      );
      gp.zoneId = this.activeZone.zoneId;
      yp.zoneId = this.activeZone.zoneId;
      this.vfxGroup.add(gp.mesh, yp.mesh);
      this.primaryRift = gp;
      this.secondaryRift = yp;
    }

    if (this.primaryRift) this.primaryRift.update(dt, this, time);
    if (this.secondaryRift) this.secondaryRift.update(dt, this, time);
    for (let i = 0; i < this.wayshrines.length; i++) {
      const ws = this.wayshrines[i];
      ws.crystal.rotation.y += dt * 0.7;
      ws.haloRing.rotation.z += dt * 0.5;
    }
    this._updateTransientVFX(dt);
  }

  update(dt, time) {
    if (this._menuShowcaseActive) {
      this._menuShowcaseActive = false;
      this.clearRifts(true);
    }

    this._updateLivingAtmosphere(dt, time, this.player.position);
    this._updateAnimatedZoneProps(dt);

    for (let i = 0; i < this.chronosDomes.length; i++) {
      const dome = this.chronosDomes[i];
      this._updatingZoneId = dome.zoneId;
      dome.update(dt, this, time);
    }
    for (let i = 0; i < this.aetherCurrents.length; i++) {
      const stream = this.aetherCurrents[i];
      this._updatingZoneId = stream.zoneId;
      stream.update(dt, this, time);
    }

    for (let i = 0; i < this.platforms.length; i++) {
      const pl = this.platforms[i];
      this._updatingZoneId = pl.zoneId;
      pl.update(dt, this, time);
    }
    this._updatingZoneId = null;

    for (let i = 0; i < this.bridges.length; i++) {
      this.bridges[i].update(dt, this, time);
    }

    this.player.update(dt, this);
    this.syncPlayerEcho(Boolean(this.primaryRift && this.secondaryRift), time);

    for (let i = 0; i < this.cubes.length; i++) this.cubes[i].update(dt, this);
    for (let i = 0; i < this.prisms.length; i++) this.prisms[i].update(dt, this, time);

    let alertState = 'none';
    for (let i = 0; i < this.turrets.length; i++) {
      const bloom = this.turrets[i];
      bloom.update(dt, this, time);
      if (bloom.state === 'firing') alertState = 'firing';
      else if (bloom.state === 'tracking' && alertState !== 'firing') alertState = 'tracking';
    }
    this.bloomAlertState = alertState;

    for (let i = 0; i < this.faithPlates.length; i++) this.faithPlates[i].update(dt, this);
    for (let i = 0; i < this.fizzlers.length; i++) this.fizzlers[i].update(dt, this, time);
    for (let i = 0; i < this.emitters.length; i++) this.emitters[i].update(dt, this);
    for (let i = 0; i < this.buttons.length; i++) this.buttons[i].update(dt, this);
    for (let i = 0; i < this.receivers.length; i++) this.receivers[i].update(dt, this);
    for (let i = 0; i < this.antlines.length; i++) this.antlines[i].update(dt, this, time);
    for (let i = 0; i < this.doors.length; i++) this.doors[i].update(dt, this);
    for (let i = 0; i < this.wayshrines.length; i++) this.wayshrines[i].update(dt, this, time);
    for (let i = 0; i < this.loreMonoliths.length; i++) this.loreMonoliths[i].update(dt, this, time);
    for (let i = 0; i < this.lanterns.length; i++) this.lanterns[i].update(dt, this, time);
    if (this.heartwoodCore) this.heartwoodCore.update(dt, this, time);

    if (this.activeZone && !this.activeZone.preloadStarted && this.activeZone.preloadTriggerBox) {
      if (this.player.getBoundingBox().intersectsBox(this.activeZone.preloadTriggerBox)) {
        this.preloadNextZone(this.activeZone);
      }
    }

    if (this.primaryRift) this.primaryRift.update(dt, this, time);
    if (this.secondaryRift) this.secondaryRift.update(dt, this, time);

    for (let i = this._pendingDisposeZones.length - 1; i >= 0; i--) {
      const entry = this._pendingDisposeZones[i];
      entry.timer -= dt;
      if (entry.timer <= 0) {
        this._pendingDisposeZones.splice(i, 1);
        if (entry.zone !== this.activeZone) {
          this._disposeZone(entry.zone);
        }
      }
    }

    this._updateTransientVFX(dt);
  }
}
