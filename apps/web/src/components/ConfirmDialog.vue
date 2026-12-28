<script setup lang="ts">
import AppModal from './AppModal.vue'

withDefaults(
  defineProps<{
    open: boolean
    title: string
    message?: string
    confirmText?: string
    loading?: boolean
  }>(),
  { confirmText: '确认删除', loading: false },
)

const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
  <AppModal :open="open" size="md" :title="title" @close="emit('close')">
    <p class="confirm-text">{{ message }}</p>
    <template #footer>
      <button class="btn btn-ghost" type="button" :disabled="loading" @click="emit('close')">取消</button>
      <button class="btn btn-danger" type="button" :disabled="loading" @click="emit('confirm')">
        <span v-if="loading" class="spinner" />
        {{ loading ? '处理中' : confirmText }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped>
.confirm-text {
  color: var(--ink-soft);
  font-size: 14px;
}
</style>
