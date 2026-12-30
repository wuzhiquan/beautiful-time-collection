<script setup lang="ts">
import { Inbox } from 'lucide-vue-next'
import type { Component } from 'vue'

withDefaults(
  defineProps<{
    title: string
    description?: string
    icon?: Component
    compact?: boolean
  }>(),
  { icon: () => Inbox, compact: false },
)
</script>

<template>
  <div class="empty-state" :class="{ 'is-compact': compact }">
    <span class="empty-icon">
      <component :is="icon" :size="20" :stroke-width="1.6" />
    </span>
    <div class="empty-text">
      <p class="empty-title">{{ title }}</p>
      <p v-if="description" class="tiny muted">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="empty-action">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 38px 22px;
  text-align: center;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-lg);
  background: var(--surface-soft);
}

.empty-state.is-compact {
  padding: 22px 16px;
}

.empty-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--surface-sunken);
  border: 1px solid var(--line);
  color: var(--ink-mute);
}

.empty-title {
  color: var(--ink);
  font-size: 14.5px;
}

.empty-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-width: 340px;
}

.empty-action {
  margin-top: 2px;
}
</style>
