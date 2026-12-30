import type { GalleryImageDto, LifeEntryDto, Mood, MoodCalendarItem, PagedResult } from '@timebook/shared'
import { api } from './client'

export interface EntryQuery {
  page?: number
  pageSize?: number
  mood?: Mood | ''
  search?: string
  favorite?: boolean
}

/** 后端可能返回分页对象或直接数组，这里统一成 PagedResult */
function normalizePaged<T>(raw: PagedResult<T> | T[], fallback: { page: number; pageSize: number }): PagedResult<T> {
  if (Array.isArray(raw)) {
    return {
      items: raw,
      page: fallback.page,
      pageSize: fallback.pageSize,
      total: raw.length,
      totalPages: raw.length ? 1 : 0,
    }
  }
  if (raw && Array.isArray(raw.items)) return raw
  return { items: [], page: fallback.page, pageSize: fallback.pageSize, total: 0, totalPages: 0 }
}

export const entriesApi = {
  async list(query: EntryQuery = {}): Promise<PagedResult<LifeEntryDto>> {
    const page = query.page ?? 1
    const pageSize = query.pageSize ?? 12
    const raw = await api.get<PagedResult<LifeEntryDto> | LifeEntryDto[]>('/entries', {
      page,
      pageSize,
      mood: query.mood || undefined,
      query: query.search?.trim() || undefined,
      favorite: query.favorite === true ? true : undefined,
    })
    return normalizePaged(raw, { page, pageSize })
  },

  /** multipart：content / mood / tags(JSON) / occurredAt / images[] */
  create(form: FormData): Promise<LifeEntryDto> {
    return api.form<LifeEntryDto>('/entries', form, 'POST')
  },

  /** multipart：同上，编辑额外带 keepImageIds */
  update(id: string, form: FormData): Promise<LifeEntryDto> {
    return api.form<LifeEntryDto>(`/entries/${id}`, form, 'PUT')
  },

  remove(id: string): Promise<unknown> {
    return api.del<unknown>(`/entries/${id}`)
  },

  /** 切换精选状态 */
  setFavorite(id: string, favorite: boolean): Promise<LifeEntryDto> {
    return api.patch<LifeEntryDto>(`/entries/${id}/favorite`, { favorite })
  },

  /** 「那年今日」回忆 */
  async onThisDay(month?: number, day?: number): Promise<LifeEntryDto[]> {
    const raw = await api.get<LifeEntryDto[] | { items: LifeEntryDto[] }>('/entries/on-this-day', {
      month: month ?? undefined,
      day: day ?? undefined,
    })
    return Array.isArray(raw) ? raw : (raw.items ?? [])
  },

  /** 心情日历聚合 */
  moodCalendar(from: string, to: string): Promise<MoodCalendarItem[]> {
    return api.get<MoodCalendarItem[]>('/entries/mood-calendar', { from, to })
  },

  /** 相册图片（分页） */
  async gallery(params: { from?: string; to?: string; page?: number; pageSize?: number } = {}): Promise<PagedResult<GalleryImageDto>> {
    const page = params.page ?? 1
    const pageSize = params.pageSize ?? 60
    const raw = await api.get<PagedResult<GalleryImageDto>>('/entries/gallery', {
      from: params.from,
      to: params.to,
      page,
      pageSize,
    })
    return raw
  },

  /** 带认证的二进制图片 */
  imageBlob(id: string, signal?: AbortSignal): Promise<Blob> {
    return api.blob(`/entries/images/${id}`, signal)
  },

  imageUrl(id: string): string {
    return `/entries/images/${id}`
  },
}

/** 构造条目表单数据 */
export function buildEntryForm(input: {
  content: string
  mood: Mood
  tags: string[]
  occurredAt: string
  images: File[]
  keepImageIds?: string[]
}): FormData {
  const form = new FormData()
  form.set('content', input.content)
  form.set('mood', input.mood)
  form.set('tags', JSON.stringify(input.tags))
  form.set('occurredAt', input.occurredAt)
  for (const file of input.images) {
    // PHP 端原生 multipart 解析要求文件字段带 [] 后缀才能接收多个文件
    form.append('images[]', file, file.name)
  }
  if (input.keepImageIds) {
    form.set('keepImageIds', JSON.stringify(input.keepImageIds))
  }
  return form
}
