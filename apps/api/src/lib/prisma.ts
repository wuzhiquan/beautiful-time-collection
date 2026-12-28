import { PrismaClient } from '@prisma/client'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

function createClient(): PrismaClient {
  return new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createClient()

// 避免开发/测试环境热重载时创建过多连接
if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect()
}

export async function checkDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRawUnsafe('SELECT 1')
    return true
  } catch (error) {
    logger.error({ err: error }, 'database readiness check failed')
    return false
  }
}
