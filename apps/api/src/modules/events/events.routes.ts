import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import * as controller from './events.controller.js'

export const eventsRouter = Router()

eventsRouter.use(authenticate)

eventsRouter.get('/', controller.list)
eventsRouter.post('/', controller.create)
eventsRouter.put('/:id', controller.update)
eventsRouter.delete('/:id', controller.remove)
