<script setup lang="ts">
import { computed } from 'vue'
import { Clock } from 'lucide-vue-next'
import { formatCountdown } from '../utils/countdown'

const props = withDefaults(
  defineProps<{
    /** 目标时间（ISO） */
    target: string | null | undefined
    /** 由 useNow() 提供的当前时间戳，分钟级刷新 */
    now: number
    allDay?: boolean
    showIcon?: boolean
  }>(),
  { allDay: false, showIcon: true },
)

const text = computed(() => formatCountdown(props.target, props.now, { allDay: props.allDay }))
const urgent = computed(() => {
  const diff = props.target ? new Date(props.target).getTime() - props.now : Number.NaN
  if (Number.isNaN(diff)) return false
  return diff > 0 && diff < 3 * 86_400_000
})
const passed = computed(() => {
  const target = props.target ? new Date(props.target).getTime() : Number.NaN
  return !Number.isNaN(target) && target <= props.now
})
</script>

<template>
  <span class="countdown" :class="{ 'is-urgent': urgent, 'is-passed': passed }">
    <Clock v-if="showIcon" :size="13" :stroke-width="2" />
    <span>{{ text }}</span>
  </span>
</template>

<style scoped>
.countdown {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  color: var(--ink-mute);
  white-space: nowrap;
}

.countdown.is-urgent {
  color: var(--clay-deep);
  font-weight: 500;
}

.countdown.is-passed {
  color: var(--ink-faint);
}
</style>
