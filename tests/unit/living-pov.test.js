// @vitest-environment jsdom
// The "alive" first-person view: stride-synced footsteps, spring landings, the gauntlet getting
// real movement data, and the Rift Warden body (portal echo + first-person legs).
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PlayerController } from '../../js/player/PlayerController.js';
import { RiftHand } from '../../js/player/RiftHand.js';
import { RiftWardenKit, RiftWardenAvatar } from '../../js/player/RiftWarden.js';
import { PHYSICS } from '../../js/core/Constants.js';
import { buildZone } from './level-helpers.js';

function makePlayer() {
  const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.1, 240);
  const p = new PlayerController(camera, document.createElement('canvas'));
  p._updateAimAndPrompts = () => {};
  p._updateHeldAndPrismRotation = () => {};
  const sounds = [];
  const world = {
    audio: { play: (n) => sounds.push(n) },
    getTimeScaleAt: () => 1,
    physics: {
      stepBody(body, dt) {
        body.position.addScaledVector(body.velocity, dt);
        if (body.position.y <= 0) {
          if (!body.grounded && body.velocity.y < -2) body.onLand(-body.velocity.y, world);
          body.position.y = 0; body.velocity.y = 0; body.grounded = true;
        } else {
          body.velocity.y -= 20 * dt; body.grounded = false;
        }
      },
    },
  };
  const input = {
    lookYawDelta: 0, lookPitchDelta: 0, swayDeltaX: 0, swayDeltaY: 0,
    moveForward: 0, moveStrafe: 0, jumpPressed: false, interactPressed: false,
    getTriggeredRiftColor: () => null,
  };
  p.input = input;
  p.setSpawn(new THREE.Vector3(0, 0, 0), 0);
  return { p, world, sounds, input, camera };
}

describe('living first-person camera', () => {
  it('plays one footstep per ~2.2 m and counts them for the footfall glyphs', () => {
    const { p, world, sounds, input } = makePlayer();
    input.moveForward = 1;
    for (let i = 0; i < 120 * 3; i++) p.update(1 / 120, world);
    const dist = Math.abs(p.position.z);
    const steps = sounds.filter((s) => s === 'step').length;
    expect(steps).toBe(p.footstepCount);
    expect(steps).toBeGreaterThan(dist / 2.2 - 2);
    expect(steps).toBeLessThan(dist / 2.2 + 2);
  });

  it('bobs while walking and settles back to eye height when you stop', () => {
    const { p, world, input, camera } = makePlayer();
    input.moveForward = 1;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < 240; i++) {
      p.update(1 / 120, world);
      if (i > 120) { minY = Math.min(minY, camera.position.y); maxY = Math.max(maxY, camera.position.y); }
    }
    expect(maxY - minY).toBeGreaterThan(0.02);
    input.moveForward = 0;
    for (let i = 0; i < 240; i++) p.update(1 / 120, world);
    expect(Math.abs(camera.position.y - PHYSICS.EYE_HEIGHT)).toBeLessThan(0.008); // only breathing left
  });

  it('landing dips the view on a spring that comes back to rest', () => {
    const { p, world, camera } = makePlayer();
    p.position.y = 4; p.grounded = false;
    let minOffset = 0;
    for (let i = 0; i < 240; i++) {
      p.update(1 / 120, world);
      if (p.grounded) minOffset = Math.min(minOffset, p._landY);
    }
    expect(minOffset).toBeLessThan(-0.02);
    for (let i = 0; i < 240; i++) p.update(1 / 120, world);
    expect(Math.abs(p._landY)).toBeLessThan(0.002);
    expect(Math.abs(camera.position.y - PHYSICS.EYE_HEIGHT)).toBeLessThan(0.008);
  });

  it('reduced motion keeps the camera perfectly still', () => {
    const { p, world, input, camera } = makePlayer();
    p.setReducedMotion(true);
    input.moveForward = 1; input.moveStrafe = 1;
    for (let i = 0; i < 200; i++) {
      p.update(1 / 120, world);
      expect(camera.position.y).toBeCloseTo(PHYSICS.EYE_HEIGHT, 6);
      expect(camera.rotation.z).toBe(0);
    }
  });

  it('the gauntlet gets real movement data (holding a relic no longer switches on reduced motion)', () => {
    const { p, world, input } = makePlayer();
    const accentBefore = p.hand.activeColorHex;
    p.heldCube = { held: true, isPrism: false, position: new THREE.Vector3() };
    input.moveForward = 1;
    for (let i = 0; i < 120; i++) p.update(1 / 120, world);
    expect(p.hand._reducedMotion).toBe(false);
    expect(p.hand._isHolding).toBe(true);
    expect(p.hand._bobBlend).toBeGreaterThan(0.5);
    expect(p.hand.activeColorHex).toBe(accentBefore);
  });
});

describe('gauntlet reacts to movement', () => {
  it('lags behind mouse turns then settles', () => {
    const hand = new RiftHand(16 / 9);
    hand.update(1 / 60, { speed: 0, grounded: true, swayX: 0.03, swayY: 0 });
    let peak = 0;
    for (let i = 0; i < 20; i++) { hand.update(1 / 60, { speed: 0, grounded: true }); peak = Math.min(peak, hand._swayX); }
    expect(peak).toBeLessThan(-0.005);
    for (let i = 0; i < 120; i++) hand.update(1 / 60, { speed: 0, grounded: true });
    expect(Math.abs(hand._swayX)).toBeLessThan(0.001);
  });
});

describe('Rift Warden body', () => {
  it('echo is a full figure on the portal layer; first-person body has no head or arms', () => {
    const kit = new RiftWardenKit();
    const echo = new RiftWardenAvatar(kit, { variant: 'echo', layer: 1 });
    const fp = new RiftWardenAvatar(kit, { variant: 'firstPerson', layer: 2 });
    let echoMeshes = 0;
    echo.group.traverse((o) => { if (o.isMesh) { echoMeshes++; expect(o.layers.mask).toBe(1 << 1); } });
    fp.group.traverse((o) => { if (o.isMesh || o.isPoints) expect(o.layers.mask).toBe(1 << 2); });
    expect(echoMeshes).toBeGreaterThan(30);
    expect(echo.hood).toBeTruthy();
    expect(fp.hood).toBeUndefined();
    expect(fp.arms).toBeUndefined();
    expect(fp.legs).toHaveLength(2);
    // Walking swings the legs in opposition
    for (let i = 0; i < 30; i++) fp.update(1 / 60, { x: 0, y: 0, z: 0 }, 0, { speed: 7.8, grounded: true, stridePhase: Math.PI * 0.5 });
    expect(Math.sign(fp.legs[0].hip.rotation.x - 0.2)).toBe(-Math.sign(fp.legs[1].hip.rotation.x - 0.2));
  });

  it('world shows the first-person body only under the eye and leaves glyphs on footsteps', () => {
    const { world } = buildZone(0);
    const camera = new THREE.PerspectiveCamera();
    world.player = Object.assign(world.player, {
      camera, velocity: new THREE.Vector3(), yaw: 0, grounded: true, inAether: false,
      _stridePhase: 0, footstepCount: 0, footstepSide: 1,
    });
    camera.position.set(0, PHYSICS.EYE_HEIGHT, 0);
    world.syncPlayerEcho(false, 1);
    world.syncPlayerEcho(false, 1.02);
    expect(world._fpAvatar.group.visible).toBe(true);
    expect(world._echoGroup.visible).toBe(false);
    world.player.footstepCount = 1;
    world.syncPlayerEcho(true, 1.04);
    expect(world._echoGroup.visible).toBe(true);
    expect(world._footGlyphs.pool.some((g) => g.mesh.visible)).toBe(true);
    camera.position.set(10, 5, 10); // a cinematic took the camera
    world.syncPlayerEcho(false, 1.06);
    expect(world._fpAvatar.group.visible).toBe(false);
    world.syncPlayerEcho(false, 1.08, false); // menu
    expect(world._footGlyphs.pool.some((g) => g.mesh.visible)).toBe(false);
  });
});

describe('gauntlet signature moves', () => {
  it('every action plays its own move, and the hand settles back to its pose', async () => {
    const { HAND_MOVES } = await import('../../js/player/RiftHand.js');
    const hand = new RiftHand(16 / 9);
    const st = { speed: 0, grounded: true };
    const actions = [
      ['castPrimary', () => hand.triggerCast('green')],
      ['castSecondary', () => hand.triggerCast('yellow')],
      ['fizzle', () => hand.triggerFizzle()],
      ['grab', () => hand.triggerGrab()],
      ['release', () => hand.triggerRelease()],
      ['jump', () => hand.triggerJump()],
      ['land', () => hand.triggerLand(1)],
      ['interact', () => hand.triggerInteractPulse()],
      ['prismStep', () => hand.triggerPrismRotate(1, true)],
      ['transit', () => hand.triggerTransit('green')],
      ['damage', () => hand.triggerDamage()],
      ['bloomStrike', () => hand.triggerBloomStrike()],
    ];
    const keys = new Set();
    for (const [name, fire] of actions) {
      fire();
      expect(hand.lastMove).toBe(name);
      expect(HAND_MOVES[name]).toBeTruthy();
      keys.add(JSON.stringify(HAND_MOVES[name].keys));
      for (let i = 0; i < 90; i++) hand.update(1 / 60, st);
      expect(hand._moves.filter((m) => !m.name.startsWith('idle'))).toHaveLength(0);
    }
    expect(keys.size).toBe(actions.length); // no two actions share a move
  });

  it('standing still cycles through different idle fidgets', () => {
    const hand = new RiftHand(16 / 9);
    const seen = [];
    for (let i = 0; i < 60 * 30; i++) {
      hand.update(1 / 60, { speed: 0, grounded: true });
      if (hand.lastMove && seen[seen.length - 1] !== hand.lastMove) seen.push(hand.lastMove);
    }
    expect(new Set(seen).size).toBe(3);
  });
});

describe('gauntlet charge colour', () => {
  it('glows emerald until the emerald rift is open, then solar, then the colour you cast last', () => {
    const { p, world } = makePlayer();
    const glow = () => p.hand._chargeKey;
    p.update(1 / 120, world);
    expect(glow()).toBe('primary');
    world.primaryRift = {};
    p.update(1 / 120, world);
    expect(glow()).toBe('secondary');
    world.secondaryRift = {};
    p._lastCastColor = 'green';
    p.update(1 / 120, world);
    expect(glow()).toBe('primary');
    // the armour's emissive actually turns toward the rift colour
    const target = p.hand._targetCharge.clone();
    for (let i = 0; i < 120; i++) p.hand.update(1 / 60, { speed: 0, grounded: true });
    expect(p.hand._chargeColor.equals(target) || p.hand._chargeColor.clone().sub(target).r < 0.02).toBe(true);
  });
});
