<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { X, ChevronLeft, ChevronRight } from 'lucide-vue-next'

export interface LightboxImage {
  url: string
  name: string
}

const props = withDefaults(
  defineProps<{
    images: LightboxImage[]
    index: number | null
  }>(),
  { images: () => [], index: null },
)

const emit = defineEmits<{ close: []; 'update:index': [index: number] }>()

const isOpen = computed(
  () => props.index !== null && props.index >= 0 && props.index < props.images.length,
)

const current = computed<LightboxImage | null>(() =>
  props.index === null ? null : props.images[props.index] ?? null,
)

function go(delta: number) {
  if (!isOpen.value || !props.images.length) return
  const len = props.images.length
  const next = (((props.index as number) + delta) % len + len) % len
  emit('update:index', next)
}

function onKeydown(event: KeyboardEvent) {
  if (!isOpen.value) return
  if (event.key === 'Escape') emit('close')
  else if (event.key === 'ArrowLeft') go(-1)
  else if (event.key === 'ArrowRight') go(1)
}

let prevOverflow = ''
watch(isOpen, (open) => {
  if (open) {
    if (prevOverflow === '') prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = prevOverflow
    prevOverflow = ''
  }
})

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = prevOverflow
})
</script>

<template>
  <Teleport to="body">
    <Transition name="lb-fade">
      <div v-if="isOpen" class="lb-root" @click.self="emit('close')">
        <button class="lb-btn lb-close" type="button" aria-label="关闭预览" @click="emit('close')">
          <X :size="20" />
        </button>

        <button
          v-if="images.length > 1"
          class="lb-btn lb-nav lb-prev"
          type="button"
          aria-label="上一张"
          @click="go(-1)"
        >
          <ChevronLeft :size="26" />
        </button>
        <button
          v-if="images.length > 1"
          class="lb-btn lb-nav lb-next"
          type="button"
          aria-label="下一张"
          @click="go(1)"
        >
          <ChevronRight :size="26" />
        </button>

        <figure v-if="current" class="lb-stage">
          <img :src="current.url" :alt="current.name" />
          <figcaption v-if="current.name" class="lb-caption">{{ current.name }}</figcaption>
        </figure>

        <div v-if="images.length > 1" class="lb-counter">
          {{ (index as number) + 1 }} / {{ images.length }}
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.lb-root {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px;
  background: rgba(38, 28, 18, 0.86);
  backdrop-filter: blur(4px);
}

.lb-stage {
  margin: 0;
  max-width: 100%;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.lb-stage img {
  max-width: 100%;
  max-height: 82vh;
  object-fit: contain;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 30px 80px -20px rgba(0, 0, 0, 0.6);
}

.lb-caption {
  color: #f4e9df;
  font-size: 13px;
  opacity: 0.82;
  max-width: 80vw;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lb-btn {
  position: absolute;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  box-shadow: 0 10px 30px -12px rgba(0, 0, 0, 0.5);
  transition:
    transform 0.16s var(--ease),
    background-color 0.16s var(--ease);
}

.lb-btn:hover {
  background: #fff;
  transform: scale(1.06);
}

.lb-btn:active {
  transform: scale(0.94);
}

.lb-close {
  top: 18px;
  right: 18px;
  width: 42px;
  height: 42px;
}

.lb-nav {
  top: 50%;
  width: 46px;
  height: 46px;
  transform: translateY(-50%);
}

.lb-nav:hover {
  transform: translateY(-50%) scale(1.06);
}

.lb-prev {
  left: 18px;
}

.lb-next {
  right: 18px;
}

.lb-counter {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  padding: 5px 14px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
  box-shadow: 0 8px 22px -14px rgba(0, 0, 0, 0.6);
}

@media (max-width: 640px) {
  .lb-root {
    padding: 12px;
    padding-top: calc(12px + env(safe-area-inset-top));
    padding-bottom: calc(12px + env(safe-area-inset-bottom));
  }

  .lb-stage {
    gap: 10px;
  }

  .lb-stage img {
    max-height: 74vh;
    max-height: 74dvh;
    border-radius: 12px;
  }

  .lb-close {
    top: calc(10px + env(safe-area-inset-top));
    right: 10px;
    width: 44px;
    height: 44px;
  }

  .lb-nav {
    width: 42px;
    height: 42px;
    background: rgba(255, 253, 248, 0.88);
  }

  .lb-prev {
    left: 6px;
  }

  .lb-next {
    right: 6px;
  }

  .lb-caption {
    max-width: 86vw;
    white-space: normal;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    line-height: 1.45;
  }

  .lb-counter {
    bottom: calc(12px + env(safe-area-inset-bottom));
    padding: 6px 16px;
  }
}

.lb-fade-enter-active,
.lb-fade-leave-active {
  transition: opacity 0.22s var(--ease);
}

.lb-fade-enter-from,
.lb-fade-leave-to {
  opacity: 0;
}
</style>
