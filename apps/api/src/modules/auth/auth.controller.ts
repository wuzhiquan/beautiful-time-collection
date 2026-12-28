import type { Request } from 'express'
import { AppError } from '../../errors/app-error.js'
import { ok, asyncHandler } from '../../lib/http.js'
import { requireUserId } from '../../lib/current-user.js'
import { clearRefreshCookie, REFRESH_COOKIE_NAME, setRefreshCookie } from './auth.cookies.js'
import * as authService from './auth.service.js'
import {
  changePasswordSchema,
  loginSchema,
  recoveryQuestionSchema,
  recoveryResetSchema,
  registerSchema,
  updateProfileSchema,
} from './auth.schemas.js'

function readRefreshToken(req: Request): string | undefined {
  const raw = req.cookies?.[REFRESH_COOKIE_NAME]
  return typeof raw === 'string' && raw.length > 0 ? raw : undefined
}

export const register = asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body)
  const session = await authService.register(input)
  setRefreshCookie(res, session.refreshToken, session.refreshTokenExpiresAt)
  ok(res, { accessToken: session.accessToken, user: session.user }, 201)
})

export const login = asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body)
  const session = await authService.login(input)
  setRefreshCookie(res, session.refreshToken, session.refreshTokenExpiresAt)
  ok(res, { accessToken: session.accessToken, user: session.user })
})

export const refresh = asyncHandler(async (req, res) => {
  const session = await authService.refreshSession(readRefreshToken(req))
  setRefreshCookie(res, session.refreshToken, session.refreshTokenExpiresAt)
  ok(res, { accessToken: session.accessToken, user: session.user })
})

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(readRefreshToken(req))
  clearRefreshCookie(res)
  ok(res, { success: true })
})

export const recoveryQuestion = asyncHandler(async (req, res) => {
  const input = recoveryQuestionSchema.parse(req.body)
  ok(res, await authService.getSecurityQuestion(input))
})

export const recoveryReset = asyncHandler(async (req, res) => {
  const input = recoveryResetSchema.parse(req.body)
  const session = await authService.resetPassword(input)
  setRefreshCookie(res, session.refreshToken, session.refreshTokenExpiresAt)
  ok(res, { accessToken: session.accessToken, user: session.user })
})

export const me = asyncHandler(async (req, res) => {
  ok(res, await authService.getProfile(requireUserId(req)))
})

export const updateProfile = asyncHandler(async (req, res) => {
  const input = updateProfileSchema.parse(req.body)
  ok(res, await authService.updateProfile(requireUserId(req), input))
})

export const getSecurityQuestionSelf = asyncHandler(async (req, res) => {
  ok(res, await authService.getOwnSecurityQuestion(requireUserId(req)))
})

export const changePassword = asyncHandler(async (req, res) => {
  const input = changePasswordSchema.parse(req.body)
  const session = await authService.changePassword(requireUserId(req), input)
  setRefreshCookie(res, session.refreshToken, session.refreshTokenExpiresAt)
  ok(res, { accessToken: session.accessToken, user: session.user })
})

export const uploadAvatar = asyncHandler(async (req, res) => {
  const result = await authService.uploadAvatar(requireUserId(req), req.file as Express.Multer.File)
  ok(res, result)
})

export const getAvatar = asyncHandler(async (req, res, next) => {
  const avatar = await authService.getOwnAvatar(requireUserId(req))
  res.setHeader('Cache-Control', 'private, max-age=86400')
  res.type(avatar.extension)
  res.sendFile(avatar.absolutePath, (error) => {
    if (!error || res.headersSent) return
    next(
      (error as { code?: string }).code === 'ENOENT'
        ? AppError.notFound('头像文件不存在', 'AVATAR_NOT_FOUND')
        : error,
    )
  })
})
