import { format, formatDistanceToNowStrict, isValid, parseISO } from 'date-fns'
import { zhCN } from 'date-fns/locale'

/** 安全地把字符串 / 时间戳转成 Date，失败返回 null */
export function toDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null
  const date = value instanceof Date ? value : typeof value === 'number' ? new Date(value) : parseISO(value)
  return isValid(date) ? date : null
}

export function formatDateTime(value: string | number | Date | null | undefined): string {
  const date = toDate(value)
  return date ? format(date, 'yyyy年M月d日 HH:mm', { locale: zhCN }) : '—'
}

export function formatDate(value: string | number | Date | null | undefined): string {
  const date = toDate(value)
  return date ? format(date, 'yyyy年M月d日', { locale: zhCN }) : '—'
}

export function formatMonthDay(value: string | number | Date | null | undefined): string {
  const date = toDate(value)
  return date ? format(date, 'M月d日 EEEE', { locale: zhCN }) : '—'
}

export function formatTime(value: string | number | Date | null | undefined): string {
  const date = toDate(value)
  return date ? format(date, 'HH:mm') : ''
}

export function formatRelative(value: string | number | Date | null | undefined): string {
  const date = toDate(value)
  if (!date) return '—'
  return formatDistanceToNowStrict(date, { locale: zhCN, addSuffix: true })
}

/** Date -> <input type="datetime-local"> 需要的值（本地时区） */
export function toDatetimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** <input type="datetime-local"> 的值 -> ISO 字符串 */
export function fromDatetimeLocal(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  return isValid(date) ? date.toISOString() : null
}

/** ISO 字符串 -> <input type="datetime-local"> 的值 */
export function isoToDatetimeLocal(iso: string | null | undefined): string {
  const date = toDate(iso)
  return date ? toDatetimeLocal(date) : ''
}

/** 根据当前时间给出问候语 */
export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour < 5) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}
