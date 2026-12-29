import * as THREE from 'three'
import type { GraderModel } from '../models/grader'

const hydraulicSpeed = 0.65
const bladeUp = new THREE.Vector3(0, 1, 0)

export class BladeController {
  private targetHeight = 0.68
  private targetYaw = 0
  private targetTilt = 0
  private targetEndTilt = 0
  private targetOffset = 0
  private readonly grader: GraderModel

  constructor(grader: GraderModel) {
    this.grader = grader
  }

  reset(): void {
    this.targetHeight = 0.68
    this.targetYaw = 0
    this.targetTilt = 0
    this.targetEndTilt = 0
    this.targetOffset = 0
  }

  isMoving(): boolean {
    const blade = this.grader.bladeAssembly
    return Math.abs(blade.position.y - this.targetHeight) > 0.015 ||
      Math.abs(blade.position.x - this.targetOffset) > 0.015 ||
      Math.abs(blade.rotation.x - this.targetTilt) > 0.01 ||
      Math.abs(blade.rotation.y - this.targetYaw) > 0.01 ||
      Math.abs(blade.rotation.z - this.targetEndTilt) > 0.01
  }

  update(delta: number, keys: ReadonlySet<string>): string {
    this.targetHeight += (Number(keys.has('q')) - Number(keys.has('e'))) * hydraulicSpeed * delta
    this.targetYaw += (Number(keys.has('c')) - Number(keys.has('z'))) * 0.55 * delta
    this.targetTilt += (Number(keys.has('f')) - Number(keys.has('r'))) * 0.4 * delta
    this.targetEndTilt += (Number(keys.has('b')) - Number(keys.has('v'))) * 0.32 * delta
    this.targetOffset += (Number(keys.has('t')) - Number(keys.has('g'))) * 0.42 * delta

    this.targetHeight = THREE.MathUtils.clamp(this.targetHeight, 0.32, 1.25)
    this.targetYaw = THREE.MathUtils.clamp(this.targetYaw, -0.8, 0.8)
    this.targetTilt = THREE.MathUtils.clamp(this.targetTilt, -0.32, 0.32)
    this.targetEndTilt = THREE.MathUtils.clamp(this.targetEndTilt, -0.22, 0.22)
    this.targetOffset = THREE.MathUtils.clamp(this.targetOffset, -0.8, 0.8)

    const blade = this.grader.bladeAssembly
    blade.position.y = THREE.MathUtils.damp(blade.position.y, this.targetHeight, 7, delta)
    blade.position.x = THREE.MathUtils.damp(blade.position.x, this.targetOffset, 7, delta)
    blade.rotation.y = THREE.MathUtils.damp(blade.rotation.y, this.targetYaw, 7, delta)
    blade.rotation.x = THREE.MathUtils.damp(blade.rotation.x, this.targetTilt, 7, delta)
    blade.rotation.z = THREE.MathUtils.damp(blade.rotation.z, this.targetEndTilt, 7, delta)
    this.updateActuators()

    if (blade.position.y > 0.8) return 'Elevada'
    if (blade.position.y < 0.42) return 'Abaixada'
    return 'Pronta para nivelar'
  }

  private updateActuators(): void {
    const { frontSection, bladeAssembly } = this.grader
    frontSection.updateMatrixWorld(true)
    bladeAssembly.updateWorldMatrix(true, false)

    for (const actuator of this.grader.bladeActuators) {
      const endWorld = bladeAssembly.localToWorld(actuator.attachmentPoint.clone())
      const end = frontSection.worldToLocal(endWorld)
      const direction = end.clone().sub(actuator.anchor)
      const length = direction.length()
      actuator.mesh.position.copy(actuator.anchor).add(end).multiplyScalar(0.5)
      actuator.mesh.quaternion.setFromUnitVectors(bladeUp, direction.normalize())
      actuator.mesh.scale.y = length / actuator.restLength
    }
  }
}
