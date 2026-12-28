import { z } from 'zod'

/** 查询串中的空值统一视为「未提供」 */
export function emptyToUndefined(value: unknown): unknown {
  return value === '' || value === null || value === undefined ? undefined : value
}

/** 把查询串中的整数解析为 number，非法值会被 zod 拒绝 */
export function intQuery(fallback: number, min: number, max: number) {
  return z.preprocess(
    (raw) => {
      if (raw === undefined || raw === '' || raw === null) return fallback
      if (typeof raw === 'number') return raw
      if (typeof raw === 'string' && /^-?\d+$/.test(raw.trim())) return Number(raw.trim())
      return Number.NaN
    },
    z.number({ error: '必须是整数' }).int('必须是整数').min(min).max(max),
  )
}

/** multipart 表单里的布尔字段（"true" / "1" / "false" / "0"） */
export function boolField(fallback: boolean) {
  return z.preprocess(
    (raw) => {
      if (raw === undefined || raw === null || raw === '') return fallback
      if (typeof raw === 'boolean') return raw
      if (typeof raw === 'string') {
        const value = raw.trim().toLowerCase()
        if (['true', '1', 'yes', 'on'].includes(value)) return true
        if (['false', '0', 'no', 'off'].includes(value)) return false
      }
      return '__INVALID_BOOL__'
    },
    z.boolean({ error: '必须是布尔值' }),
  )
}

/** multipart/JSON 中以 JSON 字符串提交的数组 */
export function jsonArrayField<T extends z.ZodTypeAny>(item: T, max: number, message: string) {
  return z.preprocess(
    (raw) => {
      if (raw === undefined || raw === null || raw === '') return []
      if (Array.isArray(raw)) return raw
      if (typeof raw === 'string') {
        try {
          const parsed: unknown = JSON.parse(raw)
          return Array.isArray(parsed) ? parsed : undefined
        } catch {
          return undefined
        }
      }
      return undefined
    },
    z.array(item, { error: message }).max(max, `最多 ${max} 项`),
  )
}
