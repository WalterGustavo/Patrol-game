import * as RAPIER from '@dimforge/rapier3d-compat'

export const terrainHalfExtent = 55
export const terrainWallHeight = 8
export const terrainWallThickness = 1
const groundHalfHeight = 0.1

export class TerrainPhysics {
  constructor(world: RAPIER.World) {
    const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(terrainHalfExtent, groundHalfHeight, terrainHalfExtent)
        .setTranslation(0, -groundHalfHeight, 0)
        .setFriction(1.1),
      groundBody,
    )

    const wallHalfThickness = terrainWallThickness / 2
    const wallOffset = terrainHalfExtent - wallHalfThickness
    const wallDefinitions = [
      {
        halfExtents: {
          x: wallHalfThickness,
          y: terrainWallHeight / 2,
          z: terrainHalfExtent,
        },
        translation: { x: -wallOffset, y: terrainWallHeight / 2, z: 0 },
      },
      {
        halfExtents: {
          x: wallHalfThickness,
          y: terrainWallHeight / 2,
          z: terrainHalfExtent,
        },
        translation: { x: wallOffset, y: terrainWallHeight / 2, z: 0 },
      },
      {
        halfExtents: {
          x: terrainHalfExtent,
          y: terrainWallHeight / 2,
          z: wallHalfThickness,
        },
        translation: { x: 0, y: terrainWallHeight / 2, z: -wallOffset },
      },
      {
        halfExtents: {
          x: terrainHalfExtent,
          y: terrainWallHeight / 2,
          z: wallHalfThickness,
        },
        translation: { x: 0, y: terrainWallHeight / 2, z: wallOffset },
      },
    ]

    for (const wall of wallDefinitions) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(
          wall.halfExtents.x,
          wall.halfExtents.y,
          wall.halfExtents.z,
        )
          .setTranslation(wall.translation.x, wall.translation.y, wall.translation.z)
          .setFriction(0.85)
          .setRestitution(0),
        groundBody,
      )
    }
  }
}
