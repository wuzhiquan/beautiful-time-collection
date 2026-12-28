import type { ImportantEventDto } from '@timebook/shared'
import { EVENT_PRIORITIES } from '@timebook/shared'
import { prisma } from '../../lib/prisma.js'
import { AppError } from '../../errors/app-error.js'
import type { CreateEventInput, ListEventsQuery, UpdateEventInput } from './events.schemas.js'

const EVENT_SELECT = {
  id: true,
  title: true,
  eventAt: true,
  allDay: true,
  category: true,
  priority: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const

interface EventRow {
  id: string
  title: string
  eventAt: Date
  allDay: boolean
  category: string
  priority: string
  notes: string | null
  createdAt: Date
  updatedAt: Date
}

export function toEventDto(row: EventRow): ImportantEventDto {
  const priority = (EVENT_PRIORITIES as readonly string[]).includes(row.priority)
    ? (row.priority as ImportantEventDto['priority'])
    : 'MEDIUM'
  return {
    id: row.id,
    title: row.title,
    eventAt: row.eventAt.toISOString(),
    allDay: row.allDay,
    category: row.category,
    priority,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function listEvents(userId: string, params: ListEventsQuery): Promise<ImportantEventDto[]> {
  const rows = await prisma.importantEvent.findMany({
    where: {
      userId,
      ...(params.from || params.to
        ? {
            eventAt: {
              ...(params.from ? { gte: params.from } : {}),
              ...(params.to ? { lte: params.to } : {}),
            },
          }
        : {}),
      ...(params.query
        ? {
            OR: [
              { title: { contains: params.query } },
              { category: { contains: params.query } },
              { notes: { contains: params.query } },
            ],
          }
        : {}),
    },
    select: EVENT_SELECT,
    orderBy: [{ eventAt: 'asc' }, { id: 'asc' }],
  })
  return rows.map(toEventDto)
}

export async function createEvent(userId: string, input: CreateEventInput): Promise<ImportantEventDto> {
  const row = await prisma.importantEvent.create({
    data: {
      userId,
      title: input.title,
      eventAt: input.eventAt,
      allDay: input.allDay,
      category: input.category,
      priority: input.priority,
      notes: input.notes ?? null,
    },
    select: EVENT_SELECT,
  })
  return toEventDto(row)
}

export async function updateEvent(
  userId: string,
  eventId: string,
  input: UpdateEventInput,
): Promise<ImportantEventDto> {
  const existing = await prisma.importantEvent.findFirst({
    where: { id: eventId, userId },
    select: { id: true },
  })
  if (!existing) {
    throw AppError.notFound('事件不存在', 'EVENT_NOT_FOUND')
  }

  const row = await prisma.importantEvent.update({
    where: { id: existing.id },
    data: {
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.eventAt === undefined ? {} : { eventAt: input.eventAt }),
      ...(input.allDay === undefined ? {} : { allDay: input.allDay }),
      ...(input.category === undefined ? {} : { category: input.category }),
      ...(input.priority === undefined ? {} : { priority: input.priority }),
      ...(input.notes === undefined ? {} : { notes: input.notes }),
    },
    select: EVENT_SELECT,
  })
  return toEventDto(row)
}

export async function deleteEvent(userId: string, eventId: string): Promise<{ id: string }> {
  const existing = await prisma.importantEvent.findFirst({
    where: { id: eventId, userId },
    select: { id: true },
  })
  if (!existing) {
    throw AppError.notFound('事件不存在', 'EVENT_NOT_FOUND')
  }
  await prisma.importantEvent.delete({ where: { id: existing.id } })
  return { id: existing.id }
}
