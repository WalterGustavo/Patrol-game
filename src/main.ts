import './style.css'
import * as THREE from 'three'
import { createGrader } from './models/grader'
import { BladeController } from './systems/bladeController'
import { TerrainSystem } from './systems/terrainSystem'
import { VehicleAudio } from './systems/vehicleAudio'
import { VehicleEffects } from './systems/vehicleEffects'
import { VehicleMovement } from './systems/vehicleMovement'

const app = document.querySelector<HTMLDivElement>('#app')

if (!app) {
  throw new Error('Elemento #app não encontrado.')
}

app.innerHTML = `
  <main class="game-shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="Patrol Game - início">
        <span class="brand-mark">P</span>
        <span>Patrol Game</span>
      </a>
      <span class="build-label"><span class="status-dot"></span> Protótipo jogável · Etapa 2</span>
    </header>
    <section class="game-stage" aria-label="Cena do jogo">
      <div id="scene-container"></div>
      <aside class="mission-panel">
        <p class="eyebrow">OBRA 01</p>
        <h1>Estrada de terra</h1>
        <p class="mission-copy">Recupere a estrada: dirija, abaixe a lâmina e nivele o trecho.</p>
        <div class="readout">
          <span>VELOCIDADE</span>
          <strong id="speed-readout">0 km/h</strong>
        </div>
        <div class="readout">
          <span>MARCHA</span>
          <strong id="gear-readout">1ª</strong>
        </div>
        <div class="readout">
          <span>FREIO DE MÃO</span>
          <strong id="parking-readout">Desligado</strong>
        </div>
        <div class="readout">
          <span>LÂMINA</span>
          <strong id="blade-readout">Elevada</strong>
        </div>
        <div class="readout">
          <span>TERRENO</span>
          <strong id="terrain-readout">Pronto para trabalhar</strong>
        </div>
        <details class="controls">
          <summary class="eyebrow">CONTROLES E TECLAS</summary>
          <div><kbd>W</kbd><kbd>S</kbd><span>Acelerar / ré</span></div>
          <div><kbd>A</kbd><kbd>D</kbd><span>Direção</span></div>
          <div><kbd>Espaço</kbd><span>Freio · P: estacionamento</span></div>
          <div><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><span>Marcha</span></div>
          <div><kbd>Q</kbd><kbd>E</kbd><span>Levantar / baixar lâmina</span></div>
          <div><kbd>Z</kbd><kbd>C</kbd><span>Girar · R/F inclinar</span></div>
          <div><kbd>T</kbd><kbd>G</kbd><span>Deslocar · V/B ponta da lâmina</span></div>
          <div><kbd>X</kbd><span>Resetar lâmina</span></div>
        </details>
        <p class="camera-help">Câmera: arraste para orbitar · roda para zoom · duplo clique para resetar.</p>
      </aside>
      <div class="scene-caption"><span class="caption-dot"></span><span id="scene-caption">Estrada deformável</span></div>
    </section>
  </main>
`

const container = document.querySelector<HTMLDivElement>('#scene-container')
const speedReadout = document.querySelector<HTMLElement>('#speed-readout')
const gearReadout = document.querySelector<HTMLElement>('#gear-readout')
const parkingReadout = document.querySelector<HTMLElement>('#parking-readout')
const bladeReadout = document.querySelector<HTMLElement>('#blade-readout')
const terrainReadout = document.querySelector<HTMLElement>('#terrain-readout')
const sceneCaption = document.querySelector<HTMLElement>('#scene-caption')

if (
  !container ||
  !speedReadout ||
  !gearReadout ||
  !parkingReadout ||
  !bladeReadout ||
  !terrainReadout ||
  !sceneCaption
) {
  throw new Error('Elementos da interface do jogo não foram criados.')
}

const sceneContainer = container
const speedElement = speedReadout
const gearElement = gearReadout
const parkingElement = parkingReadout
const bladeElement = bladeReadout
const terrainElement = terrainReadout
const captionElement = sceneCaption

const scene = new THREE.Scene()
scene.background = new THREE.Color('#9bc8d3')
scene.fog = new THREE.Fog('#9bc8d3', 48, 105)

const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 150)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
sceneContainer.appendChild(renderer.domElement)

scene.add(new THREE.HemisphereLight('#d9f0ff', '#77604a', 2.2))

const sunlight = new THREE.DirectionalLight('#fff0d4', 3)
sunlight.position.set(-15, 28, 12)
sunlight.castShadow = true
sunlight.shadow.mapSize.set(2048, 2048)
sunlight.shadow.camera.left = -35
sunlight.shadow.camera.right = 35
sunlight.shadow.camera.top = 45
sunlight.shadow.camera.bottom = -45
scene.add(sunlight)

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(110, 110),
  new THREE.MeshStandardMaterial({ color: '#66834f', roughness: 1 }),
)
ground.rotation.x = -Math.PI / 2
ground.position.y = -0.82
ground.receiveShadow = true
scene.add(ground)

const roadGeometry = new THREE.PlaneGeometry(14, 66, 70, 240)
const roadPositions = roadGeometry.getAttribute('position')
const roadPotholes = [
  { x: -1.5, z: -18, depth: 0.28, radius: 1.1 },
  { x: 1.7, z: -8, depth: 0.2, radius: 0.9 },
  { x: -0.4, z: 5, depth: 0.32, radius: 1.25 },
  { x: 2.1, z: 17, depth: 0.22, radius: 1.05 },
]

for (let i = 0; i < roadPositions.count; i += 1) {
  const x = roadPositions.getX(i)
  const z = roadPositions.getY(i)
  let height: number

  if (Math.abs(x) <= 5) {
    const leftRut = Math.exp(-(((x + 1.15) / 0.42) ** 2))
    const rightRut = Math.exp(-(((x - 1.15) / 0.42) ** 2))
    height = -0.4 - 0.12 * (leftRut + rightRut)
    height += 0.045 * Math.sin(z * 0.72 + x * 0.55)

    for (const pothole of roadPotholes) {
      const distanceSquared = (x - pothole.x) ** 2 + (z - pothole.z) ** 2
      height -= pothole.depth * Math.exp(-distanceSquared / (pothole.radius ** 2))
    }

    height = Math.max(height, -0.73)
  } else {
    const shoulder = THREE.MathUtils.clamp((Math.abs(x) - 5) / 2, 0, 1)
    height = THREE.MathUtils.lerp(-0.4, -0.82, shoulder)
  }

  roadPositions.setZ(i, height)
}

roadGeometry.computeVertexNormals()
roadGeometry.rotateX(-Math.PI / 2)

const road = new THREE.Mesh(
  roadGeometry,
  new THREE.MeshStandardMaterial({
    color: '#876447',
    roughness: 1,
    flatShading: true,
  }),
)
road.receiveShadow = true
scene.add(road)

const terrain = new TerrainSystem(road, 14, 66, 70, 240)
const grader = createGrader()
const machine = grader.root
machine.position.set(0, terrain.getHeightAt(0, 11) - 0.02, 11)
scene.add(machine)
const vehicleMovement = new VehicleMovement(grader)
const bladeController = new BladeController(grader)
const vehicleEffects = new VehicleEffects(scene)
const vehicleAudio = new VehicleAudio()

const keys = new Set<string>()
const preventScrollKeys = new Set([
  ' ', 'w', 'a', 's', 'd', 'q', 'e', 'z', 'c', 'r', 'f', 't', 'g', 'v', 'b',
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
])
const defaultCameraDistance = Math.hypot(7.5, 16)
const defaultCameraPitch = Math.atan2(7.5, 16)
const minimumCameraDistance = 12
const maximumCameraDistance = 34
let cameraYaw = 0
let cameraPitch = defaultCameraPitch
let cameraDistance = defaultCameraDistance
let cameraFollowsHeading = true
let isDraggingCamera = false
let lastPointerX = 0
let lastPointerY = 0

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase()
  vehicleAudio.enable()
  if (preventScrollKeys.has(key)) event.preventDefault()
  if (event.repeat) return

  if (key >= '1' && key <= '3') vehicleMovement.setGear(Number(key))
  if (key === 'p') vehicleMovement.toggleParkingBrake()
  if (key === 'x') bladeController.reset()
  keys.add(key)
})

window.addEventListener('keyup', (event) => {
  keys.delete(event.key.toLowerCase())
})

window.addEventListener('blur', () => keys.clear())

const canvas = renderer.domElement
canvas.style.touchAction = 'none'

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return

  vehicleAudio.enable()
  isDraggingCamera = true
  lastPointerX = event.clientX
  lastPointerY = event.clientY
  canvas.classList.add('is-dragging')
  canvas.setPointerCapture(event.pointerId)
  event.preventDefault()
})

canvas.addEventListener('pointermove', (event) => {
  if (!isDraggingCamera) return

  const deltaX = event.clientX - lastPointerX
  const deltaY = event.clientY - lastPointerY
  lastPointerX = event.clientX
  lastPointerY = event.clientY
  if (cameraFollowsHeading) {
    cameraYaw += machine.rotation.y
    cameraFollowsHeading = false
  }
  cameraYaw = THREE.MathUtils.euclideanModulo(
    cameraYaw - deltaX * 0.005 + Math.PI,
    Math.PI * 2,
  ) - Math.PI
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + deltaY * 0.005, 0.12, 1.08)
})

function stopCameraDrag(event: PointerEvent): void {
  if (!isDraggingCamera) return

  isDraggingCamera = false
  canvas.classList.remove('is-dragging')
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId)
  }
}

canvas.addEventListener('pointerup', stopCameraDrag)
canvas.addEventListener('pointercancel', stopCameraDrag)

canvas.addEventListener('wheel', (event) => {
  event.preventDefault()
  cameraDistance = THREE.MathUtils.clamp(
    cameraDistance * Math.exp(event.deltaY * 0.001),
    minimumCameraDistance,
    maximumCameraDistance,
  )
}, { passive: false })

canvas.addEventListener('dblclick', (event) => {
  event.preventDefault()
  cameraYaw = 0
  cameraPitch = defaultCameraPitch
  cameraDistance = defaultCameraDistance
  cameraFollowsHeading = true
})

let previousFrame = performance.now()
const desiredCameraPosition = new THREE.Vector3()
const cameraTarget = new THREE.Vector3()

function getWorldCameraYaw(): number {
  return cameraYaw + (cameraFollowsHeading ? machine.rotation.y : 0)
}

function resizeRenderer(): void {
  const width = sceneContainer.clientWidth
  const height = sceneContainer.clientHeight
  if (width === 0 || height === 0) return

  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}

const resizeObserver = new ResizeObserver(resizeRenderer)
resizeObserver.observe(sceneContainer)
resizeRenderer()

desiredCameraPosition
  .set(
    -Math.sin(getWorldCameraYaw()) * cameraDistance * Math.cos(cameraPitch),
    cameraDistance * Math.sin(cameraPitch),
    -Math.cos(getWorldCameraYaw()) * cameraDistance * Math.cos(cameraPitch),
  )
  .add(machine.position)
camera.position.copy(desiredCameraPosition)

function animate(): void {
  requestAnimationFrame(animate)
  const currentFrame = performance.now()
  const delta = Math.min((currentFrame - previousFrame) / 1000, 0.05)
  previousFrame = currentFrame
  const bladeStatus = bladeController.update(delta, keys)
  const telemetry = vehicleMovement.update(delta, keys, terrain, terrain.getResistance())
  machine.updateMatrixWorld(true)
  const workResult = terrain.updateBladeWork(grader.bladeAssembly, delta, telemetry.speedKmh / 3.6)
  vehicleEffects.update(
    delta,
    telemetry.speedKmh / 3.6,
    grader,
    terrain,
    workResult.removedVolume > 0,
  )
  vehicleAudio.update(
    telemetry.speedKmh / 3.6,
    bladeController.isMoving(),
    workResult.removedVolume > 0,
  )

  speedElement.textContent = `${telemetry.speedKmh.toFixed(0)} km/h`
  gearElement.textContent = `${telemetry.gear}ª${telemetry.parkingBrake ? ' · P' : ''}`
  parkingElement.textContent = telemetry.parkingBrake ? 'Ligado' : 'Desligado'
  bladeElement.textContent = bladeStatus
  terrainElement.textContent = workResult.removedVolume > 0
    ? 'Nivelando estrada'
    : 'Pronto para trabalhar'
  captionElement.textContent = workResult.removedVolume > 0
    ? 'Lâmina cortando e distribuindo terra'
    : 'Estrada deformável · Q/E operam a lâmina'

  desiredCameraPosition
    .set(
      -Math.sin(getWorldCameraYaw()) * cameraDistance * Math.cos(cameraPitch),
      cameraDistance * Math.sin(cameraPitch),
      -Math.cos(getWorldCameraYaw()) * cameraDistance * Math.cos(cameraPitch),
    )
    .add(machine.position)
  camera.position.lerp(desiredCameraPosition, 1 - Math.exp(-delta * 2))
  cameraTarget.copy(machine.position)
  cameraTarget.y = machine.position.y + 1.2
  camera.lookAt(cameraTarget)

  renderer.render(scene, camera)
}

animate()
