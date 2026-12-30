<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { LifeEntryDto, Mood } from '@timebook/shared'
import { ListPlus, Search, Star, X } from 'lucide-vue-next'
import { entriesApi } from '../api/entries'
import { ApiError } from '../api/client'
import { MOOD_LIST } from '../utils/mood'
import { useUiStore } from '../stores/ui'
import EntryCard from '../components/EntryCard.vue'
import EntryFormModal from '../components/EntryFormModal.vue'
import PostcardModal from '../components/PostcardModal.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import EmptyState from '../components/EmptyState.vue'
import ErrorState from '../components/ErrorState.vue'

const PAGE_SIZE = 12

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const items = ref<LifeEntryDto[]>([])
const page = ref(1)
const total = ref(0)
const totalPages = ref(0)

const moodFilter = ref<Mood | ''>('')
const searchInput = ref('')

const postcardEntry = ref<LifeEntryDto | null>(null)
const postcardOpen = ref(false)
const search = ref('')
const favoriteOnly = ref(false)

const formOpen = ref(false)
const editing = ref<LifeEntryDto | null>(null)
const pendingDelete = ref<LifeEntryDto | null>(null)
const deleteLoading = ref(false)

const isFiltered = computed(() => !!moodFilter.value || !!search.value.trim() || favoriteOnly.value)
const skeletonShown = computed(() => state.value === 'loading' && !items.value.length)

let searchTimer: number | undefined
let loadSeq = 0

function onSearchInput() {
  window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    search.value = searchInput.value
    page.value = 1
    load()
  }, 350)
}

function onMoodChange(next: Mood | '') {
  if (moodFilter.value === next) return
  moodFilter.value = next
  page.value = 1
  load()
}

function onFavoriteOnly() {
  favoriteOnly.value = !favoriteOnly.value
  page.value = 1
  load()
}

async function load() {
  window.clearTimeout(searchTimer)
  const seq = ++loadSeq
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const result = await entriesApi.list({
      page: page.value,
      pageSize: PAGE_SIZE,
      mood: moodFilter.value,
      search: search.value,
      favorite: favoriteOnly.value,
    })
    if (seq !== loadSeq) return // 丢弃过期响应
    items.value = result.items ?? []
    total.value = result.total ?? items.value.length
    totalPages.value = result.totalPages ?? 1
    state.value = 'ready'
  } catch (error) {
    if (seq !== loadSeq) return
    errorMessage.value = error instanceof ApiError ? error.message : '加载失败，请稍后重试'
    state.value = 'error'
  }
}

function goPage(next: number) {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  load()
}

function clearFilters() {
  moodFilter.value = ''
  searchInput.value = ''
  search.value = ''
  favoriteOnly.value = false
  page.value = 1
  load()
}

function openCreate() {
  editing.value = null
  formOpen.value = true
}

function openEdit(entry: LifeEntryDto) {
  editing.value = entry
  formOpen.value = true
}

async function onFavorite(entry: LifeEntryDto) {
  const next = !entry.isFavorite
  try {
    const updated = await entriesApi.setFavorite(entry.id, next)
    const target = items.value.find((item) => item.id === entry.id)
    if (target) target.isFavorite = updated.isFavorite
    ui.notify(next ? '已加入精选' : '已取消精选')
    // 当前在「只看精选」且刚取消，则该条应移出列表
    if (favoriteOnly.value && !next) await load()
  } catch (error) {
    ui.notify(error instanceof ApiError ? error.message : '操作失败，请稍后重试', 'error')
  }
}

function onSaved(_entry: LifeEntryDto, mode: 'create' | 'update') {
  formOpen.value = false
  ui.notify(mode === 'create' ? '记录已保存' : '记录已更新')
  load()
}

async function confirmDelete() {
  const target = pendingDelete.value
  if (!target) return
  deleteLoading.value = true
  try {
    await entriesApi.remove(target.id)
    ui.notify('记录已删除')
    pendingDelete.value = null
    // 删掉当页最后一条时往前退一页
    if (items.value.length === 1 && page.value > 1) page.value -= 1
    await load()
  } catch (error) {
    ui.notify(error instanceof ApiError ? error.message : '删除失败，请稍后重试', 'error')
  } finally {
    deleteLoading.value = false
  }
}

onMounted(() => {
  if (route.query.compose === '1') {
    openCreate()
    router.replace({ name: 'entries' })
  }
  load()
})

onBeforeUnmount(() => window.clearTimeout(searchTimer))
</script>

<template>
  <div class="entries">
    <!-- 工具栏 -->
    <section class="toolbar">
      <div class="search-box">
        <Search :size="16" class="search-icon" />
        <input
          v-model="searchInput"
          class="input search-input"
          type="search"
          placeholder="搜索内容或标签"
          @input="onSearchInput"
        />
        <button v-if="searchInput" class="clear-btn" type="button" aria-label="清空搜索" @click="clearFilters">
          <X :size="14" />
        </button>
      </div>

      <div class="filters">
        <button class="filter-chip" :class="{ 'is-active': moodFilter === '' }" type="button" @click="onMoodChange('')">
          全部
        </button>
        <button
          v-for="option in MOOD_LIST"
          :key="option.value"
          class="filter-chip"
          :class="{ 'is-active': moodFilter === option.value }"
          type="button"
          @click="onMoodChange(option.value)"
        >
          {{ option.label }}
        </button>
        <button
          class="filter-chip fav-chip"
          :class="{ 'is-active': favoriteOnly }"
          type="button"
          @click="onFavoriteOnly"
        >
          <Star :size="13" :fill="favoriteOnly ? 'currentColor' : 'none'" />
          精选
        </button>
      </div>

      <button class="btn btn-primary new-btn" type="button" @click="openCreate">
        <ListPlus :size="16" />
        新增记录
      </button>
    </section>

    <p class="result-line tiny muted">
      <template v-if="state === 'ready'">共 {{ total }} 条记录</template>
      <template v-else-if="state === 'loading'">正在加载…</template>
      <template v-else>—</template>
    </p>

    <ErrorState v-if="state === 'error'" :message="errorMessage" @retry="load" />

    <template v-else>
      <!-- 卡片流 -->
      <div v-if="skeletonShown" class="entry-flow">
        <div v-for="i in 6" :key="i" class="skeleton flow-skeleton" :style="{ height: `${110 + (i % 3) * 46}px` }" />
      </div>

      <EmptyState
        v-else-if="!items.length && !isFiltered"
        title="还没有生活记录"
        description="随手记一笔，日后再翻会很有意思"
      >
        <button class="btn btn-primary btn-sm" type="button" @click="openCreate">写下第一条</button>
      </EmptyState>

      <EmptyState
        v-else-if="!items.length"
        title="没有找到匹配的记录"
        description="换个心情筛选或关键词试试"
      >
        <button class="btn btn-sm" type="button" @click="clearFilters">清除筛选</button>
      </EmptyState>

      <div v-else class="entry-flow" :class="{ 'is-refreshing': state === 'loading' }">
        <EntryCard
          v-for="entry in items"
          :key="entry.id"
          :entry="entry"
          @edit="openEdit(entry)"
          @delete="pendingDelete = entry"
          @favorite="onFavorite(entry)"
          @postcard="postcardEntry = entry; postcardOpen = true"
        />
      </div>

      <!-- 分页 -->
      <div v-if="totalPages > 1" class="pager">
        <button class="btn btn-sm" type="button" :disabled="page <= 1 || state === 'loading'" @click="goPage(page - 1)">
          上一页
        </button>
        <span class="tiny muted">第 {{ page }} / {{ totalPages }} 页</span>
        <button
          class="btn btn-sm"
          type="button"
          :disabled="page >= totalPages || state === 'loading'"
          @click="goPage(page + 1)"
        >
          下一页
        </button>
      </div>
    </template>

    <EntryFormModal :open="formOpen" :entry="editing" @close="formOpen = false" @saved="onSaved" />

    <PostcardModal
      :open="postcardOpen"
      :entry="postcardEntry"
      @close="postcardOpen = false"
    />

    <ConfirmDialog
      :open="!!pendingDelete"
      title="删除这条记录？"
      message="删除后无法恢复，连同其中的图片也会一起移走。"
      :loading="deleteLoading"
      @close="pendingDelete = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<style scoped>
.entries {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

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

.fav-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.fav-chip.is-active {
  color: var(--amber);
  background: #fbf0db;
  border-color: #ecd9b0;
}

.new-btn {
  margin-left: auto;
}

.result-line {
  padding: 0 4px;
}

/* 卡片流：多栏瀑布，随宽度自适应 */
.entry-flow {
  columns: 3 258px;
  column-gap: 16px;
  transition: opacity 0.18s var(--ease);
}

.entry-flow > * {
  margin-bottom: 16px;
}

.entry-flow.is-refreshing {
  opacity: 0.55;
}

.flow-skeleton {
  border-radius: var(--radius-lg);
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 6px 0 4px;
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

  /* 心情筛选横向滑动，不再折成多行把工具栏撑高 */
  .filters {
    gap: 6px;
    flex-wrap: nowrap;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding-bottom: 2px;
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

  .entry-flow {
    columns: 1;
    column-gap: 0;
  }

  .entry-flow > * {
    margin-bottom: 12px;
  }

  .pager {
    gap: 10px;
  }

  .pager .btn {
    flex: 0 0 auto;
    min-width: 84px;
    padding-top: 10px;
    padding-bottom: 10px;
  }
}
</style>
