import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { env } from './config/env.js'
import { asyncHandler, ok } from './lib/http.js'
import { checkDatabase } from './lib/prisma.js'
import { errorHandler } from './middleware/error-handler.js'
import { requestId, requestLogging } from './middleware/logging.js'
import { notFound } from './middleware/not-found.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { entriesRouter } from './modules/entries/entries.routes.js'
import { eventsRouter } from './modules/events/events.routes.js'
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js'

function webOrigins(): string[] {
  return env.WEB_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)
}

export function createApp() {
  const app = express()
  app.disable('x-powered-by')

  const origins = webOrigins()

  app.use(
    helmet({
      // API 不返回 HTML 文档，且图片需要被前端跨域嵌入
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: false,
    }),
  )
  app.use(
    cors({
      origin: origins.length === 1 ? origins[0] : origins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
    }),
  )

  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: false, limit: '1mb' }))
  app.use(cookieParser())

  app.use(requestId)
  app.use(requestLogging)

  app.get('/health', (_req, res) => {
    ok(res, { status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() })
  })

  app.get(
    '/ready',
    asyncHandler(async (_req, res) => {
      const databaseUp = await checkDatabase()
      ok(res, { status: databaseUp ? 'ready' : 'degraded', database: databaseUp ? 'up' : 'down' }, databaseUp ? 200 : 503)
    }),
  )

  app.use('/api/auth', authRouter)
  app.use('/api/entries', entriesRouter)
  app.use('/api/events', eventsRouter)
  app.use('/api/dashboard', dashboardRouter)

  app.use(notFound)
  app.use(errorHandler)

  return app
}

export default createApp
