import * as THREE from 'three'
import type { GraderModel } from '../models/grader'
import type { TerrainSystem } from './terrainSystem'

export interface VehicleTelemetry {
  speedKmh: number
  gear: number
  parkingBrake: boolean
  steering: number
}

const gearSpeedLimits = [2.8, 5.5, 8.3]
const wheelbase = 7.64
const trackWidth = 2.8

export class VehicleMovement {
  private speed = 0
  private steeringAngle = 0
  private gear = 1
  private parkingBrake = false
  private readonly wheelRestHeights = new Map<THREE.Group, number>()
  private readonly grader: GraderModel

  constructor(grader: GraderModel) {
    this.grader = grader
    for (const wheel of [...this.grader.wheels.front, ...this.grader.wheels.rear]) {
      this.wheelRestHeights.set(wheel, wheel.position.y)
    }
  }

  setGear(gear: number): void {
    this.gear = THREE.MathUtils.clamp(Math.trunc(gear), 1, gearSpeedLimits.length)
  }

  toggleParkingBrake(): void {
    this.parkingBrake = !this.parkingBrake
    if (this.parkingBrake) this.speed = 0
  }

  update(
    delta: number,
    keys: ReadonlySet<string>,
    terrain: TerrainSystem,
    bladeResistance: number,
  ): VehicleTelemetry {
    const throttle = Number(keys.has('w') || keys.has('arrowup')) -
      Number(keys.has('s') || keys.has('arrowdown'))
    const steeringInput = Number(keys.has('a') || keys.has('arrowleft')) -
      Number(keys.has('d') || keys.has('arrowright'))
    const braking = keys.has(' ')
    const speedLimit = gearSpeedLimits[this.gear - 1]
    const resistance = THREE.MathUtils.clamp(bladeResistance, 0, 0.75)

    if (this.parkingBrake) {
      this.speed = 0
    } else if (braking) {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 5.5, delta)
    } else if (throttle !== 0) {
      const traction = 1 - resistance * 0.68
      this.speed += throttle * 1.45 * traction * delta
      this.speed = THREE.MathUtils.clamp(this.speed, -2.8, speedLimit)
    } else {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 0.24, delta)
    }

    const steeringTarget = steeringInput * 0.48
    this.steeringAngle = THREE.MathUtils.damp(this.steeringAngle, steeringTarget, 3.2, delta)
    const grader = this.grader.root
    grader.rotation.y += (this.speed / wheelbase) * Math.tan(this.steeringAngle) * delta
    this.grader.frontSection.rotation.y = THREE.MathUtils.damp(
      this.grader.frontSection.rotation.y,
      this.steeringAngle * 0.62,
      4,
      delta,
    )

    const forward = new THREE.Vector3(Math.sin(grader.rotation.y), 0, Math.cos(grader.rotation.y))
    grader.position.addScaledVector(forward, this.speed * delta)
    grader.position.x = THREE.MathUtils.clamp(grader.position.x, -4.1, 4.1)
    grader.position.z = THREE.MathUtils.clamp(grader.position.z, -30, 30)

    for (const wheel of this.grader.wheels.front) {
      wheel.rotation.y = this.steeringAngle
    }
    this.grader.steeringWheel.rotation.z = -this.steeringAngle * 1.8
    for (const wheel of [...this.grader.wheels.front, ...this.grader.wheels.rear]) {
      const restHeight = this.wheelRestHeights.get(wheel) ?? wheel.position.y
      const radius = Math.max(restHeight - 0.02, 0.1)
      wheel.rotation.x -= (this.speed * delta) / radius
    }

    this.updateSuspension(terrain, delta)

    return {
      speedKmh: Math.abs(this.speed) * 3.6,
      gear: this.gear,
      parkingBrake: this.parkingBrake,
      steering: this.steeringAngle,
    }
  }

  private updateSuspension(terrain: TerrainSystem, delta: number): void {
    const grader = this.grader.root
    grader.updateMatrixWorld(true)

    const wheelHeights = new Map<THREE.Group, number>()
    let totalHeight = 0
    let frontHeight = 0
    let rearHeight = 0
    let leftHeight = 0
    let rightHeight = 0
    let frontCount = 0
    let rearCount = 0
    let leftCount = 0
    let rightCount = 0
    const worldPosition = new THREE.Vector3()
    const allWheels = [...this.grader.wheels.front, ...this.grader.wheels.rear]

    for (const wheel of allWheels) {
      wheel.getWorldPosition(worldPosition)
      const height = terrain.getHeightAt(worldPosition.x, worldPosition.z)
      wheelHeights.set(wheel, height)
      totalHeight += height
      if (this.grader.wheels.front.includes(wheel)) {
        frontHeight += height
        frontCount += 1
      } else {
        rearHeight += height
        rearCount += 1
      }
      if (wheel.position.x < 0) {
        leftHeight += height
        leftCount += 1
      } else {
        rightHeight += height
        rightCount += 1
      }
    }

    const averageHeight = totalHeight / allWheels.length
    grader.position.y = THREE.MathUtils.damp(grader.position.y, averageHeight - 0.02, 4, delta)
    const pitch = THREE.MathUtils.clamp(
      (rearHeight / rearCount - frontHeight / frontCount) / wheelbase,
      -0.08,
      0.08,
    )
    const roll = THREE.MathUtils.clamp(
      (rightHeight / rightCount - leftHeight / leftCount) / trackWidth,
      -0.08,
      0.08,
    )
    grader.rotation.x = THREE.MathUtils.damp(grader.rotation.x, pitch, 3, delta)
    grader.rotation.z = THREE.MathUtils.damp(grader.rotation.z, roll, 3, delta)
    grader.updateMatrixWorld(true)

    for (const wheel of allWheels) {
      const baseHeight = this.wheelRestHeights.get(wheel)
      const groundHeight = wheelHeights.get(wheel)
      if (baseHeight === undefined || groundHeight === undefined) continue
      wheel.position.y = baseHeight + THREE.MathUtils.clamp(
        (groundHeight - averageHeight) * 0.55,
        -0.16,
        0.16,
      )
    }
  }
}
