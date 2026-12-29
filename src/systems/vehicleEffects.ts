import * as THREE from 'three'
import type { GraderModel } from '../models/grader'
import type { TerrainSystem } from './terrainSystem'

interface DustParticle {
  age: number
  lifetime: number
  velocity: THREE.Vector3
}

const particleCount = 48
const trackCapacity = 256

export class VehicleEffects {
  private readonly particles: DustParticle[] = []
  private readonly particlePositions = new Float32Array(particleCount * 3)
  private readonly particleGeometry = new THREE.BufferGeometry()
  private readonly dust: THREE.Points
  private readonly tracks: Array<{
    geometry: THREE.BufferGeometry
    positions: THREE.BufferAttribute
    count: number
  }> = []
  private nextParticle = 0
  private particleTimer = 0
  private trackDistance = 0
  private readonly scene: THREE.Scene

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.particleGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.particlePositions, 3).setUsage(THREE.DynamicDrawUsage),
    )
    this.dust = new THREE.Points(
      this.particleGeometry,
      new THREE.PointsMaterial({
        color: '#9b7552',
        size: 0.32,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    )
    this.dust.frustumCulled = false
    this.scene.add(this.dust)

    for (let index = 0; index < 2; index += 1) {
      const geometry = new THREE.BufferGeometry()
      const positions = new THREE.BufferAttribute(
        new Float32Array(trackCapacity * 3),
        3,
      ).setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute('position', positions)
      geometry.setDrawRange(0, 0)
      const track = new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({
          color: '#594331',
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
        }),
      )
      track.frustumCulled = false
      this.scene.add(track)
      this.tracks.push({ geometry, positions, count: 0 })
    }

    for (let index = 0; index < particleCount; index += 1) {
      this.particles.push({
        age: Number.POSITIVE_INFINITY,
        lifetime: 1,
        velocity: new THREE.Vector3(),
      })
      this.particlePositions[index * 3 + 1] = -1000
    }
  }

  update(
    delta: number,
    speed: number,
    grader: GraderModel,
    terrain: TerrainSystem,
    isWorking: boolean,
  ): void {
    grader.soilPile.visible = isWorking
    const travelDistance = Math.abs(speed) * delta
    if (Math.abs(speed) > 1.2 || isWorking) {
      this.particleTimer += delta
      while (this.particleTimer >= 0.12) {
        this.particleTimer -= 0.12
        this.spawnDust(grader)
      }
    } else {
      this.particleTimer = 0
    }

    if (travelDistance > 0 && Math.abs(speed) > 0.35) {
      this.trackDistance += travelDistance
      while (this.trackDistance >= 0.48) {
        this.trackDistance -= 0.48
        this.addTrackPoints(grader, terrain)
      }
    }

    for (let index = 0; index < this.particles.length; index += 1) {
      const particle = this.particles[index]
      particle.age += delta
      if (particle.age >= particle.lifetime) {
        this.particlePositions[index * 3 + 1] = -1000
        continue
      }

      const offset = index * 3
      this.particlePositions[offset] += particle.velocity.x * delta
      this.particlePositions[offset + 1] += particle.velocity.y * delta
      this.particlePositions[offset + 2] += particle.velocity.z * delta
      particle.velocity.y += 0.16 * delta
    }

    this.particleGeometry.attributes.position.needsUpdate = true
  }

  private spawnDust(grader: GraderModel): void {
    const particle = this.particles[this.nextParticle]
    const position = new THREE.Vector3(
      (Math.random() - 0.5) * 2.5,
      -0.25 + Math.random() * 0.25,
      -4.8,
    )
    grader.root.localToWorld(position)

    const offset = this.nextParticle * 3
    this.particlePositions[offset] = position.x
    this.particlePositions[offset + 1] = position.y
    this.particlePositions[offset + 2] = position.z
    particle.age = 0
    particle.lifetime = 0.7 + Math.random() * 0.8
    particle.velocity.set(
      (Math.random() - 0.5) * 0.6,
      0.3 + Math.random() * 0.45,
      -0.3,
    )
    this.nextParticle = (this.nextParticle + 1) % particleCount
  }

  private addTrackPoints(grader: GraderModel, terrain: TerrainSystem): void {
    const rearWheels = [grader.wheels.rear[0], grader.wheels.rear[2]]
    const worldPosition = new THREE.Vector3()

    for (let index = 0; index < this.tracks.length; index += 1) {
      const track = this.tracks[index]
      if (track.count === trackCapacity) {
        track.count = 0
        track.geometry.setDrawRange(0, 0)
      }

      rearWheels[index].getWorldPosition(worldPosition)
      track.positions.setXYZ(
        track.count,
        worldPosition.x,
        terrain.getHeightAt(worldPosition.x, worldPosition.z) + 0.012,
        worldPosition.z,
      )
      track.count += 1
      track.positions.needsUpdate = true
      track.geometry.setDrawRange(0, track.count)
    }
  }
}
