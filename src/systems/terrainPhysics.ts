import * as RAPIER from '@dimforge/rapier3d-compat'

const groundHalfExtent = 55
const groundHalfHeight = 0.1

export class TerrainPhysics {
  constructor(world: RAPIER.World) {
    const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(groundHalfExtent, groundHalfHeight, groundHalfExtent)
        .setTranslation(0, -groundHalfHeight, 0)
        .setFriction(1.1),
      groundBody,
    )
  }
}
