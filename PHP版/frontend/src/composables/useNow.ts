import { onScopeDispose, ref } from 'vue'

/**
 * 每 intervalMs 更新一次的当前时间戳。
 * 倒计时等场景使用，组件作用域销毁时自动清理定时器。
 */
export function useNow(intervalMs = 60_000) {
  const now = ref(Date.now())
  let timer: number | undefined

  const stop = () => {
    if (timer !== undefined) {
      window.clearInterval(timer)
      timer = undefined
    }
  }

  const tick = () => {
    // 重新回到页面时立即校准，避免后台标签页时间停滞
    now.value = Date.now()
  }

  timer = window.setInterval(tick, intervalMs)
  window.addEventListener('visibilitychange', tick)
  window.addEventListener('focus', tick)

  onScopeDispose(() => {
    stop()
    window.removeEventListener('visibilitychange', tick)
    window.removeEventListener('focus', tick)
  })

  return { now, tick, stop }
}
