import * as THREE from 'three';

/** Abstract Base Class for all 3D entities in the Aperture Test Chamber */
export class Entity {
  constructor(position = new THREE.Vector3()) {
    this.position = position.clone();
    this.mesh = null;
    this.disposed = false;
  }

  update(dt, chamber, time) {}

  dispose(parentGroup) {
    if (this.mesh && parentGroup) parentGroup.remove(this.mesh);
    this.disposed = true;
  }
}

/** Dynamic body governed by PhysicsWorld (Player, WeightedCube) */
export class PhysicsEntity extends Entity {
  constructor(position, halfW, height) {
    super(position);
    this.halfW = halfW;
    this.height = height;
    this.velocity = new THREE.Vector3();
    this.grounded = false;
    this.useGravity = true;
    this.portalCooldown = 0;
    this.onGel = null;
  }

  getCenter() {
    return new THREE.Vector3(this.position.x, this.position.y + this.height * 0.5, this.position.z);
  }

  getBoundingBox() {
    return new THREE.Box3(
      new THREE.Vector3(this.position.x - this.halfW, this.position.y, this.position.z - this.halfW),
      new THREE.Vector3(this.position.x + this.halfW, this.position.y + this.height, this.position.z + this.halfW)
    );
  }

  onHazard(chamber) {}
  onTeleport(exitPortal, chamber) {}
}

/** Signal-connected Aperture mechanism (FloorButton, LaserReceiver, ChamberDoor) */
export class InteractiveDevice extends Entity {
  constructor(position, channelId) {
    super(position);
    this.channelId = channelId;
    this.isActive = false;
  }
}