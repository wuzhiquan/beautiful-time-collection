<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { EventPriority, ImportantEventDto } from '@timebook/shared'
import { CircleAlert } from 'lucide-vue-next'
import AppModal from './AppModal.vue'
import FormField from './FormField.vue'
import { eventsApi } from '../api/events'
import { ApiError } from '../api/client'
import { PRIORITY_LIST, EVENT_CATEGORIES } from '../utils/event'
import { isoToDatetimeLocal, toDatetimeLocal, fromDatetimeLocal } from '../utils/date'

const props = withDefaults(
  defineProps<{
    open: boolean
    event?: ImportantEventDto | null
    /** 新增时默认落在哪一天 */
    defaultDate?: Date | null
  }>(),
  { event: null, defaultDate: null },
)

const emit = defineEmits<{ close: []; saved: [event: ImportantEventDto, mode: 'create' | 'update'] }>()

const isEdit = computed(() => !!props.event?.id)

const title = ref('')
const eventAt = ref('')
const allDay = ref(false)
const category = ref('')
const priority = ref<EventPriority>('MEDIUM')
const notes = ref('')

const errors = ref<Record<string, string>>({})
const formError = ref('')
const submitting = ref(false)

function baseDate(): Date {
  if (props.event?.eventAt) {
    const parsed = new Date(props.event.eventAt)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  if (props.defaultDate) return props.defaultDate
  const now = new Date()
  now.setHours(9, 0, 0, 0)
  return now
}

function resetForm() {
  const event = props.event
  title.value = event?.title ?? ''
  eventAt.value = event?.eventAt ? isoToDatetimeLocal(event.eventAt) : toDatetimeLocal(baseDate())
  allDay.value = event?.allDay ?? false
  category.value = event?.category ?? ''
  priority.value = (event?.priority as EventPriority) ?? 'MEDIUM'
  notes.value = event?.notes ?? ''
  errors.value = {}
  formError.value = ''
}

watch(() => props.open, (open) => { if (open) resetForm() })

function validate(): boolean {
  const next: Record<string, string> = {}
  if (!title.value.trim()) next.title = '给这个日子起个名字'
  else if (title.value.trim().length > 60) next.title = '标题不要太长（60 字以内）'
  if (!eventAt.value) next.eventAt = '请选择日期时间'
  else if (!fromDatetimeLocal(eventAt.value)) next.eventAt = '时间格式不太对'
  errors.value = next
  return Object.keys(next).length === 0
}

async function submit() {
  if (submitting.value) return
  formError.value = ''
  if (!validate()) return

  const iso = fromDatetimeLocal(eventAt.value)
  if (!iso) return

  submitting.value = true
  try {
    const payload = {
      title: title.value.trim(),
      eventAt: iso,
      allDay: allDay.value,
      category: category.value.trim() || '其他',
      priority: priority.value,
      notes: notes.value.trim() || null,
    }
    const saved = isEdit.value
      ? await eventsApi.update(props.event!.id, payload)
      : await eventsApi.create(payload)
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
    size="md"
    fullscreen-on-mobile
    :title="isEdit ? '编辑日子' : '添加重要日子'"
    :subtitle="isEdit ? '调整一下时间与备注' : '生日、纪念日、或者一次出发'"
    @close="emit('close')"
  >
    <form class="event-form" novalidate @submit.prevent="submit">
      <p v-if="formError" class="form-banner" role="alert">
        <CircleAlert :size="14" />
        <span>{{ formError }}</span>
      </p>

      <FormField label="标题" required input-id="event-title" :error="errors.title">
        <input
          id="event-title"
          v-model="title"
          class="input"
          type="text"
          placeholder="例如：妈妈的生日"
          :aria-invalid="!!errors.title"
          @input="errors.title = ''"
        />
      </FormField>

      <FormField label="日期时间" required input-id="event-at" :error="errors.eventAt">
        <input
          id="event-at"
          v-model="eventAt"
          class="input"
          type="datetime-local"
          :aria-invalid="!!errors.eventAt"
          @input="errors.eventAt = ''"
        />
      </FormField>

      <label class="check-row">
        <input v-model="allDay" type="checkbox" />
        <span>整天（不显示具体时间）</span>
      </label>

      <FormField label="分类" input-id="event-category" hint="可自定义，也可以从预设里选">
        <input
          id="event-category"
          v-model="category"
          class="input"
          type="text"
          list="event-category-options"
          placeholder="例如：纪念日"
        />
        <datalist id="event-category-options">
          <option v-for="item in EVENT_CATEGORIES" :key="item" :value="item" />
        </datalist>
      </FormField>

      <div class="priority-picker">
        <p class="field-label">优先级</p>
        <div class="priority-options">
          <button
            v-for="option in PRIORITY_LIST"
            :key="option.value"
            type="button"
            class="mood-option"
            :class="{ 'is-active': priority === option.value }"
            :style="
              priority === option.value
                ? { background: option.soft, borderColor: option.border, color: option.color }
                : undefined
            "
            @click="priority = option.value"
          >
            <span class="dot" :style="{ background: option.color }" />
            <span>{{ option.label }}</span>
          </button>
        </div>
      </div>

      <FormField label="备注" input-id="event-notes" hint="可以写下要准备的东西">
        <textarea
          id="event-notes"
          v-model="notes"
          class="textarea"
          rows="3"
          placeholder="想记下的细节"
        />
      </FormField>
    </form>

    <template #footer>
      <button class="btn btn-ghost" type="button" :disabled="submitting" @click="emit('close')">取消</button>
      <button class="btn btn-primary" type="button" :disabled="submitting" @click="submit">
        <span v-if="submitting" class="spinner" />
        {{ submitting ? '保存中' : '保存' }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped>
.event-form {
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

.check-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  color: var(--ink-soft);
  cursor: pointer;
}

.check-row input {
  width: 15px;
  height: 15px;
  accent-color: var(--clay);
}

.priority-picker {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.priority-options {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.mood-option {
  display: inline-flex;
  align-items: center;
  gap: 7px;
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

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

@media (max-width: 640px) {
  .event-form {
    gap: 14px;
  }

  .check-row {
    padding: 6px 0;
    font-size: 14px;
  }

  .check-row input {
    width: 20px;
    height: 20px;
    flex: none;
  }

  .mood-option {
    padding: 8px 14px;
  }
}
</style>
