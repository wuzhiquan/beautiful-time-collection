export const MOODS = ['JOYFUL', 'CALM', 'NEUTRAL', 'LOW', 'SAD'] as const
export type Mood = (typeof MOODS)[number]

export const EVENT_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const
export type EventPriority = (typeof EVENT_PRIORITIES)[number]

export interface AuthUser {
  id: string
  email: string
  displayName: string
  avatarUrl: string | null
  createdAt: string
  /** 明信片模板 id（前端模板库中的某个 id） */
  postcardTemplate: string
  /** 明信片底部 tips 文案 */
  postcardTips: string
}

export interface AuthResult {
  accessToken: string
  user: AuthUser
}

export interface EntryImageDto {
  id: string
  originalName: string
  mimeType: string
  size: number
}

export interface LifeEntryDto {
  id: string
  content: string
  mood: Mood
  tags: string[]
  occurredAt: string
  createdAt: string
  updatedAt: string
  images: EntryImageDto[]
  isFavorite: boolean
}

/** 心情日历：某一天的情绪聚合（domnant = 当日出现最多的心情） */
export interface MoodCalendarItem {
  /** YYYY-MM-DD */
  date: string
  /** 当日记录条数 */
  total: number
  /** 当日主导心情 */
  mood: Mood
}

/** 相册：单张图片及其所属记录上下文 */
export interface GalleryImageDto {
  id: string
  entryId: string
  /** 所属记录的的发生时间（ISO） */
  occurredAt: string
  mood: Mood
  originalName: string
  mimeType: string
  size: number
}

export interface ImportantEventDto {
  id: string
  title: string
  eventAt: string
  allDay: boolean
  category: string
  priority: EventPriority
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface MoodStat {
  mood: Mood
  count: number
}

export interface DashboardDto {
  upcomingEvents: ImportantEventDto[]
  recentEntries: LifeEntryDto[]
  moodStats: MoodStat[]
  totals: {
    entries: number
    events: number
    images: number
  }
}

export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface ApiEnvelope<T> {
  data: T
}

export interface ApiErrorBody {
  error: {
    code: string
    message: string
    requestId?: string
    details?: unknown
  }
}
