import RAPIER from '@dimforge/rapier3d-compat';

// Grup tabrakan Rapier: 16 bit atas = keanggotaan, 16 bit bawah = saringan.
const bits = (member, filter) => ((member << 16) | filter) >>> 0;
const SOLID = 1, PLAYER = 2, HAZARD = 4, WALL = 8;
export const GROUP = {
  solid: bits(SOLID, 0xffff),
  player: bits(PLAYER, SOLID),
  hazard: bits(HAZARD, PLAYER),
  wall: bits(SOLID | WALL, 0xffff),
  queryWall: bits(PLAYER, WALL),
  querySolid: bits(PLAYER, SOLID),
  queryHazard: bits(PLAYER, HAZARD),
};

/** Pembungkus tipis di atas dunia Rapier. */
export class Physics {
  /** Memuat modul WebAssembly sekali saja. */
  static ready() { return RAPIER.init(); }

  constructor() {
    this.R = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -28, z: 0 });
    this.world.timestep = 1 / 60;
    this.owners = new Map();
  }

  step() { this.world.step(); }

  fixedBox(position, quaternion, half, owner) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()
      .setTranslation(position.x, position.y, position.z).setRotation(quaternion));
    return this.attach(body, RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), owner);
  }

  /** Dinding: padat, dan satu-satunya benda yang menahan kamera. */
  wall(position, quaternion, half) { this.fixedBox(position, quaternion, half).setCollisionGroups(GROUP.wall); }

  free() { this.world.free(); }

  fixedCylinder(position, halfHeight, radius, owner) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z));
    return this.attach(body, RAPIER.ColliderDesc.cylinder(halfHeight, radius), owner);
  }

  kinematic(position, quaternion = { x: 0, y: 0, z: 0, w: 1 }) {
    return this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(position.x, position.y, position.z).setRotation(quaternion));
  }

  attach(body, desc, owner) {
    const collider = this.world.createCollider(desc.setCollisionGroups(GROUP.solid).setFriction(0.8), body);
    if (owner) this.owners.set(collider.handle, owner);
    return collider;
  }

  attachHazard(body, desc, owner) {
    const collider = this.world.createCollider(desc.setSensor(true).setCollisionGroups(GROUP.hazard), body);
    this.owners.set(collider.handle, owner);
    return collider;
  }

  /** Sinar ke benda padat; mengembalikan { distance, owner } atau null. */
  ray(origin, direction, length, wallsOnly = false) {
    const hit = this.world.castRay(new RAPIER.Ray(origin, direction), length, true, undefined, wallsOnly ? GROUP.queryWall : GROUP.querySolid);
    return hit && { distance: hit.timeOfImpact, owner: this.owners.get(hit.collider.handle) };
  }

  /** Rintangan berbahaya pertama yang menyentuh bentuk ini. */
  hazardAt(position, shape) {
    let found = null;
    this.world.intersectionsWithShape(position, { x: 0, y: 0, z: 0, w: 1 }, shape, (collider) => {
      found = this.owners.get(collider.handle) ?? null;
      return !found;
    }, undefined, GROUP.queryHazard);
    return found;
  }
}
