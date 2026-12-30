<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    subtitle?: string
    size?: 'md' | 'lg'
    closeOnBackdrop?: boolean
    /** 小屏（≤640px）下以全屏页面方式展示，适合内容较长的表单 */
    fullscreenOnMobile?: boolean
  }>(),
  { size: 'md', closeOnBackdrop: true, fullscreenOnMobile: false },
)

const emit = defineEmits<{ close: [] }>()

const card = ref<HTMLElement | null>(null)
let previousOverflow = ''

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) emit('close')
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = previousOverflow
})

watch(
  () => props.open,
  (open) => {
    if (open) {
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      requestAnimationFrame(() => card.value?.focus())
    } else {
      document.body.style.overflow = previousOverflow
    }
  },
)

const labelledBy = computed(() => (props.title ? 'modal-title' : undefined))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="modal-root">
        <div class="modal-backdrop" @click="closeOnBackdrop && emit('close')" />
        <div
          ref="card"
          class="modal-card"
          :class="[`is-${size}`, { 'is-fullscreen-mobile': fullscreenOnMobile }]"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="labelledBy"
          tabindex="-1"
        >
          <header class="modal-head">
            <div class="modal-heading">
              <h3 v-if="title" id="modal-title">{{ title }}</h3>
              <p v-if="subtitle" class="tiny muted">{{ subtitle }}</p>
            </div>
            <button class="btn btn-ghost btn-icon" type="button" aria-label="关闭" @click="emit('close')">
              <X :size="17" />
            </button>
          </header>

          <div class="modal-body">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="modal-foot">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-root {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 18px;
}

.modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(60, 44, 30, 0.34);
  backdrop-filter: blur(2px);
}

.modal-card {
  position: relative;
  width: 100%;
  max-height: min(88vh, 860px);
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-lg);
  animation: pop 0.24s var(--ease);
}

.modal-card.is-md {
  max-width: 520px;
}
.modal-card.is-lg {
  max-width: 720px;
}

@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 12px;
}

.modal-heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.modal-heading h3 {
  font-size: 18px;
}

.modal-body {
  padding: 4px 20px 18px;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 20px 18px;
  border-top: 1px solid var(--line-soft);
}

@media (max-width: 640px) {
  .modal-root {
    align-items: flex-end;
    padding: 0;
  }

  .modal-card {
    max-width: none;
    max-height: 92vh;
    max-height: 92dvh;
    border-radius: 22px 22px 0 0;
  }

  /* 长表单：全屏展示，给输入区和软键盘留足空间 */
  .modal-card.is-fullscreen-mobile {
    height: 100vh;
    height: 100dvh;
    max-height: 100dvh;
    border: none;
    border-radius: 0;
  }

  .modal-card.is-fullscreen-mobile .modal-head {
    padding-top: calc(14px + env(safe-area-inset-top));
  }

  .modal-head {
    padding: 14px 16px 10px;
    gap: 10px;
  }

  .modal-heading {
    min-width: 0;
  }

  .modal-head .btn-icon {
    width: 38px;
    height: 38px;
  }

  .modal-body {
    padding: 4px 16px 14px;
  }

  .modal-foot {
    gap: 10px;
    padding: 12px 16px calc(14px + env(safe-area-inset-bottom));
  }

  /* 底部操作按钮等宽，方便拇指点击 */
  .modal-foot > :deep(.btn) {
    flex: 1 1 0;
    padding-top: 11px;
    padding-bottom: 11px;
  }
}
</style>
