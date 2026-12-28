import { z } from 'zod'
import { EVENT_PRIORITIES } from '@timebook/shared'
import { boolField, emptyToUndefined } from '../../lib/zod-helpers.js'

const titleField = z
  .string({ error: 'title 不能为空' })
  .trim()
  .min(1, 'title 不能为空')
  .max(120, 'title 过长')

const categoryField = z
  .string({ error: 'category 不能为空' })
  .trim()
  .min(1, 'category 不能为空')
  .max(40, 'category 过长')

const notesField = z.string().trim().max(2000, 'notes 过长').nullable()

const priorityField = z.enum(EVENT_PRIORITIES, { error: 'priority 取值不合法' })

const eventAtField = z.coerce.date({ error: 'eventAt 不是合法时间' })

export const listEventsQuerySchema = z.object({
  from: z.preprocess(emptyToUndefined, eventAtField.optional()),
  to: z.preprocess(emptyToUndefined, eventAtField.optional()),
  query: z.preprocess(emptyToUndefined, z.string().trim().max(100, '搜索关键词过长').optional()),
})

export const createEventSchema = z.object({
  title: titleField,
  eventAt: eventAtField,
  allDay: boolField(false),
  category: categoryField,
  priority: priorityField.default('MEDIUM'),
  notes: notesField.optional(),
})

export const updateEventSchema = createEventSchema.partial()

export const eventIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id 不能为空'),
})

export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>
export type CreateEventInput = z.infer<typeof createEventSchema>
export type UpdateEventInput = z.infer<typeof updateEventSchema>
