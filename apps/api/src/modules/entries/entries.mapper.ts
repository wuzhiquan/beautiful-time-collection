import type { LifeEntryDto, Mood } from '@timebook/shared'
import { MOODS } from '@timebook/shared'

export interface EntryImageRow {
  id: string
  storageName: string
  originalName: string
  mimeType: string
  size: number
}

export interface EntryRow {
  id: string
  content: string
  mood: string
  tagsJson: string
  occurredAt: Date
  isFavorite: boolean
  createdAt: Date
  updatedAt: Date
  images: EntryImageRow[]
}

export function parseTags(tagsJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(tagsJson)
    return Array.isArray(parsed) ? parsed.filter((tag): tag is string => typeof tag === 'string') : []
  } catch {
    return []
  }
}

export function toEntryDto(row: EntryRow): LifeEntryDto {
  const mood = (MOODS as readonly string[]).includes(row.mood) ? (row.mood as Mood) : 'NEUTRAL'
  return {
    id: row.id,
    content: row.content,
    mood,
    tags: parseTags(row.tagsJson),
    occurredAt: row.occurredAt.toISOString(),
    isFavorite: row.isFavorite,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    images: row.images.map((image) => ({
      id: image.id,
      originalName: image.originalName,
      mimeType: image.mimeType,
      size: image.size,
    })),
  }
}
