<script setup lang="ts">
import { CircleAlert, RotateCw } from 'lucide-vue-next'

withDefaults(defineProps<{ message: string; compact?: boolean }>(), { compact: false })

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="error-state" :class="{ 'is-compact': compact }" role="alert">
    <span class="error-icon"><CircleAlert :size="18" :stroke-width="1.8" /></span>
    <div class="error-text">
      <p class="error-title">加载失败了</p>
      <p class="tiny muted">{{ message }}</p>
    </div>
    <button class="btn btn-sm" type="button" @click="emit('retry')">
      <RotateCw :size="14" />
      重试
    </button>
  </div>
</template>

<style scoped>
.error-state {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 22px;
  border: 1px solid #e6cdc4;
  border-radius: var(--radius-lg);
  background: var(--danger-soft);
}

.error-state.is-compact {
  padding: 14px 16px;
}

.error-icon {
  display: grid;
  place-items: center;
  color: var(--danger);
  flex: none;
}

.error-text {
  flex: 1;
  min-width: 0;
}

.error-title {
  color: #8f3a26;
  font-size: 14.5px;
}

.error-text .muted {
  color: #9c5f4b;
}
</style>
