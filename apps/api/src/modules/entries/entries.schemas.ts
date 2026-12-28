import { z } from 'zod'
import { MOODS } from '@timebook/shared'
import { emptyToUndefined, intQuery, jsonArrayField } from '../../lib/zod-helpers.js'

export const MAX_IMAGES = 50
export const MAX_CONTENT_LENGTH = 5000
export const MAX_TAGS = 20
export const MAX_TAG_LENGTH = 24

const moodField = z.enum(MOODS, { error: '心情取值不合法' })
const contentField = z
  .string({ error: 'content 不能为空' })
  .trim()
  .min(1, 'content 不能为空')
  .max(MAX_CONTENT_LENGTH, `content 最多 ${MAX_CONTENT_LENGTH} 字`)

const tagsField = jsonArrayField(
  z.string().trim().min(1, '标签不能为空').max(MAX_TAG_LENGTH, '标签过长'),
  MAX_TAGS,
  'tags 必须是 JSON 字符串数组',
).transform((tags) => Array.from(new Set(tags as string[])))

const keepImageIdsField = jsonArrayField(
  z.string().trim().min(1, 'keepImageIds 元素不能为空'),
  MAX_IMAGES + 50,
  'keepImageIds 必须是 JSON 字符串数组',
)

const occurredAtField = z.coerce.date({ error: 'occurredAt 不是合法的时间' })

export const listEntriesQuerySchema = z.object({
  page: intQuery(1, 1, 10_000),
  pageSize: intQuery(12, 1, 50),
  mood: z.preprocess(emptyToUndefined, moodField.optional()),
  query: z.preprocess(emptyToUndefined, z.string().trim().max(100, '搜索关键词过长').optional()),
  favorite: z.preprocess(
    emptyToUndefined,
    z
      .union([z.literal('true'), z.literal('1')])
      .transform(() => true)
      .or(z.union([z.literal('false'), z.literal('0')]).transform(() => false))
      .optional(),
  ),
})

/** GET /entries/on-this-day?month&day（缺省取今天） */
export const onThisDayQuerySchema = z.object({
  month: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(12).optional()),
  day: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(31).optional()),
})
export type OnThisDayQuery = z.infer<typeof onThisDayQuerySchema>

/** GET /entries/mood-calendar?from&to（缺省取近一年） */
export const moodCalendarQuerySchema = z.object({
  from: z.preprocess(emptyToUndefined, z.coerce.date({ error: 'from 不是合法时间' }).optional()),
  to: z.preprocess(emptyToUndefined, z.coerce.date({ error: 'to 不是合法时间' }).optional()),
})
export type MoodCalendarQuery = z.infer<typeof moodCalendarQuerySchema>

/** GET /entries/gallery?from&to&page&pageSize */
export const galleryQuerySchema = z.object({
  from: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  to: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  page: intQuery(1, 1, 10_000),
  pageSize: intQuery(60, 1, 200),
})
export type GalleryQuery = z.infer<typeof galleryQuerySchema>

/** PATCH /entries/:id/favorite */
export const setFavoriteSchema = z.object({
  favorite: z.boolean({ error: 'favorite 必须是布尔值' }),
})

export const createEntrySchema = z.object({
  content: contentField,
  mood: moodField,
  tags: tagsField,
  occurredAt: occurredAtField,
})

export const updateEntrySchema = createEntrySchema.partial().extend({
  keepImageIds: keepImageIdsField,
})

export const entryIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id 不能为空'),
})

export const imageIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id 不能为空'),
})

export type ListEntriesQuery = z.infer<typeof listEntriesQuerySchema>
export type CreateEntryInput = z.infer<typeof createEntrySchema>
export type UpdateEntryInput = z.infer<typeof updateEntrySchema>
