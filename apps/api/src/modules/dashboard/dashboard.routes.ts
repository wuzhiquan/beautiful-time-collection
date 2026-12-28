import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { asyncHandler, ok } from '../../lib/http.js'
import { requireUserId } from '../../lib/current-user.js'
import * as dashboardService from './dashboard.service.js'

export const dashboardRouter = Router()

dashboardRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    ok(res, await dashboardService.getDashboard(requireUserId(req)))
  }),
)
