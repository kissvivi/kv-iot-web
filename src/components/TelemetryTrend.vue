<template>
  <div class="trend-shell">
    <div v-if="pointOptions.length" class="trend-toolbar">
      <div>
        <strong>点位趋势</strong>
        <span>{{ activePoint || '暂无点位' }}</span>
      </div>
      <el-select v-model="activePoint" size="small" class="point-select">
        <el-option
          v-for="point in pointOptions"
          :key="point"
          :label="point"
          :value="point"
        />
      </el-select>
    </div>

    <svg
      v-if="chartPoints.length"
      class="trend-chart"
      viewBox="0 0 800 220"
      role="img"
      :aria-label="`${activePoint} 点位趋势图`"
      preserveAspectRatio="none"
    >
      <line
        v-for="tick in 4"
        :key="tick"
        x1="44"
        x2="784"
        :y1="20 + (tick - 1) * 48"
        :y2="20 + (tick - 1) * 48"
        class="grid-line"
      />
      <text x="4" :y="25" class="axis-text">{{ maxLabel }}</text>
      <text x="4" y="170" class="axis-text">{{ minLabel }}</text>
      <polyline :points="polyline" class="trend-line" />
      <circle
        v-for="point in chartPoints"
        :key="point.id"
        :cx="point.x"
        :cy="point.y"
        r="4"
        :class="['trend-dot', `quality-${point.quality}`]"
      >
        <title>{{ point.label }}</title>
      </circle>
    </svg>

    <el-empty
      v-else
      description="当前点位没有可绘制的数值采样"
      :image-size="72"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PointSample } from '../services/api/types'
import { formatDateTime, formatValue } from '../views/runtime/status'

interface ChartPoint {
  id: string
  x: number
  y: number
  quality: string
  label: string
}

const props = defineProps<{
  samples: PointSample[]
}>()

const activePoint = ref('')

const pointOptions = computed(() =>
  Array.from(new Set(props.samples.map((sample) => sample.point_identifier))).sort()
)

watch(
  pointOptions,
  (options) => {
    if (!activePoint.value || !options.includes(activePoint.value)) {
      activePoint.value = options[0] || ''
    }
  },
  { immediate: true }
)

const activeSamples = computed(() =>
  props.samples
    .filter((sample) => sample.point_identifier === activePoint.value)
    .filter((sample) => typeof sample.value === 'number' && Number.isFinite(sample.value))
    .sort(
      (left, right) =>
        new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime()
    )
)

const valueRange = computed(() => {
  const values = activeSamples.value.map((sample) => Number(sample.value))
  if (!values.length) return { min: 0, max: 1 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (min === max) {
    return { min: min - 1, max: max + 1 }
  }
  return { min, max }
})

const chartPoints = computed<ChartPoint[]>(() => {
  const samples = activeSamples.value
  if (!samples.length) return []
  const { min, max } = valueRange.value
  const span = max - min || 1
  return samples.map((sample, index) => {
    const x = 44 + (index / Math.max(samples.length - 1, 1)) * 740
    const y = 192 - ((Number(sample.value) - min) / span) * 164
    return {
      id: `${sample.timestamp}-${sample.sequence}`,
      x,
      y,
      quality: sample.quality || 'good',
      label: `${formatDateTime(sample.timestamp)} · ${formatValue(sample.value)} · ${sample.quality}`
    }
  })
})

const polyline = computed(() =>
  chartPoints.value.map((point) => `${point.x},${point.y}`).join(' ')
)

const minLabel = computed(() => String(valueRange.value.min))
const maxLabel = computed(() => String(valueRange.value.max))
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

.trend-toolbar > div {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 10px;
}

.trend-toolbar strong {
  font-size: 14px;
  font-weight: 600;
}

.trend-toolbar span {
  overflow: hidden;
  color: #64748b;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.point-select {
  width: min(260px, 46vw);
}

.trend-chart {
  display: block;
  width: 100%;
  height: 230px;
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
  stroke: #2563eb;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
  vector-effect: non-scaling-stroke;
}

.trend-dot {
  fill: #2563eb;
  stroke: #fff;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.trend-dot.quality-stale {
  fill: #d97706;
}

.trend-dot.quality-bad,
.trend-dot.quality-timeout,
.trend-dot.quality-protocol_error {
  fill: #dc2626;
}

@media (max-width: 680px) {
  .trend-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .point-select {
    width: 100%;
  }
}
</style>
