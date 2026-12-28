<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Bold,
  Italic,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Code,
  Link,
  Minus,
  Eye,
  Pencil,
  Columns,
  Smile,
  Palette,
  Highlighter,
  Strikethrough,
  Table,
  Underline,
} from 'lucide-vue-next'
import { renderMarkdown, markdownPlainLength } from '../utils/markdown'

const props = withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    maxLength?: number
  }>(),
  { placeholder: '写点什么…支持 Markdown 语法', maxLength: 4000 },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const ta = ref<HTMLTextAreaElement | null>(null)
const mode = ref<'write' | 'preview' | 'split'>('write')

const previewHtml = computed(() => renderMarkdown(props.modelValue))
const count = computed(() => markdownPlainLength(props.modelValue))

function setVal(next: string) {
  emit('update:modelValue', next.slice(0, props.maxLength))
}

function onInput(event: Event) {
  setVal((event.target as HTMLTextAreaElement).value)
}

/** 在选区两侧包裹标记（无选区则插入占位文字） */
function surround(before: string, after = before, placeholder = '文字') {
  const el = ta.value
  if (!el) return
  const start = el.selectionStart
  const end = el.selectionEnd
  const selected = props.modelValue.slice(start, end) || placeholder
  const next = props.modelValue.slice(0, start) + before + selected + after + props.modelValue.slice(end)
  setVal(next)
  requestAnimationFrame(() => {
    el.focus()
    const s = start + before.length
    el.setSelectionRange(s, s + selected.length)
  })
}

/** 在光标处插入纯文本（表情等） */
function insertText(text: string) {
  const el = ta.value
  if (!el) return
  const start = el.selectionStart
  const end = el.selectionEnd
  const next = props.modelValue.slice(0, start) + text + props.modelValue.slice(end)
  setVal(next)
  requestAnimationFrame(() => {
    el.focus()
    const p = start + text.length
    el.setSelectionRange(p, p)
  })
}

/** 给选中每一行加前缀（标题/列表/引用） */
function linePrefix(prefix: string) {
  const el = ta.value
  if (!el) return
  const start = el.selectionStart
  const end = el.selectionEnd
  const val = props.modelValue
  const lineStart = val.lastIndexOf('\n', start - 1) + 1
  const before = val.slice(0, lineStart)
  const lines = val.slice(lineStart, end).split('\n')
  const after = val.slice(end)
  const newBlock = lines.map((line) => prefix + line).join('\n')
  setVal(before + newBlock + after)
  const delta = prefix.length * lines.length
  requestAnimationFrame(() => {
    el.focus()
    el.setSelectionRange(start + prefix.length, end + delta)
  })
}

function insertLink() {
  const el = ta.value
  if (!el) return
  const start = el.selectionStart
  const end = el.selectionEnd
  const selected = props.modelValue.slice(start, end) || '链接文字'
  const snippet = `[${selected}](https://)`
  const next = props.modelValue.slice(0, start) + snippet + props.modelValue.slice(end)
  setVal(next)
  requestAnimationFrame(() => {
    el.focus()
    const urlStart = start + selected.length + 3
    el.setSelectionRange(urlStart, urlStart + 8)
  })
}

function insertHr() {
  const el = ta.value
  if (!el) return
  const start = el.selectionStart
  const val = props.modelValue
  const lead = start > 0 && val[start - 1] !== '\n' ? '\n' : ''
  const snippet = `${lead}---\n`
  const next = val.slice(0, start) + snippet + val.slice(start)
  setVal(next)
  requestAnimationFrame(() => {
    el.focus()
    const p = start + snippet.length
    el.setSelectionRange(p, p)
  })
}

function insertTable() {
  const el = ta.value
  if (!el) return
  const start = el.selectionStart
  const val = props.modelValue
  const lead = start > 0 && val[start - 1] !== '\n' ? '\n' : ''
  const snippet = `${lead}| 表头 | 表头 |\n| --- | --- |\n| 内容 | 内容 |\n`
  const next = val.slice(0, start) + snippet + val.slice(start)
  setVal(next)
  requestAnimationFrame(() => {
    el.focus()
    const p = start + snippet.length
    el.setSelectionRange(p, p)
  })
}

/* ============================ 弹出面板：表情 / 颜色 ============================ */
type PanelKey = 'emoji' | 'color' | null
const openPanel = ref<PanelKey>(null)

function togglePanel(key: Exclude<PanelKey, null>) {
  openPanel.value = openPanel.value === key ? null : key
}

function closePanels() {
  openPanel.value = null
}

const EMOJIS = [
  '😀', '😁', '😂', '🤣', '😊', '😍', '😘', '😎',
  '🤔', '😴', '😭', '😤', '🥳', '🥰', '😇', '🙃',
  '😉', '😱', '🤗', '🤭', '🤩', '😥', '😅', '😌',
  '👍', '👏', '🙏', '💪', '🤝', '✌️', '🤟', '👌',
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💖',
  '🌸', '🌈', '☀️', '🌙', '⭐', '✨', '🔥', '🎉',
  '🎈', '🎁', '🍰', '☕', '🍜', '🍀', '🐱', '🐶',
  '🏡', '🚗', '✈️', '📷', '🎵', '📖', '💤', '🌲',
]

const TEXT_COLORS = [
  { value: '#33291f', name: '墨色' },
  { value: '#c0392b', name: '赤红' },
  { value: '#c96f4a', name: '陶橙' },
  { value: '#b8802c', name: '琥珀' },
  { value: '#5d7a5c', name: '松绿' },
  { value: '#2b6cb0', name: '湖蓝' },
  { value: '#7c5cbf', name: '堇紫' },
  { value: '#b0472f', name: '砖红' },
]

function pickColor(color: string) {
  surround(`<span style="color: ${color}">`, '</span>')
  closePanels()
}

function pickHighlight() {
  surround('<span style="background-color: #fdebb2">', '</span>', '高亮文字')
  closePanels()
}

const tools = [
  { label: '加粗', icon: Bold, run: () => surround('**') },
  { label: '斜体', icon: Italic, run: () => surround('*') },
  { label: '下划线', icon: Underline, run: () => surround('<u>', '</u>') },
  { label: '删除线', icon: Strikethrough, run: () => surround('~~') },
  { label: '标题', icon: Heading2, run: () => linePrefix('## ') },
  { label: '无序列表', icon: List, run: () => linePrefix('- ') },
  { label: '有序列表', icon: ListOrdered, run: () => linePrefix('1. ') },
  { label: '引用', icon: Quote, run: () => linePrefix('> ') },
  { label: '行内代码', icon: Code, run: () => surround('`') },
  { label: '链接', icon: Link, run: insertLink },
  { label: '表格', icon: Table, run: insertTable },
  { label: '分隔线', icon: Minus, run: insertHr },
]
</script>

<template>
  <div class="md-editor" @click="closePanels">
    <div v-if="openPanel" class="md-pop-backdrop" aria-hidden="true" @click="closePanels" />
    <div class="md-toolbar" @click.stop>
      <button
        v-for="tool in tools"
        :key="tool.label"
        type="button"
        class="md-tool"
        :title="tool.label"
        :aria-label="tool.label"
        @click="tool.run"
      >
        <component :is="tool.icon" :size="15" :stroke-width="1.9" />
      </button>

      <span class="md-sep" aria-hidden="true" />

      <!-- 表情 -->
      <div class="md-pop-wrap">
        <button
          type="button"
          class="md-tool"
          :class="{ 'is-open': openPanel === 'emoji' }"
          title="表情"
          aria-label="插入表情"
          @click="togglePanel('emoji')"
        >
          <Smile :size="15" :stroke-width="1.9" />
        </button>
        <div v-if="openPanel === 'emoji'" class="md-pop md-pop-emoji" role="menu" aria-label="选择表情">
          <button
            v-for="emoji in EMOJIS"
            :key="emoji"
            type="button"
            class="md-emoji"
            @click="insertText(emoji); closePanels()"
          >
            {{ emoji }}
          </button>
        </div>
      </div>

      <!-- 文字颜色 -->
      <div class="md-pop-wrap">
        <button
          type="button"
          class="md-tool"
          :class="{ 'is-open': openPanel === 'color' }"
          title="文字颜色"
          aria-label="文字颜色"
          @click="togglePanel('color')"
        >
          <Palette :size="15" :stroke-width="1.9" />
        </button>
        <div v-if="openPanel === 'color'" class="md-pop md-pop-color" role="menu" aria-label="选择颜色">
          <button
            v-for="color in TEXT_COLORS"
            :key="color.value"
            type="button"
            class="md-color"
            :title="color.name"
            @click="pickColor(color.value)"
          >
            <span class="md-color-dot" :style="{ background: color.value }" />
            <span>{{ color.name }}</span>
          </button>
          <button type="button" class="md-color md-color-highlight" @click="pickHighlight">
            <Highlighter :size="13" :stroke-width="1.9" />
            <span>高亮</span>
          </button>
        </div>
      </div>

      <span class="md-spacer" />

      <div class="md-mode" role="group" aria-label="编辑模式">
        <button type="button" :class="{ active: mode === 'write' }" @click="mode = 'write'">
          <Pencil :size="13" :stroke-width="1.9" /> 编写
        </button>
        <button type="button" :class="{ active: mode === 'split' }" @click="mode = 'split'">
          <Columns :size="13" :stroke-width="1.9" /> 分屏
        </button>
        <button type="button" :class="{ active: mode === 'preview' }" @click="mode = 'preview'">
          <Eye :size="13" :stroke-width="1.9" /> 预览
        </button>
      </div>
    </div>

    <div class="md-body-wrap" :class="`is-${mode}`">
      <textarea
        v-show="mode !== 'preview'"
        ref="ta"
        class="md-input"
        :value="modelValue"
        :placeholder="placeholder"
        spellcheck="false"
        @input="onInput"
      />
      <div
        v-show="mode !== 'write'"
        class="md-preview md-body"
        v-html="previewHtml"
      />
    </div>

    <div class="md-foot">
      <span class="tiny muted">支持 Markdown 富文本 · 导出明信片时保留文字颜色、高亮与表情</span>
      <span class="tiny muted" :class="{ danger: count > maxLength }">{{ count }} / {{ maxLength }}</span>
    </div>
  </div>
</template>

<style scoped>
.md-editor {
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--surface);
  overflow: visible;
}

.md-editor:focus-within {
  border-color: var(--clay);
  box-shadow: var(--clay-ring);
}

.md-toolbar {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
  padding: 6px 8px;
  background: var(--surface-soft);
  border-bottom: 1px solid var(--line);
  border-radius: var(--radius) var(--radius) 0 0;
  position: relative;
  z-index: 5;
}

.md-tool {
  display: inline-grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-soft);
  cursor: pointer;
  transition:
    background-color 0.15s var(--ease),
    color 0.15s var(--ease);
}

.md-tool:hover,
.md-tool.is-open {
  background: var(--surface-sunken);
  color: var(--clay-deep);
}

.md-sep {
  width: 1px;
  height: 18px;
  background: var(--line-strong);
  margin: 0 3px;
}

/* 点击空白处关闭表情 / 颜色面板（层级低于工具栏，弹层仍在工具栏内） */
.md-pop-backdrop {
  position: fixed;
  inset: 0;
  z-index: 4;
  background: transparent;
}

/* ---------- 弹出面板 ---------- */
.md-pop-wrap {
  position: relative;
}

.md-pop {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 30;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  box-shadow: var(--shadow-md);
}

.md-pop-emoji {
  width: 248px;
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 2px;
  max-height: 220px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.md-emoji {
  min-width: 0;
  border: none;
  background: transparent;
  font-size: 18px;
  line-height: 1;
  padding: 4px 0;
  border-radius: 7px;
  cursor: pointer;
  transition: background-color 0.14s var(--ease);
}

.md-emoji:hover {
  background: var(--surface-sunken);
}

.md-pop-color {
  width: 168px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}

.md-color {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: none;
  background: transparent;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 12.5px;
  color: var(--ink);
  cursor: pointer;
  transition: background-color 0.14s var(--ease);
}

.md-color:hover {
  background: var(--surface-sunken);
}

.md-color-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
}

.md-color-highlight {
  grid-column: 1 / -1;
  color: var(--ink-soft);
}

.md-spacer {
  flex: 1 1 auto;
}

.md-mode {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 999px;
  overflow: hidden;
  background: var(--surface);
}

.md-mode button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--ink-soft);
  font-size: 12.5px;
  padding: 5px 10px;
  cursor: pointer;
  transition:
    background-color 0.15s var(--ease),
    color 0.15s var(--ease);
}

.md-mode button + button {
  border-left: 1px solid var(--line);
}

.md-mode button.active {
  background: var(--clay);
  color: #fff8f2;
}

.md-body-wrap {
  display: grid;
  min-height: 188px;
}

.md-body-wrap.is-split {
  grid-template-columns: 1fr 1fr;
}

.md-body-wrap.is-split .md-preview {
  border-left: 1px solid var(--line);
}

.md-input {
  width: 100%;
  min-height: 188px;
  max-height: 460px;
  padding: 13px 14px;
  border: none;
  border-radius: 0;
  background: var(--surface);
  color: var(--ink);
  font-family: 'SFMono-Regular', 'JetBrains Mono', Consolas, 'Liberation Mono', monospace;
  font-size: 13.5px;
  line-height: 1.7;
  resize: vertical;
}

.md-input:focus {
  outline: none;
  box-shadow: none;
}

.md-preview {
  padding: 13px 14px;
  overflow-y: auto;
  max-height: 460px;
  background: var(--surface);
}

.md-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  border-top: 1px solid var(--line);
  background: var(--surface-soft);
  border-radius: 0 0 var(--radius) var(--radius);
}

.md-foot .danger {
  color: var(--danger);
}

.md-foot > .tiny:first-child {
  flex: 1 1 auto;
  min-width: 0;
}

.md-foot > .tiny:last-child {
  flex: none;
}

@media (max-width: 640px) {
  .md-toolbar {
    gap: 2px;
    padding: 6px;
  }

  /* 加大工具栏触控目标 */
  .md-tool {
    width: 34px;
    height: 34px;
  }

  .md-sep {
    margin: 0 2px;
  }

  .md-spacer {
    display: none;
  }

  /* 编写 / 分屏 / 预览 独占一行，三等分铺满 */
  .md-mode {
    flex: 1 1 100%;
    display: flex;
    margin-top: 2px;
  }

  .md-mode button {
    flex: 1 1 0;
    justify-content: center;
    padding: 8px 6px;
    font-size: 13px;
  }

  .md-input {
    font-size: 16px; /* 防止 iOS 聚焦时放大页面 */
    min-height: 170px;
  }

  .md-body-wrap {
    min-height: 170px;
  }

  .md-preview {
    min-height: 170px;
  }

  .md-foot {
    gap: 8px;
    padding: 6px 10px;
    line-height: 1.45;
  }

  /* 窄屏弹层改为底部浮层，避免从工具栏展开时超出视口 */
  .md-pop {
    position: fixed;
    top: auto;
    left: 50%;
    right: auto;
    bottom: calc(18px + env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 70;
    box-shadow: var(--shadow-lg);
  }

  .md-pop-emoji {
    width: min(304px, calc(100vw - 24px));
    max-height: min(236px, 36dvh);
    padding: 10px 8px;
  }

  .md-emoji {
    font-size: 19px;
    padding: 5px 0;
  }

  .md-pop-color {
    width: min(272px, calc(100vw - 24px));
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    padding: 10px;
  }

  .md-color {
    padding: 8px 8px;
    justify-content: flex-start;
  }

  .md-body-wrap.is-split {
    grid-template-columns: 1fr;
  }

  .md-body-wrap.is-split .md-preview {
    border-left: none;
    border-top: 1px solid var(--line);
  }
}

@media (max-width: 360px) {
  .md-tool {
    width: 32px;
    height: 32px;
  }

  .md-mode button {
    padding: 8px 4px;
    font-size: 12.5px;
  }
}
</style>
