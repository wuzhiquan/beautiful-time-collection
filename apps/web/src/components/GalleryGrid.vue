<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { GalleryImageDto } from '@timebook/shared'
import { entriesApi } from '../api/entries'
import { ImageOff, ZoomIn } from 'lucide-vue-next'
import ImageLightbox from './ImageLightbox.vue'

const props = defineProps<{ images: GalleryImageDto[] }>()

const urls = ref<Record<string, string>>({})
const pending = ref<Record<string, boolean>>({})
const failed = ref<Record<string, boolean>>({})
const created: string[] = []

function revokeAll() {
  for (const url of created) URL.revokeObjectURL(url)
  created.length = 0
  urls.value = {}
}

async function load(images: GalleryImageDto[]) {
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
  (images) => load(images ?? []),
  { immediate: true, deep: false },
)

onBeforeUnmount(revokeAll)

const previewIndex = ref<number | null>(null)
const previewSources = computed(() => (props.images ?? []).filter((image) => urls.value[image.id]))
const previewList = computed(() =>
  previewSources.value.map((image) => ({ url: urls.value[image.id] as string, name: image.originalName || '照片' })),
)

function openPreview(image: GalleryImageDto) {
  const index = previewSources.value.findIndex((item) => item.id === image.id)
  if (index >= 0) previewIndex.value = index
}
</script>

<template>
  <div v-if="(images ?? []).length" class="gallery-grid">
    <figure
      v-for="image in images"
      :key="image.id"
      class="g-cell"
      :class="{ 'is-loading': pending[image.id] || (!urls[image.id] && !failed[image.id]) }"
      role="button"
      tabindex="0"
      :aria-label="`查看照片：${image.originalName || '照片'}`"
      @click="openPreview(image)"
      @keydown.enter.prevent="openPreview(image)"
      @keydown.space.prevent="openPreview(image)"
    >
      <img v-if="urls[image.id]" :src="urls[image.id]" :alt="image.originalName || '照片'" loading="lazy" />
      <div v-else-if="failed[image.id]" class="g-fallback">
        <ImageOff :size="18" />
        <span class="tiny">加载失败</span>
      </div>
      <div v-else class="skeleton g-skeleton" />
      <span v-if="urls[image.id]" class="g-zoom" aria-hidden="true"><ZoomIn :size="18" /></span>
    </figure>

    <ImageLightbox :images="previewList" :index="previewIndex" @close="previewIndex = null" @update:index="previewIndex = $event" />
  </div>
</template>

<style scoped>
.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 10px;
}

.g-cell {
  margin: 0;
  position: relative;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line-soft);
  background: var(--surface-sunken);
  cursor: pointer;
  transition: transform 0.18s var(--ease), box-shadow 0.18s var(--ease);
}

.g-cell:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.g-cell:focus-visible {
  outline: 2px solid var(--clay);
  outline-offset: 2px;
}

.g-cell img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.35s var(--ease);
}

.g-cell:hover img {
  transform: scale(1.05);
}

.g-fallback {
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

.g-skeleton {
  width: 100%;
  height: 100%;
}

.g-zoom {
  position: absolute;
  right: 7px;
  bottom: 7px;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(51, 41, 31, 0.6);
  color: #fff8f2;
  opacity: 0;
  transition: opacity 0.18s var(--ease);
  pointer-events: none;
}

.g-cell:hover .g-zoom,
.g-cell:focus-visible .g-zoom {
  opacity: 1;
}

@media (max-width: 640px) {
  /* 手机上固定三列小格，一屏能看到更多照片、页面不过长 */
  .gallery-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }

  .g-cell:hover {
    transform: none;
    box-shadow: none;
  }

  .g-zoom {
    display: none;
  }
}
</style>
