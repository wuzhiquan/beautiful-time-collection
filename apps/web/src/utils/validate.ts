export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}

/** 返回错误文案，通过校验时返回 null */
export function validatePassword(value: string): string | null {
  if (!value) return '请填写密码'
  if (value.length < 8) return '密码至少 8 位'
  if (!/[a-zA-Z]/.test(value) || !/\d/.test(value)) return '密码需要同时包含字母和数字'
  return null
}

export const MAX_IMAGES = 50
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']

export function validateImageFile(file: File): string | null {
  const typeOk = file.type.startsWith('image/') || ACCEPTED_IMAGE_TYPES.includes(file.type)
  if (!typeOk) return `「${file.name}」不是图片文件`
  if (file.size > MAX_IMAGE_BYTES) return `「${file.name}」超过 5MB`
  return null
}

export function fileSizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** 标签输入：支持逗号 / 空格 / 换行分隔 */
export function parseTags(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,，\s]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ).slice(0, 12)
}
