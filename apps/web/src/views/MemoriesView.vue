<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { History, NotebookPen } from 'lucide-vue-next'
import type { LifeEntryDto } from '@timebook/shared'
import { entriesApi } from '../api/entries'
import { ApiError } from '../api/client'
import MoodBadge from '../components/MoodBadge.vue'
import EntryImageGrid from '../components/EntryImageGrid.vue'
import EmptyState from '../components/EmptyState.vue'
import ErrorState from '../components/ErrorState.vue'
import MarkdownView from '../components/MarkdownView.vue'
import { formatDate } from '../utils/date'

const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const items = ref<LifeEntryDto[]>([])

const todayText = computed(() => formatDate(new Date()))

const grouped = computed(() => {
  const map = new Map<number, LifeEntryDto[]>()
  for (const entry of items.value) {
    const year = new Date(entry.occurredAt).getFullYear()
    const list = map.get(year)
    if (list) list.push(entry)
    else map.set(year, [entry])
  }
  return [...map.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, entries]) => ({ year, entries }))
})

const yearsText = computed(() =>
  grouped.value.length ? grouped.value.map((group) => group.year).join('、') : '',
)

async function load() {
  state.value = 'loading'
  errorMessage.value = ''
  try {
    items.value = await entriesApi.onThisDay()
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : '加载失败，请稍后重试'
    state.value = 'error'
  }
}

onMounted(load)
</script>

<template>
  <div class="memories">
    <header class="page-head">
      <div>
        <h1>那年今日</h1>
        <p class="tiny muted">{{ todayText }} · 翻看往年今天的自己</p>
      </div>
    </header>

    <ErrorState v-if="state === 'error'" :message="errorMessage" @retry="load" />

    <div v-else-if="state === 'loading'" class="stack">
      <div v-for="i in 3" :key="i" class="skeleton mem-skeleton" />
    </div>

    <EmptyState
      v-else-if="!items.length"
      :icon="History"
      title="今年的今天还没有回忆"
      description="往年的今天也是空白的。去写一条生活记录，明年今日就能在这里重逢。"
    >
      <RouterLink class="btn btn-primary btn-sm" :to="{ name: 'entries', query: { compose: '1' } }">
        <NotebookPen :size="15" />
        写一条记录
      </RouterLink>
    </EmptyState>

    <template v-else>
      <p class="tiny muted recall-line">在 {{ yearsText }} 的今天，你曾留下 {{ items.length }} 段记录</p>

      <section v-for="group in grouped" :key="group.year" class="year-block">
        <h2 class="year-title">{{ group.year }}</h2>
        <article v-for="entry in group.entries" :key="entry.id" class="memory card">
          <header class="memory-head">
            <MoodBadge :mood="entry.mood" size="sm" />
            <span class="tiny muted">{{ formatDate(entry.occurredAt) }}</span>
          </header>
          <MarkdownView :source="entry.content" class="memory-content" />
          <EntryImageGrid v-if="entry.images?.length" :images="entry.images" :max="4" />
          <div v-if="entry.tags?.length" class="tag-row">
            <span v-for="tag in entry.tags" :key="tag" class="chip tiny">#{{ tag }}</span>
          </div>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.memories {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.page-head h1 {
  font-size: 24px;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mem-skeleton {
  height: 96px;
  border-radius: var(--radius-lg);
}

.recall-line {
  padding: 0 4px;
}

.year-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.year-title {
  font-family: var(--font-display);
  font-size: 19px;
  color: var(--clay-deep);
  padding-left: 4px;
  border-left: 3px solid var(--clay);
}

.memory {
  padding: 16px 17px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.memory-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.memory-content {
  color: var(--ink);
  font-size: 14.5px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

@media (max-width: 640px) {
  .memories {
    gap: 12px;
  }

  .page-head h1 {
    font-size: 22px;
  }

  .recall-line {
    padding: 0 2px;
    line-height: 1.6;
  }

  .year-block {
    gap: 10px;
  }

  .year-title {
    font-size: 17px;
  }

  .memory {
    padding: 14px 14px;
  }

  .memory-content {
    font-size: 14px;
    line-height: 1.7;
  }
}
</style>
