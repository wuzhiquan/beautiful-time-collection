<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  addMonths,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isSameDay,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { zhCN } from 'date-fns/locale'
import type { ImportantEventDto } from '@timebook/shared'
import { CalendarPlus, ChevronLeft, ChevronRight, Pencil, Search, Trash2, X } from 'lucide-vue-next'
import { eventsApi } from '../api/events'
import { ApiError } from '../api/client'
import { useUiStore } from '../stores/ui'
import { useNow } from '../composables/useNow'
import { priorityMeta } from '../utils/event'
import { formatMonthDay, formatTime } from '../utils/date'
import CountdownText from '../components/CountdownText.vue'
import EventFormModal from '../components/EventFormModal.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import EmptyState from '../components/EmptyState.vue'
import ErrorState from '../components/ErrorState.vue'

const ui = useUiStore()
const { now } = useNow(60_000)

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日']

const cursor = ref(startOfMonth(new Date()))
const selected = ref<Date>(new Date())
const events = ref<ImportantEventDto[]>([])
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')

const formOpen = ref(false)
const editing = ref<ImportantEventDto | null>(null)
const defaultDate = ref<Date | null>(null)
const pendingDelete = ref<ImportantEventDto | null>(null)
const deleteLoading = ref(false)

const searchInput = ref('')
const search = ref('')
let searchTimer: number | undefined

const isMobile = ref(false)
const drawerOpen = ref(false)
let mediaQuery: MediaQueryList | null = null
let previousBodyOverflow = ''

const gridStart = computed(() => startOfWeek(startOfMonth(cursor.value), { weekStartsOn: 1 }))
const gridEnd = computed(() => endOfWeek(endOfMonth(cursor.value), { weekStartsOn: 1 }))
const days = computed(() => eachDayOfInterval({ start: gridStart.value, end: gridEnd.value }))
const monthLabel = computed(() => format(cursor.value, 'yyyy 年 M 月', { locale: zhCN }))

const eventsByDay = computed(() => {
  const map = new Map<string, ImportantEventDto[]>()
  for (const event of events.value) {
    const date = new Date(event.eventAt)
    if (Number.isNaN(date.getTime())) continue
    const key = format(date, 'yyyy-MM-dd')
    const list = map.get(key)
    if (list) list.push(event)
    else map.set(key, [event])
  }
  for (const list of map.values()) {
    list.sort((a, b) => new Date(a.eventAt).getTime() - new Date(b.eventAt).getTime())
  }
  return map
})

const selectedEvents = computed(() => eventsByDay.value.get(format(selected.value, 'yyyy-MM-dd')) ?? [])

const monthCount = computed(() => {
  const key = format(cursor.value, 'yyyy-MM')
  return events.value.filter((event) => format(new Date(event.eventAt), 'yyyy-MM') === key).length
})

function eventsFor(day: Date): ImportantEventDto[] {
  return eventsByDay.value.get(format(day, 'yyyy-MM-dd')) ?? []
}

async function load() {
  state.value = 'loading'
  errorMessage.value = ''
  try {
    // 搜索时跨全部日子检索；否则只看当前月份范围
    const params = search.value
      ? { query: search.value }
      : {
          from: startOfDay(gridStart.value).toISOString(),
          to: endOfDay(gridEnd.value).toISOString(),
        }
    events.value = await eventsApi.list(params)
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : '加载失败，请稍后重试'
    state.value = 'error'
  }
}

function onSearchInput() {
  window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    search.value = searchInput.value.trim()
    load()
  }, 350)
}

function clearSearch() {
  window.clearTimeout(searchTimer)
  searchInput.value = ''
  search.value = ''
  load()
}

function moveMonth(offset: number) {
  cursor.value = addMonths(cursor.value, offset)
}

function goToday() {
  const today = new Date()
  cursor.value = startOfMonth(today)
  selected.value = today
}

function selectDay(day: Date) {
  selected.value = day
  if (isMobile.value) drawerOpen.value = true
}

function openCreate() {
  editing.value = null
  defaultDate.value = selected.value
  formOpen.value = true
}

function openEdit(event: ImportantEventDto) {
  editing.value = event
  defaultDate.value = new Date(event.eventAt)
  formOpen.value = true
}

function onSaved(_event: ImportantEventDto, mode: 'create' | 'update') {
  formOpen.value = false
  ui.notify(mode === 'create' ? '日子已添加' : '日子已更新')
  const savedDate = new Date(_event.eventAt)
  if (!Number.isNaN(savedDate.getTime())) {
    selected.value = savedDate
    if (!isSameMonth(savedDate, cursor.value)) cursor.value = startOfMonth(savedDate)
  }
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

function syncViewport(event: MediaQueryList | MediaQueryListEvent) {
  isMobile.value = event.matches
  if (!event.matches) drawerOpen.value = false
}

/** 移动抽屉打开时锁定页面滚动，避免背后日历跟着滑动 */
function unlockBody() {
  document.body.style.overflow = previousBodyOverflow
}

watch(
  () => isMobile.value && drawerOpen.value,
  (locked) => {
    if (locked) {
      previousBodyOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    } else {
      unlockBody()
    }
  },
)

watch(cursor, load)

onMounted(() => {
  // 与 AppLayout 的移动壳层断点保持一致
  mediaQuery = window.matchMedia('(max-width: 1024px)')
  syncViewport(mediaQuery)
  mediaQuery.addEventListener('change', syncViewport)
  load()
})

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', syncViewport)
  if (isMobile.value && drawerOpen.value) unlockBody()
})
</script>

<template>
  <div class="calendar">
    <ErrorState v-if="state === 'error'" :message="errorMessage" @retry="load" />

    <div class="cal-wrap">
      <!-- 月历 -->
      <section class="card month-card">
        <header class="month-head">
          <div>
            <h2>{{ monthLabel }}</h2>
            <p class="tiny muted">
              <template v-if="search">“{{ search }}” 的搜索结果</template>
              <template v-else-if="state === 'loading'">正在载入…</template>
              <template v-else>本月共 {{ monthCount }} 个日子</template>
            </p>
          </div>

          <div class="cal-search">
            <Search :size="15" class="cal-search-icon" />
            <input
              v-model="searchInput"
              class="input cal-search-input"
              type="search"
              placeholder="搜索日子 / 分类 / 备注"
              @input="onSearchInput"
            />
            <button v-if="searchInput" class="clear-btn" type="button" aria-label="清空搜索" @click="clearSearch">
              <X :size="14" />
            </button>
          </div>

          <div class="month-nav">
            <button class="btn btn-ghost btn-icon" type="button" aria-label="上个月" @click="moveMonth(-1)">
              <ChevronLeft :size="17" />
            </button>
            <button class="btn btn-sm" type="button" @click="goToday">回到今天</button>
            <button class="btn btn-ghost btn-icon" type="button" aria-label="下个月" @click="moveMonth(1)">
              <ChevronRight :size="17" />
            </button>
          </div>
        </header>

        <div class="week-row" aria-hidden="true">
          <span v-for="label in WEEK_LABELS" :key="label" class="week-label tiny">{{ label }}</span>
        </div>

        <div class="day-grid">
          <button
            v-for="day in days"
            :key="day.toISOString()"
            type="button"
            class="day"
            :class="{
              'is-outside': !isSameMonth(day, cursor),
              'is-today': isToday(day),
              'is-selected': isSameDay(day, selected),
              'has-events': eventsFor(day).length > 0,
            }"
            @click="selectDay(day)"
          >
            <span class="day-num">{{ format(day, 'd') }}</span>
            <span class="day-events">
              <span
                v-for="event in eventsFor(day).slice(0, 2)"
                :key="event.id"
                class="day-pill"
                :style="{ borderColor: priorityMeta(event.priority).border, background: priorityMeta(event.priority).soft }"
                :title="event.title"
              >
                <i class="pill-dot" :style="{ background: priorityMeta(event.priority).color }" />
                <span class="pill-text">{{ event.title }}</span>
              </span>
              <span v-if="eventsFor(day).length > 2" class="day-more tiny">+{{ eventsFor(day).length - 2 }}</span>
            </span>
          </button>
        </div>
      </section>

      <!-- 当日详情：桌面侧栏 / 移动抽屉 -->
      <transition name="fade">
        <div v-if="isMobile && drawerOpen" class="drawer-backdrop" @click="drawerOpen = false" />
      </transition>

      <aside class="card day-panel" :class="{ 'is-open': drawerOpen }">
        <header class="panel-head">
          <div>
            <h3>{{ formatMonthDay(selected) }}</h3>
            <p class="tiny muted">
              {{ selectedEvents.length ? `共 ${selectedEvents.length} 个安排` : '还没有安排' }}
            </p>
          </div>
          <div class="panel-actions">
            <button class="btn btn-primary btn-sm" type="button" @click="openCreate">
              <CalendarPlus :size="15" />
              添加
            </button>
            <button v-if="isMobile" class="btn btn-ghost btn-icon" type="button" aria-label="收起" @click="drawerOpen = false">
              <X :size="16" />
            </button>
          </div>
        </header>

        <div v-if="state === 'loading'" class="panel-body stack">
          <div v-for="i in 2" :key="i" class="skeleton panel-skeleton" />
        </div>

        <div v-else-if="!selectedEvents.length" class="panel-body">
          <EmptyState compact :icon="CalendarPlus" title="这一天还是空白的" description="添加一个值得纪念或提醒的日子" />
        </div>

        <ul v-else class="panel-body event-list">
          <li v-for="event in selectedEvents" :key="event.id" class="event-item">
            <div class="event-top">
              <span class="prio-chip" :style="{ color: priorityMeta(event.priority).color, background: priorityMeta(event.priority).soft, borderColor: priorityMeta(event.priority).border }">
                {{ priorityMeta(event.priority).label }}
              </span>
              <div class="event-actions">
                <button class="btn btn-ghost btn-icon small" type="button" aria-label="编辑" @click="openEdit(event)">
                  <Pencil :size="14" />
                </button>
                <button class="btn btn-ghost btn-icon small" type="button" aria-label="删除" @click="pendingDelete = event">
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>

            <p class="event-title">{{ event.title }}</p>
            <p class="tiny muted">
              {{ event.allDay ? '整天' : formatTime(event.eventAt) }}
              <template v-if="event.category"> · {{ event.category }}</template>
            </p>
            <CountdownText :target="event.eventAt" :now="now" :all-day="event.allDay" />
            <p v-if="event.notes" class="event-notes">{{ event.notes }}</p>
          </li>
        </ul>
      </aside>
    </div>

    <EventFormModal
      :open="formOpen"
      :event="editing"
      :default-date="defaultDate"
      @close="formOpen = false"
      @saved="onSaved"
    />

    <ConfirmDialog
      :open="!!pendingDelete"
      title="删除这个日子？"
      message="删除后日历里就不再显示它了。"
      :loading="deleteLoading"
      @close="pendingDelete = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<style scoped>
.calendar {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cal-wrap {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 330px;
  gap: 16px;
  align-items: start;
}

/* ---------- 月历 ---------- */
.month-card {
  padding: 20px 22px 16px;
}

.month-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 16px;
}

.month-head h2 {
  font-size: 20px;
}

.month-nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cal-search {
  position: relative;
  flex: 0 1 230px;
  min-width: 150px;
}

.cal-search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ink-faint);
  pointer-events: none;
}

.cal-search-input {
  padding-left: 32px;
  padding-right: 30px;
  height: 36px;
}

.clear-btn {
  position: absolute;
  right: 6px;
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

.week-row {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 6px;
}

.week-label {
  text-align: center;
  color: var(--ink-faint);
  padding-bottom: 2px;
}

.day-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
}

.day {
  position: relative;
  min-height: 84px;
  padding: 6px 7px 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border: 1px solid var(--line-soft);
  border-radius: var(--radius);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  transition:
    transform 0.16s var(--ease),
    background-color 0.16s var(--ease),
    border-color 0.16s var(--ease),
    box-shadow 0.16s var(--ease);
}

.day:hover {
  border-color: var(--line-strong);
  background: var(--surface-soft);
}

.day:active {
  transform: scale(0.98);
}

.day.is-outside {
  background: transparent;
  color: var(--ink-faint);
}

.day.is-outside .day-num {
  color: var(--ink-faint);
}

.day-num {
  font-family: var(--font-display);
  font-size: 14px;
  color: var(--ink);
  line-height: 1.3;
}

.day.is-today .day-num {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--clay);
  color: #fff8f2;
  padding: 0 4px;
}

.day.is-selected {
  border-color: var(--clay);
  box-shadow: var(--clay-ring);
  background: var(--surface-soft);
}

.day-events {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.day-pill {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--surface-sunken);
  font-size: 11.5px;
  color: var(--ink-soft);
  overflow: hidden;
}

.pill-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.pill-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.day-more {
  color: var(--ink-faint);
  padding-left: 4px;
}

/* ---------- 当日面板 ---------- */
.day-panel {
  padding: 18px 18px 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: calc(100vh - 160px);
  position: sticky;
  top: 18px;
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.panel-head h3 {
  font-size: 16px;
}

.panel-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.panel-body {
  overflow-y: auto;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel-skeleton {
  height: 82px;
  border-radius: var(--radius);
}

.event-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.event-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 12px 13px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface-soft);
  transition: border-color 0.16s var(--ease);
}

.event-item:hover {
  border-color: var(--line-strong);
}

.event-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.prio-chip {
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--line);
  font-size: 11.5px;
}

.event-actions {
  display: flex;
  gap: 2px;
  opacity: 0.5;
  transition: opacity 0.16s var(--ease);
}

.event-item:hover .event-actions,
.event-item:focus-within .event-actions {
  opacity: 1;
}

.btn-icon.small {
  width: 28px;
  height: 28px;
}

.event-title {
  color: var(--ink);
  font-size: 14.5px;
}

.event-notes {
  font-size: 13px;
  color: var(--ink-soft);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin-top: 2px;
}

.drawer-backdrop {
  display: none;
}

/* ---------- 响应式：面板变底部抽屉 ---------- */
@media (max-width: 1100px) {
  .cal-wrap {
    grid-template-columns: minmax(0, 1fr) 290px;
  }
}

@media (max-width: 1024px) {
  .cal-wrap {
    grid-template-columns: 1fr;
  }

  .month-card {
    padding: 16px 14px 12px;
  }

  .day {
    min-height: 62px;
    padding: 4px 5px 6px;
  }

  .pill-text {
    display: none;
  }

  .day-pill {
    width: fit-content;
    padding: 3px;
  }

  .day-more {
    font-size: 10.5px;
  }

  .day-panel {
    position: fixed;
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 55;
    max-height: 74vh;
    max-height: 74dvh;
    border-radius: 22px 22px 0 0;
    border-bottom: none;
    padding-bottom: calc(16px + env(safe-area-inset-bottom));
    box-shadow: var(--shadow-lg);
    transform: translateY(102%);
    visibility: hidden;
    pointer-events: none;
    transition:
      transform 0.28s var(--ease),
      visibility 0.28s var(--ease);
  }

  .day-panel.is-open {
    transform: translateY(0);
    visibility: visible;
    pointer-events: auto;
  }

  .drawer-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 54;
    background: rgba(60, 44, 30, 0.32);
  }

  /* 触屏下操作按钮常显并放大到易点尺寸 */
  .event-actions {
    opacity: 1;
  }

  .btn-icon.small {
    width: 36px;
    height: 36px;
  }

  .panel-head .btn-icon {
    width: 38px;
    height: 38px;
  }
}

@media (max-width: 720px) {
  .month-head {
    flex-wrap: wrap;
    gap: 10px;
  }

  .month-nav {
    margin-left: auto;
  }

  .month-nav .btn-icon {
    width: 38px;
    height: 38px;
  }

  .cal-search {
    flex: 1 1 100%;
    order: 3;
    min-width: 0;
  }

  .cal-search-input {
    height: 42px;
  }

  .clear-btn {
    width: 30px;
    height: 30px;
    right: 5px;
  }
}

@media (max-width: 380px) {
  .month-card {
    padding: 14px 10px 10px;
  }

  .week-row,
  .day-grid {
    gap: 3px;
  }

  .day {
    min-height: 56px;
    padding: 3px 3px 4px;
    border-radius: 9px;
  }

  .day-num {
    font-size: 13px;
  }

  .day.is-today .day-num {
    width: 20px;
    height: 20px;
  }

  .day-pill {
    padding: 2px;
  }
}
</style>
