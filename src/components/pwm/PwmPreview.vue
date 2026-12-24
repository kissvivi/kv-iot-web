<template>
  <div
    ref="containerRef"
    class="pwm-preview"
    :class="{ 'route-drawing-mode': drawingRoute }"
  >
    <div v-if="showHud" class="preview-hud">
      <span class="hud-chip hud-chip-primary">Three.js</span>
      <span v-if="manifest" class="hud-chip">{{ manifest.source_version }}</span>
      <span v-else-if="layout" class="hud-chip">{{ layout.source_version }}</span>
      <span v-if="selectedId" class="hud-chip hud-chip-selected">
        已选：{{ selectedId }}
      </span>
    </div>

    <div v-if="errorMessage" class="preview-state preview-state-error">
      <strong>WebGL 初始化失败</strong>
      <span>{{ errorMessage }}</span>
      <button type="button" class="retry-button" @click="retryWebgl">
        重试 WebGL
      </button>
    </div>

    <div v-else-if="loading" class="preview-state">
      <span class="loading-dot" />
      <span>正在编译三维模型</span>
    </div>

    <div
      v-else-if="
        !hideEmpty &&
        !(manifest?.primitives.length) &&
        !(layout?.nodes?.length)
      "
      class="preview-state"
    >
      <strong>暂无三维预览</strong>
      <span>输入 PWM JSONC 并点击“校验并编译”</span>
    </div>

    <div v-if="manifest?.is_fallback" class="fallback-note">
      当前使用物理尺寸兜底几何，尚未加载定制 GLB
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import type {
  PwmLayoutManifest,
  PwmManifestPort,
  PwmPrimitive,
  PwmSceneRoute,
  PwmSceneManifest,
  PwmVec3
} from '../../services/api/pwm'

const props = withDefaults(
  defineProps<{
    manifest?: PwmSceneManifest | null
    layout?: PwmLayoutManifest | null
    loading?: boolean
    editable?: boolean
    transformMode?: 'translate' | 'rotate' | 'scale'
    selectedNodeId?: string
    snapEnabled?: boolean
    hideEmpty?: boolean
    showHud?: boolean
    drawingRoute?: boolean
    draftRoute?: PwmSceneRoute | null
  }>(),
  {
    manifest: null,
    layout: null,
    loading: false,
    editable: false,
    transformMode: 'translate',
    selectedNodeId: '',
    snapEnabled: true,
    hideEmpty: false,
    showHud: true,
    drawingRoute: false,
    draftRoute: null
  }
)

const emit = defineEmits<{
  select: [primitiveId: string]
  groundClick: [position: PwmVec3]
  transform: [
    payload: {
      instanceId: string
      positionMM: PwmVec3
      rotationEulerDeg: PwmVec3
      scale: PwmVec3
    }
  ]
}>()

const containerRef = ref<HTMLDivElement>()
const errorMessage = ref('')
const selectedId = ref('')

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let controls: OrbitControls | null = null
let transformControls: TransformControls | null = null
let modelGroup: THREE.Group | null = null
let helperGroup: THREE.Group | null = null
let resizeObserver: ResizeObserver | null = null
let animationFrame = 0
let selectionHelper: THREE.BoxHelper | null = null
let raycaster: THREE.Raycaster | null = null
let pointerDown = { x: 0, y: 0 }

const clock = new THREE.Clock()

defineExpose({
  resetView,
  focusSelected,
  projectScreenToFloor
})

onMounted(async () => {
  await nextTick()
  initThree()
  buildModel()
})

watch(
  () => [props.manifest, props.layout, props.draftRoute],
  () => {
    buildModel()
  },
  { deep: false }
)

watch(
  () => props.transformMode,
  (mode) => {
    transformControls?.setMode(mode)
  }
)

watch(
  () => props.snapEnabled,
  () => {
    applyTransformSnap()
  }
)

watch(
  () => props.drawingRoute,
  (drawing) => {
    if (drawing) {
      transformControls?.detach()
    }
  }
)

watch(
  () => props.selectedNodeId,
  (nodeId) => {
    if (props.layout) {
      selectInstance(nodeId || '')
    }
  }
)

onBeforeUnmount(() => {
  disposeScene()
})

function initThree(): void {
  const container = containerRef.value
  if (!container) return

  try {
    renderer = createRenderer(container)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.domElement.setAttribute('aria-label', 'PWM Three.js 三维预览')
    renderer.domElement.addEventListener('pointerdown', handlePointerDown)
    renderer.domElement.addEventListener('pointerup', handlePointerUp)

    scene = new THREE.Scene()
    scene.background = new THREE.Color('#eef4f8')

    camera = new THREE.PerspectiveCamera(40, 1, 0.01, 500)
    camera.position.set(7, 5.5, 8)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 0.5
    controls.maxDistance = 120
    controls.target.set(0, 1, 0)

    if (props.editable) {
      transformControls = new TransformControls(camera, renderer.domElement)
      transformControls.setMode(props.transformMode)
      transformControls.setSize(0.82)
      applyTransformSnap()
      transformControls.addEventListener('dragging-changed', handleDraggingChanged)
      transformControls.addEventListener('objectChange', handleTransformChange)
      scene.add(transformControls)
    }

    const hemisphere = new THREE.HemisphereLight(0xffffff, 0x64748b, 2.1)
    scene.add(hemisphere)

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4)
    keyLight.position.set(7, 10, 8)
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight(0xcfe8ff, 1.0)
    fillLight.position.set(-7, 5, -6)
    scene.add(fillLight)

    const grid = new THREE.GridHelper(24, 48, 0x9fb4c8, 0xd6e1ea)
    grid.position.y = -0.002
    scene.add(grid)

    const axes = new THREE.AxesHelper(1.2)
    axes.position.set(-0.02, 0.01, -0.02)
    scene.add(axes)

    helperGroup = new THREE.Group()
    helperGroup.name = 'pwm-helpers'
    scene.add(helperGroup)

    raycaster = new THREE.Raycaster()
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container)
    resize()
    animate()
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'WebGL 不可用'
    errorMessage.value = `当前浏览器或远程桌面未提供可用的 WebGL 上下文。请开启浏览器硬件加速后重试，或改用支持 WebGL 的 Chrome / Edge。原始错误：${detail}`
    if (renderer?.domElement) {
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
      renderer.domElement.removeEventListener('pointerup', handlePointerUp)
      renderer.domElement.remove()
      renderer.dispose()
    }
    renderer = null
    scene = null
    camera = null
    controls = null
  }
}

function createRenderer(container: HTMLDivElement): THREE.WebGLRenderer {
  const attempts: Array<{
    contextType: 'webgl2' | 'webgl'
    attributes: WebGLContextAttributes
  }> = [
    {
      contextType: 'webgl2',
      attributes: {
        alpha: false,
        antialias: true,
        depth: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false
      }
    },
    {
      contextType: 'webgl2',
      attributes: {
        alpha: false,
        antialias: false,
        depth: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false
      }
    },
    {
      contextType: 'webgl',
      attributes: {
        alpha: false,
        antialias: false,
        depth: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false
      }
    }
  ]

  let lastError: unknown = new Error('当前环境不支持 WebGL')
  for (const attempt of attempts) {
    const canvas = document.createElement('canvas')
    try {
      const context = canvas.getContext(
        attempt.contextType,
        attempt.attributes
      ) as WebGLRenderingContext | WebGL2RenderingContext | null
      if (!context) {
        throw new Error(`${attempt.contextType} 上下文返回空值`)
      }
      const instance = new THREE.WebGLRenderer({
        canvas,
        context,
        antialias: Boolean(attempt.attributes.antialias),
        alpha: false,
        powerPreference: attempt.attributes.powerPreference,
        failIfMajorPerformanceCaveat: false
      })
      container.appendChild(canvas)
      return instance
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}

async function retryWebgl(): Promise<void> {
  errorMessage.value = ''
  disposeScene()
  await nextTick()
  initThree()
  buildModel()
}

function resize(): void {
  const container = containerRef.value
  if (!container || !renderer || !camera) return
  const width = Math.max(container.clientWidth, 1)
  const height = Math.max(container.clientHeight, 1)
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}

function animate(): void {
  animationFrame = window.requestAnimationFrame(animate)
  if (!renderer || !scene || !camera) return
  const delta = clock.getDelta()
  controls?.update(delta)
  selectionHelper?.update()
  renderer.render(scene, camera)
}

function buildModel(): void {
  if (!scene) return
  const keepSelection = selectedId.value
  clearModel()
  if (props.layout?.nodes?.length) {
    buildLayout(props.layout)
    if (props.draftRoute && modelGroup) {
      modelGroup.add(buildRoutes([props.draftRoute]))
    }
    selectInstance(props.selectedNodeId || keepSelection)
    return
  }
  const manifest = props.manifest
  if (!manifest || !manifest.primitives.length) {
    selectedId.value = ''
    emit('select', '')
    return
  }

  modelGroup = new THREE.Group()
  modelGroup.name = manifest.source_id || 'pwm-model'
  for (const primitive of manifest.primitives) {
    const object = buildPrimitive(primitive, manifest)
    if (object) {
      modelGroup.add(object)
    }
  }

  if (manifest.ports?.length) {
    const portsGroup = buildPorts(manifest.ports)
    modelGroup.add(portsGroup)
  }
  scene.add(modelGroup)
  fitCameraToModel(modelGroup)
}

function buildLayout(layout: PwmLayoutManifest): void {
  if (!scene) return
  modelGroup = new THREE.Group()
  modelGroup.name = layout.source_id || 'pwm-layout'
  for (const node of layout.nodes) {
    const nodeGroup = new THREE.Group()
    nodeGroup.name = node.id
    nodeGroup.userData.instanceId = node.id
    nodeGroup.position.copy(factoryToThree(node.position_mm))
    nodeGroup.quaternion.copy(
      factoryRotationToThreeQuaternion(node.rotation_euler_deg)
    )
    const scale = node.scale || { x: 1, y: 1, z: 1 }
    nodeGroup.scale.set(scale.x, scale.z, scale.y)
    for (const primitive of node.manifest.primitives) {
      const object = buildPrimitive(primitive, node.manifest, node.id)
      if (object) nodeGroup.add(object)
    }
    if (node.manifest.ports?.length) {
      nodeGroup.add(buildPorts(node.manifest.ports, node.id))
    }
    modelGroup.add(nodeGroup)
  }
  if (layout.connections?.length) {
    modelGroup.add(buildConnections(layout))
  }
  if (layout.routes?.length) {
    modelGroup.add(buildRoutes(layout.routes))
  }
  scene.add(modelGroup)
  fitCameraToModel(modelGroup)
}

function buildConnections(layout: PwmLayoutManifest): THREE.Group {
  const group = new THREE.Group()
  group.name = 'pwm-connections'
  for (const connection of layout.connections ?? []) {
    const points = [
      factoryToThree(connection.from.position_mm),
      factoryToThree(connection.to.position_mm)
    ]
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ color: 0x0f766e })
    )
    line.name = `connection:${connection.id}`
    group.add(line)
  }
  return group
}

function buildRoutes(routes: PwmSceneRoute[]): THREE.Group {
  const group = new THREE.Group()
  group.name = 'pwm-routes'
  for (const route of routes) {
    const points = route.path_mm.map(factoryToThree)
    if (points.length < 2) continue
    const routeGroup = new THREE.Group()
    routeGroup.name = `route:${route.id}`
    routeGroup.userData.routeId = route.id
    const color = new THREE.Color(route.color || routeColor(route.kind))
    const width = Math.max((route.width_mm || 1000) / 1000, 0.12)
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.08,
      roughness: 0.72,
      metalness: 0.05,
      transparent: true,
      opacity: route.kind === 'pipe' || route.kind === 'cable' ? 0.72 : 0.5,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    const segmentCount = route.closed ? points.length : points.length - 1
    for (let index = 0; index < segmentCount; index += 1) {
      const start = points[index]
      const end = points[(index + 1) % points.length]
      const delta = end.clone().sub(start)
      const horizontalLength = Math.hypot(delta.x, delta.z)
      if (horizontalLength < 0.001) continue
      const elevation = Math.max((start.y + end.y) / 2, 0) + 0.035
      const segment = new THREE.Mesh(
        new THREE.BoxGeometry(horizontalLength, 0.035, width),
        material
      )
      segment.position.set(
        (start.x + end.x) / 2,
        elevation,
        (start.z + end.z) / 2
      )
      segment.rotation.y = Math.atan2(-delta.z, delta.x)
      segment.renderOrder = 2
      routeGroup.add(segment)

      const direction = new THREE.Vector3(delta.x, 0, delta.z).normalize()
      const arrowLength = Math.min(Math.max(horizontalLength * 0.22, 0.35), 1.2)
      const arrowPositions =
        route.direction === 'bidirectional' ? [0.32, 0.68] : [0.58]
      for (const ratio of arrowPositions) {
        const arrow = new THREE.ArrowHelper(
          route.direction === 'bidirectional' && ratio < 0.5
            ? direction.clone().negate()
            : direction,
          start.clone().lerp(end, ratio).setY(elevation + 0.12),
          arrowLength,
          color.getHex(),
          arrowLength * 0.28,
          arrowLength * 0.18
        )
        routeGroup.add(arrow)
      }
    }
    const markerGeometry = new THREE.SphereGeometry(0.085, 12, 8)
    const markerMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92
    })
    for (const point of points) {
      const marker = new THREE.Mesh(markerGeometry, markerMaterial)
      marker.position.copy(point).setY(Math.max(point.y, 0) + 0.09)
      routeGroup.add(marker)
    }
    group.add(routeGroup)
  }
  return group
}

function routeColor(kind: string): string {
  const colors: Record<string, string> = {
    agv: '#0f766e',
    material_flow: '#0f766e',
    forklift: '#2563eb',
    conveyor: '#d97706',
    walkway: '#64748b',
    pipe: '#0284c7',
    cable: '#dc2626',
    safety: '#dc2626'
  }
  return colors[kind] || '#0f766e'
}

function buildPrimitive(
  primitive: PwmPrimitive,
  manifest: PwmSceneManifest,
  instanceId?: string
): THREE.Object3D | null {
  if (primitive.shape === 'group') {
    const group = new THREE.Group()
    group.name = primitive.id
    if (instanceId) group.userData.instanceId = instanceId
    applyTransform(group, primitive)
    for (const child of primitive.children ?? []) {
      const childObject = buildPrimitive(child, manifest, instanceId)
      if (childObject) group.add(childObject)
    }
    return group
  }

  const geometry = createGeometry(primitive)
  if (!geometry) return null

  const materialConfig = manifest.materials?.[primitive.material_ref || ''] ?? {
    color: primitive.color || '#94a3b8',
    metalness: 0.2,
    roughness: 0.65
  }
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(materialConfig.color || '#94a3b8'),
    metalness: materialConfig.metalness ?? 0.2,
    roughness: materialConfig.roughness ?? 0.65,
    transparent: Boolean(materialConfig.transparent),
    opacity: materialConfig.opacity ?? 1,
    side: materialConfig.transparent ? THREE.DoubleSide : THREE.FrontSide
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = primitive.id
  mesh.userData.primitiveId = primitive.id
  if (instanceId) mesh.userData.instanceId = instanceId
  mesh.castShadow = false
  mesh.receiveShadow = false
  applyTransform(mesh, primitive)

  if (primitive.shape === 'box' && !materialConfig.transparent) {
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry, 28),
      new THREE.LineBasicMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0.28
      })
    )
    edges.userData.edgesFor = primitive.id
    mesh.add(edges)
  }
  return mesh
}

function createGeometry(primitive: PwmPrimitive): THREE.BufferGeometry | null {
  const toMeter = (value?: number) => Math.max(0.001, (value ?? 0) / 1000)
  switch (primitive.shape) {
    case 'box': {
      const size = primitive.size_mm
      if (!size) return new THREE.BoxGeometry(0.6, 0.6, 0.6)
      return new THREE.BoxGeometry(
        toMeter(size.x),
        toMeter(size.z),
        toMeter(size.y)
      )
    }
    case 'cylinder': {
      const radius = toMeter(primitive.radius_mm)
      const height = toMeter(primitive.height_mm)
      return new THREE.CylinderGeometry(radius, radius, height, 32)
    }
    case 'sphere': {
      return new THREE.SphereGeometry(toMeter(primitive.radius_mm), 28, 18)
    }
    case 'extrude': {
      const points = primitive.profile_mm ?? []
      if (points.length < 3) return null
      const shape = new THREE.Shape()
      shape.moveTo(points[0].x / 1000, points[0].y / 1000)
      for (let index = 1; index < points.length; index += 1) {
        shape.lineTo(points[index].x / 1000, points[index].y / 1000)
      }
      shape.closePath()
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: toMeter(primitive.depth_mm),
        bevelEnabled: false
      })
      geometry.rotateX(-Math.PI / 2)
      return geometry
    }
    case 'tube':
    case 'ribbon': {
      const path = primitive.path_mm ?? []
      if (path.length < 2) return null
      const curve = new THREE.CatmullRomCurve3(
        path.map((point) => factoryToThree(point))
      )
      const radius =
        primitive.shape === 'tube'
          ? toMeter(primitive.radius_mm)
          : Math.max(0.025, toMeter(primitive.width_mm) / 4)
      return new THREE.TubeGeometry(
        curve,
        Math.max(8, path.length * 8),
        radius,
        primitive.shape === 'ribbon' ? 4 : 12,
        false
      )
    }
    case 'glb_instance': {
      return new THREE.BoxGeometry(0.8, 1, 0.8)
    }
    default:
      return new THREE.BoxGeometry(0.5, 0.5, 0.5)
  }
}

function buildPorts(ports: PwmManifestPort[], instanceId?: string): THREE.Group {
  const group = new THREE.Group()
  group.name = 'pwm-ports'
  for (const port of ports) {
    const color =
      port.direction === 'input'
        ? 0x2563eb
        : port.direction === 'output'
          ? 0xd97706
          : 0x16a34a
    const position = factoryToThree(port.position_mm)
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 12),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.4
      })
    )
    marker.position.copy(position)
    marker.name = `port:${port.key}`
    marker.userData.portKey = port.key
    if (instanceId) marker.userData.instanceId = instanceId
    group.add(marker)

    const normal = factoryDirectionToThree(port.normal)
    if (normal.lengthSq() > 0) {
      const arrow = new THREE.ArrowHelper(
        normal.normalize(),
        position,
        0.42,
        color,
        0.12,
        0.08
      )
      arrow.userData.portKey = port.key
      if (instanceId) arrow.userData.instanceId = instanceId
      group.add(arrow)
    }
  }
  return group
}

function applyTransform(object: THREE.Object3D, primitive: PwmPrimitive): void {
  object.position.copy(factoryToThree(primitive.transform.translate_mm))
  object.quaternion.copy(
    factoryRotationToThreeQuaternion(primitive.transform.rotate_euler_deg)
  )
}

function factoryToThree(value: PwmVec3): THREE.Vector3 {
  return new THREE.Vector3(value.x / 1000, value.z / 1000, -value.y / 1000)
}

function threeToFactoryPosition(value: THREE.Vector3): PwmVec3 {
  return {
    x: roundCoordinate(value.x * 1000),
    y: roundCoordinate(-value.z * 1000),
    z: roundCoordinate(value.y * 1000)
  }
}

function factoryDirectionToThree(value: PwmVec3): THREE.Vector3 {
  return new THREE.Vector3(value.x, value.z, -value.y)
}

function factoryRotationToThreeQuaternion(degrees: PwmVec3): THREE.Quaternion {
  const factoryEuler = new THREE.Euler(
    THREE.MathUtils.degToRad(degrees.x || 0),
    THREE.MathUtils.degToRad(degrees.y || 0),
    THREE.MathUtils.degToRad(degrees.z || 0),
    'XYZ'
  )
  const factoryRotation = new THREE.Matrix4().makeRotationFromEuler(factoryEuler)
  const basis = new THREE.Matrix4().set(
    1, 0, 0, 0,
    0, 0, 1, 0,
    0, -1, 0, 0,
    0, 0, 0, 1
  )
  const threeRotation = basis
    .clone()
    .multiply(factoryRotation)
    .multiply(basis.clone().transpose())
  return new THREE.Quaternion().setFromRotationMatrix(threeRotation)
}

function threeQuaternionToFactoryEuler(quaternion: THREE.Quaternion): PwmVec3 {
  const threeRotation = new THREE.Matrix4().makeRotationFromQuaternion(quaternion)
  const basis = new THREE.Matrix4().set(
    1, 0, 0, 0,
    0, 0, 1, 0,
    0, -1, 0, 0,
    0, 0, 0, 1
  )
  const factoryRotation = basis
    .clone()
    .transpose()
    .multiply(threeRotation)
    .multiply(basis)
  const euler = new THREE.Euler().setFromRotationMatrix(
    factoryRotation,
    'XYZ'
  )
  return {
    x: normalizeDegree(THREE.MathUtils.radToDeg(euler.x)),
    y: normalizeDegree(THREE.MathUtils.radToDeg(euler.y)),
    z: normalizeDegree(THREE.MathUtils.radToDeg(euler.z))
  }
}

function roundCoordinate(value: number): number {
  return Math.round(value)
}

function roundScale(value: number): number {
  return Math.round(value * 100) / 100
}

function normalizeDegree(value: number): number {
  let degree = Math.round(value * 10) / 10
  while (degree > 180) degree -= 360
  while (degree < -180) degree += 360
  return degree
}

function fitCameraToModel(group: THREE.Group): void {
  fitCameraToObject(group)
}

function fitCameraToObject(object: THREE.Object3D): void {
  if (!camera || !controls) return
  object.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(object)
  if (box.isEmpty()) return
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const maxSize = Math.max(size.x, size.y, size.z, 1)
  const distance = maxSize * 1.8
  camera.position.copy(
    center.clone().add(new THREE.Vector3(distance, distance * 0.72, distance))
  )
  camera.near = Math.max(0.01, maxSize / 100)
  camera.far = Math.max(80, maxSize * 40)
  camera.updateProjectionMatrix()
  controls.target.copy(center)
  controls.update()
}

function resetView(): void {
  if (modelGroup) {
    fitCameraToObject(modelGroup)
  }
}

function focusSelected(): void {
  if (!modelGroup) return
  const target = selectedId.value
    ? modelGroup.children.find(
        (item) => item.userData.instanceId === selectedId.value
      )
    : null
  if (target) {
    fitCameraToObject(target)
  } else {
    resetView()
  }
}

function projectScreenToFloor(clientX: number, clientY: number): PwmVec3 | null {
  if (!renderer || !camera || !raycaster) return null
  const rect = renderer.domElement.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const pointer = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  )
  raycaster.setFromCamera(pointer, camera)
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const point = new THREE.Vector3()
  if (!raycaster.ray.intersectPlane(floor, point)) return null
  const position = threeToFactoryPosition(point)
  return { x: position.x, y: position.y, z: 0 }
}

function applyTransformSnap(): void {
  if (!transformControls) return
  transformControls.setTranslationSnap(props.snapEnabled ? 0.5 : null)
  transformControls.setRotationSnap(
    props.snapEnabled ? THREE.MathUtils.degToRad(15) : null
  )
  transformControls.setScaleSnap(props.snapEnabled ? 0.05 : null)
}

function handlePointerDown(event: PointerEvent): void {
  pointerDown = { x: event.clientX, y: event.clientY }
}

function handlePointerUp(event: PointerEvent): void {
  const moved =
    Math.abs(event.clientX - pointerDown.x) +
    Math.abs(event.clientY - pointerDown.y)
  if (moved > 5) return
  if (props.drawingRoute) {
    const ground = projectScreenToFloor(event.clientX, event.clientY)
    if (ground) {
      emit('groundClick', ground)
    }
    return
  }
  pickModel(event)
}

function pickModel(event: PointerEvent): void {
  if (!renderer || !camera || !modelGroup || !raycaster) return
  const rect = renderer.domElement.getBoundingClientRect()
  const pointer = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  )
  raycaster.setFromCamera(pointer, camera)
  const hits = raycaster.intersectObjects(modelGroup.children, true)
  const hit = hits.find((item) => item.object.userData.primitiveId)
  if (!hit) {
    selectedId.value = ''
    transformControls?.detach()
    removeSelectionHelper()
    emit('select', '')
    return
  }
  let selectionTarget: THREE.Object3D = hit.object
  let instanceId = ''
  let current: THREE.Object3D | null = hit.object
  while (current) {
    if (typeof current.userData.instanceId === 'string') {
      instanceId = current.userData.instanceId
      selectionTarget = current
      break
    }
    current = current.parent
  }
  selectedId.value = instanceId || String(hit.object.userData.primitiveId)
  if (instanceId && props.editable) {
    transformControls?.attach(selectionTarget)
  } else {
    transformControls?.detach()
  }
  removeSelectionHelper()
  selectionHelper = new THREE.BoxHelper(selectionTarget, 0x0f766e)
  ;(selectionHelper.material as THREE.LineBasicMaterial).transparent = true
  ;(selectionHelper.material as THREE.LineBasicMaterial).opacity = 0.9
  helperGroup?.add(selectionHelper)
  emit('select', selectedId.value)
}

function selectInstance(instanceId: string): void {
  if (!modelGroup || !props.layout) return
  if (!instanceId) {
    selectedId.value = ''
    transformControls?.detach()
    removeSelectionHelper()
    return
  }
  const target = modelGroup.children.find(
    (item) => item.userData.instanceId === instanceId
  )
  if (!target) return
  selectedId.value = instanceId
  if (props.editable) {
    transformControls?.attach(target)
  }
  removeSelectionHelper()
  selectionHelper = new THREE.BoxHelper(target, 0x0f766e)
  ;(selectionHelper.material as THREE.LineBasicMaterial).transparent = true
  ;(selectionHelper.material as THREE.LineBasicMaterial).opacity = 0.9
  helperGroup?.add(selectionHelper)
}

function removeSelectionHelper(): void {
  if (!selectionHelper) return
  helperGroup?.remove(selectionHelper)
  selectionHelper.geometry.dispose()
  ;(selectionHelper.material as THREE.Material).dispose()
  selectionHelper = null
}

function handleDraggingChanged(event: { value?: unknown }): void {
  if (controls) {
    controls.enabled = !event.value
  }
}

function handleTransformChange(): void {
  const target = transformControls?.object
  const instanceId = target?.userData.instanceId
  if (!target || typeof instanceId !== 'string') return
  emit('transform', {
    instanceId,
    positionMM: threeToFactoryPosition(target.position),
    rotationEulerDeg: threeQuaternionToFactoryEuler(target.quaternion),
    scale: {
      x: roundScale(target.scale.x),
      y: roundScale(target.scale.z),
      z: roundScale(target.scale.y)
    }
  })
}

function clearModel(): void {
  transformControls?.detach()
  removeSelectionHelper()
  if (!modelGroup) return
  scene?.remove(modelGroup)
  disposeObject(modelGroup)
  modelGroup = null
}

function disposeObject(root: THREE.Object3D): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) {
      mesh.geometry.dispose()
    }
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(material)) {
      material.forEach((item) => item.dispose())
    } else {
      material?.dispose()
    }
  })
}

function disposeScene(): void {
  window.cancelAnimationFrame(animationFrame)
  resizeObserver?.disconnect()
  resizeObserver = null
  clearModel()
  if (renderer?.domElement) {
    renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
    renderer.domElement.removeEventListener('pointerup', handlePointerUp)
    renderer.domElement.remove()
  }
  controls?.dispose()
  controls = null
  transformControls?.dispose()
  transformControls = null
  renderer?.dispose()
  renderer = null
  scene = null
  camera = null
  helperGroup = null
  raycaster = null
}
</script>

<style scoped>
.pwm-preview {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 460px;
  overflow: hidden;
  border-radius: 6px;
  background: #eef4f8;
}

.pwm-preview :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
  outline: none;
}

.pwm-preview.route-drawing-mode :deep(canvas) {
  cursor: crosshair;
}

.preview-hud {
  position: absolute;
  z-index: 2;
  top: 12px;
  left: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  pointer-events: none;
}

.hud-chip {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 8px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.88);
  color: #475569;
  font-size: 11px;
  font-weight: 600;
  backdrop-filter: blur(8px);
}

.hud-chip-primary {
  border-color: rgba(15, 118, 110, 0.28);
  background: rgba(240, 253, 250, 0.92);
  color: #0f766e;
}

.hud-chip-selected {
  color: #172033;
}

.preview-state {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  padding: 24px;
  color: #64748b;
  font-size: 13px;
  text-align: center;
  pointer-events: none;
}

.preview-state strong {
  color: #334155;
  font-size: 14px;
}

.preview-state-error {
  color: #b91c1c;
  pointer-events: auto;
}

.retry-button {
  height: 30px;
  margin-top: 4px;
  padding: 0 12px;
  border: 1px solid #fecaca;
  border-radius: 6px;
  background: #fff;
  color: #b91c1c;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.retry-button:hover {
  border-color: #f87171;
  background: #fef2f2;
}

.loading-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #0f766e;
  animation: pwm-pulse 1s ease-in-out infinite;
}

.fallback-note {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 2;
  padding: 6px 9px;
  border: 1px solid rgba(217, 119, 6, 0.25);
  border-radius: 4px;
  background: rgba(255, 251, 235, 0.92);
  color: #b45309;
  font-size: 11px;
  pointer-events: none;
}

@keyframes pwm-pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.8);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

@media (max-width: 720px) {
  .pwm-preview {
    min-height: 360px;
  }
}
</style>
