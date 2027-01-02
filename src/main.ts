import './style.css'
import * as RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { createGrader } from './models/grader'
import { BladeController } from './systems/bladeController'
import { TerrainSystem } from './systems/terrainSystem'
import {
  TerrainPhysics,
  terrainHalfExtent,
  terrainWallHeight,
  terrainWallThickness,
} from './systems/terrainPhysics'
import { VehicleAudio } from './systems/vehicleAudio'
import { VehicleEffects } from './systems/vehicleEffects'
import { VehicleMovement } from './systems/vehicleMovement'

await RAPIER.init()
const physicsWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
physicsWorld.timestep = 1 / 60
physicsWorld.numSolverIterations = 8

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
      <span class="build-label"><span class="status-dot"></span> Teste de física · Terreno plano</span>
    </header>
    <section class="game-stage" aria-label="Cena do jogo">
      <div id="scene-container"></div>
      <aside class="mission-panel" id="mission-panel" aria-label="Informações da missão">
        <button
          class="panel-toggle"
          id="panel-toggle"
          type="button"
          aria-label="Recolher informações"
          aria-expanded="true"
          aria-controls="mission-panel-content"
          title="Recolher informações"
        >
          <svg class="panel-collapse-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
          <svg class="panel-info-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" />
            <path d="M12 11v5m0-8h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
        <div class="mission-panel-content" id="mission-panel-content">
          <p class="eyebrow">OBRA 01</p>
          <h1>Terreno plano</h1>
          <p class="mission-copy">Área vazia para testar a física e os controles da motoniveladora.</p>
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
        </div>
      </aside>
      <div class="scene-caption"><span class="caption-dot"></span><span id="scene-caption">Estrada deformável</span></div>
      <div class="touch-controls" aria-label="Controles de toque">
        <div class="touch-cluster touch-left">
          <button type="button" class="touch-btn" data-key="a" aria-label="Virar para a esquerda">◀</button>
          <button type="button" class="touch-btn" data-key="d" aria-label="Virar para a direita">▶</button>
        </div>
        <div class="touch-blade" aria-label="Controles da lâmina">
          <button type="button" class="touch-btn touch-btn-small" data-key="q" aria-label="Levantar lâmina">Lâmina ▲</button>
          <button type="button" class="touch-btn touch-btn-small" data-key="e" aria-label="Baixar lâmina">Lâmina ▼</button>
          <button type="button" class="touch-btn touch-btn-small" data-key="z" aria-label="Girar lâmina para a esquerda">Girar ◀</button>
          <button type="button" class="touch-btn touch-btn-small" data-key="c" aria-label="Girar lâmina para a direita">Girar ▶</button>
          <button type="button" class="touch-btn touch-btn-small" data-key="g" aria-label="Deslocar lâmina para a esquerda">Deslocar ◀</button>
          <button type="button" class="touch-btn touch-btn-small" data-key="t" aria-label="Deslocar lâmina para a direita">Deslocar ▶</button>
        </div>
        <div class="touch-cluster touch-right">
          <button type="button" class="touch-btn touch-btn-gear" id="touch-gear" aria-label="Trocar marcha">Marcha 1ª</button>
          <button type="button" class="touch-btn" data-key="w" aria-label="Acelerar">▲</button>
          <button type="button" class="touch-btn" data-key="s" aria-label="Ré">▼</button>
          <button type="button" class="touch-btn touch-btn-brake" data-key=" " aria-label="Freio">FREIO</button>
        </div>
      </div>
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
const missionPanel = document.querySelector<HTMLElement>('#mission-panel')
const panelToggle = document.querySelector<HTMLButtonElement>('#panel-toggle')

if (
  !container ||
  !speedReadout ||
  !gearReadout ||
  !parkingReadout ||
  !bladeReadout ||
  !terrainReadout ||
  !sceneCaption ||
  !missionPanel ||
  !panelToggle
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
const missionPanelElement = missionPanel
const panelToggleElement = panelToggle

panelToggleElement.addEventListener('click', () => {
  const collapsed = missionPanelElement.classList.toggle('is-collapsed')
  const label = collapsed ? 'Expandir informações' : 'Recolher informações'
  panelToggleElement.setAttribute('aria-expanded', String(!collapsed))
  panelToggleElement.setAttribute('aria-label', label)
  panelToggleElement.title = label
})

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

const terrainSize = terrainHalfExtent * 2
const terrainGeometry = new THREE.PlaneGeometry(terrainSize, terrainSize)
terrainGeometry.rotateX(-Math.PI / 2)
const terrainMesh = new THREE.Mesh(
  terrainGeometry,
  new THREE.MeshStandardMaterial({ color: '#876447', roughness: 1 }),
)
terrainMesh.receiveShadow = true
scene.add(terrainMesh)

const groundGrid = new THREE.GridHelper(terrainSize, terrainSize, 0x3b3026, 0x654d38)
groundGrid.position.y = 0.012
const groundGridMaterial = groundGrid.material as THREE.LineBasicMaterial
groundGridMaterial.transparent = true
groundGridMaterial.opacity = 0.58
groundGridMaterial.depthWrite = false
scene.add(groundGrid)

const xAxis = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-terrainHalfExtent, 0.02, 0),
    new THREE.Vector3(terrainHalfExtent, 0.02, 0),
  ]),
  new THREE.LineBasicMaterial({ color: '#dc5947', depthWrite: false }),
)
const zAxis = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.02, -terrainHalfExtent),
    new THREE.Vector3(0, 0.02, terrainHalfExtent),
  ]),
  new THREE.LineBasicMaterial({ color: '#4fa7df', depthWrite: false }),
)
scene.add(xAxis, zAxis)

const boundaryMaterial = new THREE.MeshStandardMaterial({
  color: '#696258',
  roughness: 0.95,
})
const boundaryPosition = terrainHalfExtent - terrainWallThickness / 2
const boundaryMeshes = [
  {
    size: new THREE.Vector3(terrainWallThickness, terrainWallHeight, terrainSize),
    position: new THREE.Vector3(-boundaryPosition, terrainWallHeight / 2, 0),
  },
  {
    size: new THREE.Vector3(terrainWallThickness, terrainWallHeight, terrainSize),
    position: new THREE.Vector3(boundaryPosition, terrainWallHeight / 2, 0),
  },
  {
    size: new THREE.Vector3(terrainSize, terrainWallHeight, terrainWallThickness),
    position: new THREE.Vector3(0, terrainWallHeight / 2, -boundaryPosition),
  },
  {
    size: new THREE.Vector3(terrainSize, terrainWallHeight, terrainWallThickness),
    position: new THREE.Vector3(0, terrainWallHeight / 2, boundaryPosition),
  },
]

for (const boundary of boundaryMeshes) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(
    boundary.size.x,
    boundary.size.y,
    boundary.size.z,
  ), boundaryMaterial)
  wall.position.copy(boundary.position)
  wall.castShadow = true
  wall.receiveShadow = true
  scene.add(wall)
}

const terrain = new TerrainSystem(terrainMesh, terrainSize, terrainSize, 1, 1)
new TerrainPhysics(physicsWorld)
const grader = createGrader()
const machine = grader.root
machine.position.set(0, 0, 0)
scene.add(machine)
const vehicleMovement = new VehicleMovement(physicsWorld, grader, machine.position)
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


// Controles de toque: alimentam o mesmo conjunto de teclas do teclado,
// com multitouch (cada botão segura seu próprio pointer).
let touchGear = 1
const touchGearButton = document.querySelector<HTMLButtonElement>('#touch-gear')
if (window.matchMedia('(pointer: coarse)').matches) {
  missionPanelElement.classList.add('is-collapsed')
  panelToggleElement.setAttribute('aria-expanded', 'false')
}
document.querySelectorAll<HTMLButtonElement>('.touch-btn[data-key]').forEach((button) => {
  const key = button.dataset.key ?? ''
  const press = (event: PointerEvent): void => {
    event.preventDefault()
    vehicleAudio.enable()
    button.setPointerCapture(event.pointerId)
    button.classList.add('is-pressed')
    keys.add(key)
  }
  const release = (event: PointerEvent): void => {
    event.preventDefault()
    button.classList.remove('is-pressed')
    keys.delete(key)
  }
  button.addEventListener('pointerdown', press)
  button.addEventListener('pointerup', release)
  button.addEventListener('pointercancel', release)
  button.addEventListener('contextmenu', (event) => event.preventDefault())
})
touchGearButton?.addEventListener('click', () => {
  vehicleAudio.enable()
  touchGear = touchGear >= 3 ? 1 : touchGear + 1
  vehicleMovement.setGear(touchGear)
  touchGearButton.textContent = `Marcha ${touchGear}ª`
})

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
  const frameDelta = (currentFrame - previousFrame) / 1000
  const delta = Math.min(frameDelta, 0.05)
  previousFrame = currentFrame
  const bladeStatus = bladeController.update(delta, keys)
  const telemetry = vehicleMovement.update(frameDelta, keys, 0)
  machine.updateMatrixWorld(true)
  vehicleEffects.update(
    delta,
    telemetry.speedKmh / 3.6,
    grader,
    terrain,
    false,
  )
  vehicleAudio.update(
    telemetry.speedKmh / 3.6,
    bladeController.isMoving(),
    false,
  )

  speedElement.textContent = `${telemetry.speedKmh.toFixed(0)} km/h`
  gearElement.textContent = `${telemetry.gear}ª${telemetry.parkingBrake ? ' · P' : ''}`
  parkingElement.textContent = telemetry.parkingBrake ? 'Ligado' : 'Desligado'
  bladeElement.textContent = bladeStatus
  terrainElement.textContent = 'Plano de teste'
  captionElement.textContent = 'Terreno plano · Q/E operam a lâmina'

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
