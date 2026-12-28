import type { DashboardDto, Mood, MoodStat } from '@timebook/shared'
import { MOODS } from '@timebook/shared'
import { prisma } from '../../lib/prisma.js'
import { toEntryDto } from '../entries/entries.mapper.js'
import { toEventDto } from '../events/events.service.js'

const UPCOMING_EVENT_LIMIT = 6
const RECENT_ENTRY_LIMIT = 5
const MOOD_WINDOW_DAYS = 30

const ENTRY_SELECT = {
  id: true,
  content: true,
  mood: true,
  tagsJson: true,
  occurredAt: true,
  isFavorite: true,
  createdAt: true,
  updatedAt: true,
  images: {
    select: { id: true, storageName: true, originalName: true, mimeType: true, size: true },
  },
} as const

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

export async function getDashboard(userId: string): Promise<DashboardDto> {
  const now = new Date()
  const since = new Date(now.getTime() - MOOD_WINDOW_DAYS * 24 * 60 * 60 * 1000)

  const [upcomingEvents, recentEntries, moodGroups, entries, events, images] = await Promise.all([
    prisma.importantEvent.findMany({
      where: { userId, eventAt: { gte: now } },
      select: EVENT_SELECT,
      orderBy: [{ eventAt: 'asc' }, { id: 'asc' }],
      take: UPCOMING_EVENT_LIMIT,
    }),
    prisma.lifeEntry.findMany({
      where: { userId },
      select: ENTRY_SELECT,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: RECENT_ENTRY_LIMIT,
    }),
    prisma.lifeEntry.groupBy({
      by: ['mood'],
      where: { userId, occurredAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.lifeEntry.count({ where: { userId } }),
    prisma.importantEvent.count({ where: { userId } }),
    prisma.entryImage.count({ where: { entry: { userId } } }),
  ])

  const moodStats: MoodStat[] = moodGroups
    .map((group) => ({ mood: group.mood as Mood, count: group._count._all }))
    .filter((stat) => (MOODS as readonly string[]).includes(stat.mood))
    .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood))

  return {
    upcomingEvents: upcomingEvents.map(toEventDto),
    recentEntries: recentEntries.map(toEntryDto),
    moodStats,
    totals: { entries, events, images },
  }
}
