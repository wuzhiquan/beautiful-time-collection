import { randomUUID } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { pinoHttp } from 'pino-http'
import { logger } from '../config/logger.js'

const REQUEST_ID_HEADER = 'x-request-id'
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{8,64}$/

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header(REQUEST_ID_HEADER)
  const id = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID()
  req.requestId = id
  res.setHeader(REQUEST_ID_HEADER, id)
  next()
}

export const requestLogging = pinoHttp({
  logger,
  genReqId: (req) => (req as unknown as { requestId?: string }).requestId ?? randomUUID(),
  autoLogging: {
    ignore: (req) => req.url === '/health' || req.url === '/ready',
  },
})
