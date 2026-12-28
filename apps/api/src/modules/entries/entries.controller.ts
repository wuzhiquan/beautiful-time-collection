import { AppError } from '../../errors/app-error.js'
import { asyncHandler, ok } from '../../lib/http.js'
import { requireUserId } from '../../lib/current-user.js'
import * as entriesService from './entries.service.js'
import type { IncomingImage } from './storage.js'
import {
  createEntrySchema,
  entryIdParamSchema,
  galleryQuerySchema,
  imageIdParamSchema,
  listEntriesQuerySchema,
  moodCalendarQuerySchema,
  onThisDayQuerySchema,
  setFavoriteSchema,
  updateEntrySchema,
} from './entries.schemas.js'

export const list = asyncHandler(async (req, res) => {
  const query = listEntriesQuerySchema.parse(req.query)
  ok(res, await entriesService.listEntries(requireUserId(req), query))
})

export const create = asyncHandler(async (req, res) => {
  const input = createEntrySchema.parse(req.body)
  const files = (req.files ?? []) as unknown as IncomingImage[]
  ok(res, await entriesService.createEntry(requireUserId(req), input, files), 201)
})

export const update = asyncHandler(async (req, res) => {
  const { id } = entryIdParamSchema.parse(req.params)
  const input = updateEntrySchema.parse(req.body)
  const files = (req.files ?? []) as unknown as IncomingImage[]
  ok(res, await entriesService.updateEntry(requireUserId(req), id, input, files))
})

export const remove = asyncHandler(async (req, res) => {
  const { id } = entryIdParamSchema.parse(req.params)
  ok(res, await entriesService.deleteEntry(requireUserId(req), id))
})

export const serveImage = asyncHandler(async (req, res, next) => {
  const { id } = imageIdParamSchema.parse(req.params)
  const image = await entriesService.getOwnedImage(requireUserId(req), id)

  res.setHeader('Content-Type', image.mimeType)
  res.setHeader('Cache-Control', 'private, max-age=86400')
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(image.originalName)}`)
  res.sendFile(image.absolutePath, (error) => {
    if (!error || res.headersSent) return
    next(
      (error as { code?: string }).code === 'ENOENT'
        ? AppError.notFound('图片文件不存在', 'IMAGE_NOT_FOUND')
        : error,
    )
  })
})

export const onThisDay = asyncHandler(async (req, res) => {
  const query = onThisDayQuerySchema.parse(req.query)
  ok(res, await entriesService.getOnThisDay(requireUserId(req), query))
})

export const moodCalendar = asyncHandler(async (req, res) => {
  const query = moodCalendarQuerySchema.parse(req.query)
  ok(res, await entriesService.getMoodCalendar(requireUserId(req), query))
})

export const gallery = asyncHandler(async (req, res) => {
  const query = galleryQuerySchema.parse(req.query)
  ok(res, await entriesService.getGallery(requireUserId(req), query))
})

export const setFavorite = asyncHandler(async (req, res) => {
  const { id } = entryIdParamSchema.parse(req.params)
  const { favorite } = setFavoriteSchema.parse(req.body)
  ok(res, await entriesService.setFavorite(requireUserId(req), id, favorite))
})

