import { createHash, randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { SignOptions } from 'jsonwebtoken'
import { env } from '../../config/env.js'

export interface AccessTokenPayload {
  userId: string
}

/** 访问令牌载荷仅包含 userId */
export function signAccessToken(userId: string): string {
  const options: SignOptions = { expiresIn: env.ACCESS_TOKEN_TTL as SignOptions['expiresIn'] }
  return jwt.sign({ userId }, env.JWT_ACCESS_SECRET, options)
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET)
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('malformed access token payload')
  }
  const userId = (payload as { userId?: unknown }).userId
  if (typeof userId !== 'string' || userId.length === 0) {
    throw new Error('malformed access token payload')
  }
  return { userId }
}

/** 刷新令牌原文（只出现在 cookie 中，不落库） */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url')
}

/** 落库/查询用的刷新令牌指纹 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
