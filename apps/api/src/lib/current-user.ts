import type { Request } from 'express'
import { AppError } from '../errors/app-error.js'

/** 从认证中间件写入的身份中取 userId（路由必须先经过 authenticate） */
export function requireUserId(req: Request): string {
  const userId = req.authUser?.id
  if (!userId) {
    throw AppError.unauthorized('缺少有效身份信息')
  }
  return userId
}
