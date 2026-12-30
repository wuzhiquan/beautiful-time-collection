import { differenceInCalendarDays, differenceInMilliseconds, isSameDay } from 'date-fns'
import { toDate } from './date'

export interface Countdown {
  past: boolean
  days: number
  hours: number
  minutes: number
}

export function computeCountdown(target: string | Date | null | undefined, now: number): Countdown {
  const date = toDate(target)
  if (!date) return { past: false, days: 0, hours: 0, minutes: 0 }

  const diff = differenceInMilliseconds(date, now)
  const past = diff <= 0
  const abs = Math.abs(diff)
  return {
    past,
    days: Math.floor(abs / 86_400_000),
    hours: Math.floor((abs % 86_400_000) / 3_600_000),
    minutes: Math.floor((abs % 3_600_000) / 60_000),
  }
}

/** 倒计时文案：过期时给出合理措辞 */
export function formatCountdown(
  target: string | Date | null | undefined,
  now: number,
  options: { allDay?: boolean } = {},
): string {
  const date = toDate(target)
  if (!date) return '时间待定'

  const { past, days, hours, minutes } = computeCountdown(target, now)

  if (past) {
    if (days === 0) return options.allDay ? '就在今天，已经过去' : '刚刚过去'
    if (days === 1) return '昨天已经过去'
    if (days < 30) return `已经过去 ${days} 天`
    return `已经过去 ${Math.floor(days / 30)} 个月`
  }

  if (options.allDay) {
    if (days === 0) return '就在今天'
    if (days === 1) return '明天'
    if (days === 2) return '后天'
    return `还有 ${days} 天`
  }

  if (days === 0) {
    if (hours === 0) return minutes <= 1 ? '马上就到了' : `还有 ${minutes} 分钟`
    return `还有 ${hours} 小时 ${minutes} 分`
  }
  if (days === 1) return `明天 · 还有 ${hours} 小时`
  return `还有 ${days} 天 ${hours} 小时`
}

export function isToday(value: string | Date | null | undefined, now: number = Date.now()): boolean {
  const date = toDate(value)
  return date ? isSameDay(date, now) : false
}

export function daysUntil(value: string | Date | null | undefined, now: number = Date.now()): number {
  const date = toDate(value)
  return date ? differenceInCalendarDays(date, now) : 0
}
