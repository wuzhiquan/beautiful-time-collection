<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { ImportantEventDto } from '@timebook/shared'
import { CalendarPlus, Pencil, Search, Trash2, X } from 'lucide-vue-next'
import { eventsApi } from '../api/events'
import { ApiError } from '../api/client'
import { useUiStore } from '../stores/ui'
import { useNow } from '../composables/useNow'
import { priorityMeta } from '../utils/event'
import { formatDate, formatTime } from '../utils/date'
import CountdownText from '../components/CountdownText.vue'
import EventFormModal from '../components/EventFormModal.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import EmptyState from '../components/EmptyState.vue'
import ErrorState from '../components/ErrorState.vue'

type FilterKey = 'all' | 'upcoming' | 'past'

const ui = useUiStore()
const { now } = useNow(60_000)

const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const all = ref<ImportantEventDto[]>([])

const searchInput = ref('')
const search = ref('')
const filter = ref<FilterKey>('all')

const formOpen = ref(false)
const editing = ref<ImportantEventDto | null>(null)
const pendingDelete = ref<ImportantEventDto | null>(null)
const deleteLoading = ref(false)

let searchTimer: number | undefined
let loadSeq = 0

const isUpcoming = (event: ImportantEventDto) => new Date(event.eventAt).getTime() > now.value
const byDateAsc = (a: ImportantEventDto, b: ImportantEventDto) =>
  new Date(a.eventAt).getTime() - new Date(b.eventAt).getTime()
const byDateDesc = (a: ImportantEventDto, b: ImportantEventDto) => byDateAsc(b, a)

/** 按搜索词过滤后的全集 */
const matched = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return all.value
  return all.value.filter((event) =>
    `${event.title}${event.category}${event.notes ?? ''}`.toLowerCase().includes(q),
  )
})

/** 渲染分段：全部时拆成「即将到来」+「已经过去」 */
const sections = computed<{ key: string; title: string; items: ImportantEventDto[] }[]>(() => {
  const upcoming = matched.value.filter(isUpcoming).sort(byDateAsc)
  const past = matched.value.filter((event) => !isUpcoming(event)).sort(byDateDesc)
  if (filter.value === 'upcoming') return [{ key: 'up', title: '即将到来', items: upcoming }]
  if (filter.value === 'past') return [{ key: 'past', title: '已经过去', items: past }]
  const out: { key: string; title: string; items: ImportantEventDto[] }[] = []
  if (upcoming.length) out.push({ key: 'up', title: '即将到来', items: upcoming })
  if (past.length) out.push({ key: 'past', title: '已经过去', items: past })
  return out
})

const shownCount = computed(() =>
  sections.value.reduce((sum, section) => sum + section.items.length, 0),
)
const isFiltered = computed(() => !!search.value.trim() || filter.value !== 'all')
const skeletonShown = computed(() => state.value === 'loading' && !all.value.length)

function onSearchInput() {
  window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    search.value = searchInput.value
  }, 350)
}

function clearSearch() {
  window.clearTimeout(searchTimer)
  searchInput.value = ''
  search.value = ''
}

function setFilter(next: FilterKey) {
  if (filter.value === next) return
  filter.value = next
}

async function load() {
  window.clearTimeout(searchTimer)
  const seq = ++loadSeq
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const list = await eventsApi.list({})
    if (seq !== loadSeq) return
    all.value = list
    state.value = 'ready'
  } catch (error) {
    if (seq !== loadSeq) return
    errorMessage.value = error instanceof ApiError ? error.message : '加载失败，请稍后重试'
    state.value = 'error'
  }
}

function openCreate() {
  editing.value = null
  formOpen.value = true
}

function openEdit(event: ImportantEventDto) {
  editing.value = event
  formOpen.value = true
}

function onSaved(_event: ImportantEventDto, mode: 'create' | 'update') {
  formOpen.value = false
  ui.notify(mode === 'create' ? '日子已添加' : '日子已更新')
  load()
}

async function confirmDelete() {
  const target = pendingDelete.value
  if (!target) return
  deleteLoading.value = true
  try {
    await eventsApi.remove(target.id)
    ui.notify('日子已删除')
    pendingDelete.value = null
    await load()
  } catch (error) {
    ui.notify(error instanceof ApiError ? error.message : '删除失败，请稍后重试', 'error')
  } finally {
    deleteLoading.value = false
  }
}

onMounted(load)
onBeforeUnmount(() => window.clearTimeout(searchTimer))
</script>

<template>
  <div class="important-days">
    <!-- 工具栏 -->
    <section class="toolbar">
      <div class="search-box">
        <Search :size="16" class="search-icon" />
        <input
          v-model="searchInput"
          class="input search-input"
          type="search"
          placeholder="搜索标题 / 分类 / 备注"
          @input="onSearchInput"
        />
        <button v-if="searchInput" class="clear-btn" type="button" aria-label="清空搜索" @click="clearSearch">
          <X :size="14" />
        </button>
      </div>

      <div class="filters">
        <button class="filter-chip" :class="{ 'is-active': filter === 'all' }" type="button" @click="setFilter('all')">
          全部
        </button>
        <button
          class="filter-chip"
          :class="{ 'is-active': filter === 'upcoming' }"
          type="button"
          @click="setFilter('upcoming')"
        >
          即将到来
        </button>
        <button
          class="filter-chip"
          :class="{ 'is-active': filter === 'past' }"
          type="button"
          @click="setFilter('past')"
        >
          已过去
        </button>
      </div>

      <button class="btn btn-primary new-btn" type="button" @click="openCreate">
        <CalendarPlus :size="16" />
        新增日子
      </button>
    </section>

    <p class="result-line tiny muted">
      <template v-if="state === 'ready'">共 {{ all.length }} 个重要日子<template v-if="isFiltered">，当前显示 {{ shownCount }} 个</template></template>
      <template v-else-if="state === 'loading'">正在加载…</template>
      <template v-else>—</template>
    </p>

    <ErrorState v-if="state === 'error'" :message="errorMessage" @retry="load" />

    <template v-else>
      <!-- 骨架 -->
      <div v-if="skeletonShown" class="day-list">
        <div v-for="i in 5" :key="i" class="skeleton row-skeleton" />
      </div>

      <EmptyState
        v-else-if="!all.length && !isFiltered"
        :icon="CalendarPlus"
        title="还没有重要日子"
        description="生日、纪念日、旅行计划……都可以在这里留个提醒"
      >
        <button class="btn btn-primary btn-sm" type="button" @click="openCreate">添加第一个日子</button>
      </EmptyState>

      <EmptyState
        v-else-if="!shownCount"
        title="没有符合条件的日子"
        description="换个关键词或筛选试试"
      >
        <button class="btn btn-sm" type="button" @click="clearSearch(); filter = 'all'">清除筛选</button>
      </EmptyState>

      <div v-else class="day-list" :class="{ 'is-refreshing': state === 'loading' }">
        <template v-for="section in sections" :key="section.key">
          <p class="section-label tiny">{{ section.title }} · {{ section.items.length }}</p>
          <ul class="event-list">
            <li v-for="event in section.items" :key="event.id" class="event-card">
              <div class="event-main">
                <div class="event-head">
                  <span
                    class="prio-chip"
                    :style="{
                      color: priorityMeta(event.priority).color,
                      background: priorityMeta(event.priority).soft,
                      borderColor: priorityMeta(event.priority).border,
                    }"
                  >
                    {{ priorityMeta(event.priority).label }}
                  </span>
                  <span class="event-title">{{ event.title }}</span>
                </div>
                <p class="tiny muted event-meta">
                  {{ formatDate(event.eventAt) }}<template v-if="!event.allDay"> · {{ formatTime(event.eventAt) }}</template>
                  <template v-if="event.category"> · {{ event.category }}</template>
                </p>
                <p v-if="event.notes" class="event-notes">{{ event.notes }}</p>
              </div>

              <div class="event-side">
                <CountdownText :target="event.eventAt" :now="now" :all-day="event.allDay" />
                <div class="event-actions">
                  <button class="btn btn-ghost btn-icon small" type="button" aria-label="编辑" @click="openEdit(event)">
                    <Pencil :size="14" />
                  </button>
                  <button
                    class="btn btn-ghost btn-icon small"
                    type="button"
                    aria-label="删除"
                    @click="pendingDelete = event"
                  >
                    <Trash2 :size="14" />
                  </button>
                </div>
              </div>
            </li>
          </ul>
        </template>
      </div>
    </template>

    <EventFormModal
      :open="formOpen"
      :event="editing"
      @close="formOpen = false"
      @saved="onSaved"
    />

    <ConfirmDialog
      :open="!!pendingDelete"
      title="删除这个日子？"
      message="删除后就不会再出现在看板和日历里了。"
      :loading="deleteLoading"
      @close="pendingDelete = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<style scoped>
.important-days {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ---------- 工具栏 ---------- */
.toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.search-box {
  position: relative;
  flex: 1 1 240px;
  min-width: 200px;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ink-faint);
  pointer-events: none;
}

.search-input {
  padding-left: 36px;
  padding-right: 34px;
}

.clear-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 50%;
  background: var(--surface-sunken);
  color: var(--ink-mute);
  cursor: pointer;
  transition: transform 0.16s var(--ease);
}

.clear-btn:active {
  transform: translateY(-50%) scale(0.9);
}

.filters {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
}

.filter-chip {
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-soft);
  font-size: 13.5px;
  cursor: pointer;
  transition:
    transform 0.16s var(--ease),
    background-color 0.16s var(--ease),
    border-color 0.16s var(--ease),
    color 0.16s var(--ease);
}

.filter-chip:hover {
  border-color: var(--clay);
  color: var(--ink);
}

.filter-chip:active {
  transform: scale(0.96);
}

.filter-chip.is-active {
  background: var(--clay-soft);
  border-color: var(--line-strong);
  color: var(--clay-deep);
  font-weight: 500;
}

.new-btn {
  margin-left: auto;
}

.result-line {
  padding: 0 4px;
}

/* ---------- 列表 ---------- */
.day-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  transition: opacity 0.18s var(--ease);
}

.day-list.is-refreshing {
  opacity: 0.55;
}

.row-skeleton {
  height: 78px;
  border-radius: var(--radius);
}

.section-label {
  color: var(--ink-mute);
  padding: 2px 4px;
}

.event-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.event-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  transition: border-color 0.16s var(--ease), box-shadow 0.16s var(--ease);
}

.event-card:hover {
  border-color: var(--line-strong);
  box-shadow: var(--shadow-sm);
}

.event-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.event-head {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.prio-chip {
  flex: none;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--line);
  font-size: 11.5px;
}

.event-title {
  color: var(--ink);
  font-size: 15px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-meta {
  color: var(--ink-mute);
}

.event-notes {
  font-size: 13px;
  color: var(--ink-soft);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin-top: 2px;
}

.event-side {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.event-actions {
  display: flex;
  gap: 2px;
  opacity: 0.45;
  transition: opacity 0.16s var(--ease);
}

.event-card:hover .event-actions,
.event-card:focus-within .event-actions {
  opacity: 1;
}

.btn-icon.small {
  width: 28px;
  height: 28px;
}

@media (max-width: 720px) {
  .toolbar {
    gap: 10px;
    padding: 12px;
  }

  .search-box {
    flex: 1 1 100%;
    min-width: 0;
  }

  .search-input {
    height: 42px;
  }

  .clear-btn {
    width: 30px;
    height: 30px;
    right: 6px;
  }

  .filters {
    gap: 6px;
    flex-wrap: nowrap;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }

  .filters::-webkit-scrollbar {
    display: none;
  }

  .filter-chip {
    flex: none;
    padding: 8px 14px;
  }

  .new-btn {
    margin-left: 0;
    flex: 1 1 100%;
    justify-content: center;
    padding-top: 11px;
    padding-bottom: 11px;
  }

  .result-line {
    padding: 0 2px;
  }

  .event-card {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 12px 13px;
  }

  .event-title {
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.4;
  }

  .event-side {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  /* 触屏没有 hover，操作按钮常显并放大到易点尺寸 */
  .event-actions {
    opacity: 1;
    gap: 4px;
  }

  .btn-icon.small {
    width: 38px;
    height: 38px;
  }
}
</style>
