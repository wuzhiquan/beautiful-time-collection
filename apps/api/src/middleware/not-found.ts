import type { RequestHandler } from 'express'
import { AppError } from '../errors/app-error.js'

export const notFound: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`接口不存在: ${req.method} ${req.originalUrl}`))
}
