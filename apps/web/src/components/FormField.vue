<script setup lang="ts">
import { CircleAlert } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    label: string
    error?: string
    hint?: string
    required?: boolean
    inputId?: string
  }>(),
  { required: false },
)
</script>

<template>
  <div class="field">
    <label class="field-label" :for="inputId">
      {{ label }}
      <span v-if="required" class="req" aria-hidden="true">*</span>
    </label>

    <slot />

    <p v-if="error" class="field-error" role="alert">
      <CircleAlert :size="13" :stroke-width="2" />
      <span>{{ error }}</span>
    </p>
    <p v-else-if="hint" class="field-hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.req {
  color: var(--clay);
  margin-left: 2px;
}

.field-label {
  cursor: pointer;
}
</style>
