<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { EntryImageDto } from '@timebook/shared'
import { entriesApi } from '../api/entries'
import { ImageOff, ZoomIn } from 'lucide-vue-next'
import ImageLightbox from './ImageLightbox.vue'

/**
 * 图片走带认证的 GET /entries/images/:id，拿到 blob 后生成 object URL，
 * 卸载或图片变化时统一 revoke，避免内存泄漏。
 */
const props = withDefaults(
  defineProps<{
    images: EntryImageDto[]
    max?: number
  }>(),
  { max: 4 },
)

const urls = ref<Record<string, string>>({})
const pending = ref<Record<string, boolean>>({})
const failed = ref<Record<string, boolean>>({})

const created: string[] = []

function revokeAll() {
  for (const url of created) {
    URL.revokeObjectURL(url)
  }
  created.length = 0
  urls.value = {}
}

async function load(images: EntryImageDto[]) {
  for (const image of images) {
    if (urls.value[image.id] || pending.value[image.id] || failed.value[image.id]) continue
    pending.value = { ...pending.value, [image.id]: true }
    try {
      const blob = await entriesApi.imageBlob(image.id)
      const url = URL.createObjectURL(blob)
      created.push(url)
      urls.value = { ...urls.value, [image.id]: url }
    } catch {
      failed.value = { ...failed.value, [image.id]: true }
    } finally {
      pending.value = { ...pending.value, [image.id]: false }
    }
  }
}

watch(
  () => props.images,
  (images) => {
    load(images ?? [])
  },
  { immediate: true, deep: false },
)

onBeforeUnmount(revokeAll)

const visible = () => (props.images ?? []).slice(0, props.max)

/* ---------- 点击预览（灯箱） ---------- */
const previewIndex = ref<number | null>(null)

/** 已成功加载的图片才参与预览，保持与缩略图一致的展示顺序 */
const previewSources = computed(() => (props.images ?? []).filter((image) => urls.value[image.id]))

const previewList = computed(() =>
  previewSources.value.map((image) => ({
    url: urls.value[image.id] as string,
    name: image.originalName || '记录图片',
  })),
)

function openPreview(image: EntryImageDto) {
  const index = previewSources.value.findIndex((item) => item.id === image.id)
  if (index >= 0) previewIndex.value = index
}

/** 点击「+N 张」：直接打开第一张被折叠（未显示）的图片 */
function openHidden() {
  const index = Math.min(props.max, Math.max(0, previewSources.value.length - 1))
  if (previewSources.value.length) previewIndex.value = index
}
</script>

<template>
  <div v-if="(images ?? []).length" class="image-grid">
    <figure
      v-for="image in visible()"
      :key="image.id"
      class="image-cell"
      :class="{ 'is-loading': pending[image.id] || (!urls[image.id] && !failed[image.id]) }"
      role="button"
      tabindex="0"
      :aria-label="`查看图片：${image.originalName || '记录图片'}`"
      @click="openPreview(image)"
      @keydown.enter.prevent="openPreview(image)"
      @keydown.space.prevent="openPreview(image)"
    >
      <img v-if="urls[image.id]" :src="urls[image.id]" :alt="image.originalName || '记录图片'" loading="lazy" />
      <div v-else-if="failed[image.id]" class="image-fallback" :title="image.originalName">
        <ImageOff :size="16" />
        <span class="tiny">图片加载失败</span>
      </div>
      <div v-else class="skeleton image-skeleton" />
      <span v-if="urls[image.id]" class="image-zoom" aria-hidden="true"><ZoomIn :size="18" /></span>
    </figure>
    <button
      v-if="(images ?? []).length > max"
      type="button"
      class="image-more tiny"
      :aria-label="`还有 ${(images ?? []).length - max} 张图片，点击查看`"
      @click="openHidden"
    >
      +{{ (images ?? []).length - max }}
    </button>
  </div>

  <ImageLightbox
    :images="previewList"
    :index="previewIndex"
    @close="previewIndex = null"
    @update:index="previewIndex = $event"
  />
</template>

<style scoped>
.image-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
  gap: 8px;
}

.image-cell {
  margin: 0;
  position: relative;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line-soft);
  background: var(--surface-sunken);
  cursor: pointer;
}

.image-cell img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.35s var(--ease);
}

.image-cell:hover img {
  transform: scale(1.04);
}

.image-cell:focus-visible {
  outline: 2px solid var(--clay);
  outline-offset: 2px;
}

.image-zoom {
  position: absolute;
  right: 6px;
  bottom: 6px;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgba(51, 41, 31, 0.62);
  color: #fff8f2;
  opacity: 0;
  transition: opacity 0.18s var(--ease);
  pointer-events: none;
}

.image-cell:hover .image-zoom,
.image-cell:focus-visible .image-zoom {
  opacity: 1;
}

.image-skeleton,
.image-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--ink-faint);
  text-align: center;
  padding: 4px;
}

.image-more {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(51, 41, 31, 0.72);
  color: #fff8f2;
  border: none;
  font: inherit;
  cursor: pointer;
  transition: background-color 0.18s var(--ease);
}

.image-more:hover {
  background: rgba(51, 41, 31, 0.9);
}

.image-more:active {
  transform: scale(0.96);
}

@media (max-width: 640px) {
  .image-grid {
    gap: 6px;
  }

  .image-cell:hover img {
    transform: none;
  }

  .image-zoom {
    display: none;
  }

  .image-more {
    right: 5px;
    bottom: 5px;
    padding: 3px 9px;
    font-size: 12px;
  }
}
</style>
