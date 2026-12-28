<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, nextTick, ref, watch } from 'vue'
import type { LifeEntryDto } from '@timebook/shared'
import { Pencil, Star, Trash2, Download, Image as ImageIcon, ChevronDown, ChevronUp } from 'lucide-vue-next'
import MoodBadge from './MoodBadge.vue'
import EntryImageGrid from './EntryImageGrid.vue'
import MarkdownView from './MarkdownView.vue'
import { formatDateTime } from '../utils/date'
import { entriesApi } from '../api/entries'
import JSZip from 'jszip'

const { entry } = defineProps<{ entry: LifeEntryDto }>()
const emit = defineEmits<{ edit: []; delete: []; favorite: []; postcard: [] }>()

const COLLAPSED_MAX = 240
const contentRef = ref<InstanceType<typeof MarkdownView> | null>(null)
const expanded = ref(false)
const overflowing = ref(false)
const needCollapse = computed(() => !expanded.value && overflowing.value)

function measure() {
  const el = contentRef.value?.$el as HTMLElement | null
  if (!el) return
  overflowing.value = el.scrollHeight > COLLAPSED_MAX + 4
}

let ro: ResizeObserver | null = null
onMounted(() => {
  const el = contentRef.value?.$el as HTMLElement | null
  if (el && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => measure())
    ro.observe(el)
  }
  nextTick(measure)
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => entry.content, () => nextTick(measure))

const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
}

function extOf(mime: string, fallback: string): string {
  return MIME_EXT[mime] || fallback || 'bin'
}

async function downloadMd() {
  const date = new Date(entry.occurredAt).toISOString().slice(0, 10)
  const zip = new JSZip()
  const images = entry.images ?? []
  const refs: string[] = []

  for (let i = 0; i < images.length; i++) {
    const img = images[i]
    const ext = extOf(img.mimeType, img.originalName.split('.').pop() || 'bin')
    const fname = `images/${String(i + 1).padStart(2, '0')}.${ext}`
    const alt = (img.originalName || `图片${i + 1}`).replace(/\]/g, '')
    try {
      const blob = await entriesApi.imageBlob(img.id)
      zip.file(fname, blob)
      refs.push(`\n![${alt}](${fname})\n`)
    } catch {
      refs.push(`\n_（图片「${alt}」导出失败，可回到应用内查看）_\n`)
    }
  }

  let md = entry.content ?? ''
  if (refs.length) md += '\n\n---\n\n## 图片\n' + refs.join('')
  zip.file(`时光记录-${date}.md`, md)

  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `时光记录-${date}.zip`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <article class="entry-card">
    <header class="entry-head">
      <MoodBadge :mood="entry.mood" size="sm" />
      <div class="entry-actions">
        <button
          class="btn btn-ghost btn-icon small fav-btn"
          :class="{ 'is-fav': entry.isFavorite }"
          type="button"
          :aria-label="entry.isFavorite ? '取消精选' : '设为精选'"
          :title="entry.isFavorite ? '取消精选' : '设为精选'"
          @click="emit('favorite')"
        >
          <Star :size="14" :fill="entry.isFavorite ? 'currentColor' : 'none'" />
        </button>
        <button
          class="btn btn-ghost btn-icon small"
          type="button"
          aria-label="导出 Markdown 与图片（zip）"
          title="导出（含图片 zip）"
          @click="downloadMd"
        >
          <Download :size="14" />
        </button>
        <button
          class="btn btn-ghost btn-icon small"
          type="button"
          aria-label="生成明信片"
          title="生成明信片"
          @click="emit('postcard')"
        >
          <ImageIcon :size="14" />
        </button>
        <button class="btn btn-ghost btn-icon small" type="button" aria-label="编辑记录" @click="emit('edit')">
          <Pencil :size="14" />
        </button>
        <button class="btn btn-ghost btn-icon small" type="button" aria-label="删除记录" @click="emit('delete')">
          <Trash2 :size="14" />
        </button>
      </div>
    </header>

    <p class="entry-time tiny muted">{{ formatDateTime(entry.occurredAt) }}</p>

    <MarkdownView
      ref="contentRef"
      :source="entry.content"
      class="entry-content"
      :class="{ 'is-collapsed': needCollapse }"
    />

    <button
      v-if="overflowing"
      class="expand-toggle"
      type="button"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? '收起' : '展开' }}
      <component :is="expanded ? ChevronUp : ChevronDown" :size="14" />
    </button>

    <EntryImageGrid v-if="entry.images?.length" :images="entry.images" :max="4" />

    <div v-if="entry.tags?.length" class="tag-row">
      <span v-for="tag in entry.tags" :key="tag" class="chip tiny">#{{ tag }}</span>
    </div>
  </article>
</template>

<style scoped>
.entry-card {
  break-inside: avoid;
  padding: 16px 17px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 9px;
  transition:
    transform 0.18s var(--ease),
    box-shadow 0.18s var(--ease),
    border-color 0.18s var(--ease);
}

.entry-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
  border-color: var(--line-strong);
}

.entry-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.entry-actions {
  display: flex;
  gap: 2px;
  opacity: 0.55;
  transition: opacity 0.18s var(--ease);
}

.entry-card:hover .entry-actions,
.entry-card:focus-within .entry-actions {
  opacity: 1;
}

.btn-icon.small {
  width: 29px;
  height: 29px;
}

.fav-btn {
  color: var(--ink-faint);
}

.fav-btn.is-fav {
  color: var(--amber);
}

.entry-content {
  color: var(--ink);
  font-size: 14.5px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.entry-content.is-collapsed {
  max-height: 240px;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 36px), transparent 100%);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 36px), transparent 100%);
}

.expand-toggle {
  align-self: flex-end;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-top: -2px;
  padding: 3px 11px;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: var(--surface);
  color: rgb(var(--accent-rgb));
  font-size: 12.5px;
  line-height: 1.6;
  cursor: pointer;
  transition:
    background 0.15s var(--ease),
    border-color 0.15s var(--ease);
}

.expand-toggle:hover {
  background: var(--surface-sunken);
  border-color: rgb(var(--accent-rgb));
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

@media (max-width: 720px) {
  .entry-card {
    padding: 14px 14px;
  }

  .entry-card:hover {
    transform: none;
  }

  .entry-head {
    flex-wrap: wrap;
    row-gap: 6px;
  }

  /* 触屏没有 hover，操作按钮常显并放大到易点尺寸 */
  .entry-actions {
    opacity: 1;
    margin-left: auto;
    gap: 0;
  }

  .btn-icon.small {
    width: 34px;
    height: 34px;
  }

  .expand-toggle {
    padding: 6px 14px;
    font-size: 13px;
  }
}
</style>
