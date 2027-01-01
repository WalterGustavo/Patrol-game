import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

/**
 * Motoniveladora (patrola) mais realista, feita só com primitivas do Three.js.
 *
 * Compatível com o resto do jogo sem mudar nenhum outro arquivo:
 * - Mesma interface GraderModel / createGrader() de antes.
 * - Posições e raios das 6 rodas idênticos (a física Rapier lê
 *   wheel.position e deriva o raio de wheel.position.y - 0.02).
 * - bladeAssembly na mesma posição (0, 0.68, 1.18) e mesmos pontos de
 *   ancoragem dos atuadores hidráulicos (bladeController usa esses pontos).
 * - frontSection continua sendo o grupo que articula com a direção.
 * - soilPile e steeringWheel mantidos nos mesmos papéis.
 *
 * Para usar: substitua src/models/grader.ts por este arquivo.
 */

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

// ---------------------------------------------------------------- materiais
const paint = new THREE.MeshStandardMaterial({ color: '#e39a0c', roughness: 0.46, metalness: 0.18 })
const paintDark = new THREE.MeshStandardMaterial({ color: '#c98d0e', roughness: 0.55, metalness: 0.15 })
const blackMetal = new THREE.MeshStandardMaterial({ color: '#26282a', roughness: 0.62, metalness: 0.45 })
const frameSteel = new THREE.MeshStandardMaterial({ color: '#3a3d3f', roughness: 0.58, metalness: 0.55 })
const chrome = new THREE.MeshStandardMaterial({ color: '#d7dde2', roughness: 0.16, metalness: 0.95 })
const steel = new THREE.MeshStandardMaterial({ color: '#8a8f8c', roughness: 0.38, metalness: 0.8 })
const bladeSteel = new THREE.MeshStandardMaterial({
  color: '#d99a10', roughness: 0.5, metalness: 0.85, side: THREE.DoubleSide,
})
const cuttingEdge = new THREE.MeshStandardMaterial({ color: '#b9beb9', roughness: 0.22, metalness: 0.9 })
const rubber = new THREE.MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.96 })
const tireSide = new THREE.MeshStandardMaterial({ color: '#242628', roughness: 0.92 })
const glass = new THREE.MeshStandardMaterial({
  color: '#2b3438', roughness: 0.06, metalness: 0.55,
  transparent: true, opacity: 0.88, side: THREE.DoubleSide,
})
const cabBlack = new THREE.MeshStandardMaterial({ color: '#1d1f21', roughness: 0.42, metalness: 0.3 })
const seatMat = new THREE.MeshStandardMaterial({ color: '#2e3134', roughness: 0.9 })
const hoseMat = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.85 })
const headlightMat = new THREE.MeshStandardMaterial({
  color: '#fff3c4', emissive: '#c79a3a', emissiveIntensity: 0.55, roughness: 0.25,
})
const tailMat = new THREE.MeshStandardMaterial({
  color: '#c03424', emissive: '#6d1408', emissiveIntensity: 0.5, roughness: 0.3,
})
const beaconMat = new THREE.MeshStandardMaterial({
  color: '#ff8c1a', emissive: '#c25a00', emissiveIntensity: 0.8,
  transparent: true, opacity: 0.9, roughness: 0.3,
})
const mirrorMat = new THREE.MeshStandardMaterial({ color: '#cfd8dc', roughness: 0.05, metalness: 0.95 })

const up = new THREE.Vector3(0, 1, 0)
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

// ------------------------------------------------------------------ helpers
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

/** Cilindro entre dois pontos (barras, corrimãos, mangueiras retas). */
function addBar(
  parent: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material,
  radialSegments = 10,
): THREE.Mesh {
  const direction = end.clone().sub(start)
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, direction.length(), radialSegments),
    material,
  )
  mesh.position.copy(start).add(end).multiplyScalar(0.5)
  mesh.quaternion.setFromUnitVectors(up, direction.normalize())
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

/** Cilindro hidráulico: camisa grossa pintada + haste cromada saindo. */
function addHydraulic(
  parent: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
  barrelRadius: number,
): void {
  const mid = start.clone().lerp(end, 0.58)
  addBar(parent, start, mid, barrelRadius, paint, 14)
  addBar(parent, mid, end, barrelRadius * 0.52, chrome, 12)
  // olhais nas pontas
  for (const point of [start, end]) {
    const eye = addMesh(parent, new THREE.SphereGeometry(barrelRadius * 0.95, 10, 8), frameSteel, point)
    eye.scale.set(0.7, 1, 1)
  }
}

/** Mangueira hidráulica curva. */
function addHose(parent: THREE.Object3D, points: THREE.Vector3[], radius = 0.032): void {
  const curve = new THREE.CatmullRomCurve3(points)
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 7), hoseMat)
  mesh.castShadow = true
  parent.add(mesh)
}

// --------------------------------------------------------------------- roda
function addWheel(parent: THREE.Object3D, x: number, z: number, radius: number): THREE.Group {
  const wheel = new THREE.Group()
  wheel.rotation.order = 'YXZ'
  wheel.position.set(x, radius + 0.02, z) // NÃO mudar: a física lê daqui
  parent.add(wheel)
  const side = Math.sign(x)
  const width = radius * 0.52

  // carcaça do pneu: cilindro com ombros arredondados (lathe)
  const profile: THREE.Vector2[] = []
  const half = width / 2
  profile.push(new THREE.Vector2(radius * 0.52, -half))
  profile.push(new THREE.Vector2(radius * 0.86, -half))
  profile.push(new THREE.Vector2(radius * 0.97, -half * 0.72))
  profile.push(new THREE.Vector2(radius, -half * 0.35))
  profile.push(new THREE.Vector2(radius, half * 0.35))
  profile.push(new THREE.Vector2(radius * 0.97, half * 0.72))
  profile.push(new THREE.Vector2(radius * 0.86, half))
  profile.push(new THREE.Vector2(radius * 0.52, half))
  const tire = addMesh(wheel, new THREE.LatheGeometry(profile, 28), tireSide, v(0, 0, 0))
  tire.rotation.z = Math.PI / 2

  // sulcos em chevron (desenho típico de pneu de motoniveladora)
  const lugGeo = new THREE.BoxGeometry(width * 0.46, radius * 0.09, radius * 0.24)
  const lugCount = 20
  for (let i = 0; i < lugCount; i += 1) {
    const angle = (i / lugCount) * Math.PI * 2
    for (const halfSide of [-1, 1]) {
      const lug = addMesh(
        wheel, lugGeo, rubber,
        v(halfSide * width * 0.24, Math.cos(angle) * radius * 0.985, Math.sin(angle) * radius * 0.985),
      )
      lug.rotation.x = -angle
      lug.rotateY(halfSide * 0.5) // inclina formando o V
    }
  }

  // aro com cubo, anel de parafusos e válvula
  const rim = addMesh(
    wheel,
    new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width * 0.72, 24),
    paint, v(0, 0, 0),
  )
  rim.rotation.z = Math.PI / 2
  const rimFace = addMesh(
    wheel,
    new THREE.CylinderGeometry(radius * 0.5, radius * 0.54, width * 0.16, 24),
    paintDark, v(side * width * 0.36, 0, 0),
  )
  rimFace.rotation.z = Math.PI / 2
  const hub = addMesh(
    wheel,
    new THREE.CylinderGeometry(radius * 0.21, radius * 0.21, width * 0.5, 16),
    frameSteel, v(side * width * 0.34, 0, 0),
  )
  hub.rotation.z = Math.PI / 2
  const boltGeo = new THREE.CylinderGeometry(radius * 0.045, radius * 0.045, radius * 0.07, 6)
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2
    const bolt = addMesh(
      wheel, boltGeo, steel,
      v(side * width * 0.46, Math.cos(angle) * radius * 0.36, Math.sin(angle) * radius * 0.36),
    )
    bolt.rotation.z = Math.PI / 2
  }

  return wheel
}

// -------------------------------------------------------------------- lâmina
/** Moldboard com curvatura de verdade (perfil em arco), não uma chapa plana. */
function createBladeGeometry(): THREE.BufferGeometry {
  // Lâmina sólida com espessura (frente, verso e fechamentos), não uma folha.
  const length = 4.3
  const height = 0.74
  const thickness = 0.13
  const lengthSegments = 24
  const profileSegments = 10
  const vertices: number[] = []
  const indices: number[] = []

  const profilePoint = (t: number): [number, number] => {
    const y = -height / 2 + t * height
    const z = 0.30 * Math.sin(t * Math.PI * 0.82) - 0.10 * t
    return [y, z]
  }

  // duas superfícies: 0 = frente (côncava), 1 = verso deslocado em -Z
  for (const layer of [0, 1]) {
    for (let i = 0; i <= lengthSegments; i += 1) {
      const x = -length / 2 + (i / lengthSegments) * length
      for (let j = 0; j <= profileSegments; j += 1) {
        const [y, z] = profilePoint(j / profileSegments)
        vertices.push(x, y, z - layer * thickness)
      }
    }
  }
  const row = profileSegments + 1
  const backOffset = (lengthSegments + 1) * row
  for (let i = 0; i < lengthSegments; i += 1) {
    for (let j = 0; j < profileSegments; j += 1) {
      const a = i * row + j
      const b = a + row
      indices.push(a, b, a + 1, b, b + 1, a + 1) // frente
      indices.push(backOffset + a, backOffset + a + 1, backOffset + b)
      indices.push(backOffset + b, backOffset + a + 1, backOffset + b + 1) // verso
    }
    // fechamentos de topo e de baixo
    const topA = i * row + profileSegments
    const topB = topA + row
    indices.push(topA, backOffset + topA, topB, topB, backOffset + topA, backOffset + topB)
    const botA = i * row
    const botB = botA + row
    indices.push(botA, botB, backOffset + botA, botB, backOffset + botB, backOffset + botA)
  }
  // fechamentos laterais
  for (let j = 0; j < profileSegments; j += 1) {
    indices.push(j, j + 1, backOffset + j, j + 1, backOffset + j + 1, backOffset + j)
    const a = lengthSegments * row + j
    indices.push(a, backOffset + a, a + 1, a + 1, backOffset + a, backOffset + a + 1)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function createCuttingEdgeGeometry(): THREE.BufferGeometry {
  const length = 4.34
  const height = 0.2
  const upperThickness = 0.09
  const lowerThickness = upperThickness * 0.3
  const crossSection = new THREE.Shape()
  crossSection.moveTo(-upperThickness / 2, height / 2)
  crossSection.lineTo(upperThickness / 2, height / 2)
  crossSection.lineTo(lowerThickness / 2, -height / 2)
  crossSection.lineTo(-lowerThickness / 2, -height / 2)
  crossSection.closePath()

  const geometry = new THREE.ExtrudeGeometry(crossSection, {
    depth: length,
    bevelEnabled: false,
  })
  geometry.rotateY(Math.PI / 2)
  geometry.translate(-length / 2, 0, 0)
  return geometry
}

// ----------------------------------------------------------------------- cab
function addCab(parent: THREE.Object3D): THREE.Mesh {
  const cab = new THREE.Group()
  cab.position.set(0, 0, -0.42)
  parent.add(cab)

  // assoalho e base
  addBox(cab, v(1.9, 0.16, 2.1), v(0, 1.78, -0.35), blackMetal, 0.04)
  addBox(cab, v(1.82, 0.42, 2.02), v(0, 1.55, -0.35), cabBlack, 0.07)

  // colunas ROPS levemente inclinadas (frente mais aberta que atrás)
  const posts: Array<[number, number, number, number]> = [
    // x, zBase, zTopo, inclinação
    [-0.88, 0.62, 0.5, 0], [0.88, 0.62, 0.5, 0],
    [-0.88, -1.32, -1.2, 0], [0.88, -1.32, -1.2, 0],
  ]
  for (const [x, zBase, zTop] of posts) {
    addBar(cab, v(x, 1.82, zBase), v(x, 3.62, zTop), 0.075, cabBlack, 10)
  }
  // travessas do teto
  addBar(cab, v(-0.88, 3.62, 0.5), v(0.88, 3.62, 0.5), 0.06, cabBlack, 8)
  addBar(cab, v(-0.88, 3.62, -1.2), v(0.88, 3.62, -1.2), 0.06, cabBlack, 8)

  // vidros: para-brisa inclinado, laterais, traseiro e vigias baixas
  const windshield = addMesh(cab, new THREE.PlaneGeometry(1.66, 1.72), glass, v(0, 2.72, 0.57))
  windshield.rotation.x = -0.07
  const rearGlass = addMesh(cab, new THREE.PlaneGeometry(1.66, 1.68), glass, v(0, 2.72, -1.27))
  rearGlass.rotation.y = Math.PI
  rearGlass.rotation.x = 0.07
  for (const side of [-1, 1]) {
    const sideGlass = addMesh(cab, new THREE.PlaneGeometry(1.78, 1.66), glass, v(side * 0.9, 2.72, -0.35))
    sideGlass.rotation.y = side * Math.PI / 2
    // moldura da porta + maçaneta
    addBox(cab, v(0.05, 0.72, 1.7), v(side * 0.92, 2.14, -0.35), cabBlack, 0.02)
    addBox(cab, v(0.06, 0.05, 0.28), v(side * 0.96, 2.32, -0.95), blackMetal, 0.02)
    // espelho retrovisor com braço
    addBar(cab, v(side * 0.9, 3.45, 0.55), v(side * 1.45, 3.5, 0.85), 0.022, blackMetal, 8)
    addBox(cab, v(0.05, 0.46, 0.26), v(side * 1.47, 3.25, 0.87), blackMetal, 0.02)
    addBox(cab, v(0.02, 0.4, 0.21), v(side * 1.45, 3.25, 0.87), mirrorMat)
  }
  // limpador do para-brisa
  addBar(cab, v(-0.45, 1.95, 0.66), v(0.1, 2.75, 0.62), 0.018, blackMetal, 6)
  addBar(cab, v(0.1, 2.75, 0.62), v(0.52, 2.45, 0.64), 0.028, rubber, 6)

  // teto com aba, giroflex e faróis de trabalho
  addBox(cab, v(2.02, 0.16, 2.08), v(0, 3.72, -0.35), cabBlack, 0.08)
  addBox(cab, v(1.55, 0.09, 1.55), v(0, 3.84, -0.35), paint, 0.04)
  addMesh(cab, new THREE.CylinderGeometry(0.07, 0.09, 0.16, 12), beaconMat, v(-0.7, 3.94, -1.05))
  addMesh(cab, new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12), blackMetal, v(-0.7, 3.85, -1.05))
  for (const side of [-1, 1]) {
    addBox(cab, v(0.24, 0.18, 0.12), v(side * 0.62, 3.6, 0.68), blackMetal, 0.03)
    addBox(cab, v(0.19, 0.13, 0.03), v(side * 0.62, 3.6, 0.75), headlightMat)
    addBox(cab, v(0.24, 0.18, 0.12), v(side * 0.62, 3.6, -1.38), blackMetal, 0.03)
    addBox(cab, v(0.19, 0.13, 0.03), v(side * 0.62, 3.6, -1.45), headlightMat)
  }

  // interior: banco com encosto alto e apoios, console, alavancas
  addBox(cab, v(0.66, 0.16, 0.62), v(0, 2.18, -0.78), seatMat, 0.06)
  const backrest = addBox(cab, v(0.66, 0.85, 0.16), v(0, 2.68, -1.08), seatMat, 0.06)
  backrest.rotation.x = 0.1
  addBox(cab, v(0.4, 0.34, 0.4), v(0, 1.95, -0.78), blackMetal, 0.04)
  for (const side of [-1, 1]) {
    addBox(cab, v(0.1, 0.07, 0.55), v(side * 0.44, 2.52, -0.78), seatMat, 0.03)
    // alavancas de comando da lâmina
    for (let i = 0; i < 3; i += 1) {
      addBar(cab, v(side * 0.52, 2.28, -0.35 - i * 0.14), v(side * 0.52, 2.52, -0.42 - i * 0.14), 0.016, steel, 6)
      addMesh(cab, new THREE.SphereGeometry(0.035, 8, 6), blackMetal, v(side * 0.52, 2.54, -0.43 - i * 0.14))
    }
  }
  // painel
  addBox(cab, v(1.1, 0.34, 0.3), v(0, 2.5, 0.42), blackMetal, 0.05)

  // coluna e volante (steeringWheel é girado pelo vehicleMovement)
  addBar(cab, v(0, 2.1, 0.42), v(0.3, 2.52, 0.3), 0.045, blackMetal, 8)
  const steeringWheel = addMesh(cab, new THREE.TorusGeometry(0.24, 0.028, 8, 24), blackMetal, v(0.3, 2.54, 0.28))
  steeringWheel.rotation.x = 0.5
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2 + 0.5
    addBar(
      cab, v(0.3, 2.54, 0.28),
      v(0.3 + Math.cos(angle) * 0.22, 2.54 + Math.sin(angle) * 0.2, 0.28 - Math.sin(angle) * 0.1),
      0.02, blackMetal, 6,
    )
  }

  // escadas de acesso e corrimãos dos dois lados
  for (const side of [-1, 1]) {
    addBar(parent, v(side * 1.05, 0.3, -0.98), v(side * 1.05, 1.8, -0.98), 0.028, blackMetal, 8)
    addBar(parent, v(side * 1.05, 0.3, -1.42), v(side * 1.05, 1.8, -1.42), 0.028, blackMetal, 8)
    for (let step = 0; step < 4; step += 1) {
      addBox(parent, v(0.34, 0.045, 0.46), v(side * 1.05, 0.42 + step * 0.4, -1.2), blackMetal, 0.015)
    }
    addBar(parent, v(side * 1.05, 1.8, -0.98), v(side * 0.95, 2.45, -0.6), 0.026, paint, 8)
  }

  return steeringWheel
}

// --------------------------------------------------------------------- geral
export function createGrader(): GraderModel {
  const root = new THREE.Group()
  root.name = 'motoniveladora'
  const frontSection = new THREE.Group()
  frontSection.name = 'articulacao-dianteira'
  root.add(frontSection)

  // ---- chassi traseiro e articulação central
  addBox(root, v(0.86, 0.66, 5.6), v(0, 1.28, -2.2), frameSteel, 0.1)
  const pivot = addMesh(root, new THREE.CylinderGeometry(0.34, 0.34, 1.0, 18), paintDark, v(0, 1.35, 0.55))
  pivot.rotation.x = 0 // eixo vertical da articulação
  addMesh(root, new THREE.CylinderGeometry(0.16, 0.16, 1.25, 12), steel, v(0, 1.35, 0.55))
  // cilindros da articulação (viram o quadro dianteiro)
  for (const side of [-1, 1]) {
    addHydraulic(root, v(side * 0.42, 1.15, -0.5), v(side * 0.3, 1.15, 1.15), 0.09)
  }

  // ---- quadro dianteiro longo e inclinado, como na referência
  // viga principal esguia descendo da cabine até o nariz, com tampa superior escura
  const beam = addBox(frontSection, v(0.62, 0.52, 3.6), v(0, 1.78, 2.35), paint, 0.08)
  beam.rotation.x = 0.1
  const beamTop = addBox(frontSection, v(0.66, 0.09, 3.65), v(0, 2.06, 2.35), cabBlack, 0.03)
  beamTop.rotation.x = 0.1
  addBar(frontSection, v(0, 1.45, 0.55), v(0, 1.85, 1.6), 0.24, paint, 12)
  // nariz angular (cunha) sobre o eixo dianteiro
  const noseShape = new THREE.Shape()
  noseShape.moveTo(-0.75, -0.42)
  noseShape.lineTo(0.55, -0.42)
  noseShape.lineTo(0.78, 0.05)
  noseShape.lineTo(0.35, 0.48)
  noseShape.lineTo(-0.75, 0.48)
  noseShape.closePath()
  const nose = addMesh(
    frontSection,
    new THREE.ExtrudeGeometry(noseShape, { depth: 0.95, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }),
    paint, v(-0.48, 1.5, 4.05),
  )
  nose.rotation.y = Math.PI / 2
  addBox(frontSection, v(0.95, 0.18, 0.5), v(0, 0.98, 4.5), blackMetal, 0.05)
  // mastro do GPS ao lado da cabine, como na foto
  addBar(frontSection, v(0.85, 1.1, 0.75), v(0.85, 3.35, 0.75), 0.035, paint, 8)
  addMesh(frontSection, new THREE.CylinderGeometry(0.14, 0.14, 0.06, 14), paint, v(0.85, 3.42, 0.75))
  addBar(frontSection, v(0.85, 2.2, 0.75), v(0.45, 1.95, 1.15), 0.025, paint, 8)
  // faróis dianteiros no nariz
  for (const side of [-1, 1]) {
    const housing = addMesh(frontSection, new THREE.CylinderGeometry(0.15, 0.17, 0.16, 14), blackMetal, v(side * 0.34, 1.62, 4.72))
    housing.rotation.x = Math.PI / 2
    const lens = addMesh(frontSection, new THREE.CylinderGeometry(0.125, 0.125, 0.04, 14), headlightMat, v(side * 0.34, 1.62, 4.81))
    lens.rotation.x = Math.PI / 2
  }

  // ---- eixo dianteiro oscilante com munhões e cilindros de direção
  addBar(frontSection, v(-1.42, 0.72, 4.12), v(1.42, 0.72, 4.12), 0.13, frameSteel, 12)
  addBox(frontSection, v(0.55, 0.5, 0.55), v(0, 0.95, 4.12), paintDark, 0.08)
  for (const side of [-1, 1]) {
    addBar(frontSection, v(side * 1.42, 0.45, 4.12), v(side * 1.42, 1.05, 4.12), 0.11, frameSteel, 10)
    addHydraulic(frontSection, v(side * 0.35, 0.92, 3.85), v(side * 1.28, 0.8, 4.32), 0.065)
  }

  // ---- compartimento do motor (traseira)
  addBox(root, v(2.05, 1.22, 3.0), v(0, 1.92, -3.05), paint, 0.12)
  const hoodTop = addBox(root, v(1.9, 0.12, 2.85), v(0, 2.56, -3.08), cabBlack, 0.05)
  hoodTop.rotation.x = -0.045
  // grade traseira do radiador
  addBox(root, v(1.8, 0.95, 0.1), v(0, 1.95, -4.58), blackMetal, 0.04)
  for (let i = 0; i < 9; i += 1) {
    addBox(root, v(1.7, 0.05, 0.05), v(0, 1.58 + i * 0.1, -4.64), frameSteel)
  }
  // venezianas laterais do motor
  for (const side of [-1, 1]) {
    addBox(root, v(0.06, 0.7, 1.55), v(side * 1.04, 1.98, -3.65), blackMetal, 0.02)
    for (let i = 0; i < 7; i += 1) {
      addBox(root, v(0.04, 0.055, 1.45), v(side * 1.07, 1.72 + i * 0.095, -3.65), frameSteel)
    }
    // tampa lateral com fechos
    addBox(root, v(0.05, 0.95, 1.0), v(side * 1.04, 1.95, -2.2), paintDark, 0.03)
    // tanque de combustível / hidráulico
    const tank = addMesh(root, new THREE.CylinderGeometry(0.34, 0.34, 1.15, 16), paintDark, v(side * 0.95, 1.05, -1.85))
    tank.rotation.x = Math.PI / 2
  }
  // escapamento com silencioso e filtro de ar
  const muffler = addMesh(root, new THREE.CylinderGeometry(0.17, 0.17, 0.95, 14), frameSteel, v(0.62, 2.72, -3.35))
  muffler.rotation.x = Math.PI / 2
  addBar(root, v(0.62, 2.78, -3.75), v(0.62, 3.35, -3.8), 0.06, blackMetal, 10)
  addMesh(root, new THREE.CylinderGeometry(0.11, 0.07, 0.14, 10), blackMetal, v(0.62, 3.4, -3.8))
  const airFilter = addMesh(root, new THREE.CylinderGeometry(0.2, 0.2, 0.62, 14), blackMetal, v(-0.62, 2.75, -3.0))
  airFilter.rotation.x = Math.PI / 2
  addBar(root, v(-0.62, 2.9, -2.72), v(-0.62, 3.25, -2.7), 0.055, blackMetal, 10)
  addMesh(root, new THREE.CylinderGeometry(0.14, 0.1, 0.12, 12), paintDark, v(-0.62, 3.32, -2.7))

  // lanternas traseiras
  for (const side of [-1, 1]) {
    addBox(root, v(0.34, 0.2, 0.1), v(side * 0.85, 1.42, -4.68), blackMetal, 0.03)
    addBox(root, v(0.27, 0.14, 0.04), v(side * 0.85, 1.42, -4.74), tailMat)
  }

  // ---- tandem traseiro: caixa de transmissão lateral ligando os dois eixos
  for (const side of [-1, 1]) {
    addBox(root, v(0.34, 0.58, 2.05), v(side * 1.32, 0.78, -4.22), paintDark, 0.12)
    const tandemCap = addMesh(root, new THREE.CylinderGeometry(0.3, 0.3, 0.46, 14), frameSteel, v(side * 1.3, 0.78, -4.22))
    tandemCap.rotation.z = Math.PI / 2
    // para-lamas traseiros sobre o tandem
    addBox(root, v(0.5, 0.07, 2.35), v(side * 1.38, 1.6, -4.22), paint, 0.03)
    addBox(root, v(0.62, 0.4, 0.08), v(side * 1.38, 1.45, -5.45), rubber)
  }
  for (const z of [-3.52, -4.92]) {
    addBar(root, v(-1.38, 0.78, z), v(1.38, 0.78, z), 0.14, frameSteel, 12)
  }
  addBox(root, v(0.8, 0.7, 0.9), v(0, 0.95, -4.22), paintDark, 0.1) // diferencial

  // ---- escarificador / ripper traseiro
  addBar(root, v(-1.05, 1.25, -5.15), v(1.05, 1.25, -5.15), 0.1, paint, 12)
  for (const side of [-1, 1]) {
    addHydraulic(root, v(side * 0.75, 1.9, -4.55), v(side * 0.95, 1.3, -5.15), 0.07)
  }
  for (let i = 0; i < 5; i += 1) {
    const x = -0.88 + i * 0.44
    addBar(root, v(x, 1.22, -5.18), v(x, 0.55, -5.42), 0.055, frameSteel, 8)
    const tooth = addMesh(root, new THREE.ConeGeometry(0.07, 0.34, 8), steel, v(x, 0.42, -5.48))
    tooth.rotation.x = Math.PI + 0.35
  }

  // ---- cabine
  const steeringWheel = addCab(root)

  // ---- rodas (posições/raios intocados — física)
  const wheels = { front: [] as THREE.Group[], rear: [] as THREE.Group[] }
  for (const side of [-1, 1]) {
    wheels.front.push(addWheel(frontSection, side * 1.42, 4.12, 0.7))
    wheels.rear.push(addWheel(root, side * 1.38, -3.52, 0.76))
    wheels.rear.push(addWheel(root, side * 1.38, -4.92, 0.76))
  }

  // ---- conjunto da lâmina: barra de tração (drawbar) + círculo + moldboard
  const bladeAssembly = new THREE.Group()
  bladeAssembly.name = 'conjunto-lamina'
  bladeAssembly.position.set(0, 0.68, 1.18) // NÃO mudar: bladeController depende
  frontSection.add(bladeAssembly)

  // drawbar em A ligando o quadro ao círculo
  addBar(frontSection, v(-0.32, 1.05, 3.35), v(-0.72, 0.78, 1.25), 0.09, paint, 12)
  addBar(frontSection, v(0.32, 1.05, 3.35), v(0.72, 0.78, 1.25), 0.09, paint, 12)
  addBar(frontSection, v(-0.72, 0.78, 1.25), v(0.72, 0.78, 1.25), 0.08, paint, 12)

  // círculo dentado que gira a lâmina
  const circle = addMesh(bladeAssembly, new THREE.CylinderGeometry(0.82, 0.82, 0.13, 28), frameSteel, v(0, 0.12, -0.05))
  const circleRing = addMesh(bladeAssembly, new THREE.TorusGeometry(0.82, 0.055, 8, 32), paintDark, v(0, 0.19, -0.05))
  circleRing.rotation.x = Math.PI / 2
  for (let i = 0; i < 28; i += 1) {
    const angle = (i / 28) * Math.PI * 2
    addBox(
      bladeAssembly, v(0.07, 0.1, 0.07),
      v(Math.cos(angle) * 0.86, 0.1, -0.05 + Math.sin(angle) * 0.86), frameSteel,
    )
  }
  void circle

  // lâmina curva simples: parte côncava virada para a frente (+Z, sentido
  // de trabalho), com a borda de corte prateada embaixo
  const moldboard = addMesh(bladeAssembly, createBladeGeometry(), bladeSteel, v(0, -0.3, 0.12))
  moldboard.rotation.y = Math.PI
  const edge = addMesh(bladeAssembly, createCuttingEdgeGeometry(), cuttingEdge, v(0, -0.6, 0.16))
  edge.rotation.x = -Math.PI / 6
  // motor de giro do círculo
  const swingMotor = addMesh(bladeAssembly, new THREE.CylinderGeometry(0.13, 0.13, 0.34, 12), blackMetal, v(0.55, 0.34, -0.55))
  void swingMotor

  // monte de terra (vehicleEffects liga/desliga)
  const soilPile = addMesh(
    bladeAssembly,
    new THREE.SphereGeometry(1, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#72553a', roughness: 1, transparent: true, opacity: 0.9 }),
    v(0, -0.2, 0.58),
  )
  soilPile.scale.set(1.6, 0.22, 0.42)
  soilPile.visible = false

  // ---- pistões da lâmina
  // Cada pistão são dois atuadores com a mesma âncora: a camisa (grossa,
  // pintada) ocupa a metade do lado da âncora e a haste cromada a metade
  // do lado da lâmina. O bladeController estica os dois juntos, então o
  // pistão "abre e fecha" acompanhando altura, giro e deslocamento.
  const bladeActuators: BladeActuator[] = []
  const addPiston = (
    anchor: THREE.Vector3,
    attachmentPoint: THREE.Vector3,
    barrelRadius: number,
  ): void => {
    const end = attachmentPoint.clone().add(bladeAssembly.position)
    const restLength = end.distanceTo(anchor)
    const direction = end.clone().sub(anchor).normalize()
    const midpoint = anchor.clone().add(end).multiplyScalar(0.5)

    const barrelGeo = new THREE.CylinderGeometry(barrelRadius, barrelRadius, restLength * 0.58, 16)
    barrelGeo.translate(0, -restLength * 0.21, 0)
    const barrel = new THREE.Mesh(barrelGeo, paint)
    barrel.position.copy(midpoint)
    barrel.quaternion.setFromUnitVectors(up, direction)
    barrel.castShadow = true
    frontSection.add(barrel)
    bladeActuators.push({ mesh: barrel, anchor, attachmentPoint, restLength })

    const rodGeo = new THREE.CylinderGeometry(barrelRadius * 0.55, barrelRadius * 0.55, restLength * 0.52, 12)
    rodGeo.translate(0, restLength * 0.24, 0)
    const rod = new THREE.Mesh(rodGeo, chrome)
    rod.position.copy(midpoint)
    rod.quaternion.setFromUnitVectors(up, direction)
    rod.castShadow = true
    frontSection.add(rod)
    bladeActuators.push({ mesh: rod, anchor, attachmentPoint, restLength })

    for (const point of [anchor, end]) {
      const eye = addMesh(frontSection, new THREE.SphereGeometry(barrelRadius * 0.9, 10, 8), frameSteel, point)
      eye.scale.set(0.75, 1, 1)
    }
  }

  // torres de suporte dos pistões de levantamento, presas ao quadro
  for (const side of [-1, 1]) {
    addBar(frontSection, v(side * 0.35, 1.95, 1.75), v(side * 1.08, 2.12, 1.38), 0.07, paint, 10)
    addBar(frontSection, v(side * 1.08, 2.12, 1.38), v(side * 1.08, 1.35, 1.3), 0.06, paint, 10)
    addBar(frontSection, v(side * 1.08, 1.35, 1.3), v(side * 0.55, 1.05, 2.2), 0.05, paintDark, 8)
    addBar(bladeAssembly, v(side * 1.05, 0.46, -0.12), v(side * 1.38, 0.55, -0.12), 0.055, paintDark, 8)
    addBar(bladeAssembly, v(side * 1.38, 0.55, -0.12), v(side * 1.38, 0.3, -0.12), 0.05, paintDark, 8)

    // PISTÃO VERTICAL de levantamento: torre (alto) -> topo da lâmina
    addPiston(v(side * 1.08, 2.12, 1.38), v(side * 1.38, 0.55, -0.12), 0.095)

    addHose(frontSection, [
      v(side * 0.4, 2.0, 1.9),
      v(side * 0.85, 2.18, 1.6),
      v(side * 1.12, 2.05, 1.42),
      v(side * 1.14, 1.8, 1.36),
    ], 0.028)
  }

  // MECANISMO LATERAL (side shift): pistão horizontal cruzando a barra de
  // tração, empurrando/puxando o círculo para direita e esquerda, com
  // trilho-guia sobre o círculo por onde o conjunto desliza.
  addBar(frontSection, v(-0.95, 1.02, 2.1), v(-0.95, 0.82, 2.1), 0.055, paintDark, 8)
  addPiston(v(-0.95, 1.02, 2.1), v(0.72, 0.34, -0.42), 0.075)
  addBar(bladeAssembly, v(-0.95, 0.34, -0.42), v(0.95, 0.34, -0.42), 0.045, steel, 10)
  for (const side of [-1, 1]) {
    addBox(bladeAssembly, v(0.16, 0.16, 0.16), v(side * 0.72, 0.34, -0.42), frameSteel, 0.03)
  }
  addHose(frontSection, [
    v(-0.5, 1.9, 2.3),
    v(-0.85, 1.45, 2.25),
    v(-0.98, 1.1, 2.12),
  ], 0.026)

  return { root, wheels, frontSection, bladeAssembly, bladeActuators, steeringWheel, soilPile }
}
