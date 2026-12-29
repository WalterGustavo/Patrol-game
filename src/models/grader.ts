import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export interface GraderModel {
  root: THREE.Group
  wheels: {
    front: THREE.Group[]
    rear: THREE.Group[]
  }
  frontSection: THREE.Group
  bladeAssembly: THREE.Group
  bladeActuators: BladeActuator[]
  steeringWheel: THREE.Mesh
  soilPile: THREE.Mesh
}

export interface BladeActuator {
  mesh: THREE.Mesh
  anchor: THREE.Vector3
  attachmentPoint: THREE.Vector3
  restLength: number
}

const yellowPaint = new THREE.MeshStandardMaterial({ color: '#e2a51b', roughness: 0.72 })
const yellowHighlight = new THREE.MeshStandardMaterial({ color: '#f3bd32', roughness: 0.68 })
const darkFrame = new THREE.MeshStandardMaterial({ color: '#34383a', roughness: 0.84 })
const rubber = new THREE.MeshStandardMaterial({ color: '#202326', roughness: 0.98 })
const glass = new THREE.MeshStandardMaterial({
  color: '#527985',
  metalness: 0.22,
  roughness: 0.18,
  transparent: true,
  opacity: 0.72,
  side: THREE.DoubleSide,
})
const steel = new THREE.MeshStandardMaterial({ color: '#777b78', metalness: 0.72, roughness: 0.42 })
const darkSteel = new THREE.MeshStandardMaterial({ color: '#454a49', metalness: 0.62, roughness: 0.58 })
const headlightMaterial = new THREE.MeshStandardMaterial({
  color: '#fff2be',
  emissive: '#a77b28',
  emissiveIntensity: 0.35,
})
const tailLightMaterial = new THREE.MeshStandardMaterial({
  color: '#b73826',
  emissive: '#50140e',
  emissiveIntensity: 0.25,
})

const up = new THREE.Vector3(0, 1, 0)

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: THREE.Vector3,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.copy(position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function addBox(
  parent: THREE.Object3D,
  size: THREE.Vector3,
  position: THREE.Vector3,
  material: THREE.Material,
  radius = 0,
): THREE.Mesh {
  const geometry = radius > 0
    ? new RoundedBoxGeometry(size.x, size.y, size.z, 2, radius)
    : new THREE.BoxGeometry(size.x, size.y, size.z)
  return addMesh(parent, geometry, material, position)
}

function addCylinderBetween(
  parent: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const direction = end.clone().sub(start)
  const cylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.84, radius, direction.length(), 10),
    material,
  )
  cylinder.position.copy(start).add(end).multiplyScalar(0.5)
  cylinder.quaternion.setFromUnitVectors(up, direction.normalize())
  cylinder.castShadow = true
  cylinder.receiveShadow = true
  parent.add(cylinder)
  return cylinder
}

function addWheel(
  parent: THREE.Object3D,
  x: number,
  z: number,
  radius: number,
): THREE.Group {
  const wheel = new THREE.Group()
  wheel.position.set(x, radius + 0.02, z)
  parent.add(wheel)

  const tire = addMesh(
    wheel,
    new THREE.TorusGeometry(radius * 0.68, radius * 0.29, 10, 24),
    rubber,
    new THREE.Vector3(),
  )
  tire.rotation.y = Math.PI / 2

  const treadGeometry = new THREE.BoxGeometry(radius * 0.28, radius * 0.2, radius * 0.3)
  const treadCount = 18
  for (let index = 0; index < treadCount; index += 1) {
    const angle = (index / treadCount) * Math.PI * 2
    const tread = addMesh(
      wheel,
      treadGeometry,
      rubber,
      new THREE.Vector3(
        0,
        Math.cos(angle) * radius * 0.91,
        Math.sin(angle) * radius * 0.91,
      ),
    )
    tread.rotation.x = angle
  }

  const rimGeometry = new THREE.CylinderGeometry(radius * 0.49, radius * 0.49, radius * 0.16, 16)
  const rim = addMesh(
    wheel,
    rimGeometry,
    yellowPaint,
    new THREE.Vector3(Math.sign(x) * radius * 0.29, 0, 0),
  )
  rim.rotation.z = Math.PI / 2

  const hub = addMesh(
    wheel,
    new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, radius * 0.25, 12),
    darkSteel,
    new THREE.Vector3(Math.sign(x) * radius * 0.4, 0, 0),
  )
  hub.rotation.z = Math.PI / 2

  const boltGeometry = new THREE.SphereGeometry(radius * 0.045, 6, 5)
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2
    addMesh(
      wheel,
      boltGeometry,
      steel,
      new THREE.Vector3(
        Math.sign(x) * radius * 0.39,
        Math.cos(angle) * radius * 0.31,
        Math.sin(angle) * radius * 0.31,
      ),
    )
  }

  return wheel
}

function createBladeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const segments = 12
  const vertices: number[] = []
  const indices: number[] = []

  for (let index = 0; index <= segments; index += 1) {
    const x = -2.05 + (index / segments) * 4.1
    const curve = 0.24 * (1 - (x / 2.05) ** 2)
    vertices.push(x, 0.43, curve, x, -0.35, curve)
  }

  for (let index = 0; index < segments; index += 1) {
    const top = index * 2
    const nextTop = top + 2
    indices.push(top, top + 1, nextTop, top + 1, nextTop + 1, nextTop)
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function addCab(parent: THREE.Object3D): THREE.Mesh {
  const cabin = new THREE.Group()
  cabin.position.set(0, 0, -0.42)
  parent.add(cabin)

  addBox(
    cabin,
    new THREE.Vector3(1.85, 0.38, 2.02),
    new THREE.Vector3(0, 1.75, 0),
    yellowPaint,
    0.08,
  )

  const postPositions = [
    [-0.91, 0.68], [0.91, 0.68],
    [-0.91, -1.48], [0.91, -1.48],
  ]
  for (const [x, z] of postPositions) {
    addBox(
      cabin,
      new THREE.Vector3(0.13, 1.87, 0.13),
      new THREE.Vector3(x, 2.75, z),
      yellowHighlight,
      0.035,
    )
  }

  addMesh(
    cabin,
    new THREE.PlaneGeometry(1.63, 1.55),
    glass,
    new THREE.Vector3(0, 2.77, 0.69),
  )
  const rearWindow = addMesh(
    cabin,
    new THREE.PlaneGeometry(1.63, 1.52),
    glass,
    new THREE.Vector3(0, 2.77, -1.49),
  )
  rearWindow.rotation.y = Math.PI

  for (const side of [-1, 1]) {
    const sideWindow = addMesh(
      cabin,
      new THREE.PlaneGeometry(1.9, 1.53),
      glass,
      new THREE.Vector3(side * 0.94, 2.77, -0.4),
    )
    sideWindow.rotation.y = side * Math.PI / 2

    addBox(
      cabin,
      new THREE.Vector3(0.16, 0.64, 0.54),
      new THREE.Vector3(side * 0.96, 2.1, -1.12),
      yellowPaint,
      0.035,
    )
  }

  addBox(
    cabin,
    new THREE.Vector3(2.25, 0.22, 2.38),
    new THREE.Vector3(0, 3.76, -0.4),
    yellowHighlight,
    0.08,
  )
  addBox(
    cabin,
    new THREE.Vector3(2.1, 0.1, 0.15),
    new THREE.Vector3(0, 3.61, 0.69),
    yellowPaint,
    0.035,
  )

  addBox(
    cabin,
    new THREE.Vector3(0.62, 0.72, 0.65),
    new THREE.Vector3(0, 2.15, -0.77),
    darkFrame,
    0.1,
  )
  addBox(
    cabin,
    new THREE.Vector3(0.78, 0.18, 0.76),
    new THREE.Vector3(0, 2.59, -0.77),
    rubber,
    0.08,
  )
  addCylinderBetween(
    cabin,
    new THREE.Vector3(0, 2.04, 0.45),
    new THREE.Vector3(0.33, 2.43, 0.34),
    0.045,
    darkFrame,
  )
  const steeringWheel = addMesh(
    cabin,
    new THREE.TorusGeometry(0.23, 0.025, 7, 18),
    darkFrame,
    new THREE.Vector3(0.33, 2.43, 0.34),
  )
  steeringWheel.rotation.x = 0.34

  for (const side of [-1, 1]) {
    addCylinderBetween(
      parent,
      new THREE.Vector3(side * 1.08, 0.55, -1.35),
      new THREE.Vector3(side * 1.08, 1.55, -1.35),
      0.035,
      darkSteel,
    )
    for (let step = 0; step < 3; step += 1) {
      addBox(
        parent,
        new THREE.Vector3(0.34, 0.065, 0.16),
        new THREE.Vector3(side * 1.08, 0.72 + step * 0.3, -1.35),
        darkSteel,
        0.025,
      )
    }
  }

  return steeringWheel
}

export function createGrader(): GraderModel {
  const root = new THREE.Group()
  root.name = 'motoniveladora'
  const frontSection = new THREE.Group()
  frontSection.name = 'articulacao-dianteira'
  root.add(frontSection)

  addBox(
    root,
    new THREE.Vector3(0.82, 0.62, 8.75),
    new THREE.Vector3(0, 1.15, -0.05),
    darkFrame,
    0.12,
  )

  const frontFrame = addMesh(
    frontSection,
    new THREE.CylinderGeometry(0.28, 0.48, 3.1, 8),
    yellowPaint,
    new THREE.Vector3(0, 1.31, 3.26),
  )
  frontFrame.rotation.x = Math.PI / 2

  addBox(
    frontSection,
    new THREE.Vector3(1.47, 0.86, 2.15),
    new THREE.Vector3(0, 1.7, 3.55),
    yellowHighlight,
    0.16,
  )
  addBox(
    frontSection,
    new THREE.Vector3(1.58, 0.18, 0.46),
    new THREE.Vector3(0, 1.31, 4.42),
    yellowPaint,
    0.06,
  )

  addBox(
    root,
    new THREE.Vector3(2.22, 1.58, 3.18),
    new THREE.Vector3(0, 1.94, -2.85),
    yellowPaint,
    0.16,
  )
  addBox(
    root,
    new THREE.Vector3(1.95, 0.2, 2.58),
    new THREE.Vector3(0, 2.76, -2.91),
    yellowHighlight,
    0.08,
  )
  addBox(
    root,
    new THREE.Vector3(2.15, 0.38, 0.62),
    new THREE.Vector3(0, 1.49, -4.58),
    yellowPaint,
    0.08,
  )

  for (const side of [-1, 1]) {
    for (let index = 0; index < 5; index += 1) {
      addBox(
        root,
        new THREE.Vector3(0.045, 0.47, 0.09),
        new THREE.Vector3(side * 1.13, 1.99, -3.72 + index * 0.29),
        darkSteel,
        0.015,
      )
    }
  }

  const exhaust = addMesh(
    root,
    new THREE.CylinderGeometry(0.075, 0.11, 1.22, 10),
    darkSteel,
    new THREE.Vector3(0.72, 3.12, -3.2),
  )
  const exhaustCap = addMesh(
    root,
    new THREE.CylinderGeometry(0.13, 0.08, 0.12, 10),
    darkFrame,
    new THREE.Vector3(0.72, 3.77, -3.2),
  )
  exhaust.rotation.z = -0.04
  exhaustCap.rotation.z = -0.04

  const intake = addMesh(
    root,
    new THREE.CylinderGeometry(0.06, 0.09, 0.78, 8),
    yellowPaint,
    new THREE.Vector3(-0.7, 3.03, -2.95),
  )
  addMesh(
    root,
    new THREE.CylinderGeometry(0.12, 0.1, 0.1, 8),
    darkSteel,
    new THREE.Vector3(-0.7, 3.46, -2.95),
  )
  intake.rotation.z = 0.03

  const steeringWheel = addCab(root)

  for (const side of [-1, 1]) {
    for (const z of [-2.15, 3.95]) {
      const headlight = addMesh(
        z > 0 ? frontSection : root,
        new THREE.CylinderGeometry(0.13, 0.13, 0.12, 12),
        headlightMaterial,
        new THREE.Vector3(side * 0.63, 1.94, z),
      )
      headlight.rotation.x = Math.PI / 2
    }

    addMesh(
      root,
      new THREE.BoxGeometry(0.2, 0.24, 0.09),
      tailLightMaterial,
      new THREE.Vector3(side * 0.79, 1.61, -4.91),
    )
  }

  const wheels = { front: [] as THREE.Group[], rear: [] as THREE.Group[] }
  for (const side of [-1, 1]) {
    wheels.front.push(addWheel(frontSection, side * 1.42, 4.12, 0.7))
    wheels.rear.push(addWheel(root, side * 1.38, -3.52, 0.76))
    wheels.rear.push(addWheel(root, side * 1.38, -4.92, 0.76))

    for (const z of [-3.52, -4.92]) {
      addBox(
        root,
        new THREE.Vector3(0.32, 0.12, 1.22),
        new THREE.Vector3(side * 1.38, 1.59, z),
        yellowPaint,
        0.045,
      )
    }
  }

  addCylinderBetween(
    frontSection,
    new THREE.Vector3(-1.42, 0.84, 4.12),
    new THREE.Vector3(1.42, 0.84, 4.12),
    0.12,
    darkFrame,
  )
  for (const z of [-3.52, -4.92]) {
    addCylinderBetween(
      root,
      new THREE.Vector3(-1.38, 0.9, z),
      new THREE.Vector3(1.38, 0.9, z),
      0.13,
      darkFrame,
    )
  }

  const bladeAssembly = new THREE.Group()
  bladeAssembly.name = 'conjunto-lamina'
  bladeAssembly.position.set(0, 0.68, 1.18)
  frontSection.add(bladeAssembly)

  addMesh(
    bladeAssembly,
    new THREE.CylinderGeometry(0.78, 0.78, 0.14, 20),
    darkFrame,
    new THREE.Vector3(0, 0, -0.04),
  )
  const turntable = addMesh(
    bladeAssembly,
    new THREE.TorusGeometry(0.68, 0.075, 8, 24),
    yellowHighlight,
    new THREE.Vector3(0, 0.1, -0.04),
  )
  turntable.rotation.x = Math.PI / 2

  const moldboardMaterial = new THREE.MeshStandardMaterial({
    color: '#777b78',
    metalness: 0.72,
    roughness: 0.42,
    side: THREE.DoubleSide,
  })
  addMesh(bladeAssembly, createBladeGeometry(), moldboardMaterial, new THREE.Vector3(0, 0, 0.1))
  const soilPile = addMesh(
    bladeAssembly,
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshStandardMaterial({
      color: '#72553a',
      roughness: 1,
      transparent: true,
      opacity: 0.88,
    }),
    new THREE.Vector3(0, -0.19, 0.56),
  )
  soilPile.scale.set(1.55, 0.2, 0.38)
  soilPile.visible = false
  addBox(
    bladeAssembly,
    new THREE.Vector3(4.25, 0.14, 0.24),
    new THREE.Vector3(0, -0.37, 0.26),
    darkSteel,
    0.045,
  )

  addCylinderBetween(
    bladeAssembly,
    new THREE.Vector3(-1.75, 0.48, -0.2),
    new THREE.Vector3(1.75, 0.48, -0.2),
    0.12,
    yellowPaint,
  )
  const bladeActuators: BladeActuator[] = []
  for (const side of [-1, 1]) {
    const anchor = new THREE.Vector3(side * 0.3, 0.97, 3.4)
    const attachmentPoint = new THREE.Vector3(side * 0.9, 0.05, -0.15)
    const end = attachmentPoint.clone().add(bladeAssembly.position)
    const outer = addCylinderBetween(frontSection, anchor, end, 0.13, yellowPaint)
    bladeActuators.push({
      mesh: outer,
      anchor,
      attachmentPoint,
      restLength: end.distanceTo(anchor),
    })

    const rodAnchor = new THREE.Vector3(side * 0.68, 1.48, 2.64)
    const rodAttachment = new THREE.Vector3(side * 0.9, 0.15, -0.15)
    const rodEnd = rodAttachment.clone().add(bladeAssembly.position)
    const rod = addCylinderBetween(frontSection, rodAnchor, rodEnd, 0.065, steel)
    bladeActuators.push({
      mesh: rod,
      anchor: rodAnchor,
      attachmentPoint: rodAttachment,
      restLength: rodEnd.distanceTo(rodAnchor),
    })
  }

  return { root, wheels, frontSection, bladeAssembly, bladeActuators, steeringWheel, soilPile }
}
