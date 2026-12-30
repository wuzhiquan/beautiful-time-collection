<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { CalendarHeart, CalendarPlus, CalendarDays, History, NotebookPen, PenLine, Sparkles } from 'lucide-vue-next'
import type { DashboardDto, LifeEntryDto, MoodCalendarItem } from '@timebook/shared'
import { dashboardApi } from '../api/dashboard'
import { entriesApi } from '../api/entries'
import { ApiError } from '../api/client'
import { useAuthStore } from '../stores/auth'
import { useNow } from '../composables/useNow'
import { formatDate, formatMonthDay, formatRelative, formatTime, greetingFor } from '../utils/date'
import { normalizeMoodStats } from '../utils/mood'
import MoodBadge from '../components/MoodBadge.vue'
import MoodHeatmap from '../components/MoodHeatmap.vue'
import CountdownText from '../components/CountdownText.vue'
import EntryImageGrid from '../components/EntryImageGrid.vue'
import MarkdownView from '../components/MarkdownView.vue'
import EmptyState from '../components/EmptyState.vue'
import ErrorState from '../components/ErrorState.vue'

const auth = useAuthStore()
const router = useRouter()
const { now } = useNow(60_000)

const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const data = ref<DashboardDto | null>(null)
const moodItems = ref<MoodCalendarItem[]>([])
const memories = ref<LifeEntryDto[]>([])

const greeting = computed(() => greetingFor(new Date(now.value)))
const todayText = computed(() => formatDate(now.value))

const totals = computed(() => data.value?.totals ?? { entries: 0, events: 0, images: 0 })

const upcoming = computed(() => {
  const list = [...(data.value?.upcomingEvents ?? [])]
  return list
    .sort((a, b) => new Date(a.eventAt).getTime() - new Date(b.eventAt).getTime())
    .slice(0, 4)
})

const recentEntries = computed(() => (data.value?.recentEntries ?? []).slice(0, 5))

const moodRows = computed(() => normalizeMoodStats(data.value?.moodStats ?? []))
const moodTotal = computed(() => moodRows.value.reduce((sum, row) => sum + row.count, 0))

const memoryPreview = computed(() => memories.value.slice(0, 3))

function moodPercent(count: number): number {
  if (!moodTotal.value) return 0
  return Math.round((count / moodTotal.value) * 100)
}

async function load() {
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const now = new Date()
    const from = new Date(now.getTime() - 130 * 24 * 60 * 60 * 1000).toISOString()
    const [dashboard, moods, mem] = await Promise.all([
      dashboardApi.get(),
      entriesApi.moodCalendar(from, now.toISOString()),
      entriesApi.onThisDay(),
    ])
    data.value = dashboard
    moodItems.value = moods
    memories.value = mem
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : '加载失败，请稍后重试'
    state.value = 'error'
  }
}

function goCompose() {
  router.push({ name: 'entries', query: { compose: '1' } })
}

function go(name: 'entries' | 'gallery' | 'important-days') {
  router.push({ name })
}

onMounted(load)
</script>

<template>
  <div class="dashboard">
    <!-- 欢迎区 -->
    <section class="hero card">
      <div class="hero-text">
        <p class="tiny muted">{{ todayText }}</p>
        <h1>{{ greeting }}，{{ auth.displayName || '朋友' }}</h1>
        <p class="hero-sub">
          你已经收集了 {{ totals.entries }} 条生活记录、{{ totals.events }} 个重要日子。
        </p>
        <div class="hero-actions">
          <button class="btn btn-primary" type="button" @click="goCompose">
            <PenLine :size="16" />
            写下此刻
          </button>
          <RouterLink class="btn" :to="{ name: 'calendar' }">
            <CalendarDays :size="16" />
            看看日历
          </RouterLink>
        </div>
      </div>

      <div v-if="state === 'loading'" class="hero-stats">
        <div v-for="i in 3" :key="i" class="stat">
          <div class="skeleton stat-num" />
          <div class="skeleton stat-label" />
        </div>
      </div>
      <dl v-else class="hero-stats">
        <div
          class="stat"
          role="button"
          tabindex="0"
          aria-label="查看生活记录"
          @click="go('entries')"
          @keydown.enter.prevent="go('entries')"
          @keydown.space.prevent="go('entries')"
        >
          <dd class="stat-num">{{ totals.entries }}</dd>
          <dt class="stat-label">生活记录</dt>
        </div>
        <div
          class="stat"
          role="button"
          tabindex="0"
          aria-label="查看重要日子"
          @click="go('important-days')"
          @keydown.enter.prevent="go('important-days')"
          @keydown.space.prevent="go('important-days')"
        >
          <dd class="stat-num">{{ totals.events }}</dd>
          <dt class="stat-label">重要日子</dt>
        </div>
        <div
          class="stat"
          role="button"
          tabindex="0"
          aria-label="查看相册"
          @click="go('gallery')"
          @keydown.enter.prevent="go('gallery')"
          @keydown.space.prevent="go('gallery')"
        >
          <dd class="stat-num">{{ totals.images }}</dd>
          <dt class="stat-label">张照片</dt>
        </div>
      </dl>
    </section>

    <ErrorState v-if="state === 'error'" :message="errorMessage" @retry="load" />

    <div v-else class="grid">
      <!-- 左：倒计时 + 最近记录 -->
      <div class="col-main">
        <section class="card block">
          <header class="section-title">
            <CalendarDays :size="17" :stroke-width="1.8" />
            <h2>未来的日子</h2>
            <span class="chip tiny">每分钟更新</span>
            <!-- <RouterLink class="chip tiny link" :to="{ name: 'important-days' }">查看全部</RouterLink> -->
          </header>

          <div v-if="state === 'loading'" class="stack">
            <div v-for="i in 3" :key="i" class="skeleton row-skeleton" />
          </div>

          <EmptyState
            v-else-if="!upcoming.length"
            compact
            :icon="CalendarPlus"
            title="还没有安排未来的日子"
            description="去日历里添加生日、纪念日或旅行计划吧"
          >
            <RouterLink class="btn btn-sm btn-primary" :to="{ name: 'calendar' }">去日历添加</RouterLink>
          </EmptyState>

          <ul v-else class="event-list">
            <li v-for="event in upcoming" :key="event.id" class="event-row">
              <div class="event-main">
                <p class="event-title">{{ event.title }}</p>
                <p class="tiny muted">
                  {{ formatDate(event.eventAt) }}<template v-if="!event.allDay"> · {{ formatTime(event.eventAt) }}</template>
                  <template v-if="event.category"> · {{ event.category }}</template>
                </p>
              </div>
              <CountdownText :target="event.eventAt" :now="now" :all-day="event.allDay" />
            </li>
          </ul>
        </section>

        <section class="card block">
          <header class="section-title">
            <NotebookPen :size="17" :stroke-width="1.8" />
            <h2>最近记录</h2>
          </header>

          <div v-if="state === 'loading'" class="stack">
            <div v-for="i in 3" :key="i" class="skeleton row-skeleton tall" />
          </div>

          <EmptyState
            v-else-if="!recentEntries.length"
            compact
            title="还没有记录"
            description="写下第一笔，把今天留住"
          >
            <button class="btn btn-sm btn-primary" type="button" @click="goCompose">写第一条</button>
          </EmptyState>

          <ul v-else class="entry-list">
            <li v-for="entry in recentEntries" :key="entry.id" class="entry-row">
              <div class="entry-head">
                <MoodBadge :mood="entry.mood" size="sm" />
                <span class="tiny muted">{{ formatRelative(entry.occurredAt) }}</span>
              </div>
              <MarkdownView :source="entry.content" class="entry-content" />
              <EntryImageGrid v-if="entry.images?.length" :images="entry.images" :max="3" />
              <div v-if="entry.tags?.length" class="tag-row">
                <span v-for="tag in entry.tags" :key="tag" class="chip tiny">#{{ tag }}</span>
              </div>
            </li>
          </ul>
        </section>
      </div>

      <!-- 右：心情分布 -->
      <aside class="col-side">
        <section class="card block">
          <header class="section-title">
            <Sparkles :size="17" :stroke-width="1.8" />
            <h2>心情分布</h2>
          </header>

          <div v-if="state === 'loading'" class="stack">
            <div v-for="i in 5" :key="i" class="skeleton row-skeleton short" />
          </div>

          <EmptyState
            v-else-if="!moodTotal"
            compact
            title="还没有心情数据"
            description="记录几条之后，这里会画出你的心情曲线"
          />

          <ul v-else class="mood-list">
            <li v-for="row in moodRows" :key="row.mood" class="mood-row">
              <div class="mood-head">
                <MoodBadge :mood="row.mood" size="sm" />
                <span class="tiny muted">{{ row.count }} 条 · {{ moodPercent(row.count) }}%</span>
              </div>
              <div class="mood-track">
                <span
                  class="mood-fill"
                  :style="{ width: `${moodPercent(row.count)}%`, background: row.meta.color }"
                />
              </div>
            </li>
          </ul>
        </section>

        <section class="card block">
          <header class="section-title">
            <CalendarHeart :size="17" :stroke-width="1.8" />
            <h2>心情日历</h2>
            <RouterLink class="chip tiny link" :to="{ name: 'moods' }">查看全年</RouterLink>
          </header>

          <MoodHeatmap v-if="moodItems.length" :items="moodItems" :weeks="18" />
          <p v-else class="tiny muted empty-hint">记录后会出现在这里</p>
        </section>
        <section class="card block">
          <header class="section-title">
            <History :size="17" :stroke-width="1.8" />
            <h2>那年今日</h2>
            <RouterLink class="chip tiny link" :to="{ name: 'memories' }">全部</RouterLink>
          </header>

          <EmptyState
            v-if="!memories.length"
            compact
            :icon="History"
            title="暂无往日回忆"
            description="往年的今天还是空白"
          />

          <ul v-else class="memory-mini">
            <li v-for="entry in memoryPreview" :key="entry.id" class="memory-mini-row">
              <div class="memory-mini-head">
                <MoodBadge :mood="entry.mood" size="sm" />
                <span class="tiny muted">{{ formatMonthDay(entry.occurredAt) }}</span>
              </div>
              <MarkdownView :source="entry.content" class="memory-mini-content" />
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ---------- 欢迎区 ---------- */
.hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 28px;
  padding: 28px 30px;
  position: relative;
  overflow: hidden;
}

.hero::after {
  content: '';
  position: absolute;
  right: -60px;
  top: -80px;
  width: 240px;
  height: 240px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--glow), transparent 68%);
  pointer-events: none;
}

.hero-text {
  position: relative;
  max-width: 560px;
}

.hero-text h1 {
  margin: 2px 0 6px;
  font-size: 27px;
}

.hero-sub {
  color: var(--ink-soft);
  font-size: 14px;
}

.hero-actions {
  display: flex;
  gap: 10px;
  margin-top: 16px;
  flex-wrap: wrap;
}

.hero-stats {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 0;
  margin: 0;
  flex: none;
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 2px 18px;
  cursor: pointer;
  border-radius: var(--radius);
  transition:
    transform 0.16s var(--ease),
    background-color 0.16s var(--ease);
}

.stat:hover {
  background: var(--surface-sunken);
}

.stat:active {
  transform: scale(0.97);
}

.stat:focus-visible {
  outline: 2px solid var(--clay);
  outline-offset: 2px;
}

.stat:hover .stat-num,
.stat:focus-visible .stat-num {
  color: var(--clay-deep);
}

.stat + .stat {
  border-left: 1px solid var(--line);
}

.stat-num {
  font-family: var(--font-display);
  font-size: 27px;
  line-height: 1.1;
  color: var(--ink);
  margin: 0;
}

.stat-label {
  font-size: 12px;
  color: var(--ink-mute);
}

/* ---------- 布局 ---------- */
.grid {
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.col-main,
.col-side {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.block {
  padding: 20px 22px;
}

.section-title h2 {
  font-size: 17px;
}

.section-title .chip {
  margin-left: auto;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.row-skeleton {
  height: 44px;
}
.row-skeleton.tall {
  height: 74px;
}
.row-skeleton.short {
  height: 36px;
}

.stat-num.skeleton {
  width: 46px;
  height: 26px;
}
.stat-label.skeleton {
  width: 52px;
  height: 12px;
}

/* ---------- 事件 ---------- */
.event-list,
.entry-list,
.mood-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.event-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 11px 0;
  border-bottom: 1px dashed var(--line-soft);
}

.event-row:last-child {
  border-bottom: none;
}

.event-title {
  color: var(--ink);
  font-size: 14.5px;
}

/* ---------- 记录 ---------- */
.entry-row {
  padding: 13px 0;
  border-bottom: 1px dashed var(--line-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.entry-row:last-child {
  border-bottom: none;
}

.entry-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.entry-content {
  color: var(--ink-soft);
  font-size: 14px;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.memory-mini {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.memory-mini-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 11px 0;
  border-bottom: 1px dashed var(--line-soft);
}

.memory-mini-row:last-child {
  border-bottom: none;
}

.memory-mini-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.memory-mini-content {
  color: var(--ink-soft);
  font-size: 13.5px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.chip.link {
  margin-left: auto;
  color: var(--clay-deep);
  border-color: transparent;
  background: transparent;
  padding: 2px 8px;
}

.chip.link:hover {
  background: var(--clay-soft);
}

.empty-hint {
  padding: 4px 0;
}

/* ---------- 心情 ---------- */
.mood-row {
  padding: 9px 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mood-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.mood-track {
  height: 7px;
  border-radius: 999px;
  background: var(--surface-sunken);
  overflow: hidden;
}

.mood-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.5s var(--ease);
}

@media (max-width: 1024px) {
  .grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .dashboard {
    gap: 14px;
  }

  .hero {
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
    padding: 18px 16px;
  }

  .hero::after {
    width: 180px;
    height: 180px;
    right: -50px;
    top: -60px;
  }

  .hero-text {
    max-width: 100%;
  }

  .hero-text h1 {
    font-size: 22px;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .hero-sub {
    font-size: 13.5px;
    line-height: 1.6;
  }

  .hero-actions {
    gap: 8px;
    margin-top: 14px;
  }

  .hero-actions .btn {
    flex: 1 1 0;
    justify-content: center;
    min-width: 0;
    padding-top: 10px;
    padding-bottom: 10px;
  }

  .hero-stats {
    align-self: stretch;
    justify-content: space-between;
  }

  .stat {
    align-items: flex-start;
    flex: 1 1 0;
    min-width: 0;
    padding: 0 12px;
  }

  .stat:first-child {
    padding-left: 0;
  }

  .stat-num {
    font-size: 22px;
  }

  .grid,
  .col-main,
  .col-side {
    gap: 14px;
  }

  .block {
    padding: 16px 14px;
  }

  .section-title {
    gap: 8px;
  }

  .section-title h2 {
    font-size: 16px;
  }

  .event-row {
    gap: 10px;
  }

  .event-title {
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .entry-content {
    font-size: 13.5px;
  }
}
</style>
