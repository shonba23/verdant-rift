// Builds real zones from the level data in jsdom (no WebGL needed) for geometry checks.
import * as THREE from 'three';
import '../../js/world/zones/PrologueZones.js';
import '../../js/world/zones/Chapter1Zones.js';
import '../../js/world/zones/Chapter2Zones.js';
import '../../js/world/zones/Chapter3Zones.js';
import '../../js/world/zones/Chapter4Zones.js';
import '../../js/world/zones/Chapter5Zones.js';
import '../../js/world/zones/Chapter6Zones.js';
import '../../js/world/zones/Chapter7Zones.js';
import '../../js/world/zones/Chapter8Zones.js';
import { ZoneBuilder } from '../../js/world/ZoneBuilder.js';
import { WorldStreamer } from '../../js/world/WorldStreamer.js';
import { PhysicsWorld } from '../../js/core/PhysicsWorld.js';
import { TextureFactory } from '../../js/core/TextureFactory.js';

let textures = null;

export function buildZone(zoneIndex) {
  textures = textures || new TextureFactory();
  const physics = new PhysicsWorld();
  const player = { position: new THREE.Vector3(), gun: null, heldCube: null, setSpawn() {}, setSpawnPointOnly() {} };
  const audio = { play() {}, setGameplayPaused() {} };
  const ui = { saySylva() {}, showRegionBanner() {} };
  const world = new WorldStreamer(new THREE.Scene(), physics, textures, audio, player, ui, null);
  const zone = world._createZoneInstance(zoneIndex, new THREE.Vector3());
  const warn = console.warn; console.warn = () => {};
  try { ZoneBuilder.buildZoneImmediate(zoneIndex, zone, world); } finally { console.warn = warn; }
  world.zones.push(zone);
  world.activeZone = zone;
  world._rebuildAggregatedLists();
  return { world, zone, physics };
}
