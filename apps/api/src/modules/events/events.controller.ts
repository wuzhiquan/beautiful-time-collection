import { asyncHandler, ok } from '../../lib/http.js'
import { requireUserId } from '../../lib/current-user.js'
import * as eventsService from './events.service.js'
import {
  createEventSchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from './events.schemas.js'

export const list = asyncHandler(async (req, res) => {
  const query = listEventsQuerySchema.parse(req.query)
  ok(res, await eventsService.listEvents(requireUserId(req), query))
})

export const create = asyncHandler(async (req, res) => {
  const input = createEventSchema.parse(req.body)
  ok(res, await eventsService.createEvent(requireUserId(req), input), 201)
})

export const update = asyncHandler(async (req, res) => {
  const { id } = eventIdParamSchema.parse(req.params)
  const input = updateEventSchema.parse(req.body)
  ok(res, await eventsService.updateEvent(requireUserId(req), id, input))
})

export const remove = asyncHandler(async (req, res) => {
  const { id } = eventIdParamSchema.parse(req.params)
  ok(res, await eventsService.deleteEvent(requireUserId(req), id))
})
