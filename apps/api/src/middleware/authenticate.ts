import type { RequestHandler } from 'express'
import { verifyAccessToken } from '../modules/auth/tokens.js'
import { AppError } from '../errors/app-error.js'

const BEARER_PATTERN = /^Bearer\s+(.+)$/i

/** 校验 Authorization: Bearer <accessToken>，并把身份写入 req.authUser */
export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.header('authorization')
  const match = header ? BEARER_PATTERN.exec(header.trim()) : null
  const token = match?.[1]

  if (!token) {
    next(AppError.unauthorized('缺少访问令牌'))
    return
  }

  try {
    const payload = verifyAccessToken(token)
    req.authUser = { id: payload.userId }
    next()
  } catch {
    next(AppError.unauthorized('访问令牌无效或已过期', 'INVALID_ACCESS_TOKEN'))
  }
}
