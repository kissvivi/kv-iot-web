<template>
  <div
    class="plan2d-shell"
    :class="{ 'drawing-route': drawingRoute, panning: dragState?.kind === 'pan' }"
  >
    <div class="plan-controls" aria-label="2D 视图控制">
      <button type="button" aria-label="放大" @click="zoomBy(1.22)">+</button>
      <button type="button" aria-label="缩小" @click="zoomBy(1 / 1.22)">−</button>
      <button type="button" aria-label="适应场景" @click="fitView">适应</button>
    </div>

    <div class="plan-compass" aria-hidden="true">
      <span class="north">N</span>
      <span class="compass-y">Y</span>
      <span class="compass-x">X</span>
    </div>

    <svg
      ref="svgRef"
      class="plan-svg"
      viewBox="0 0 1000 700"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="工厂二维布局图"
      @pointerdown="handleCanvasPointerDown"
      @wheel.prevent="handleWheel"
    >
      <rect class="plan-background" x="0" y="0" width="1000" height="700" />

      <g class="plan-grid">
        <line
          v-for="(line, index) in gridLines"
          :key="`${line.orientation}-${index}`"
          :x1="line.x1"
          :y1="line.y1"
          :x2="line.x2"
          :y2="line.y2"
          :class="{ major: line.major }"
        />
      </g>

      <g v-if="axisLines.x.visible" class="plan-axis axis-x">
        <line x1="0" :y1="axisLines.x.y" x2="1000" :y2="axisLines.x.y" />
        <text x="976" :y="axisLines.x.y - 8">X+</text>
      </g>
      <g v-if="axisLines.y.visible" class="plan-axis axis-y">
        <line :x1="axisLines.y.x" y1="0" :x2="axisLines.y.x" y2="700" />
        <text :x="axisLines.y.x + 8" y="18">Y+</text>
      </g>

      <g class="plan-routes">
        <g
          v-for="route in screenRoutes"
          :key="route.id"
          class="route-shape"
          :class="{
            selected: selectedRouteId === route.id,
            draft: route.draft
          }"
          @pointerdown.stop="selectRouteShape($event, route.id, route.draft)"
        >
          <polyline
            class="route-corridor"
            :points="route.points"
            :stroke="route.color"
            :stroke-width="route.strokeWidth"
            :stroke-dasharray="route.draft ? '10 7' : undefined"
          />
          <polyline
            class="route-centerline"
            :points="route.points"
            :stroke-width="Math.max(route.strokeWidth * 0.12, 0.8)"
          />
          <polygon
            v-for="(arrow, arrowIndex) in route.arrows"
            :key="arrowIndex"
            class="route-arrow"
            :points="arrow"
            :fill="route.color"
          />
          <circle
            v-for="(point, index) in route.screenPoints"
            :key="index"
            class="route-point"
            :cx="point.x"
            :cy="point.y"
            r="4.5"
            @pointerdown.stop="startRoutePointDrag($event, route.id, index, route.draft)"
          />
          <text
            v-if="route.label"
            class="route-label"
            :x="route.labelX"
            :y="route.labelY"
          >
            {{ route.label }}
          </text>
        </g>
      </g>

      <g class="plan-devices">
        <g
          v-for="device in screenInstances"
          :key="device.id"
          class="device-shape"
          :class="[
            `layer-${device.layer_key || 'production'}`,
            { selected: selectedId === device.id }
          ]"
          :transform="`translate(${device.x} ${device.y}) rotate(${device.rotation})`"
          @pointerdown.stop="startInstanceDrag($event, device)"
        >
          <rect
            class="device-footprint"
            :x="-device.width / 2"
            :y="-device.height / 2"
            :width="device.width"
            :height="device.height"
            rx="3"
          />
          <rect
            v-if="selectedId === device.id"
            class="selection-outline"
            :x="-device.width / 2 - 4"
            :y="-device.height / 2 - 4"
            :width="device.width + 8"
            :height="device.height + 8"
            rx="5"
          />
          <polygon
            class="device-heading"
            :points="`${device.width / 2},0 ${device.width / 2 - 10},-5 ${device.width / 2 - 10},5`"
          />
          <text
            v-if="device.width > 24 && device.height > 18"
            class="device-symbol"
            y="1"
          >
            {{ device.symbol }}
          </text>
          <text
            v-if="device.width > 70 && device.height > 28"
            class="device-label"
            :y="device.height / 2 + 14"
          >
            {{ device.title }}
          </text>
        </g>
      </g>
    </svg>

    <div class="plan-footer">
      <span>{{ instances.length }} 个设备</span>
      <span>{{ routes.length }} 条路线</span>
      <span>网格 {{ gridSpacingLabel }}</span>
      <span>缩放 {{ Math.round(view.scale * 10000) / 100 }}%</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch
} from 'vue'
import type { PwmVec3 } from '../../services/api/pwm'

interface PlanInstance {
  id: string
  title: string
  symbol: string
  layer_key: string
  position_mm: PwmVec3
  rotation_euler_deg: PwmVec3
  scale: PwmVec3
  length_mm: number
  width_mm: number
}

interface PlanRoute {
  id: string
  name: string
  kind: string
  layer_key: string
  width_mm: number
  path_mm: PwmVec3[]
  direction: 'forward' | 'bidirectional'
  speed_mps: number
  color: string
  closed: boolean
}

const props = withDefaults(
  defineProps<{
    instances: PlanInstance[]
    routes: PlanRoute[]
    selectedId?: string
    selectedRouteId?: string
    snapEnabled?: boolean
    drawingRoute?: boolean
    draftRoute?: PlanRoute | null
  }>(),
  {
    selectedId: '',
    selectedRouteId: '',
    snapEnabled: true,
    drawingRoute: false,
    draftRoute: null
  }
)

const emit = defineEmits<{
  selectInstance: [id: string]
  selectRoute: [id: string]
  clearSelection: []
  groundClick: [position: PwmVec3]
  moveInstance: [payload: { id: string; x: number; y: number }]
  moveRoutePoint: [payload: { routeId: string; index: number; x: number; y: number }]
  moveDraftRoutePoint: [payload: { index: number; x: number; y: number }]
}>()

const VIEW_WIDTH = 1000
const VIEW_HEIGHT = 700

type DragState =
  | { kind: 'instance'; id: string; offsetX: number; offsetY: number }
  | { kind: 'pan'; lastX: number; lastY: number }
  | { kind: 'route-point'; routeId: string; index: number; draft: boolean }
  | null

const svgRef = ref<SVGSVGElement>()
const dragState = ref<DragState>(null)
const spacePressed = ref(false)
const view = reactive({
  centerX: 0,
  centerY: 0,
  scale: 0.013
})

const gridSpacing = computed(() => {
  let spacing = 1000
  while (spacing * view.scale < 24) spacing *= 2
  while (spacing * view.scale > 72 && spacing > 500) spacing /= 2
  return spacing
})

const gridSpacingLabel = computed(() => {
  const spacing = gridSpacing.value
  return spacing >= 1000 ? `${spacing / 1000} m` : `${spacing} mm`
})

const visibleBounds = computed(() => ({
  minX: view.centerX - VIEW_WIDTH / 2 / view.scale,
  maxX: view.centerX + VIEW_WIDTH / 2 / view.scale,
  minY: view.centerY - VIEW_HEIGHT / 2 / view.scale,
  maxY: view.centerY + VIEW_HEIGHT / 2 / view.scale
}))

const gridLines = computed(() => {
  const spacing = gridSpacing.value
  const bounds = visibleBounds.value
  const lines: Array<{
    orientation: 'v' | 'h'
    x1: number
    y1: number
    x2: number
    y2: number
    major: boolean
  }> = []
  const startX = Math.floor(bounds.minX / spacing) * spacing
  for (let x = startX; x <= bounds.maxX && lines.length < 240; x += spacing) {
    const screenX = toScreen({ x, y: 0 }).x
    lines.push({
      orientation: 'v',
      x1: screenX,
      y1: 0,
      x2: screenX,
      y2: VIEW_HEIGHT,
      major: Math.round(x / spacing) % 5 === 0
    })
  }
  const startY = Math.floor(bounds.minY / spacing) * spacing
  for (let y = startY; y <= bounds.maxY && lines.length < 480; y += spacing) {
    const screenY = toScreen({ x: 0, y }).y
    lines.push({
      orientation: 'h',
      x1: 0,
      y1: screenY,
      x2: VIEW_WIDTH,
      y2: screenY,
      major: Math.round(y / spacing) % 5 === 0
    })
  }
  return lines
})

const axisLines = computed(() => {
  const origin = toScreen({ x: 0, y: 0 })
  return {
    x: {
      visible: origin.y >= 0 && origin.y <= VIEW_HEIGHT,
      y: origin.y
    },
    y: {
      visible: origin.x >= 0 && origin.x <= VIEW_WIDTH,
      x: origin.x
    }
  }
})

const screenInstances = computed(() =>
  props.instances.map((instance) => {
    const center = toScreen(instance.position_mm)
    const width = Math.max(
      instance.length_mm * (instance.scale?.x || 1) * view.scale,
      24
    )
    const height = Math.max(
      instance.width_mm * (instance.scale?.y || 1) * view.scale,
      18
    )
    return {
      ...instance,
      x: center.x,
      y: center.y,
      width,
      height,
      rotation: -(instance.rotation_euler_deg?.z || 0)
    }
  })
)

const screenRoutes = computed(() => {
  const routes: PlanRoute[] = [
    ...props.routes,
    ...(props.draftRoute ? [props.draftRoute] : [])
  ]
  return routes
    .filter((route) => route.path_mm.length > 0)
    .map((route) => {
      const screenPoints = route.path_mm.map((point) => toScreen(point))
      const strokeWidth = Math.max(route.width_mm * view.scale, 5)
      const arrows: string[] = []
      const segmentCount = route.closed
        ? screenPoints.length
        : screenPoints.length - 1
      for (let index = 0; index < segmentCount; index += 1) {
        const start = screenPoints[index]
        const end = screenPoints[(index + 1) % screenPoints.length]
        const dx = end.x - start.x
        const dy = end.y - start.y
        const length = Math.hypot(dx, dy)
        if (length < 44) continue
        const ux = dx / length
        const uy = dy / length
        const px = -uy
        const py = ux
        const midX = start.x + dx * 0.55
        const midY = start.y + dy * 0.55
        const size = Math.min(Math.max(strokeWidth * 0.28, 4), 8)
        arrows.push(
          `${midX + ux * size},${midY + uy * size} ` +
            `${midX - ux * size + px * size * 0.7},${midY - uy * size + py * size * 0.7} ` +
            `${midX - ux * size - px * size * 0.7},${midY - uy * size - py * size * 0.7}`
        )
        if (route.direction === 'bidirectional') {
          const reverseMidX = start.x + dx * 0.3
          const reverseMidY = start.y + dy * 0.3
          arrows.push(
            `${reverseMidX - ux * size},${reverseMidY - uy * size} ` +
              `${reverseMidX + ux * size + px * size * 0.7},${reverseMidY + uy * size + py * size * 0.7} ` +
              `${reverseMidX + ux * size - px * size * 0.7},${reverseMidY + uy * size - py * size * 0.7}`
          )
        }
      }
      const labelPoint = screenPoints[Math.floor(screenPoints.length / 2)] ||
        screenPoints[0] || { x: 0, y: 0 }
      return {
        ...route,
        draft: props.draftRoute?.id === route.id,
        screenPoints,
        points: screenPoints.map((point) => `${point.x},${point.y}`).join(' '),
        strokeWidth,
        arrows,
        labelX: labelPoint.x + 8,
        labelY: labelPoint.y - 10,
        label: route.name || route.id
      }
    })
})

onMounted(() => {
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('keydown', handleSpaceDown)
  window.addEventListener('keyup', handleSpaceUp)
  void nextTick(() => fitView())
})

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', handlePointerUp)
  window.removeEventListener('keydown', handleSpaceDown)
  window.removeEventListener('keyup', handleSpaceUp)
})

watch(
  () => props.instances.length + props.routes.length,
  (current, previous) => {
    if (previous === 0 && current > 0) {
      void nextTick(() => fitView())
    }
  }
)

function toScreen(point: { x: number; y: number }): { x: number; y: number } {
  return {
    x: VIEW_WIDTH / 2 + (point.x - view.centerX) * view.scale,
    y: VIEW_HEIGHT / 2 - (point.y - view.centerY) * view.scale
  }
}

function toWorld(point: { x: number; y: number }): PwmVec3 {
  return {
    x: view.centerX + (point.x - VIEW_WIDTH / 2) / view.scale,
    y: view.centerY - (point.y - VIEW_HEIGHT / 2) / view.scale,
    z: 0
  }
}

function clientToViewBox(clientX: number, clientY: number): { x: number; y: number } {
  const svg = svgRef.value
  if (!svg) return { x: 0, y: 0 }
  const point = svg.createSVGPoint()
  point.x = clientX
  point.y = clientY
  const matrix = svg.getScreenCTM()
  if (!matrix) return { x: 0, y: 0 }
  const result = point.matrixTransform(matrix.inverse())
  return { x: result.x, y: result.y }
}

function projectClientToWorld(clientX: number, clientY: number): PwmVec3 {
  return toWorld(clientToViewBox(clientX, clientY))
}

function snapValue(value: number): number {
  return props.snapEnabled ? Math.round(value / 500) * 500 : Math.round(value)
}

function handleCanvasPointerDown(event: PointerEvent): void {
  if (event.button === 2) return
  const svgPoint = clientToViewBox(event.clientX, event.clientY)
  if (props.drawingRoute && event.button === 0) {
    const world = toWorld(svgPoint)
    emit('groundClick', {
      x: snapValue(world.x),
      y: snapValue(world.y),
      z: 0
    })
    return
  }
  if (event.button === 1 || (event.button === 0 && spacePressed.value)) {
    dragState.value = {
      kind: 'pan',
      lastX: svgPoint.x,
      lastY: svgPoint.y
    }
    event.preventDefault()
    return
  }
  if (event.button === 0) {
    emit('clearSelection')
  }
}

function startInstanceDrag(
  event: PointerEvent,
  device: PlanInstance & { x: number; y: number }
): void {
  if (event.button !== 0) return
  if (props.drawingRoute) {
    handleCanvasPointerDown(event)
    return
  }
  const world = projectClientToWorld(event.clientX, event.clientY)
  dragState.value = {
    kind: 'instance',
    id: device.id,
    offsetX: device.position_mm.x - world.x,
    offsetY: device.position_mm.y - world.y
  }
  emit('selectInstance', device.id)
  event.preventDefault()
}

function startRoutePointDrag(
  event: PointerEvent,
  routeId: string,
  index: number,
  draft: boolean
): void {
  if (event.button !== 0) return
  if (props.drawingRoute && !draft) {
    handleCanvasPointerDown(event)
    return
  }
  dragState.value = {
    kind: 'route-point',
    routeId,
    index,
    draft
  }
  if (!draft) emit('selectRoute', routeId)
  event.preventDefault()
}

function selectRouteShape(
  event: PointerEvent,
  routeId: string,
  draft: boolean
): void {
  if (props.drawingRoute) {
    handleCanvasPointerDown(event)
    return
  }
  if (!draft) emit('selectRoute', routeId)
}

function handlePointerMove(event: PointerEvent): void {
  const state = dragState.value
  if (!state) return
  const svgPoint = clientToViewBox(event.clientX, event.clientY)
  if (state.kind === 'pan') {
    const dx = svgPoint.x - state.lastX
    const dy = svgPoint.y - state.lastY
    view.centerX -= dx / view.scale
    view.centerY += dy / view.scale
    dragState.value = {
      ...state,
      lastX: svgPoint.x,
      lastY: svgPoint.y
    }
    return
  }
  const world = toWorld(svgPoint)
  if (state.kind === 'instance') {
    emit('moveInstance', {
      id: state.id,
      x: snapValue(world.x + state.offsetX),
      y: snapValue(world.y + state.offsetY)
    })
    return
  }
  if (state.kind === 'route-point') {
    const point = {
      x: snapValue(world.x),
      y: snapValue(world.y)
    }
    if (state.draft) {
      emit('moveDraftRoutePoint', {
        index: state.index,
        ...point
      })
    } else {
      emit('moveRoutePoint', {
        routeId: state.routeId,
        index: state.index,
        ...point
      })
    }
  }
}

function handlePointerUp(): void {
  dragState.value = null
}

function handleWheel(event: WheelEvent): void {
  const pointer = clientToViewBox(event.clientX, event.clientY)
  const before = toWorld(pointer)
  const factor = event.deltaY < 0 ? 1.14 : 1 / 1.14
  const nextScale = clamp(view.scale * factor, 0.002, 0.18)
  view.scale = nextScale
  view.centerX = before.x - (pointer.x - VIEW_WIDTH / 2) / nextScale
  view.centerY = before.y + (pointer.y - VIEW_HEIGHT / 2) / nextScale
}

function zoomBy(factor: number): void {
  const center = { x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 }
  const before = toWorld(center)
  const nextScale = clamp(view.scale * factor, 0.002, 0.18)
  view.scale = nextScale
  view.centerX = before.x - (center.x - VIEW_WIDTH / 2) / nextScale
  view.centerY = before.y + (center.y - VIEW_HEIGHT / 2) / nextScale
}

function fitView(): void {
  const bounds = sceneBounds()
  if (!bounds) {
    view.centerX = 0
    view.centerY = 0
    view.scale = 0.013
    return
  }
  const spanX = Math.max(bounds.maxX - bounds.minX + 8000, 16000)
  const spanY = Math.max(bounds.maxY - bounds.minY + 8000, 12000)
  view.centerX = (bounds.minX + bounds.maxX) / 2
  view.centerY = (bounds.minY + bounds.maxY) / 2
  view.scale = clamp(
    Math.min(VIEW_WIDTH / spanX, VIEW_HEIGHT / spanY) * 0.9,
    0.002,
    0.18
  )
}

function focusSelection(): void {
  const bounds = selectionBounds()
  if (!bounds) {
    fitView()
    return
  }
  const spanX = Math.max(bounds.maxX - bounds.minX + 5000, 8000)
  const spanY = Math.max(bounds.maxY - bounds.minY + 5000, 6000)
  view.centerX = (bounds.minX + bounds.maxX) / 2
  view.centerY = (bounds.minY + bounds.maxY) / 2
  view.scale = clamp(
    Math.min(VIEW_WIDTH / spanX, VIEW_HEIGHT / spanY) * 0.86,
    0.003,
    0.18
  )
}

function sceneBounds(): {
  minX: number
  maxX: number
  minY: number
  maxY: number
} | null {
  const points: Array<{
    minX: number
    maxX: number
    minY: number
    maxY: number
  }> = []
  for (const instance of props.instances) {
    const halfX = (instance.length_mm * (instance.scale?.x || 1)) / 2
    const halfY = (instance.width_mm * (instance.scale?.y || 1)) / 2
    points.push({
      minX: instance.position_mm.x - halfX,
      maxX: instance.position_mm.x + halfX,
      minY: instance.position_mm.y - halfY,
      maxY: instance.position_mm.y + halfY
    })
  }
  for (const route of props.routes) {
    for (const point of route.path_mm) {
      points.push({
        minX: point.x,
        maxX: point.x,
        minY: point.y,
        maxY: point.y
      })
    }
  }
  return mergeBounds(points)
}

function selectionBounds(): {
  minX: number
  maxX: number
  minY: number
  maxY: number
} | null {
  if (props.selectedId) {
    const instance = props.instances.find((item) => item.id === props.selectedId)
    if (instance) {
      const halfX = (instance.length_mm * (instance.scale?.x || 1)) / 2
      const halfY = (instance.width_mm * (instance.scale?.y || 1)) / 2
      return {
        minX: instance.position_mm.x - halfX,
        maxX: instance.position_mm.x + halfX,
        minY: instance.position_mm.y - halfY,
        maxY: instance.position_mm.y + halfY
      }
    }
  }
  if (props.selectedRouteId) {
    const route = props.routes.find((item) => item.id === props.selectedRouteId)
    if (route) {
      return mergeBounds(
        route.path_mm.map((point) => ({
          minX: point.x,
          maxX: point.x,
          minY: point.y,
          maxY: point.y
        }))
      )
    }
  }
  return null
}

function mergeBounds(
  bounds: Array<{
    minX: number
    maxX: number
    minY: number
    maxY: number
  }>
): { minX: number; maxX: number; minY: number; maxY: number } | null {
  if (!bounds.length) return null
  return {
    minX: Math.min(...bounds.map((item) => item.minX)),
    maxX: Math.max(...bounds.map((item) => item.maxX)),
    minY: Math.min(...bounds.map((item) => item.minY)),
    maxY: Math.max(...bounds.map((item) => item.maxY))
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}

function handleSpaceDown(event: KeyboardEvent): void {
  if (event.code !== 'Space' || editableTarget(event.target)) return
  spacePressed.value = true
  event.preventDefault()
}

function handleSpaceUp(event: KeyboardEvent): void {
  if (event.code === 'Space') spacePressed.value = false
}

function editableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) return false
  const tag = element.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || element.isContentEditable
}

defineExpose({
  fitView,
  focusSelection,
  projectClientToWorld
})
</script>

<style scoped>
.plan2d-shell {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: #f7f8fa;
  user-select: none;
}

.plan-svg {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: default;
}

.drawing-route .plan-svg {
  cursor: crosshair;
}

.panning .plan-svg {
  cursor: grabbing;
}

.plan-background {
  fill: #f7f8fa;
}

.plan-grid line {
  stroke: #e1e7ec;
  stroke-width: 0.8;
  vector-effect: non-scaling-stroke;
}

.plan-grid line.major {
  stroke: #cbd6df;
  stroke-width: 1;
}

.plan-axis line {
  stroke-width: 1.4;
  opacity: 0.55;
  vector-effect: non-scaling-stroke;
}

.plan-axis text {
  font-size: 10px;
  font-weight: 700;
  opacity: 0.65;
}

.plan-axis.axis-x line,
.plan-axis.axis-x text {
  stroke: #dc2626;
  fill: #dc2626;
}

.plan-axis.axis-y line,
.plan-axis.axis-y text {
  stroke: #16a34a;
  fill: #16a34a;
}

.route-corridor {
  fill: none;
  opacity: 0.46;
  stroke-linecap: round;
  stroke-linejoin: round;
  cursor: pointer;
}

.route-centerline {
  fill: none;
  stroke: rgba(255, 255, 255, 0.9);
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}

.route-shape.selected .route-corridor {
  opacity: 0.62;
  filter: drop-shadow(0 0 3px rgba(15, 118, 110, 0.35));
}

.route-shape.draft .route-corridor {
  opacity: 0.58;
}

.route-arrow {
  opacity: 0.9;
  pointer-events: none;
}

.route-point {
  fill: #fff;
  stroke: #0f766e;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
  cursor: move;
}

.route-shape:not(.selected):not(.draft) .route-point {
  opacity: 0;
  pointer-events: none;
}

.route-label {
  fill: #435165;
  font-size: 10px;
  font-weight: 600;
  paint-order: stroke;
  stroke: rgba(247, 248, 250, 0.92);
  stroke-width: 3px;
  pointer-events: none;
}

.device-footprint {
  fill: #dcefeb;
  stroke: #0f766e;
  stroke-width: 1.4;
  vector-effect: non-scaling-stroke;
  cursor: move;
}

.device-shape.layer-logistics .device-footprint {
  fill: #dfeafb;
  stroke: #2563eb;
}

.device-shape.layer-utilities .device-footprint {
  fill: #fbeed8;
  stroke: #b45309;
}

.selection-outline {
  fill: rgba(15, 118, 110, 0.06);
  stroke: #f97316;
  stroke-width: 2;
  stroke-dasharray: 6 4;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}

.device-heading {
  fill: #334155;
  opacity: 0.72;
  pointer-events: none;
}

.device-symbol {
  fill: #172033;
  font-size: 10px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
}

.device-label {
  fill: #334155;
  font-size: 9px;
  font-weight: 600;
  text-anchor: middle;
  paint-order: stroke;
  stroke: rgba(247, 248, 250, 0.94);
  stroke-width: 3px;
  pointer-events: none;
}

.plan-controls {
  position: absolute;
  z-index: 4;
  top: 10px;
  left: 10px;
  display: flex;
  overflow: hidden;
  border: 1px solid #cfdae4;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.95);
  box-shadow: 0 3px 10px rgba(32, 47, 62, 0.1);
}

.plan-controls button {
  min-width: 30px;
  height: 28px;
  padding: 0 7px;
  border: 0;
  border-right: 1px solid #e1e8ee;
  background: transparent;
  color: #405066;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}

.plan-controls button:last-child {
  border-right: 0;
}

.plan-controls button:hover {
  background: #edf5f3;
  color: #0f766e;
}

.plan-compass {
  position: absolute;
  z-index: 3;
  top: 11px;
  right: 12px;
  width: 42px;
  height: 42px;
  border: 1px solid #d5e0e9;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.9);
  color: #64748b;
  font-size: 8px;
  font-weight: 700;
  pointer-events: none;
}

.plan-compass span {
  position: absolute;
}

.plan-compass .north {
  top: 4px;
  left: 50%;
  color: #dc2626;
  transform: translateX(-50%);
}

.plan-compass .compass-y {
  right: 5px;
  bottom: 6px;
  color: #16a34a;
}

.plan-compass .compass-x {
  left: 6px;
  bottom: 6px;
  color: #dc2626;
}

.plan-footer {
  position: absolute;
  z-index: 3;
  right: 10px;
  bottom: 9px;
  display: flex;
  gap: 10px;
  padding: 4px 8px;
  border: 1px solid rgba(206, 218, 228, 0.85);
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.88);
  color: #64748b;
  font-size: 9px;
  pointer-events: none;
}
</style>
