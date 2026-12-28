<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Images } from 'lucide-vue-next'
import type { GalleryImageDto } from '@timebook/shared'
import { entriesApi } from '../api/entries'
import { ApiError } from '../api/client'
import GalleryGrid from '../components/GalleryGrid.vue'
import EmptyState from '../components/EmptyState.vue'
import ErrorState from '../components/ErrorState.vue'

const PAGE_SIZE = 60

const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const images = ref<GalleryImageDto[]>([])
const page = ref(1)
const totalPages = ref(0)
const loadingMore = ref(false)

const groups = computed(() => {
  const map = new Map<string, GalleryImageDto[]>()
  for (const image of images.value) {
    const date = new Date(image.occurredAt)
    const key = `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`
    const list = map.get(key)
    if (list) list.push(image)
    else map.set(key, [image])
  }
  return [...map.entries()]
    .map(([key, list]) => ({
      key,
      images: list,
      ts: list.length ? new Date(list[0].occurredAt).getTime() : 0,
    }))
    .sort((a, b) => b.ts - a.ts)
})

const hasMore = computed(() => page.value < totalPages.value)

async function load(initial: boolean) {
  if (initial) {
    images.value = []
    page.value = 1
    state.value = 'loading'
  }
  errorMessage.value = ''
  try {
    const result = await entriesApi.gallery({ page: page.value, pageSize: PAGE_SIZE })
    images.value = initial ? result.items : [...images.value, ...result.items]
    totalPages.value = result.totalPages
    state.value = 'ready'
  } catch (error) {
    errorMessage.value = error instanceof ApiError ? error.message : '加载失败，请稍后重试'
    state.value = 'error'
  }
}

async function loadMore() {
  if (!hasMore.value || loadingMore.value) return
  loadingMore.value = true
  page.value += 1
  try {
    await load(false)
  } finally {
    loadingMore.value = false
  }
}

onMounted(() => load(true))
</script>

<template>
  <div class="gallery">
    <header class="page-head">
      <div>
        <h1>相册</h1>
        <p class="tiny muted">{{ state === 'ready' ? `共 ${images.length} 张照片` : '按月份浏览你记录里的照片' }}</p>
      </div>
    </header>

    <ErrorState v-if="state === 'error'" :message="errorMessage" @retry="load(true)" />

    <div v-else-if="state === 'loading'" class="stack">
      <div v-for="i in 8" :key="i" class="skeleton g-skeleton" />
    </div>

    <EmptyState
      v-else-if="!images.length"
      :icon="Images"
      title="还没有照片"
      description="在记录里添加图片后，就会自动归集到这里"
    />

    <template v-else>
      <section v-for="group in groups" :key="group.key" class="month-block">
        <h2 class="month-title">{{ group.key }}</h2>
        <GalleryGrid :images="group.images" />
      </section>

      <div v-if="hasMore" class="more-wrap">
        <button class="btn btn-sm" type="button" :disabled="loadingMore" @click="loadMore">
          {{ loadingMore ? '加载中…' : '加载更多' }}
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.gallery {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.page-head h1 {
  font-size: 24px;
}

.stack {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 10px;
}

.g-skeleton {
  aspect-ratio: 1 / 1;
  border-radius: var(--radius-sm);
}

.month-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.month-title {
  font-family: var(--font-display);
  font-size: 19px;
  color: var(--clay-deep);
  padding-left: 4px;
  border-left: 3px solid var(--clay);
}

.more-wrap {
  display: flex;
  justify-content: center;
  padding: 6px 0 4px;
}

@media (max-width: 640px) {
  .gallery {
    gap: 14px;
  }

  .page-head h1 {
    font-size: 22px;
  }

  .stack {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }

  .month-block {
    gap: 10px;
  }

  .month-title {
    font-size: 17px;
  }

  .more-wrap .btn {
    width: 100%;
    padding-top: 10px;
    padding-bottom: 10px;
  }
}
</style>
