<script setup lang="ts">
import { computed } from 'vue'
import type { Component } from 'vue'
import { moodMeta } from '../utils/mood'

const props = withDefaults(
  defineProps<{
    mood: string | null | undefined
    showLabel?: boolean
    size?: 'sm' | 'md'
  }>(),
  { showLabel: true, size: 'md' },
)

const meta = computed(() => moodMeta(props.mood))
const iconSize = computed(() => (props.size === 'sm' ? 13 : 15))
</script>

<template>
  <span
    class="mood-badge"
    :class="`is-${size}`"
    :style="{ color: meta.color, background: meta.soft, borderColor: meta.border }"
  >
    <component :is="meta.icon as Component" :size="iconSize" :stroke-width="2" />
    <span v-if="showLabel">{{ meta.label }}</span>
  </span>
</template>

<style scoped>
.mood-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 12.5px;
  line-height: 1.6;
  white-space: nowrap;
}

.mood-badge.is-sm {
  padding: 2px 8px;
  font-size: 11.5px;
}
</style>
