import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import * as controller from './entries.controller.js'
import { parseImages, validateUploadedImages } from './upload.js'

export const entriesRouter = Router()

entriesRouter.use(authenticate)

entriesRouter.get('/', controller.list)
entriesRouter.get('/on-this-day', controller.onThisDay)
entriesRouter.get('/mood-calendar', controller.moodCalendar)
entriesRouter.get('/gallery', controller.gallery)
entriesRouter.get('/images/:id', controller.serveImage)
entriesRouter.post('/', parseImages, validateUploadedImages, controller.create)
entriesRouter.patch('/:id/favorite', controller.setFavorite)
entriesRouter.put('/:id', parseImages, validateUploadedImages, controller.update)
entriesRouter.delete('/:id', controller.remove)
