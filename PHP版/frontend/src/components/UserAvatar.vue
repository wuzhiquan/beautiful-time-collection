<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    name: string
    src?: string | null
    size?: number
  }>(),
  { src: null, size: 40 },
)

const initial = computed(() => (props.name || '时').trim().slice(0, 1) || '时')
const dimension = computed(() => `${props.size}px`)
const fontPx = computed(() => Math.round(props.size * 0.42))
</script>

<template>
  <span class="avatar" :style="{ width: dimension, height: dimension }" aria-hidden="true">
    <img v-if="src" :src="src" :alt="`${name} 的头像`" />
    <span v-else class="avatar-initial" :style="{ fontSize: `${fontPx}px` }">{{ initial }}</span>
  </span>
</template>

<style scoped>
.avatar {
  display: grid;
  place-items: center;
  flex: none;
  border-radius: 50%;
  overflow: hidden;
  background: var(--clay);
  color: #fff8f2;
  font-family: var(--font-display);
  box-shadow: inset 0 0 0 1px rgba(255, 248, 242, 0.18);
}

.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-initial {
  line-height: 1;
  user-select: none;
}
</style>
