<script setup lang="ts">
import { computed } from 'vue'
import type { Mood } from '@timebook/shared'
import { moodMeta } from '../utils/mood'
import { renderSimpleMarkdown } from '../utils/postcardMarkdown'
import type { PostcardTemplate } from '../postcard/templates'

interface MediaImage {
  id: string
  url: string | null
  mimeType?: string
}

const props = withDefaults(
  defineProps<{
    template: PostcardTemplate
    dateLabel: string
    mood: Mood
    content: string
    images?: MediaImage[]
    tips?: string
    /** 缩略预览模式（设置页用），整体缩小字号与尺寸 */
    preview?: boolean
    /** 没有真实图片时是否用占位块示意布局（预览默认开启） */
    showPlaceholders?: boolean
  }>(),
  { images: () => [], tips: '', preview: false, showPlaceholders: undefined },
)

const effectiveShowPlaceholders = computed(
  () => props.showPlaceholders ?? props.preview,
)

const mood = computed(() => moodMeta(props.mood))
const contentHtml = computed(() => renderSimpleMarkdown(props.content))
const iconSize = computed(() => (props.preview ? 11 : 14))

/** 每种布局最多展示的图片数量（超出部分不显示） */
const SLOTS: Record<PostcardTemplate['layout'], number> = {
  'photo-top': 2,
  'photo-left': 3,
  grid: 4,
  split: 1,
  frame: 1,
  banner: 1,
  classic: 2,
  scene: 3,
  'tall-left': 1,
  'tall-duo': 2,
}
const slots = computed(() => SLOTS[props.template.layout])

const realImages = computed(() =>
  props.images.filter((img) => img.url).slice(0, slots.value),
)
const showMedia = computed(
  () => realImages.value.length > 0 || effectiveShowPlaceholders.value,
)
const displayImages = computed<MediaImage[]>(() => {
  if (realImages.value.length) return realImages.value
  if (effectiveShowPlaceholders.value) {
    return Array.from({ length: slots.value }, (_, i) => ({ id: `ph-${i}`, url: null }))
  }
  return []
})

/** 正文最多显示行数，避免文字过多撑破卡片（横版固定 3:2 高度，按可用高度精算） */
const LINES: Record<PostcardTemplate['layout'], number> = {
  'photo-top': 9,
  'photo-left': 9,
  grid: 6,
  split: 9,
  frame: 9,
  banner: 8,
  classic: 8,
  scene: 4,
  'tall-left': 9,
  'tall-duo': 7,
}

/** 底图模板：遮罩 + 底图，保证文字可读 */
const cardStyle = computed(() => {
  if (!props.template.bgImage) return {} as Record<string, string>
  const overlay = props.template.bgOverlay ?? 'rgba(255, 252, 244, 0.82)'
  return {
    background: `linear-gradient(${overlay}, ${overlay}), url(${props.template.bgImage}) center / cover no-repeat`,
  } as Record<string, string>
})

const rootStyle = computed(() => ({
  '--pc-bg': props.template.palette.bg,
  '--pc-bg-plain': props.template.palette.bgPlain,
  '--pc-ink': props.template.palette.ink,
  '--pc-ink-soft': props.template.palette.inkSoft,
  '--pc-accent': props.template.palette.accent,
  '--pc-line': props.template.palette.line,
  '--pc-footer': props.template.palette.footer,
  '--pc-lines': String(LINES[props.template.layout]),
  '--pc-scale': props.preview ? '0.4' : '1',
  ...cardStyle.value,
}))
</script>

<template>
  <div
    class="pcard"
    :class="[
      `pcard-${template.layout}`,
      `motif-${template.motif}`,
      { 'is-preview': preview, 'is-landscape': template.orientation === 'landscape' },
    ]"
    :style="rootStyle"
  >
    <div v-if="template.motif === 'tape'" class="pc-tape" aria-hidden="true" />
    <div v-if="template.motif === 'stamp' && template.layout !== 'scene'" class="pc-stamp" aria-hidden="true">
      <span class="pc-stamp-text"></span>
    </div>
    <div v-if="template.motif === 'corner'" class="pc-corner" aria-hidden="true" />

    <!-- 横版·满幅底图：下半透明面板承载内容 -->
    <template v-if="template.layout === 'scene'">
      <div class="pc-scene-space" aria-hidden="true" />
      <div class="pc-scene-panel">
        <div class="pc-head">
          <span class="pc-date">{{ dateLabel }}</span>
          <span class="pc-mood">
            <component :is="mood.icon" :size="iconSize" :stroke-width="1.9" />
            {{ mood.label }}
          </span>
        </div>

        <div v-if="showMedia" class="pc-media media-scene">
          <template v-for="img in displayImages" :key="img.id">
            <img v-if="img.url" :src="img.url" class="pc-img" alt="" />
            <div v-else class="pc-img is-placeholder" aria-hidden="true" />
          </template>
        </div>

        <div class="pc-content" v-html="contentHtml" />

        <div v-if="tips" class="pc-foot">{{ tips }}</div>
      </div>
    </template>

    <!-- 其余布局：头部 + 主体（图文）+ 底部 -->
    <template v-else>
      <div class="pc-head">
        <span class="pc-date">{{ dateLabel }}</span>
        <span class="pc-mood">
          <component :is="mood.icon" :size="iconSize" :stroke-width="1.9" />
          {{ mood.label }}
        </span>
      </div>

      <div v-if="showMedia" class="pc-main" :class="`main-${template.layout}`">
        <div class="pc-media" :class="`media-${template.layout}`">
          <template v-for="img in displayImages" :key="img.id">
            <img v-if="img.url" :src="img.url" class="pc-img" alt="" />
            <div v-else class="pc-img is-placeholder" aria-hidden="true" />
          </template>
        </div>

        <div class="pc-body">
          <div class="pc-content" v-html="contentHtml" />
        </div>
      </div>

      <!-- 没有图片也不预览时，正文单独成卡 -->
      <div v-else class="pc-body pc-body-solo">
        <div class="pc-content" v-html="contentHtml" />
      </div>

      <div v-if="tips" class="pc-foot">{{ tips }}</div>
    </template>
  </div>
</template>

<style scoped>
.pcard {
  box-sizing: border-box;
  width: 28em;
  max-width: 100%;
  padding: 1.7em 1.7em 1.1em;
  border-radius: 1.05em;
  border: 1px solid var(--pc-line);
  background: var(--pc-bg);
  color: var(--pc-ink);
  font-size: calc(15px * var(--pc-scale, 1));
  line-height: 1.5;
  display: flex;
  flex-direction: column;
  gap: 0.8em;
  box-shadow: 0 1.6em 4em -2.2em rgba(40, 28, 18, 0.55);
  position: relative;
  overflow: hidden;
}

/* 横版：更宽 + 固定 3:2 比例 */
.pcard.is-landscape {
  width: 34em;
  aspect-ratio: 3 / 2;
}

/* .pcard.is-landscape .pc-main {
  min-height: 0;
} */

/* 横版 banner（素纸纹理）：3:2 高度有限，放宽图区并减到 4 行（≥100 字） */
.pcard.is-landscape.pcard-banner .media-banner .pc-img {
  height: 8.3em;
}

.pcard.is-landscape.pcard-banner .pc-content {
  -webkit-line-clamp: 4;
  line-clamp: 4;
}

/* 横版 split（舷窗远望等）：右侧竖幅照片占满列高（约 3:4），文字 8 行 */
.pcard.is-landscape.pcard-split .media-split {
  width: 11.4em;
  align-self: stretch;
}

.pcard.is-landscape.pcard-split .media-split .pc-img {
  height: 100%;
  min-height: 0;
}

.pcard.is-landscape.pcard-split .pc-content {
  -webkit-line-clamp: 8;
  line-clamp: 8;
}

/* ---------- 头部：日期 + 心情 ---------- */
.pc-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.6em;
  border-bottom: 1px dashed var(--pc-line);
  padding-bottom: 0.55em;
}

.pc-date {
  font-family: var(--font-display);
  font-size: 1.13em;
  letter-spacing: 0.02em;
  color: var(--pc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.pc-mood {
  display: inline-flex;
  align-items: center;
  gap: 0.32em;
  font-size: 0.9em;
  font-weight: 500;
  color: var(--pc-accent);
  white-space: nowrap;
  flex: none;
}

/* ---------- 主体：图文区 ---------- */
.pc-main {
  display: flex;
  gap: 0.9em;
  flex: 1 1 auto;
  min-height: 9em;
}

.main-photo-top,
.main-grid,
.main-banner,
.main-frame,
.main-tall-duo {
  flex-direction: column;
}

.main-split,
.main-classic,
.main-tall-left {
  /* DOM 中图片在前，翻转后实现「左文右图」；tall-left 不翻转为左图右文 */
  flex-direction: row-reverse;
}

.main-tall-left {
  flex-direction: row;
}

.main-photo-left {
  flex-direction: row;
}

.pc-media {
  flex: none;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.media-photo-top {
  display: flex;
  gap: 0.5em;
}

.media-photo-top .pc-img {
  flex: 1 1 0;
  height: 8.4em;
}

.media-photo-left {
  display: flex;
  flex-direction: column;
  gap: 0.5em;
  width: 9.5em;
}

.media-photo-left .pc-img {
  width: 100%;
  height: 5.6em;
}

.media-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5em;
}

.media-grid .pc-img {
  width: 100%;
  height: 7.4em;
}

.media-split {
  width: 11em;
}

.media-split .pc-img {
  width: 100%;
  height: 100%;
  min-height: 11em;
}

.media-frame {
  display: flex;
  justify-content: center;
}

.media-frame .pc-img {
  width: 100%;
  height: 15em;
}

.media-banner .pc-img {
  width: 100%;
  height: 12em;
}

/* 左侧竖幅大图（2:3），适合竖拍照片 */
.media-tall-left {
  width: 12em;
}

.media-tall-left .pc-img {
  width: 100%;
  height: 17.5em;
}

/* 两张竖幅照片（3:4）并排 */
.media-tall-duo {
  display: flex;
  justify-content: center;
  gap: 0.6em;
  width: 21em;
  max-width: 100%;
  margin: 0 auto;
}

.media-tall-duo .pc-img {
  flex: 1 1 0;
  height: 13.5em;
}

/* 经典横版：右侧图片列 */
.media-classic {
  width: 38%;
  display: flex;
  flex-direction: column;
  gap: 0.5em;
}

.media-classic .pc-img {
  width: 100%;
  flex: 1 1 0;
  min-height: 0;
}

/* 满幅底图模板：内容面板内的图片行——3 等分网格，约 3:2 常规照片比例 */
.media-scene {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.45em;
}

.media-scene .pc-img {
  width: 100%;
  height: 6em;
}

.pc-img {
  object-fit: fill;
  /* 关键：flex/grid 中图片不得按固有尺寸撑破占位，超出部分一律压缩填满 */
  min-width: 0;
  max-width: 100%;
  border-radius: 0.7em;
  background: rgba(120, 100, 80, 0.12);
  display: block;
}

.pc-img.is-placeholder {
  background:
    repeating-linear-gradient(
      45deg,
      rgba(120, 100, 80, 0.1),
      rgba(120, 100, 80, 0.1) 6px,
      rgba(120, 100, 80, 0.04) 6px,
      rgba(120, 100, 80, 0.04) 12px
    );
  border: 1px dashed var(--pc-line);
}

/* ---------- 正文 ---------- */
.pc-body {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  /* 必须是 block 容器：若此处为 flex，.pc-content（-webkit-box）作为其 flex 子项时
     -webkit-line-clamp 会失效，导致末行被裁切 / 省略号错位。故正文容器保持 block。 */
  display: block;
}

.pc-body-solo {
  min-height: 11em;
}

.pc-content {
  font-size: 0.97em;
  line-height: 1.75;
  color: var(--pc-ink);
  width: 100%;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  /* 默认 9 行；各布局在下方用显式整数覆盖（不使用 var()，避免 line-clamp 取不到值而失效） */
  -webkit-line-clamp: 9;
  line-clamp: 9;
  overflow: hidden;
  /* 行内流式内容：段间 <br><br> 形成空行间距，避免额外块级间距干扰行截断 */
  word-break: break-word;
}

/* 各布局正文行数：显式整数，确保 -webkit-line-clamp 稳定生效（省略号必落最末可见行） */
.pcard-photo-top .pc-content { -webkit-line-clamp: 9; line-clamp: 9; }
.pcard-photo-left .pc-content { -webkit-line-clamp: 9; line-clamp: 9; }
.pcard-grid .pc-content { -webkit-line-clamp: 6; line-clamp: 6; }
.pcard-split .pc-content { -webkit-line-clamp: 9; line-clamp: 9; }
.pcard-frame .pc-content { -webkit-line-clamp: 9; line-clamp: 9; }
.pcard-banner .pc-content { -webkit-line-clamp: 8; line-clamp: 8; }
.pcard-classic .pc-content { -webkit-line-clamp: 8; line-clamp: 8; }
.pcard-scene .pc-content { -webkit-line-clamp: 4; line-clamp: 4; }
.pcard-tall-left .pc-content { -webkit-line-clamp: 9; line-clamp: 9; }
.pcard-tall-duo .pc-content { -webkit-line-clamp: 7; line-clamp: 7; }

.pc-content :deep(code) {
  font-size: 0.88em;
  padding: 0.05em 0.35em;
  border-radius: 0.3em;
  background: rgba(120, 100, 80, 0.12);
}

/* ---------- 底部 tips ---------- */
.pc-foot {
  text-align: right;
  font-size: 0.82em;
  letter-spacing: 0.03em;
  color: var(--pc-footer);
  padding-top: 0.3em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- 横版·满幅底图 ---------- */
.pc-scene-space {
  /* 面板内容优先：顶部留景空间可被压缩到很小，保证正文行数 */
  flex: 1 1 30%;
  min-height: 0.6em;
}

.pc-scene-panel {
  /* 面板不被压缩，正文行数才稳定；用 block + 兄弟间距而非 flex，
     避免 .pc-content（-webkit-box）成为 flex 子项导致 line-clamp 失效 */
  flex: 0 0 auto;
  margin: 0 0.7em 0.7em;
  padding: 0.7em 0.9em 0.6em;
  border-radius: 0.8em;
  background: var(--pc-bg-plain);
  border: 1px solid var(--pc-line);
  min-height: 0;
  overflow: hidden;
}

.pc-scene-panel > * + * {
  margin-top: 0.45em;
}

.pc-scene-panel .pc-head {
  border-bottom: none;
  padding-bottom: 0;
}

.pc-scene-panel .pc-foot {
  padding-top: 0.1em;
}

/* ---------- 装饰母题 ---------- */
.pc-tape {
  position: absolute;
  top: -0.6em;
  left: 50%;
  transform: translateX(-50%) rotate(-3deg);
  width: 6.5em;
  height: 1.6em;
  background: rgba(255, 255, 255, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow: 0 0.1em 0.4em rgba(0, 0, 0, 0.08);
}

.motif-lines .pc-body,
.motif-lines.pcard {
  background-image: repeating-linear-gradient(
    to bottom,
    transparent,
    transparent 1.7em,
    var(--pc-line) 1.7em,
    var(--pc-line) calc(1.7em + 1px)
  );
}

.pc-stamp {
  position: absolute;
  top: 0.9em;
  right: 0.9em;
  width: 3.2em;
  height: 3.2em;
  border-radius: 0.3em;
  border: 0.18em dashed var(--pc-accent);
  display: grid;
  place-items: center;
  color: var(--pc-accent);
  background: rgba(255, 255, 255, 0.25);
  transform: rotate(6deg);
  z-index: 1;
}

.pc-stamp-text {
  font-family: var(--font-display);
  font-size: 0.7em;
  letter-spacing: 0.12em;
  opacity: 0.8;
}

.pc-corner {
  position: absolute;
  top: 0;
  right: 0;
  width: 0;
  height: 0;
  border-style: solid;
  border-width: 0 2.4em 2.4em 0;
  border-color: transparent var(--pc-accent) transparent transparent;
  opacity: 0.55;
}

.motif-border.pcard {
  box-shadow:
    0 0 0 0.4em var(--pc-bg),
    0 0 0 0.5em var(--pc-line),
    0 1.6em 4em -2.2em rgba(40, 28, 18, 0.55);
}

.motif-frame .pc-media {
  padding: 0.5em;
  border: 0.18em solid var(--pc-line);
  border-radius: 0.9em;
  background: rgba(255, 255, 255, 0.18);
}

.motif-dots.pcard {
  background-image:
    radial-gradient(rgba(120, 100, 80, 0.1) 1px, transparent 1px),
    var(--pc-bg);
  background-size: 0.9em 0.9em, 100% 100%;
}

.motif-wave.pcard::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1.2em;
  background: radial-gradient(circle at 0.6em -0.2em, transparent 0.6em, var(--pc-bg-plain) 0.62em) repeat-x;
  background-size: 1.2em 1.2em;
  opacity: 0.5;
}

.is-preview {
  box-shadow: 0 0.5em 1.4em -0.8em rgba(40, 28, 18, 0.4);
  pointer-events: none;
}
</style>
