<template>
  <div class="trend-shell">
    <div v-if="pointOptions.length" class="trend-toolbar">
      <div class="trend-heading">
        <strong>点位趋势</strong>
        <span>
          已选 {{ selectedPoints.length }} / {{ pointOptions.length }} 个点位
        </span>
      </div>
      <el-select
        v-model="selectedPoints"
        multiple
        collapse-tags
        :max-collapse-tags="2"
        clearable
        filterable
        size="small"
        class="point-select"
        placeholder="选择点位"
      >
        <el-option v-for="point in pointOptions" :key="point" :label="point" :value="point" />
      </el-select>
    </div>

    <div v-if="series.length" class="series-legend">
      <span v-for="item in series" :key="item.identifier" class="legend-item">
        <i :style="{ backgroundColor: item.color }" />
        <span>{{ item.identifier }}</span>
        <em>{{ item.latestValue }}</em>
      </span>
    </div>

    <svg
      v-if="series.length"
      class="trend-chart"
      viewBox="0 0 800 244"
      role="img"
      :aria-label="`${selectedPoints.join('、')} 多点位趋势图`"
      preserveAspectRatio="none"
    >
      <line
        v-for="(tick, index) in axisTicks"
        :key="`grid-${index}`"
        x1="48"
        x2="784"
        :y1="tick.y"
        :y2="tick.y"
        class="grid-line"
      />
      <text
        v-for="tick in axisTicks"
        :key="`label-${tick.y}`"
        x="4"
        :y="tick.y + 4"
        class="axis-text"
      >
        {{ tick.label }}
      </text>
      <text x="48" y="232" class="axis-text">{{ startTimeLabel }}</text>
      <text x="784" y="232" text-anchor="end" class="axis-text">{{ endTimeLabel }}</text>

      <g v-for="item in series" :key="item.identifier">
        <polyline
          :points="item.polyline"
          class="trend-line"
          :style="{ stroke: item.color }"
        />
        <circle
          v-for="point in item.points"
          :key="point.id"
          :cx="point.x"
          :cy="point.y"
          r="4"
          class="trend-dot"
          :style="{ fill: point.color }"
        >
          <title>{{ point.label }}</title>
        </circle>
      </g>
    </svg>

    <el-empty
      v-else
      :description="emptyDescription"
      :image-size="72"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PointSample } from '../services/api/types'
import { formatDateTime, formatValue } from '../views/runtime/status'

const CHART_LEFT = 48
const CHART_RIGHT = 784
const CHART_TOP = 24
const CHART_BOTTOM = 192
const DEFAULT_SELECTED_COUNT = 3
const SERIES_COLORS = [
  '#2563eb',
  '#18a058',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#65a30d',
  '#475569',
  '#ea580c'
]

interface ChartPoint {
  id: string
  x: number
  y: number
  color: string
  label: string
}

interface ChartSeries {
  identifier: string
  color: string
  points: ChartPoint[]
  polyline: string
  latestValue: string
}

const props = defineProps<{
  samples: PointSample[]
}>()

const selectedPoints = ref<string[]>([])

const pointOptions = computed(() =>
  Array.from(
    new Set(
      props.samples
        .filter((sample) => numericValue(sample.value) !== null)
        .map((sample) => sample.point_identifier)
    )
  ).sort()
)

watch(
  pointOptions,
  (options) => {
    const retained = selectedPoints.value.filter((point) => options.includes(point))
    if (retained.length) {
      selectedPoints.value = retained
      return
    }
    selectedPoints.value = options.slice(0, DEFAULT_SELECTED_COUNT)
  },
  { immediate: true }
)

const numericSamples = computed(() =>
  props.samples
    .filter((sample) => numericValue(sample.value) !== null)
    .map((sample) => ({
      sample,
      value: numericValue(sample.value) as number,
      time: new Date(sample.timestamp).getTime()
    }))
    .filter((item) => Number.isFinite(item.time))
)

const valueRange = computed(() => {
  const values = numericSamples.value
    .filter((item) => selectedPoints.value.includes(item.sample.point_identifier))
    .map((item) => item.value)
  if (!values.length) return { min: 0, max: 1 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (min === max) {
    return { min: min - 1, max: max + 1 }
  }
  return { min, max }
})

const timeRange = computed(() => {
  const times = numericSamples.value
    .filter((item) => selectedPoints.value.includes(item.sample.point_identifier))
    .map((item) => item.time)
  if (!times.length) return { min: 0, max: 0 }
  return {
    min: Math.min(...times),
    max: Math.max(...times)
  }
})

const series = computed<ChartSeries[]>(() => {
  const selected = new Set(selectedPoints.value)
  const sampleGroups = new Map<string, typeof numericSamples.value>()
  for (const item of numericSamples.value) {
    if (!selected.has(item.sample.point_identifier)) continue
    const group = sampleGroups.get(item.sample.point_identifier) || []
    group.push(item)
    sampleGroups.set(item.sample.point_identifier, group)
  }

  const { min, max } = valueRange.value
  const valueSpan = max - min || 1
  const timeSpan = timeRange.value.max - timeRange.value.min

  return selectedPoints.value
    .map((identifier, index) => {
      const items = (sampleGroups.get(identifier) || []).sort(
        (left, right) => left.time - right.time
      )
      if (!items.length) return null
      const optionIndex = Math.max(pointOptions.value.indexOf(identifier), index)
      const color = SERIES_COLORS[optionIndex % SERIES_COLORS.length]
      const points = items.map((item) => {
        const timeRatio =
          timeSpan > 0 ? (item.time - timeRange.value.min) / timeSpan : 0.5
        const x = CHART_LEFT + timeRatio * (CHART_RIGHT - CHART_LEFT)
        const y =
          CHART_BOTTOM -
          ((item.value - min) / valueSpan) * (CHART_BOTTOM - CHART_TOP)
        return {
          id: `${identifier}-${item.sample.timestamp}-${item.sample.sequence}`,
          x,
          y,
          color: qualityColor(item.sample.quality, color),
          label: `${identifier} · ${formatDateTime(item.sample.timestamp)} · ${formatValue(
            item.sample.value
          )} · ${item.sample.quality}`
        }
      })
      return {
        identifier,
        color,
        points,
        polyline: points.map((point) => `${point.x},${point.y}`).join(' '),
        latestValue: formatValue(items[items.length - 1].sample.value)
      }
    })
    .filter((item): item is ChartSeries => item !== null)
})

const axisTicks = computed(() => {
  const { min, max } = valueRange.value
  return Array.from({ length: 5 }, (_, index) => {
    const ratio = index / 4
    return {
      y: CHART_TOP + ratio * (CHART_BOTTOM - CHART_TOP),
      label: formatAxisValue(max - ratio * (max - min))
    }
  })
})

const startTimeLabel = computed(() =>
  formatAxisTime(timeRange.value.min)
)
const endTimeLabel = computed(() =>
  formatAxisTime(timeRange.value.max)
)

const emptyDescription = computed(() => {
  if (!pointOptions.value.length) return '暂无可绘制的数值点位'
  if (!selectedPoints.value.length) return '请选择至少一个点位'
  return '所选点位没有可绘制的数值采样'
})

function numericValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function qualityColor(quality: string, fallback: string): string {
  if (quality === 'stale') return '#d97706'
  if (quality === 'bad' || quality === 'timeout' || quality === 'protocol_error') {
    return '#dc2626'
  }
  return fallback
}

function formatAxisValue(value: number): string {
  if (Math.abs(value) >= 10000) {
    return value.toExponential(1)
  }
  return String(Number(value.toFixed(2)))
}

function formatAxisTime(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return ''
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}
</script>

<style scoped>
.trend-shell {
  min-height: 250px;
}

.trend-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 8px;
}

.trend-heading {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 10px;
}

.trend-toolbar strong {
  font-size: 14px;
  font-weight: 600;
}

.trend-heading span {
  overflow: hidden;
  color: #64748b;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.point-select {
  width: min(420px, 54vw);
}

.series-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 7px 14px;
  padding: 8px 0 4px;
}

.legend-item {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  color: #475569;
  font-size: 12px;
}

.legend-item i {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
}

.legend-item span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.legend-item em {
  flex: none;
  color: #94a3b8;
  font-style: normal;
  font-variant-numeric: tabular-nums;
}

.trend-chart {
  display: block;
  width: 100%;
  height: 250px;
  overflow: visible;
}

.grid-line {
  stroke: #e8eef5;
  stroke-width: 1;
}

.axis-text {
  fill: #64748b;
  font-size: 11px;
}

.trend-line {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
  vector-effect: non-scaling-stroke;
}

.trend-dot {
  stroke: #fff;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

@media (max-width: 680px) {
  .trend-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .trend-heading {
    justify-content: space-between;
  }

  .point-select {
    width: 100%;
  }

  .trend-chart {
    height: 220px;
  }
}
</style>
