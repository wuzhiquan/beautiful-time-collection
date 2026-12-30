<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { EntryImageDto, LifeEntryDto, Mood } from '@timebook/shared'
import { ImagePlus, CircleAlert, X } from 'lucide-vue-next'
import AppModal from './AppModal.vue'
import FormField from './FormField.vue'
import MarkdownEditor from './MarkdownEditor.vue'
import { entriesApi, buildEntryForm } from '../api/entries'
import { ApiError } from '../api/client'
import { MOOD_LIST } from '../utils/mood'
import { isoToDatetimeLocal, toDatetimeLocal, fromDatetimeLocal } from '../utils/date'
import {
  MAX_IMAGES,
  fileSizeText,
  parseTags,
  validateImageFile,
} from '../utils/validate'

const props = withDefaults(
  defineProps<{
    open: boolean
    entry?: LifeEntryDto | null
  }>(),
  { entry: null },
)

const emit = defineEmits<{ close: []; saved: [entry: LifeEntryDto, mode: 'create' | 'update'] }>()

const isEdit = computed(() => !!props.entry?.id)

const content = ref('')
const mood = ref<Mood>('NEUTRAL')
const tagInput = ref('')
const tags = ref<string[]>([])
const occurredAt = ref('')
const keptImageIds = ref<string[]>([])
const keptImages = ref<EntryImageDto[]>([])
const files = ref<File[]>([])
const previews = ref<Record<string, string>>({})
/** 已存在图片的预览 objectURL，按 image.id 索引（与 EntryImageGrid 同样走认证 blob 拉取） */
const keptUrls = ref<Record<string, string>>({})

const errors = ref<Record<string, string>>({})
const formError = ref('')
const submitting = ref(false)

const previewUrls: string[] = []

function fileKey(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}`
}

function resetForm() {
  const entry = props.entry
  content.value = entry?.content ?? ''
  mood.value = (entry?.mood as Mood) ?? 'NEUTRAL'
  tags.value = entry?.tags ? [...entry.tags] : []
  tagInput.value = ''
  occurredAt.value = entry?.occurredAt
    ? isoToDatetimeLocal(entry.occurredAt)
    : toDatetimeLocal(new Date())
  keptImages.value = entry?.images ? [...entry.images] : []
  keptImageIds.value = entry?.images ? entry.images.map((image) => image.id) : []
  files.value = []
  releaseAll()
  errors.value = {}
  formError.value = ''
  if (keptImages.value.length) loadKeptImages(keptImages.value)
}

function revokeKeptUrls() {
  for (const url of Object.values(keptUrls.value)) URL.revokeObjectURL(url)
  keptUrls.value = {}
}

function releasePreviews() {
  for (const url of previewUrls) URL.revokeObjectURL(url)
  previewUrls.length = 0
  previews.value = {}
}

function releaseAll() {
  releasePreviews()
  revokeKeptUrls()
}

/** 拉取已存在图片的二进制并生成本地预览 URL（接口需认证，故走 blob 而非直接 <img src>） */
async function loadKeptImages(images: EntryImageDto[]) {
  const next: Record<string, string> = {}
  await Promise.all(
    images.map(async (image) => {
      try {
        const blob = await entriesApi.imageBlob(image.id)
        next[image.id] = URL.createObjectURL(blob)
      } catch {
        /* 单张失败不影响其余，仅回退为文件名展示 */
      }
    }),
  )
  if (!props.open) {
    for (const url of Object.values(next)) URL.revokeObjectURL(url)
    return
  }
  keptUrls.value = next
}

watch(() => props.open, (open) => { if (open) resetForm() })

onBeforeUnmount(releaseAll)

const mdFile = ref<HTMLInputElement | null>(null)

function triggerImport() {
  mdFile.value?.click()
}

async function onImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    content.value = text.slice(0, 4000)
    errors.value = { ...errors.value, content: '' }
  } catch {
    formError.value = '读取 Markdown 文件失败'
  } finally {
    input.value = ''
  }
}

const totalImages = computed(() => keptImageIds.value.length + files.value.length)
const canAddMore = computed(() => totalImages.value < MAX_IMAGES)

function addTags(raw: string) {
  const parsed = parseTags(raw)
  if (!parsed.length) return
  const merged = Array.from(new Set([...tags.value, ...parsed])).slice(0, 12)
  tags.value = merged
  tagInput.value = ''
}

function onTagKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
    event.preventDefault()
    addTags(tagInput.value)
  } else if (event.key === 'Backspace' && !tagInput.value && tags.value.length) {
    tags.value = tags.value.slice(0, -1)
  }
}

function removeTag(tag: string) {
  tags.value = tags.value.filter((item) => item !== tag)
}

function pickFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  input.value = ''

  const errorList: string[] = []
  for (const file of picked) {
    if (!canAddMore.value) {
      errorList.push(`最多只能上传 ${MAX_IMAGES} 张图片`)
      break
    }
    const invalid = validateImageFile(file)
    if (invalid) {
      errorList.push(invalid)
      continue
    }
    const key = fileKey(file)
    if (files.value.some((item) => fileKey(item) === key)) continue
    files.value = [...files.value, file]
    const url = URL.createObjectURL(file)
    previewUrls.push(url)
    previews.value = { ...previews.value, [key]: url }
  }
  errors.value = { ...errors.value, images: errorList.join('；') || '' }
}

function removeFile(file: File) {
  const key = fileKey(file)
  const url = previews.value[key]
  if (url) {
    URL.revokeObjectURL(url)
    const index = previewUrls.indexOf(url)
    if (index >= 0) previewUrls.splice(index, 1)
  }
  const next = { ...previews.value }
  delete next[key]
  previews.value = next
  files.value = files.value.filter((item) => fileKey(item) !== key)
}

function removeKeptImage(image: EntryImageDto) {
  const url = keptUrls.value[image.id]
  if (url) {
    URL.revokeObjectURL(url)
    const next = { ...keptUrls.value }
    delete next[image.id]
    keptUrls.value = next
  }
  keptImages.value = keptImages.value.filter((item) => item.id !== image.id)
  keptImageIds.value = keptImageIds.value.filter((id) => id !== image.id)
}

function validate(): boolean {
  const next: Record<string, string> = {}
  if (!content.value.trim()) next.content = '写点什么吧，哪怕一句话'
  else if (content.value.trim().length > 4000) next.content = '内容太长了（4000 字以内）'

  const iso = fromDatetimeLocal(occurredAt.value)
  if (!occurredAt.value) next.occurredAt = '请选择记录时间'
  else if (!iso) next.occurredAt = '时间格式不太对'

  if (totalImages.value > MAX_IMAGES) next.images = `最多只能上传 ${MAX_IMAGES} 张图片`

  errors.value = next
  return Object.keys(next).length === 0
}

async function submit() {
  if (submitting.value) return
  formError.value = ''
  if (!validate()) return

  const iso = fromDatetimeLocal(occurredAt.value)
  if (!iso) return

  submitting.value = true
  try {
    const form = buildEntryForm({
      content: content.value.trim(),
      mood: mood.value,
      tags: tags.value,
      occurredAt: iso,
      images: files.value,
      keepImageIds: isEdit.value ? keptImageIds.value : undefined,
    })
    const saved = isEdit.value
      ? await entriesApi.update(props.entry!.id, form)
      : await entriesApi.create(form)
    emit('saved', saved, isEdit.value ? 'update' : 'create')
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : '保存失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AppModal
    :open="open"
    size="lg"
    fullscreen-on-mobile
    :title="isEdit ? '编辑记录' : '新增记录'"
    :subtitle="isEdit ? '改完记得保存' : '把此刻的心情和画面留下来'"
    @close="emit('close')"
  >
    <form class="entry-form" novalidate @submit.prevent="submit">
      <p v-if="formError" class="form-banner" role="alert">
        <CircleAlert :size="14" />
        <span>{{ formError }}</span>
      </p>

      <FormField label="记录内容" required input-id="entry-content" :error="errors.content">
        <MarkdownEditor v-model="content" :max-length="4000" />
        <div class="md-import-row">
          <button type="button" class="link-btn" @click="triggerImport">导入 .md 文件</button>
          <input ref="mdFile" type="file" accept=".md,text/markdown" hidden @change="onImportFile" />
        </div>
      </FormField>

      <div class="mood-picker">
        <p class="field-label">此刻心情</p>
        <div class="mood-options">
          <button
            v-for="option in MOOD_LIST"
            :key="option.value"
            type="button"
            class="mood-option"
            :class="{ 'is-active': mood === option.value }"
            :style="
              mood === option.value
                ? { background: option.soft, borderColor: option.border, color: option.color }
                : undefined
            "
            @click="mood = option.value"
          >
            <component :is="option.icon" :size="15" :stroke-width="1.9" />
            <span>{{ option.label }}</span>
          </button>
        </div>
      </div>

      <FormField label="记录时间" required input-id="entry-time" :error="errors.occurredAt">
        <input
          id="entry-time"
          v-model="occurredAt"
          class="input"
          type="datetime-local"
          :aria-invalid="!!errors.occurredAt"
          @input="errors.occurredAt = ''"
        />
      </FormField>

      <FormField label="标签" input-id="entry-tags" hint="回车或逗号分隔，最多 12 个">
        <input
          id="entry-tags"
          v-model="tagInput"
          class="input"
          type="text"
          placeholder="例如：散步、家人、咖啡"
          @keydown="onTagKeydown"
          @blur="addTags(tagInput)"
        />
      </FormField>

      <div v-if="tags.length" class="tag-row">
        <span v-for="tag in tags" :key="tag" class="tag-chip">
          #{{ tag }}
          <button type="button" aria-label="移除标签" @click="removeTag(tag)"><X :size="11" /></button>
        </span>
      </div>

      <div class="image-section">
        <div class="image-head">
          <p class="field-label">图片</p>
          <span class="tiny muted">{{ totalImages }} / {{ MAX_IMAGES }} · 单张不超过 5MB</span>
        </div>

        <div class="image-board">
          <div v-for="image in keptImages" :key="`keep-${image.id}`" class="thumb">
            <img v-if="keptUrls[image.id]" :src="keptUrls[image.id]" :alt="image.originalName" />
            <span class="thumb-name tiny">{{ image.originalName }}</span>
            <button type="button" class="thumb-remove" aria-label="移除这张图片" @click="removeKeptImage(image)">
              <X :size="12" />
            </button>
          </div>

          <div v-for="file in files" :key="`new-${fileKey(file)}`" class="thumb is-new">
            <img v-if="previews[fileKey(file)]" :src="previews[fileKey(file)]" :alt="file.name" />
            <span class="thumb-name tiny">{{ fileSizeText(file.size) }}</span>
            <button type="button" class="thumb-remove" aria-label="移除这张图片" @click="removeFile(file)">
              <X :size="12" />
            </button>
          </div>

          <label v-if="canAddMore" class="thumb add">
            <ImagePlus :size="18" />
            <span class="tiny">添加</span>
            <input type="file" accept="image/*" multiple hidden @change="pickFiles" />
          </label>
        </div>

        <p v-if="errors.images" class="field-error" role="alert">{{ errors.images }}</p>
      </div>
    </form>

    <template #footer>
      <button class="btn btn-ghost" type="button" :disabled="submitting" @click="emit('close')">取消</button>
      <button class="btn btn-primary" type="button" :disabled="submitting" @click="submit">
        <span v-if="submitting" class="spinner" />
        {{ submitting ? '保存中' : '保存记录' }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped>
.entry-form {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.form-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 13px;
  border-radius: var(--radius);
  border: 1px solid #e6cdc4;
  background: var(--danger-soft);
  color: #8f3a26;
  font-size: 13.5px;
}

.mood-picker {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.mood-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mood-option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-soft);
  font-size: 13.5px;
  cursor: pointer;
  transition:
    transform 0.16s var(--ease),
    background-color 0.16s var(--ease),
    border-color 0.16s var(--ease),
    color 0.16s var(--ease);
}

.mood-option:hover {
  border-color: var(--clay);
}

.mood-option:active {
  transform: scale(0.96);
}

.mood-option.is-active {
  font-weight: 500;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: -8px;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--surface-sunken);
  border: 1px solid var(--line);
  color: var(--ink-soft);
  font-size: 12.5px;
}

.tag-chip button {
  display: inline-flex;
  border: none;
  background: none;
  padding: 0;
  color: var(--ink-faint);
  cursor: pointer;
}

.tag-chip button:hover {
  color: var(--danger);
}

.image-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.image-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.image-board {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
}

.thumb {
  position: relative;
  width: 84px;
  height: 84px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--surface-sunken);
  overflow: hidden;
  display: grid;
  place-items: center;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb-name {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 2px 5px;
  background: rgba(51, 41, 31, 0.62);
  color: #fff8f2;
  font-size: 10.5px;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.thumb.is-new {
  border-color: var(--clay);
}

.thumb-remove {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: none;
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  transition: transform 0.16s var(--ease);
}

.thumb-remove:active {
  transform: scale(0.9);
}

.thumb.add {
  border-style: dashed;
  border-color: var(--line-strong);
  color: var(--ink-mute);
  gap: 3px;
  cursor: pointer;
  transition:
    transform 0.16s var(--ease),
    border-color 0.16s var(--ease),
    color 0.16s var(--ease);
}

.thumb.add:hover {
  border-color: var(--clay);
  color: var(--clay-deep);
}

.thumb.add:active {
  transform: scale(0.96);
}

.md-import-row {
  margin-top: 7px;
}

.link-btn {
  display: inline-flex;
  align-items: center;
  border: none;
  background: none;
  padding: 0;
  color: var(--clay);
  font-size: 12.5px;
  cursor: pointer;
}

.link-btn:hover {
  color: var(--clay-deep);
  text-decoration: underline;
}

@media (max-width: 640px) {
  .entry-form {
    gap: 14px;
  }

  .mood-options {
    gap: 7px;
  }

  .mood-option {
    padding: 8px 13px;
  }

  .tag-chip {
    padding: 6px 10px;
  }

  .tag-chip button {
    padding: 4px;
    margin: -4px;
  }

  .thumb {
    width: 78px;
    height: 78px;
  }

  .thumb-remove {
    width: 28px;
    height: 28px;
    top: 2px;
    right: 2px;
  }

  .link-btn {
    padding: 6px 0;
    font-size: 13.5px;
  }
}
</style>
