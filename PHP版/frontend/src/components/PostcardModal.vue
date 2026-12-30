<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { toSvg } from 'html-to-image'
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
/** 导出库的参数类型（库未导出 Options，从函数签名推导） */
type HtmlToImageOptions = NonNullable<Parameters<typeof toSvg>[1]>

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

function releaseImages() {
  // data: 地址无需 revoke，保留兜底以防历史 objectURL 残留
  for (const url of Object.values(imgUrls.value)) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url)
  }
  imgUrls.value = {}
}

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('图片读取失败'))
    reader.readAsDataURL(blob)
  })
}

/**
 * 各布局中单张图片在卡片里的显示尺寸（单位 em，卡片字号 15px）。
 * 导出前按这个尺寸缩小原图：iPhone 内核渲染导出图时，内嵌图片越大越容易画不出来
 * （实测约 55KB 的能显示，300KB 以上的变成灰块），所以必须缩到接近实际显示尺寸。
 */
const SLOT_EM: Record<string, [number, number]> = {
  'photo-top': [12.2, 8.4],
  'photo-left': [9.5, 5.6],
  grid: [12.2, 7.4],
  split: [12, 26],
  frame: [24.6, 15],
  banner: [24.6, 12],
  classic: [9.5, 16],
  scene: [8, 6],
  'tall-left': [12, 17.5],
  'tall-duo': [10.2, 13.5],
}
/** 极简/心情模板不显示图片；未知布局按通用尺寸兜底 */
const FALLBACK_PX: [number, number] = [480, 480]

/** 当前布局下单张图片需要的像素尺寸（显示尺寸 × 导出倍率 2 × 1.25 余量） */
function slotPixelSize(): [number, number] {
  const em = SLOT_EM[effectiveTemplate.value.layout] ?? null
  if (!em) return FALLBACK_PX
  return [Math.ceil(em[0] * 15 * 2 * 1.25), Math.ceil(em[1] * 15 * 2 * 1.25)]
}

/**
 * 把原图缩到卡片里的实际显示尺寸，并压成 JPEG（仅含透明像素时保留 PNG）。
 */
async function prepareImage(blob: Blob): Promise<string> {
  const objectUrl = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('图片解码失败'))
      image.src = objectUrl
    })
    const [maxW, maxH] = slotPixelSize()
    const scale = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight)
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas 不可用')
    ctx.drawImage(img, 0, 0, width, height)

    let transparent = false
    try {
      const pixels = ctx.getImageData(0, 0, width, height).data
      for (let i = 3; i < pixels.length; i += 4 * 97) {
        if (pixels[i] < 255) {
          transparent = true
          break
        }
      }
    } catch {
      /* 读不到像素时按不透明处理 */
    }
    return transparent ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86)
  } catch {
    // 解码/缩放失败时退回原图内联，不影响导出流程
    return blobToDataURL(blob)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

async function loadImages() {
  releaseImages()
  const images = props.entry?.images
  if (!images?.length) return
  await Promise.all(
    images.slice(0, 4).map(async (img) => {
      try {
        const blob = await fetchImageBlob(img.id)
        // 关键：用 data: 内联地址而非 blob: 地址。
        // 导出库对 blob: 地址要做二次抓取转换，手机（iOS Safari）上会静默失败
        // 导致导出图里出现灰色空占位；data: 地址会被直接嵌入，无失败点。
        const dataUrl = await prepareImage(blob)
        imgUrls.value = { ...imgUrls.value, [img.id]: dataUrl }
      } catch {
        /* 单张失败不影响其余 */
      }
    }),
  )
}

/** 带重试的图片加载：并发请求撞上令牌轮换时，个别图片会拿到滞后 401 */
async function fetchImageBlob(id: string, attempts = 3): Promise<Blob> {
  let lastError: unknown
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await entriesApi.imageBlob(id)
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 400 * (i + 1)))
    }
  }
  throw lastError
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

/** 导出倍率：卡片 1 CSS 像素 = 2 导出像素 */
const EXPORT_RATIO = 2

async function exportBlob(): Promise<Blob> {
  const node = cardRef.value
  if (!node) throw new Error('未找到明信片节点')
  // 捕获外层容器（.pc-capture 已收缩到恰好包住卡片）。
  await preload(node)
  const options: HtmlToImageOptions = {
    pixelRatio: EXPORT_RATIO,
    // cacheBust 必须关掉：图片已是 data: 内联地址，加 ?t= 查询串会让地址失效
    cacheBust: false,
    // 关键：导出库会把计算样式原样复制到克隆体，而居中用的 auto 边距
    // 在计算样式中会解析成具体像素（如左右各 130px），克隆体被推到右侧导致
    // 导出图错位、右侧被裁切。这里强制清零，保证克隆体顶格铺满画布。
    style: { margin: '0', marginLeft: '0', marginRight: '0' },
  }

  // 只让导出库生成矢量图，最后一步"画到画布"由我们自己控制：
  // iPhone 内核对刚加载完的矢量图里的内嵌图片是异步解码的，立即绘制会漏画。
  const dataUrl = await toSvg(node, options)
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('明信片渲染失败'))
    img.src = dataUrl
  })
  // 等内嵌图片解码完成再绘制
  try {
    await image.decode()
  } catch {
    /* 个别内核不支持 decode()，靠下面的等待兜底 */
  }
  await new Promise((resolve) => setTimeout(resolve, 200))

  const rect = node.getBoundingClientRect()
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(rect.width * EXPORT_RATIO))
  canvas.height = Math.max(1, Math.round(rect.height * EXPORT_RATIO))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 不可用')
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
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
  /* 收缩到恰好包住卡片：导出时没有多余留白/背景。
     居中交给父级 flex（.pc-stage justify-content），
     这里不能写 margin: 0 auto —— 计算样式中的 auto 边距会被导出库复制成具体像素，导致错位 */
  width: fit-content;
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

  /* 窄屏卡片本来就占满宽度，容器恢复 100% 避免 fit-content 与百分比宽度互相依赖 */
  .pc-capture {
    width: 100%;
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
