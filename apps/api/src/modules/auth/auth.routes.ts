import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { refreshLimiter, registerLimiter, sensitiveLimiter } from '../../middleware/rate-limit.js'
import * as controller from './auth.controller.js'
import { parseAvatar, validateAvatar } from './avatar-upload.js'

export const authRouter = Router()

authRouter.post('/register', registerLimiter, controller.register)
authRouter.post('/login', sensitiveLimiter, controller.login)
authRouter.post('/refresh', refreshLimiter, controller.refresh)
authRouter.post('/logout', controller.logout)
authRouter.post('/recovery/question', sensitiveLimiter, controller.recoveryQuestion)
authRouter.post('/recovery/reset', sensitiveLimiter, controller.recoveryReset)
authRouter.get('/me', authenticate, controller.me)
authRouter.get('/security-question', authenticate, controller.getSecurityQuestionSelf)
authRouter.patch('/profile', authenticate, controller.updateProfile)
authRouter.post('/password', sensitiveLimiter, authenticate, controller.changePassword)
authRouter.post('/avatar', authenticate, parseAvatar, validateAvatar, controller.uploadAvatar)
authRouter.get('/avatar', authenticate, controller.getAvatar)
