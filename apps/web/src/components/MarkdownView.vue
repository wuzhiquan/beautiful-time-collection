<script setup lang="ts">
import { computed } from 'vue'
import { renderMarkdown } from '../utils/markdown'

const props = withDefaults(
  defineProps<{
    source: string
    /** 渲染失败时是否回退为纯文本 */
    fallback?: boolean
  }>(),
  { fallback: true },
)

const html = computed(() => renderMarkdown(props.source))
</script>

<template>
  <div class="md-body" v-html="html" />
</template>
