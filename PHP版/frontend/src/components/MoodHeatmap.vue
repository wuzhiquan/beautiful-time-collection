<script setup lang="ts">
import { computed } from 'vue'
import { addDays, startOfWeek } from 'date-fns'
import type { MoodCalendarItem } from '@timebook/shared'
import { MOOD_LIST, MOOD_META } from '../utils/mood'
import { formatDate } from '../utils/date'

const props = withDefaults(
  defineProps<{
    items: MoodCalendarItem[]
    /** 展示的周数（每列 7 天） */
    weeks?: number
  }>(),
  { weeks: 53 },
)

function toKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '')
  const r = Number.parseInt(value.slice(0, 2), 16)
  const g = Number.parseInt(value.slice(2, 4), 16)
  const b = Number.parseInt(value.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
}

const map = computed(() => {
  const m = new Map<string, MoodCalendarItem>()
  for (const item of props.items) m.set(item.date, item)
  return m
})

const maxTotal = computed(() =>
  props.items.reduce((max, item) => (item.total > max ? item.total : max), 1),
)

const today = new Date()
const start = computed(() =>
  startOfWeek(addDays(today, -(props.weeks - 1) * 7), { weekStartsOn: 1 }),
)

const cells = computed(() => {
  const result: Array<{ key: string; date: Date; item?: MoodCalendarItem; future: boolean }> = []
  for (let i = 0; i < props.weeks * 7; i++) {
    const date = addDays(start.value, i)
    const future = date.getTime() > today.getTime()
    result.push({ key: toKey(date), date, item: map.value.get(toKey(date)), future })
  }
  return result
})

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

function cellStyle(item?: MoodCalendarItem): Record<string, string> {
  if (!item || item.total === 0) return { background: 'var(--surface-sunken)' }
  const meta = MOOD_META[item.mood]
  const ratio = item.total / maxTotal.value
  const alpha = 0.28 + 0.62 * ratio
  return { background: hexToRgba(meta.color, alpha) }
}

function cellTitle(cell: { date: Date; item?: MoodCalendarItem }): string {
  const base = formatDate(cell.date)
  if (!cell.item || cell.item.total === 0) return `${base} · 无记录`
  const meta = MOOD_META[cell.item.mood]
  return `${base} · ${meta.label} · ${cell.item.total} 条`
}
</script>

<template>
  <div class="heatmap">
    <div class="hm-grid">
      <div class="hm-weekdays" aria-hidden="true">
        <span v-for="label in WEEKDAYS" :key="label" class="hm-wd">{{ label }}</span>
      </div>
      <div class="hm-cells">
        <div
          v-for="cell in cells"
          :key="cell.key"
          class="hm-cell"
          :class="{ 'is-future': cell.future }"
          :style="cellStyle(cell.item)"
          :title="cellTitle(cell)"
        />
      </div>
    </div>

    <div class="hm-legend">
      <span class="tiny muted">少</span>
      <span class="hm-cell legend-empty" />
      <span
        v-for="mood in MOOD_LIST"
        :key="mood.value"
        class="hm-cell"
        :style="{ background: mood.color }"
        :title="mood.label"
      />
      <span class="tiny muted">多</span>
    </div>
  </div>
</template>

<style scoped>
.heatmap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hm-grid {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 2px;
  scrollbar-width: thin;
}

.hm-weekdays {
  display: grid;
  grid-template-rows: repeat(7, 1fr);
  gap: 4px;
  flex: none;
}

.hm-wd {
  display: grid;
  place-items: center;
  width: 14px;
  font-size: 10px;
  color: var(--ink-faint);
}

.hm-cells {
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(7, 1fr);
  /* 列宽随容器弹性伸缩，填满可用宽度；空间不足时保底 9px 并横向滚动 */
  grid-auto-columns: minmax(9px, 1fr);
  gap: 4px;
  flex: 1;
  min-width: 0;
}

.hm-cell {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: var(--surface-sunken);
  transition: transform 0.12s var(--ease);
}

/* 网格内的格子横向拉伸填满列宽（设上限避免格子过大），图例保持原尺寸 */
.hm-cells .hm-cell {
  width: 100%;
  max-width: 18px;
  justify-self: center;
}

.hm-cell:not(.is-future):hover {
  transform: scale(1.18);
  outline: 1px solid var(--line-strong);
}

.hm-cell.is-future {
  background: transparent;
  border: 1px dashed var(--line-soft);
}

.hm-legend {
  display: flex;
  align-items: center;
  gap: 5px;
}

.legend-empty {
  background: var(--surface-sunken);
}

@media (max-width: 640px) {
  .hm-grid {
    gap: 4px;
    padding-bottom: 8px;
  }

  /* 横向滑动时星期标签吸在左侧，始终能对照 */
  .hm-weekdays {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--surface);
    padding-right: 2px;
  }

  .hm-wd {
    width: 12px;
    font-size: 9.5px;
  }

  .hm-cells {
    grid-auto-columns: minmax(10px, 1fr);
    gap: 3px;
  }

  .hm-cell {
    border-radius: 3px;
  }

  .hm-legend {
    flex-wrap: wrap;
    gap: 5px;
  }
}
</style>
