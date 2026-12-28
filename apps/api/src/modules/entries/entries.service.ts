import type { GalleryImageDto, LifeEntryDto, MoodCalendarItem, Mood, PagedResult } from '@timebook/shared'
import { MOODS } from '@timebook/shared'
import { prisma } from '../../lib/prisma.js'
import { AppError } from '../../errors/app-error.js'
import { toEntryDto } from './entries.mapper.js'
import { MAX_IMAGES } from './entries.schemas.js'
import type {
  CreateEntryInput,
  GalleryQuery,
  ListEntriesQuery,
  MoodCalendarQuery,
  OnThisDayQuery,
  UpdateEntryInput,
} from './entries.schemas.js'
import { deleteStoredFiles, resolveStoredPath, saveImage } from './storage.js'
import type { IncomingImage } from './storage.js'

const IMAGE_SELECT = {
  id: true,
  storageName: true,
  originalName: true,
  mimeType: true,
  size: true,
} as const

const ENTRY_SELECT = {
  id: true,
  content: true,
  mood: true,
  tagsJson: true,
  occurredAt: true,
  isFavorite: true,
  createdAt: true,
  updatedAt: true,
  images: { select: IMAGE_SELECT },
} as const

export async function listEntries(
  userId: string,
  params: ListEntriesQuery,
): Promise<PagedResult<LifeEntryDto>> {
  const where = {
    userId,
    ...(params.mood ? { mood: params.mood } : {}),
    ...(params.favorite === true ? { isFavorite: true } : {}),
    ...(params.query
      ? {
          OR: [
            { content: { contains: params.query } },
            { tagsJson: { contains: params.query } },
          ],
        }
      : {}),
  }

  const [total, rows] = await Promise.all([
    prisma.lifeEntry.count({ where }),
    prisma.lifeEntry.findMany({
      where,
      select: ENTRY_SELECT,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
  ])

  return {
    items: rows.map(toEntryDto),
    page: params.page,
    pageSize: params.pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / params.pageSize),
  }
}

export async function createEntry(
  userId: string,
  input: CreateEntryInput,
  files: IncomingImage[],
): Promise<LifeEntryDto> {
  if (files.length > MAX_IMAGES) {
    throw AppError.badRequest(`单次最多上传 ${MAX_IMAGES} 张图片`, 'TOO_MANY_IMAGES')
  }

  const saved: string[] = []
  try {
    const stored = await Promise.all(
      files.map(async (file) => {
        const image = await saveImage(userId, file)
        saved.push(image.storageName)
        return image
      }),
    )

    const entry = await prisma.lifeEntry.create({
      data: {
        userId,
        content: input.content,
        mood: input.mood,
        tagsJson: JSON.stringify(input.tags),
        occurredAt: input.occurredAt,
        ...(stored.length > 0
          ? {
              images: {
                create: stored.map((image) => ({
                  storageName: image.storageName,
                  originalName: image.originalName,
                  mimeType: image.mimeType,
                  size: image.size,
                })),
              },
            }
          : {}),
      },
      select: ENTRY_SELECT,
    })

    return toEntryDto(entry)
  } catch (error) {
    // 任何一步失败都要清理已写入的新文件
    await deleteStoredFiles(userId, saved)
    throw error
  }
}

export async function updateEntry(
  userId: string,
  entryId: string,
  input: UpdateEntryInput,
  files: IncomingImage[],
): Promise<LifeEntryDto> {
  if (files.length > MAX_IMAGES) {
    throw AppError.badRequest(`单次最多上传 ${MAX_IMAGES} 张图片`, 'TOO_MANY_IMAGES')
  }

  const existing = await prisma.lifeEntry.findFirst({
    where: { id: entryId, userId },
    select: { id: true, images: { select: { id: true, storageName: true } } },
  })
  if (!existing) {
    throw AppError.notFound('生活记录不存在', 'ENTRY_NOT_FOUND')
  }

  const keepIds = new Set(input.keepImageIds ?? existing.images.map((image) => image.id))
  const removed = existing.images.filter((image) => !keepIds.has(image.id))

  const saved: string[] = []
  try {
    const stored = await Promise.all(
      files.map(async (file) => {
        const image = await saveImage(userId, file)
        saved.push(image.storageName)
        return image
      }),
    )

    await prisma.$transaction(async (tx) => {
      if (removed.length > 0) {
        await tx.entryImage.deleteMany({
          where: { id: { in: removed.map((image) => image.id) }, entryId },
        })
      }
      if (stored.length > 0) {
        await tx.entryImage.createMany({
          data: stored.map((image) => ({
            entryId,
            storageName: image.storageName,
            originalName: image.originalName,
            mimeType: image.mimeType,
            size: image.size,
          })),
        })
      }
      await tx.lifeEntry.update({
        where: { id: entryId },
        data: {
          ...(input.content === undefined ? {} : { content: input.content }),
          ...(input.mood === undefined ? {} : { mood: input.mood }),
          ...(input.tags === undefined ? {} : { tagsJson: JSON.stringify(input.tags) }),
          ...(input.occurredAt === undefined ? {} : { occurredAt: input.occurredAt }),
        },
      })
    })
  } catch (error) {
    await deleteStoredFiles(userId, saved)
    throw error
  }

  // 数据库记录已删除成功，再清理磁盘文件（失败仅记录日志）
  await deleteStoredFiles(
    userId,
    removed.map((image) => image.storageName),
  )

  const updated = await prisma.lifeEntry.findFirst({
    where: { id: entryId, userId },
    select: ENTRY_SELECT,
  })
  if (!updated) {
    throw AppError.notFound('生活记录不存在', 'ENTRY_NOT_FOUND')
  }
  return toEntryDto(updated)
}

export async function deleteEntry(userId: string, entryId: string): Promise<{ id: string }> {
  const existing = await prisma.lifeEntry.findFirst({
    where: { id: entryId, userId },
    select: { id: true, images: { select: { storageName: true } } },
  })
  if (!existing) {
    throw AppError.notFound('生活记录不存在', 'ENTRY_NOT_FOUND')
  }

  await prisma.lifeEntry.delete({ where: { id: existing.id } })
  await deleteStoredFiles(
    userId,
    existing.images.map((image) => image.storageName),
  )

  return { id: existing.id }
}

export interface ServedImage {
  absolutePath: string
  mimeType: string
  originalName: string
}

export async function getOwnedImage(userId: string, imageId: string): Promise<ServedImage> {
  const image = await prisma.entryImage.findFirst({
    where: { id: imageId, entry: { userId } },
    select: {
      storageName: true,
      mimeType: true,
      originalName: true,
      entry: { select: { userId: true } },
    },
  })
  if (!image) {
    throw AppError.notFound('图片不存在', 'IMAGE_NOT_FOUND')
  }

  return {
    absolutePath: resolveStoredPath(image.entry.userId, image.storageName),
    mimeType: image.mimeType,
    originalName: image.originalName,
  }
}

/**
 * 「那年今日」：返回往年的今天（同月同日、且早于今年）的生活记录。
 * 在内存中按本地时区的月/日过滤，避免 SQLite strftime 的 UTC 偏差。
 */
export async function getOnThisDay(userId: string, query: OnThisDayQuery): Promise<LifeEntryDto[]> {
  const now = new Date()
  const targetMonth = query.month ?? now.getMonth() + 1
  const targetDay = query.day ?? now.getDate()

  const candidates = await prisma.lifeEntry.findMany({
    where: { userId },
    select: { id: true, occurredAt: true },
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
  })

  const matchedIds = candidates
    .filter((row) => {
      const date = new Date(row.occurredAt)
      return date.getMonth() + 1 === targetMonth && date.getDate() === targetDay && date.getFullYear() < now.getFullYear()
    })
    .slice(0, 30)
    .map((row) => row.id)

  if (matchedIds.length === 0) return []

  const rows = await prisma.lifeEntry.findMany({
    where: { id: { in: matchedIds }, userId },
    select: ENTRY_SELECT,
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
  })
  return rows.map(toEntryDto)
}

/** 心情日历：在 [from, to] 区间内按天聚合，返回每天的主导心情与条数。 */
export async function getMoodCalendar(userId: string, query: MoodCalendarQuery): Promise<MoodCalendarItem[]> {
  const now = new Date()
  const to = query.to ?? now
  const from = query.from ?? new Date(now.getTime() - 371 * 24 * 60 * 60 * 1000)

  const rows = await prisma.lifeEntry.findMany({
    where: { userId, occurredAt: { gte: from, lte: to } },
    select: { occurredAt: true, mood: true },
    orderBy: { occurredAt: 'asc' },
  })

  const byDate = new Map<string, Map<Mood, number>>()
  for (const row of rows) {
    const date = new Date(row.occurredAt)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    let moodMap = byDate.get(key)
    if (!moodMap) {
      moodMap = new Map<Mood, number>()
      byDate.set(key, moodMap)
    }
    const mood = (MOODS as readonly string[]).includes(row.mood) ? (row.mood as Mood) : 'NEUTRAL'
    moodMap.set(mood, (moodMap.get(mood) ?? 0) + 1)
  }

  const items: MoodCalendarItem[] = []
  for (const [date, moodMap] of byDate) {
    let dominant: Mood = 'NEUTRAL'
    let max = -1
    let total = 0
    for (const [mood, count] of moodMap) {
      total += count
      if (count > max) {
        max = count
        dominant = mood
      }
    }
    items.push({ date, total, mood: dominant })
  }
  items.sort((a, b) => a.date.localeCompare(b.date))
  return items
}

/** 相册：按时间倒序分页返回图片及其所属记录上下文。 */
export async function getGallery(userId: string, query: GalleryQuery): Promise<PagedResult<GalleryImageDto>> {
  const where = {
    entry: {
      userId,
      ...(query.from || query.to
        ? {
            occurredAt: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {}),
    },
  }

  const [total, rows] = await Promise.all([
    prisma.entryImage.count({ where }),
    prisma.entryImage.findMany({
      where,
      include: { entry: { select: { occurredAt: true, mood: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ])

  const items: GalleryImageDto[] = rows.map((row) => ({
    id: row.id,
    entryId: row.entryId,
    occurredAt: row.entry.occurredAt.toISOString(),
    mood: (MOODS as readonly string[]).includes(row.entry.mood) ? (row.entry.mood as Mood) : 'NEUTRAL',
    originalName: row.originalName,
    mimeType: row.mimeType,
    size: row.size,
  }))

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
  }
}

/** 切换单条记录的精选状态。 */
export async function setFavorite(userId: string, entryId: string, favorite: boolean): Promise<LifeEntryDto> {
  const existing = await prisma.lifeEntry.findFirst({ where: { id: entryId, userId }, select: { id: true } })
  if (!existing) {
    throw AppError.notFound('生活记录不存在', 'ENTRY_NOT_FOUND')
  }
  const updated = await prisma.lifeEntry.update({
    where: { id: existing.id },
    data: { isFavorite: favorite },
    select: ENTRY_SELECT,
  })
  return toEntryDto(updated)
}
