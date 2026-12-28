<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { MoodCalendarItem } from '@timebook/shared'
import { entriesApi } from '../api/entries'
import { ApiError } from '../api/client'
import MoodHeatmap from '../components/MoodHeatmap.vue'
import EmptyState from '../components/EmptyState.vue'
import ErrorState from '../components/ErrorState.vue'
import { MOOD_META, normalizeMoodStats } from '../utils/mood'
import { CalendarHeart } from 'lucide-vue-next'

const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const items = ref<MoodCalendarItem[]>([])

const recordedDays = computed(() => items.value.filter((item) => item.total > 0).length)
const totalEntries = computed(() => items.value.reduce((sum, item) => sum + item.total, 0))

const moodRows = computed(() =>
  normalizeMoodStats(items.value.map((item) => ({ mood: item.mood, count: item.total }))).filter(
    (row) => row.count > 0,
  ),
)
const moodTotal = computed(() => moodRows.value.reduce((sum, row) => sum + row.count, 0))

function moodPercent(count: number): number {
  if (!moodTotal.value) return 0
  return Math.round((count / moodTotal.value) * 100)
}

async function load() {
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const now = new Date()
    const from = new Date(now.getTime() - 371 * 24 * 60 * 60 * 1000).toISOString()
    items.value = await entriesApi.moodCalendar(from, now.toISOString())
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : '加载失败，请稍后重试'
    state.value = 'error'
  }
}

onMounted(load)
</script>

<template>
  <div class="moods">
    <header class="page-head">
      <div>
        <h1>心情日历</h1>
        <p class="tiny muted">近一年里，你记录时的心情起伏</p>
      </div>
    </header>

    <ErrorState v-if="state === 'error'" :message="errorMessage" @retry="load" />

    <div v-else class="card block">
      <div v-if="state === 'loading'" class="stack">
        <div v-for="i in 6" :key="i" class="skeleton row-skeleton" />
      </div>

      <EmptyState
        v-else-if="!recordedDays"
        :icon="CalendarHeart"
        title="还没有心情数据"
        description="记录几条生活之后，这里会画出你近一年的心情热力图"
      />

      <template v-else>
        <div class="summary">
          <span class="tiny muted">近一年共记录 <b>{{ totalEntries }}</b> 条，分布在 <b>{{ recordedDays }}</b> 天</span>
        </div>

        <MoodHeatmap :items="items" :weeks="53" class="heatmap-wrap" />

        <div class="mood-stats">
          <div v-for="row in moodRows" :key="row.mood" class="mood-row">
            <span class="mood-dot" :style="{ background: MOOD_META[row.mood].color }" />
            <span class="mood-label">{{ MOOD_META[row.mood].label }}</span>
            <span class="tiny muted">{{ moodPercent(row.count) }}%</span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.moods {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.page-head h1 {
  font-size: 24px;
}

.block {
  padding: 22px 24px;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.row-skeleton {
  height: 16px;
  border-radius: 5px;
}

.heatmap-wrap {
  margin-top: 6px;
}

.summary {
  margin-bottom: 14px;
}

.summary b {
  color: var(--ink);
}

.mood-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--line-soft);
}

.mood-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.mood-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.mood-label {
  font-size: 13px;
  color: var(--ink-soft);
}

@media (max-width: 640px) {
  .moods {
    gap: 12px;
  }

  .page-head h1 {
    font-size: 22px;
  }

  .block {
    padding: 16px 12px;
  }

  .summary {
    margin-bottom: 12px;
    padding: 0 2px;
    line-height: 1.6;
  }

  .mood-stats {
    gap: 10px 14px;
    margin-top: 12px;
    padding-top: 12px;
  }
}
</style>
