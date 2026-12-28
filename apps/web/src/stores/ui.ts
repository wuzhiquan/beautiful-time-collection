import { defineStore } from 'pinia'
import { ref } from 'vue'

export type ToastTone = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  text: string
  tone: ToastTone
}

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<Toast[]>([])
  let seq = 0

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  function notify(text: string, tone: ToastTone = 'success') {
    const id = ++seq
    toasts.value = [...toasts.value, { id, text, tone }]
    window.setTimeout(() => dismiss(id), 3200)
  }

  return { toasts, notify, dismiss }
})
