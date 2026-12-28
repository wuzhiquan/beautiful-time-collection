import rateLimit from 'express-rate-limit'
import { AppError } from '../errors/app-error.js'
import { env } from '../config/env.js'

export interface LimiterOptions {
  windowMs: number
  limit: number
  message?: string
}

export function createLimiter({ windowMs, limit, message }: LimiterOptions) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(AppError.tooManyRequests(message))
    },
  })
}

const FIFTEEN_MINUTES = 15 * 60 * 1000
const ONE_HOUR = 60 * 60 * 1000

/** 登录 / 找回密码等敏感接口：同 IP 15 分钟内限流 */
export const sensitiveLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: env.RATE_LIMIT_SENSITIVE_MAX,
  message: '尝试次数过多，请稍后再试',
})

/** 注册：同 IP 1 小时内限流 */
export const registerLimiter = createLimiter({
  windowMs: ONE_HOUR,
  limit: env.RATE_LIMIT_REGISTER_MAX,
  message: '注册过于频繁，请稍后再试',
})

/** 刷新令牌：同 IP 15 分钟内限流 */
export const refreshLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: env.RATE_LIMIT_REFRESH_MAX,
  message: '刷新过于频繁，请稍后再试',
})
