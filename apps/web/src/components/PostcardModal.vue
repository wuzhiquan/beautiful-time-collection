<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { toBlob } from 'html-to-image'
import { Download, Image as ImageIcon, Palette, Layers } from 'lucide-vue-next'
import type { LifeEntryDto } from '@timebook/shared'
import AppModal from './AppModal.vue'
import PostcardTemplate from './PostcardTemplate.vue'
import { entriesApi } from '../api/entries'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { moodMeta } from '../utils/mood'
import { formatDate } from '../utils/date'
import { renderSimpleMarkdown, hasComplexMarkdown } from '../utils/postcardMarkdown'
import { getPostcardTemplate, DEFAULT_POSTCARD_TIPS } from '../postcard/templates'

type TemplateKey = 'paper' | 'mood' | 'collage'

const props = defineProps<{
  open: boolean
  entry: LifeEntryDto | null
}>()

const emit = defineEmits<{ close: [] }>()

const auth = useAuthStore()
const ui = useUiStore()

const selectedTemplate = ref<TemplateKey>('paper')
const cardRef = ref<HTMLElement | null>(null)
const imgUrls = ref<Record<string, string>>({})
const busy = ref(false)
const status = ref('')

const meta = computed(() => (props.entry ? moodMeta(props.entry.mood) : moodMeta('NEUTRAL')))
const dateLabel = computed(() => (props.entry ? formatDate(props.entry.occurredAt) : ''))
const dateStr = computed(() =>
  props.entry ? new Date(props.entry.occurredAt).toISOString().slice(0, 10) : 'postcard',
)

/** 账号配置的明信片模板与底部 tips（空字符串表示隐藏底部 tips） */
const effectiveTemplate = computed(() => getPostcardTemplate(auth.user?.postcardTemplate))
const tips = computed(() => auth.user?.postcardTips ?? DEFAULT_POSTCARD_TIPS)

const simpleHtml = computed(() => (props.entry ? renderSimpleMarkdown(props.entry.content) : ''))

const imageList = computed(() =>
  (props.entry?.images ?? [])
    .slice(0, 4)
    .map((img) => ({ id: img.id, url: imgUrls.value[img.id] }))
    .filter((item) => item.url),
)

const cardStyle = computed(() => {
  if (selectedTemplate.value === 'mood') {
    return {
      background: `linear-gradient(158deg, ${meta.value.soft} 0%, #fffdf8 78%)`,
      borderColor: meta.value.border,
    }
  }
  return {}
})

const templates: Array<{ key: TemplateKey; label: string; icon: typeof ImageIcon }> = [
  { key: 'paper', label: '极简', icon: ImageIcon },
  { key: 'mood', label: '心情', icon: Palette },
  { key: 'collage', label: '拼图', icon: Layers },
]

const exportBg = computed(() =>
  selectedTemplate.value === 'collage' ? effectiveTemplate.value.palette.bgPlain : '#fffdf8',
)

function releaseImages() {
  for (const url of Object.values(imgUrls.value)) URL.revokeObjectURL(url)
  imgUrls.value = {}
}

async function loadImages() {
  releaseImages()
  const images = props.entry?.images
  if (!images?.length) return
  await Promise.all(
    images.slice(0, 4).map(async (img) => {
      try {
        const blob = await entriesApi.imageBlob(img.id)
        imgUrls.value = { ...imgUrls.value, [img.id]: URL.createObjectURL(blob) }
      } catch {
        /* 单张失败不影响其余 */
      }
    }),
  )
}

watch(
  () => [props.open, props.entry?.id],
  async ([open]) => {
    status.value = ''
    if (open && props.entry) {
      await loadImages()
      // 复杂 Markdown 在明信片上不支持，打开时提示一次
      if (hasComplexMarkdown(props.entry.content)) {
        ui.notify(
          '明信片仅支持简单排版（加粗、斜体、换行等），当前内容含复杂格式（标题/列表/表格/代码块等），已自动简化为纯文字呈现。',
          'info',
        )
      }
    } else {
      releaseImages()
    }
  },
  { immediate: true },
)

onBeforeUnmount(releaseImages)

async function preload(node: HTMLElement) {
  const imgs = Array.from(node.querySelectorAll('img'))
  await Promise.all(
    imgs.map((im) => (typeof im.decode === 'function' ? im.decode() : Promise.resolve()).catch(() => {})),
  )
}

async function exportBlob(): Promise<Blob> {
  const node = cardRef.value
  if (!node) throw new Error('未找到明信片节点')
  await preload(node)
  // cacheBust 必须关掉：记录图片是 blob: 临时地址，加 ?t= 查询串会让地址失效，导致导出失败
  const blob = await toBlob(node, {
    pixelRatio: 2,
    backgroundColor: exportBg.value,
    cacheBust: false,
  })
  if (!blob) throw new Error('生成图片为空')
  return blob
}

async function download() {
  if (!props.entry || busy.value) return
  busy.value = true
  status.value = '正在生成…'
  let url = ''
  try {
    const blob = await exportBlob()
    url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `明信片-${dateStr.value}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    status.value = '已下载图片'
  } catch (error) {
    console.error('[postcard] 导出失败:', error)
    status.value = '导出失败，请重试'
  } finally {
    if (url) URL.revokeObjectURL(url)
    busy.value = false
  }
}
</script>

<template>
  <AppModal
    :open="open"
    size="lg"
    title="导出明信片"
    subtitle="挑一个喜欢的样式，把这段时光收进卡片"
    @close="emit('close')"
  >
    <div class="pc-stage">
      <!-- 拼图：渲染账号配置的明信片模板 -->
      <div v-if="entry && selectedTemplate === 'collage'" ref="cardRef" class="pc-capture">
        <PostcardTemplate
          :template="effectiveTemplate"
          :date-label="dateLabel"
          :mood="entry.mood"
          :content="entry.content"
          :images="imageList"
          :tips="tips"
        />
      </div>

      <!-- 极简 / 心情：保留原有轻量样式，底部 tips 采用账号配置文案 -->
      <div
        v-else-if="entry"
        ref="cardRef"
        class="pc"
        :class="`pc-${selectedTemplate}`"
        :style="cardStyle"
      >
        <div class="pc-top">
          <span class="pc-date">{{ dateLabel }}</span>
          <span class="pc-mood" :style="{ color: meta.color }">
            <component :is="meta.icon" :size="14" :stroke-width="1.9" />
            {{ meta.label }}
          </span>
        </div>

        <div class="pc-body">
          <div class="pc-content" v-html="simpleHtml" />
        </div>

        <div class="pc-foot">{{ tips }}</div>
      </div>
    </div>

    <div class="pc-templates">
      <button
        v-for="tpl in templates"
        :key="tpl.key"
        type="button"
        class="pc-tpl"
        :class="{ active: selectedTemplate === tpl.key }"
        @click="selectedTemplate = tpl.key"
      >
        <component :is="tpl.icon" :size="14" :stroke-width="1.9" />
        {{ tpl.label }}
      </button>
    </div>

    <template #footer>
      <div class="pc-actions">
        <span class="pc-status tiny muted">{{ status }}</span>
        <span class="pc-spacer" />
        <button class="btn btn-primary" type="button" :disabled="busy" @click="download">
          <Download :size="14" /> 下载图片
        </button>
      </div>
    </template>
  </AppModal>
</template>

<style scoped>
.pc-stage {
  display: flex;
  justify-content: center;
  padding: 6px 0 10px;
  min-width: 0;
}

.pc-capture {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  line-height: 0;
}

.pc-capture :deep(.pcard) {
  margin: 0 auto;
}

.pc {
  width: 440px;
  max-width: 100%;
  padding: 26px 26px 18px;
  border-radius: 16px;
  border: 1px solid #e8ddcc;
  background: #fffdf8;
  box-shadow: 0 24px 60px -34px rgba(83, 58, 38, 0.5);
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: #33291f;
}

.pc-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  border-bottom: 1px dashed #e3d6c2;
  padding-bottom: 10px;
}

.pc-date {
  font-family: var(--font-display);
  font-size: 17px;
  letter-spacing: 0.02em;
  color: #33291f;
}

.pc-mood {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 500;
}

.pc-body {
  flex: 1 1 auto;
  min-height: 220px;
}

.pc-content {
  font-size: 14.5px;
  line-height: 1.78;
  color: #33291f;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 12;
  line-clamp: 12;
  overflow: hidden;
}

.pc-content :deep(p) {
  margin: 0.4em 0;
}

.pc-content :deep(code) {
  font-size: 0.88em;
  padding: 0.05em 0.35em;
  border-radius: 0.3em;
  background: rgba(120, 100, 80, 0.1);
}

.pc-foot {
  text-align: right;
  font-size: 12px;
  color: #9c8f7f;
  letter-spacing: 0.04em;
  padding-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pc.pc-mood .pc-foot {
  color: #8a7f6f;
}

.pc-templates {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}

.pc-tpl {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 15px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-soft);
  font-size: 13.5px;
  cursor: pointer;
  transition:
    border-color 0.16s var(--ease),
    color 0.16s var(--ease),
    background-color 0.16s var(--ease);
}

.pc-tpl:hover {
  border-color: var(--clay);
  color: var(--clay-deep);
}

.pc-tpl.active {
  background: var(--clay);
  border-color: var(--clay);
  color: #fff8f2;
}

.pc-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.pc-status {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pc-spacer {
  flex: 1 1 auto;
}

@media (max-width: 640px) {
  .pc-stage {
    padding: 2px 0 8px;
  }

  .pc-capture :deep(.pcard) {
    width: 100%;
    max-width: 100%;
  }

  /* 横版模板在窄屏不锁定 3:2 高度，改为随内容自适应，避免正文/落款被裁切 */
  .pc-capture :deep(.pcard.is-landscape) {
    width: 100%;
    aspect-ratio: auto;
  }

  .pc-capture :deep(.pcard.is-landscape.pcard-banner .media-banner .pc-img) {
    height: 7em;
  }

  .pc {
    width: 100%;
    max-width: 100%;
    padding: 20px 18px 14px;
    border-radius: 14px;
    gap: 12px;
  }

  .pc-body {
    min-height: 150px;
  }

  .pc-content {
    font-size: 14px;
    line-height: 1.7;
  }

  .pc-templates {
    gap: 8px;
  }

  .pc-tpl {
    flex: 1 1 0;
    justify-content: center;
    padding: 10px 8px;
    font-size: 13.5px;
  }

  .pc-actions {
    flex-wrap: wrap;
    gap: 6px;
  }

  .pc-status {
    flex: 1 1 100%;
    text-align: center;
  }

  .pc-spacer {
    display: none;
  }

  .pc-actions .btn {
    flex: 1 1 100%;
    justify-content: center;
    padding-top: 11px;
    padding-bottom: 11px;
  }
}
</style>
