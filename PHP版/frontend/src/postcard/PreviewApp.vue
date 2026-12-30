<script setup lang="ts">
// 开发专用：模板画廊静态预览（无登录依赖）
import { onMounted, ref } from 'vue'
import PostcardTemplate from '../components/PostcardTemplate.vue'
import { POSTCARD_TEMPLATES } from './templates'
import bgHighland from './assets/bg-highland.jpg'
import bgSea from './assets/bg-sea.jpg'
import bgPoppy from './assets/bg-poppy.jpg'
import testPortrait from './assets/test-portrait.jpg'

// 调试：读取正文真实 line-clamp 值与渲染行数（仅单卡模式展示）
const debug = ref('')
onMounted(() => {
  requestAnimationFrame(() => {
    const el = document.querySelector('.pc-content') as HTMLElement | null
    if (!el) return
    const cs = getComputedStyle(el) as CSSStyleDeclaration & {
      webkitLineClamp?: string
      lineClamp?: string
    }
    const clamp = cs.webkitLineClamp || cs.lineClamp || '(none)'
    debug.value =
      `line-clamp=${clamp}; ` +
      `renderedLines=${el.getClientRects().length}; ` +
      `boxHeight=${Math.round(el.getBoundingClientRect().height)}px; ` +
      `scrollH=${el.scrollHeight}px`
  })
})

const dateLabel = '2026年11月3日'
// 多段落长文案（含 \n\n 分段），复现「块级 <p> 导致省略号错位」的问题，验收修复后省略号落在末行
const content =
  '今天的风很温柔，和你一起散步的傍晚，连影子都被拉得很长很长。路过街角的咖啡店，闻到熟悉的焦香，突然想起第一次见面的那个下午，也是这样微凉的天气。\n\n我们把日子过成了一封缓慢的信，一页一页，写给未来的自己。愿多年以后翻起，仍能听见今天的风声，记得此刻你眼里的光。时间会带走很多，但总有些温柔被妥帖收藏。'
// 超长文案：复现「文字溢出 + 末行被卡底边裁切 / 省略号落中间行」的回归
const longContent =
  '萨达萨达是方式萨达萨达是方式萨达萨达是方式萨达萨达是方式'.repeat(6) +
  '\n\n' +
  '时光温柔岁月静好我们慢慢走在一起看遍风景山川湖海与人间烟火'.repeat(6) +
  '\n\n' +
  '萨达萨达是方式萨达萨达是方式萨达萨达是方式萨达萨达是方式'.repeat(6)
const tips = '美好时光集 · 留住此刻'

// #color：带文字颜色 / 高亮 / 下划线的文案，验收明信片渲染内联样式
const colorContent =
  '<span style="color: #c0392b">今天的风很温柔</span>，和你一起散步的傍晚，<u>连影子都被拉得很长</u>。' +
  '<span style="color: #2b6cb0">路过街角的咖啡店</span>，闻到熟悉的焦香，' +
  '<span style="background-color: #fdebb2">突然想起第一次见面</span>的下午，也是这样微凉的天气。\n\n' +
  '我们把日子过成了<span style="color: #5d7a5c">一封缓慢的信</span>，一页一页，写给未来的自己。'

/** 模拟真实导出时的图片（3 横 + 1 竖，比例各异，验证压缩填满不溢出） */
const testImages = [
  { id: 't1', url: bgHighland },
  { id: 't2', url: bgSea },
  { id: 't3', url: testPortrait },
  { id: 't4', url: bgPoppy },
]

// #one：仅 1 张竖图，验证各布局少图时的占位表现
const singleImage = [{ id: 's1', url: testPortrait }]
const hash = window.location.hash
const isSingle = hash === '#one'
const activeImages = isSingle ? singleImage : testImages

// #long：使用超长文案，复现溢出 / 末行裁切 / 省略号错位
const isLong = hash.includes('long')
const longText = hash.includes('t=') ? longContent : content
// #color：渲染带内联颜色/高亮/下划线的文案
const isColor = hash.includes('color')

// #t=ID：只渲染指定单卡（全尺寸），便于逐张截图核验
const tMatch = hash.match(/t=([a-z0-9-]+)/i)
const singleTemplate = tMatch ? POSTCARD_TEMPLATES.find((t) => t.id === tMatch[1]) : null

const portrait = POSTCARD_TEMPLATES.filter((t) => t.orientation === 'portrait')
const landscape = POSTCARD_TEMPLATES.filter((t) => t.orientation === 'landscape')

// #focus：只渲染关键验收卡，便于截图检查细节
const focusIds = ['highland', 'classic', 'scroll', 'polaroid', 'window', 'tall-left']
const isFocus = hash === '#focus'
const focusList = POSTCARD_TEMPLATES.filter((t) => focusIds.includes(t.id))

const renderList = singleTemplate
  ? [singleTemplate]
  : isFocus
    ? focusList
    : [...landscape, ...portrait]
const renderContent = isColor ? colorContent : isLong || singleTemplate ? longText : content
const useSingle = !!singleTemplate
</script>

<template>
  <div class="preview-page">
    <h1>明信片模板预览</h1>

    <h2>{{ isSingle ? '全尺寸验收（仅 1 张竖图）' : (useSingle ? '单卡全尺寸验收' : '全尺寸验收（长文案 + 多图，模拟导出）') }}</h2>
    <div class="full-grid" :class="{ 'single-grid': useSingle }">
      <div v-for="t in renderList" :key="t.id" class="full-cell">
        <p class="name">{{ t.name }} <span class="tiny muted">{{ t.id }} · {{ t.orientation }}</span></p>
        <div class="full-wrap">
          <PostcardTemplate
            :template="t"
            :date-label="dateLabel"
            mood="JOYFUL"
            :content="renderContent"
            :images="activeImages"
            :tips="tips"
          />
        </div>
        <pre v-if="useSingle" class="debug">{{ debug }}</pre>
      </div>
    </div>

    <h2 v-if="!useSingle && !isSingle">缩略画廊（无图占位）</h2>
    <template v-if="!useSingle && !isFocus && !isSingle">
      <h3>横版（{{ landscape.length }}）</h3>
    <div class="grid grid-l">
      <div v-for="t in landscape" :key="t.id" class="cell">
        <div class="thumb">
          <PostcardTemplate :template="t" :date-label="dateLabel" mood="JOYFUL" :content="isColor ? colorContent : content" :tips="tips" preview />
        </div>
        <p class="name">{{ t.name }} <span class="tiny muted">{{ t.id }}</span></p>
      </div>
    </div>

    <h3>竖版（{{ portrait.length }}）</h3>
    <div class="grid grid-p">
      <div v-for="t in portrait" :key="t.id" class="cell">
        <div class="thumb">
          <PostcardTemplate :template="t" :date-label="dateLabel" mood="JOYFUL" :content="isColor ? colorContent : content" :tips="tips" preview />
        </div>
        <p class="name">{{ t.name }} <span class="tiny muted">{{ t.id }}</span></p>
      </div>
    </div>
    </template>
  </div>
</template>

<style scoped>
.preview-page {
  max-width: 1240px;
  margin: 0 auto;
  padding: 24px;
}

h1 { font-size: 24px; margin-bottom: 16px; }
h2 { font-size: 18px; margin: 24px 0 12px; }
h3 { font-size: 16px; margin: 16px 0 10px; }

.full-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(540px, 1fr));
  gap: 18px;
}

.full-grid.single-grid {
  grid-template-columns: 1fr;
  max-width: 760px;
  margin: 0 auto;
}

.full-cell .name { margin-bottom: 6px; }

.full-wrap {
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  padding: 12px;
  background: var(--surface);
}

.grid {
  display: grid;
  gap: 14px;
}

.grid-l { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
.grid-p { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }

.cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.thumb {
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  padding: 8px;
  background: var(--surface);
  line-height: 0;
}

.thumb :deep(.pcard) {
  width: 100%;
  font-size: 6.5px;
  margin: 0 auto;
}

.name { font-size: 13px; line-height: 1.6; }

.debug {
  margin: 6px 0 0;
  padding: 6px 8px;
  background: #f4f4f4;
  border-radius: 6px;
  font-size: 12px;
  color: #333;
  white-space: pre-wrap;
}
</style>
