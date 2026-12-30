<script setup lang="ts">
import { Check, CircleAlert, Info } from 'lucide-vue-next'
import { useUiStore } from '../stores/ui'
import type { ToastTone } from '../stores/ui'

const ui = useUiStore()

function iconFor(tone: ToastTone) {
  if (tone === 'success') return Check
  if (tone === 'error') return CircleAlert
  return Info
}
</script>

<template>
  <Teleport to="body">
    <TransitionGroup name="toast" tag="div" class="toast-host">
      <div
        v-for="toast in ui.toasts"
        :key="toast.id"
        class="toast"
        :class="`is-${toast.tone}`"
        role="status"
        @click="ui.dismiss(toast.id)"
      >
        <component :is="iconFor(toast.tone)" :size="15" :stroke-width="2" />
        <span>{{ toast.text }}</span>
      </div>
    </TransitionGroup>
  </Teleport>
</template>

<style scoped>
.toast-host {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 90;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
}

.toast {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 320px;
  padding: 9px 15px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  box-shadow: var(--shadow-md);
  color: var(--ink);
  font-size: 13.5px;
  cursor: pointer;
  transition: transform 0.18s var(--ease);
}

.toast:hover {
  transform: scale(0.985);
}

.toast.is-success {
  border-color: #c6d8c3;
  background: #eef4ec;
  color: #4d6b4c;
}

.toast.is-error {
  border-color: #e6cdc4;
  background: var(--danger-soft);
  color: #8f3a26;
}

.toast.is-info {
  background: var(--surface-soft);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.24s var(--ease),
    transform 0.24s var(--ease);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.97);
}

@media (max-width: 640px) {
  .toast-host {
    right: 12px;
    left: 12px;
    bottom: calc(82px + env(safe-area-inset-bottom));
    align-items: stretch;
  }
  .toast {
    max-width: none;
    justify-content: flex-start;
    align-items: flex-start;
    padding: 11px 14px;
    border-radius: 14px;
    font-size: 13.5px;
    line-height: 1.5;
    text-align: left;
    box-shadow: var(--shadow-lg);
  }
  .toast > :deep(svg) {
    flex: none;
    margin-top: 2px;
  }
}
</style>
