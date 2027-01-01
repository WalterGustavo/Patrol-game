import * as RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { GraderModel } from '../models/grader'

export interface VehicleTelemetry {
  speedKmh: number
  gear: number
  parkingBrake: boolean
  steering: number
}

const fixedTimeStep = 1 / 60
const maximumAccumulatedTime = 0.25
const suspensionRestLength = 0.35
const initialSuspensionCompression = 0.03
const gearSpeedLimits = [2.8, 5.5, 8.3]
const gearEngineForces = [9000, 16000, 24000]
const reverseSpeedLimit = 2.8
const reverseEngineForce = 8000
const drivenWheelIndices = [2, 3, 4, 5]
const frontWheelIndices = [0, 1]
const rearWheelIndices = [2, 3, 4, 5]

export class VehicleMovement {
  private readonly grader: GraderModel
  private readonly world: RAPIER.World
  private readonly chassis: RAPIER.RigidBody
  private readonly vehicle: RAPIER.DynamicRayCastVehicleController
  private accumulator = 0
  private currentSpeed = 0
  private steeringAngle = 0
  private articulationUnlock = 0
  private articulationAngle = 0
  private gear = 1
  private parkingBrake = false

  constructor(
    world: RAPIER.World,
    grader: GraderModel,
    startPosition: THREE.Vector3,
  ) {
    this.world = world
    this.grader = grader

    const bodyDescription = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(startPosition.x, startPosition.y, startPosition.z)
      .setCanSleep(false)
      .setLinearDamping(0.035)
      .setAngularDamping(0.8)
      .setAdditionalMassProperties(
        12000,
        { x: 0, y: 1.08, z: -0.15 },
        { x: 85000, y: 85000, z: 18000 },
        { x: 0, y: 0, z: 0, w: 1 },
      )

    this.chassis = world.createRigidBody(bodyDescription)
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(1.18, 0.62, 4.35)
        .setTranslation(0, 1.92, -0.15)
        .setDensity(0)
        .setFriction(0.85)
        .setRestitution(0),
      this.chassis,
    )

    this.vehicle = world.createVehicleController(this.chassis)
    this.vehicle.indexUpAxis = 1
    this.vehicle.setIndexForwardAxis = 2

    const wheels = [...grader.wheels.front, ...grader.wheels.rear]
    for (const wheel of wheels) {
      const radius = Math.max(wheel.position.y - 0.02, 0.1)
      const connection = wheel.position.clone()
      connection.y += suspensionRestLength - initialSuspensionCompression
      this.vehicle.addWheel(
        { x: connection.x, y: connection.y, z: connection.z },
        { x: 0, y: -1, z: 0 },
        { x: -1, y: 0, z: 0 },
        suspensionRestLength,
        radius,
      )
    }

    for (let index = 0; index < this.vehicle.numWheels(); index += 1) {
      this.vehicle.setWheelSuspensionStiffness(index, 20)
      this.vehicle.setWheelSuspensionCompression(index, 2)
      this.vehicle.setWheelSuspensionRelaxation(index, 3)
      this.vehicle.setWheelMaxSuspensionTravel(index, 0.2)
      this.vehicle.setWheelMaxSuspensionForce(index, 42000)
      this.vehicle.setWheelFrictionSlip(index, 3.2)
      this.vehicle.setWheelSideFrictionStiffness(index, 0.5)
    }
  }

  setGear(gear: number): void {
    this.gear = THREE.MathUtils.clamp(Math.trunc(gear), 1, gearSpeedLimits.length)
    this.chassis.wakeUp()
  }

  toggleParkingBrake(): void {
    this.parkingBrake = !this.parkingBrake
    this.chassis.wakeUp()
  }

  update(
    frameDelta: number,
    keys: ReadonlySet<string>,
    bladeResistance: number,
  ): VehicleTelemetry {
    this.accumulator = Math.min(
      this.accumulator + Math.max(frameDelta, 0),
      maximumAccumulatedTime,
    )

    while (this.accumulator >= fixedTimeStep) {
      this.step(fixedTimeStep, keys, bladeResistance)
      this.accumulator -= fixedTimeStep
    }

    this.syncVisualPose()
    return {
      speedKmh: Math.abs(this.vehicle.currentVehicleSpeed()) * 3.6,
      gear: this.gear,
      parkingBrake: this.parkingBrake,
      steering: this.steeringAngle,
    }
  }

  private step(
    delta: number,
    keys: ReadonlySet<string>,
    bladeResistance: number,
  ): void {
    const throttle = Number(keys.has('w') || keys.has('arrowup')) -
      Number(keys.has('s') || keys.has('arrowdown'))
    const steeringInput = Number(keys.has('d') || keys.has('arrowright')) -
      Number(keys.has('a') || keys.has('arrowleft'))
    const speed = this.vehicle.currentVehicleSpeed()
    this.currentSpeed = Math.abs(speed)
    const speedAbs = Math.abs(speed)
    const speedFraction = THREE.MathUtils.clamp(speedAbs / 12, 0, 1)
    const maximumSteering = THREE.MathUtils.lerp(0.5, 0.22, speedFraction)
    // O alvo NÃO encolhe conforme a velocidade cai: freando esterçado, as
    // rodas mantêm o ângulo em vez de voltar ao centro deslizando a frente.
    // Parado, o esterço só entra mais devagar (evita arrastar o pneu).
    const steeringTarget = steeringInput * maximumSteering
    const steeringRate = speedAbs < 0.3 && throttle === 0 ? 2.2 : 5
    this.steeringAngle = THREE.MathUtils.damp(this.steeringAngle, steeringTarget, steeringRate, delta)

    for (const index of frontWheelIndices) {
      this.vehicle.setWheelSteering(index, -this.steeringAngle)
    }

    const reachedForwardLimit = throttle > 0 && speed >= gearSpeedLimits[this.gear - 1]
    const reachedReverseLimit = throttle < 0 && speed <= -reverseSpeedLimit
    const totalEngineForce = reachedForwardLimit || reachedReverseLimit || throttle === 0
      ? 0
      : throttle > 0
        ? gearEngineForces[this.gear - 1]
        : -reverseEngineForce
    const engineForcePerWheel = totalEngineForce / drivenWheelIndices.length
    for (const index of drivenWheelIndices) {
      this.vehicle.setWheelEngineForce(index, engineForcePerWheel)
    }

    const braking = this.parkingBrake ? 1600 : keys.has(' ') ? 1300 : throttle === 0 ? 40 : 0
    for (const index of rearWheelIndices) {
      this.vehicle.setWheelBrake(index, braking)
    }
    for (const index of frontWheelIndices) {
      this.vehicle.setWheelBrake(index, braking)
    }

    if (bladeResistance > 0) {
      const rotation = this.chassis.rotation()
      const forwardX = 2 * (rotation.x * rotation.z + rotation.w * rotation.y)
      const forwardZ = 1 - 2 * (rotation.x * rotation.x + rotation.y * rotation.y)
      const resistanceForce = THREE.MathUtils.clamp(bladeResistance, 0, 0.75) * 18000
      this.chassis.addForce(
        { x: -forwardX * resistanceForce, y: 0, z: -forwardZ * resistanceForce },
        true,
      )
    }

    this.vehicle.updateVehicle(delta, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC)
    this.world.step()
    this.updateWheelVisuals()
    this.updateVisualArticulation(delta)
  }

  private syncVisualPose(): void {
    const position = this.chassis.translation()
    const rotation = this.chassis.rotation()
    this.grader.root.position.set(position.x, position.y, position.z)
    this.grader.root.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)
  }

  private updateWheelVisuals(): void {
    const wheels = [...this.grader.wheels.front, ...this.grader.wheels.rear]
    for (let index = 0; index < wheels.length; index += 1) {
      const wheel = wheels[index]
      const suspensionLength = this.vehicle.wheelSuspensionLength(index)
      const connection = this.vehicle.wheelChassisConnectionPointCs(index)
      if (suspensionLength !== null && connection !== null) {
        wheel.position.y = connection.y - suspensionLength
      }

      const rotation = this.vehicle.wheelRotation(index)
      if (rotation !== null) wheel.rotation.x = rotation
      if (frontWheelIndices.includes(index)) {
        wheel.rotation.y = this.vehicle.wheelSteering(index) ?? 0
      }
    }
  }

  private updateVisualArticulation(delta: number): void {
    // A articulação só acompanha a direção com a máquina em movimento.
    // Parada, ela CONGELA onde ficou: soltar freio ou direção faz só as
    // rodas voltarem ao centro, o quadro dianteiro não desliza de volta.
    const speedUnlock = THREE.MathUtils.clamp((this.currentSpeed - 0.15) / 1.2, 0, 1)
    this.articulationUnlock = speedUnlock
    if (this.currentSpeed > 0.15) {
      const target = -this.steeringAngle * 0.2 * this.articulationUnlock
      this.articulationAngle = THREE.MathUtils.damp(this.articulationAngle, target, 3.5, delta)
    }
    this.grader.frontSection.rotation.y = this.articulationAngle
    this.grader.steeringWheel.rotation.z = -this.steeringAngle * 1.8
  }
}
