import * as THREE from 'three'

export interface TerrainWorkResult {
  resistance: number
  removedVolume: number
}

export class TerrainSystem {
  private readonly positions: THREE.BufferAttribute
  private readonly columns: number
  private readonly rows: number
  private readonly stepX: number
  private readonly stepZ: number
  private readonly cellArea: number
  private soilReserve = 0
  private resistance = 0
  private readonly mesh: THREE.Mesh
  private readonly width: number
  private readonly length: number

  constructor(
    mesh: THREE.Mesh,
    width: number,
    length: number,
    widthSegments: number,
    lengthSegments: number,
  ) {
    this.mesh = mesh
    this.width = width
    this.length = length
    const positionAttribute = mesh.geometry.getAttribute('position')
    if (!(positionAttribute instanceof THREE.BufferAttribute)) {
      throw new Error('A malha da estrada precisa de um atributo de posição editável.')
    }

    this.positions = positionAttribute
    this.columns = widthSegments + 1
    this.rows = lengthSegments + 1
    this.stepX = width / widthSegments
    this.stepZ = length / lengthSegments
    this.cellArea = this.stepX * this.stepZ
  }

  getResistance(): number {
    return this.resistance
  }

  getHeightAt(x: number, z: number): number {
    const column = THREE.MathUtils.clamp((x + this.width / 2) / this.stepX, 0, this.columns - 1)
    const row = THREE.MathUtils.clamp((this.length / 2 - z) / this.stepZ, 0, this.rows - 1)
    const left = Math.floor(column)
    const top = Math.floor(row)
    const right = Math.min(left + 1, this.columns - 1)
    const bottom = Math.min(top + 1, this.rows - 1)
    const xBlend = column - left
    const zBlend = row - top
    const topLeft = this.positions.getY(top * this.columns + left)
    const topRight = this.positions.getY(top * this.columns + right)
    const bottomLeft = this.positions.getY(bottom * this.columns + left)
    const bottomRight = this.positions.getY(bottom * this.columns + right)
    const upper = THREE.MathUtils.lerp(topLeft, topRight, xBlend)
    const lower = THREE.MathUtils.lerp(bottomLeft, bottomRight, xBlend)
    return THREE.MathUtils.lerp(upper, lower, zBlend)
  }

  updateBladeWork(
    blade: THREE.Object3D,
    delta: number,
    speed: number,
  ): TerrainWorkResult {
    this.resistance = 0
    if (Math.abs(speed) < 0.35) return { resistance: 0, removedVolume: 0 }

    blade.updateWorldMatrix(true, false)
    const sampleCount = 31
    const samples: Array<{ x: number; z: number; y: number }> = []
    const localPoint = new THREE.Vector3()
    const worldPoint = new THREE.Vector3()
    let penetrationTotal = 0
    let contactCount = 0

    for (let index = 0; index < sampleCount; index += 1) {
      const across = -1.92 + (index / (sampleCount - 1)) * 3.84
      localPoint.set(across, -0.35, 0.1)
      worldPoint.copy(blade.localToWorld(localPoint))
      const groundHeight = this.getHeightAt(worldPoint.x, worldPoint.z)
      const penetration = groundHeight - worldPoint.y
      if (penetration > 0.015) {
        penetrationTotal += Math.min(penetration, 0.24)
        contactCount += 1
      }
      samples.push({ x: worldPoint.x, z: worldPoint.z, y: worldPoint.y })
    }

    if (contactCount === 0) return { resistance: 0, removedVolume: 0 }

    const maxChange = THREE.MathUtils.clamp(Math.abs(speed) * delta * 0.045, 0.0004, 0.018)
    let removedVolume = 0
    for (const sample of samples) {
      this.deformAround(sample.x, sample.z, sample.y + 0.005, maxChange, (removed) => {
        removedVolume += removed * this.cellArea
      })
    }

    this.resistance = THREE.MathUtils.clamp(
      (penetrationTotal / contactCount) * 2.8,
      0,
      0.75,
    )
    this.positions.needsUpdate = removedVolume > 0
    if (removedVolume > 0) {
      this.mesh.geometry.computeVertexNormals()
      this.soilReserve = Math.min(this.soilReserve + removedVolume, 2.5)
    }

    return { resistance: this.resistance, removedVolume }
  }

  private deformAround(
    x: number,
    z: number,
    targetHeight: number,
    maxChange: number,
    onRemoved: (amount: number) => void,
  ): void {
    const centerColumn = Math.round((x + this.width / 2) / this.stepX)
    const centerRow = Math.round((this.length / 2 - z) / this.stepZ)

    for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
      const row = centerRow + rowOffset
      if (row < 0 || row >= this.rows) continue

      for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
        const column = centerColumn + columnOffset
        if (column < 0 || column >= this.columns) continue

        const index = row * this.columns + column
        const oldHeight = this.positions.getY(index)
        const distance = Math.hypot(columnOffset * this.stepX, rowOffset * this.stepZ)
        const influence = Math.max(0, 1 - distance / (Math.max(this.stepX, this.stepZ) * 1.55))
        const desiredHeight = THREE.MathUtils.lerp(oldHeight, targetHeight, influence * 0.7)

        if (oldHeight > desiredHeight) {
          const removed = Math.min(oldHeight - desiredHeight, maxChange)
          this.positions.setY(index, oldHeight - removed)
          onRemoved(removed)
        } else if (this.soilReserve > this.cellArea * 0.004 && desiredHeight > oldHeight) {
          const added = Math.min(
            desiredHeight - oldHeight,
            maxChange * 0.5,
            this.soilReserve / this.cellArea,
          )
          this.positions.setY(index, oldHeight + added)
          this.soilReserve -= added * this.cellArea
        }
      }
    }
  }
}
