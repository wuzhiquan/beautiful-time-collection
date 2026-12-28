import type { Server } from 'node:http'
import { env } from './config/env.js'
import { logger } from './config/logger.js'
import { disconnectPrisma } from './lib/prisma.js'
import { createApp } from './app.js'

const SHUTDOWN_TIMEOUT_MS = 10_000

const app = createApp()
const server: Server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'timebook api started')
})

let shuttingDown = false

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return
  shuttingDown = true
  logger.info({ signal }, 'shutting down')

  const forceExit = setTimeout(() => {
    logger.error('graceful shutdown timed out, forcing exit')
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)
  forceExit.unref()

  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    await disconnectPrisma()
    logger.info('shutdown complete')
    process.exit(0)
  } catch (error) {
    logger.error({ err: error }, 'error during shutdown')
    process.exit(1)
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'uncaught exception')
  void shutdown('uncaughtException')
})
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'unhandled rejection')
  void shutdown('unhandledRejection')
})
