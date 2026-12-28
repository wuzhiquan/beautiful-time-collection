import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { ApiEnvelope } from '@timebook/shared'

/** 成功统一返回 { data: ... } */
export function ok<T>(res: Response, data: T, status = 200): Response<ApiEnvelope<T>> {
  return res.status(status).json({ data })
}

type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>

/** 把 async handler 的 rejection 转交给 Express 错误中间件 */
export function asyncHandler(handler: AsyncRouteHandler): RequestHandler {
  return (req, res, next) => {
    void Promise.resolve(handler(req, res, next)).catch(next)
  }
}
