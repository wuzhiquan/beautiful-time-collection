import type { CookieOptions, Response } from 'express'
import { isProduction } from '../../config/env.js'

export const REFRESH_COOKIE_NAME = 'tb_refresh'
/** 仅在 /api/auth 下传输刷新令牌 */
export const REFRESH_COOKIE_PATH = '/api/auth'

function baseOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction && process.env.COOKIE_SECURE !== 'false',
    path: REFRESH_COOKIE_PATH,
  }
}

export function setRefreshCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(REFRESH_COOKIE_NAME, token, { ...baseOptions(), expires: expiresAt })
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, baseOptions())
}
