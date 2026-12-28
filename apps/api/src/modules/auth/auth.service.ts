import bcrypt from 'bcryptjs'
import { Prisma } from '@prisma/client'
import type { AuthUser } from '@timebook/shared'
import { prisma } from '../../lib/prisma.js'
import { env } from '../../config/env.js'
import { AppError } from '../../errors/app-error.js'
import {
  deleteStoredFiles,
  looksLikeSupportedImageFile,
  resolveStoredPath,
  saveImage,
} from '../entries/storage.js'
import { generateRefreshToken, hashToken, signAccessToken } from './tokens.js'
import type {
  ChangePasswordInput,
  LoginInput,
  RecoveryQuestionInput,
  RecoveryResetInput,
  RegisterInput,
  UpdateProfileInput,
} from './auth.schemas.js'

const BCRYPT_ROUNDS = 10

export interface AuthSession {
  accessToken: string
  refreshToken: string
  refreshTokenExpiresAt: Date
  user: AuthUser
}

interface UserRow {
  id: string
  email: string
  displayName: string
  avatarUrl: string | null
  createdAt: Date
  postcardTemplate: string
  postcardTips: string
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** 密保答案统一规范化：去首尾空白 + 转小写 */
export function normalizeSecurityAnswer(answer: string): string {
  return answer.trim().toLowerCase()
}

function toAuthUser(user: UserRow): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ?? null,
    createdAt: user.createdAt.toISOString(),
    postcardTemplate: user.postcardTemplate,
    postcardTips: user.postcardTips,
  }
}

function hashSecret(value: string): Promise<string> {
  return bcrypt.hash(value, BCRYPT_ROUNDS)
}

function verifySecret(value: string, hash: string): Promise<boolean> {
  return bcrypt.compare(value, hash)
}

let dummyPasswordHash: string | null = null
/** 账号不存在时用于对齐响应耗时，避免用户枚举 */
async function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= await hashSecret('__no_such_password__')
  return dummyPasswordHash
}

let dummyAnswerHash: string | null = null
async function getDummyAnswerHash(): Promise<string> {
  dummyAnswerHash ??= await hashSecret('__no_such_answer__')
  return dummyAnswerHash
}

async function issueRefreshToken(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = generateRefreshToken()
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000)
  await prisma.refreshToken.create({
    data: { tokenHash: hashToken(token), expiresAt, userId },
  })
  return { token, expiresAt }
}

export async function register(input: RegisterInput): Promise<AuthSession> {
  const email = normalizeEmail(input.email)
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) {
    throw AppError.conflict('该邮箱已被注册', 'EMAIL_ALREADY_REGISTERED')
  }

  const user = await prisma.user.create({
    data: {
      email,
      displayName: input.displayName,
      passwordHash: await hashSecret(input.password),
      securityQuestion: input.securityQuestion,
      securityAnswerHash: await hashSecret(normalizeSecurityAnswer(input.securityAnswer)),
      postcardTemplate: 'kraft',
      postcardTips: '美好时光集 · 留住此刻',
    },
    select: { id: true, email: true, displayName: true, avatarUrl: true, createdAt: true, postcardTemplate: true, postcardTips: true },
  })

  const refresh = await issueRefreshToken(user.id)
  return {
    accessToken: signAccessToken(user.id),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
    user: toAuthUser(user),
  }
}

export async function login(input: LoginInput): Promise<AuthSession> {
  const email = normalizeEmail(input.email)
  const user = await prisma.user.findUnique({ where: { email } })

  const passwordMatched = await verifySecret(input.password, user?.passwordHash ?? (await getDummyPasswordHash()))

  if (!user || !passwordMatched) {
    // 账号不存在与密码错误返回完全一致的信息，避免账号探测
    throw AppError.unauthorized('邮箱或密码不正确', 'INVALID_CREDENTIALS')
  }

  const refresh = await issueRefreshToken(user.id)
  return {
    accessToken: signAccessToken(user.id),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
    user: toAuthUser(user),
  }
}

export async function refreshSession(rawToken: string | undefined): Promise<AuthSession> {
  if (!rawToken) {
    throw AppError.unauthorized('缺少刷新令牌', 'REFRESH_TOKEN_MISSING')
  }

  const record = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) } })
  if (!record || record.revokedAt || record.expiresAt.getTime() <= Date.now()) {
    throw AppError.unauthorized('刷新令牌无效或已过期', 'REFRESH_TOKEN_INVALID')
  }

  // 轮换：旧令牌立即失效，签发新令牌
  await prisma.refreshToken.update({
    where: { id: record.id },
    data: { revokedAt: new Date() },
  })

  const user = await prisma.user.findUnique({
    where: { id: record.userId },
    select: { id: true, email: true, displayName: true, avatarUrl: true, createdAt: true, postcardTemplate: true, postcardTips: true },
  })
  if (!user) {
    throw AppError.unauthorized('刷新令牌无效或已过期', 'REFRESH_TOKEN_INVALID')
  }

  const refresh = await issueRefreshToken(user.id)
  return {
    accessToken: signAccessToken(user.id),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
    user: toAuthUser(user),
  }
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) {
    return
  }
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

/** 账号不存在时返回形似真实的诱饵问题，避免账号探测 */
const DECOY_QUESTIONS = [
  '你童年最好的朋友叫什么名字？',
  '你就读的第一所学校叫什么名字？',
  '你最喜欢的一本书叫什么名字？',
  '你小时候的昵称是什么？',
]

function decoyQuestion(email: string): string {
  const digest = hashToken(email)
  return DECOY_QUESTIONS[parseInt(digest.slice(0, 2), 16) % DECOY_QUESTIONS.length]!
}

export async function getSecurityQuestion(input: RecoveryQuestionInput): Promise<{ securityQuestion: string }> {
  const email = normalizeEmail(input.email)
  const user = await prisma.user.findUnique({
    where: { email },
    select: { securityQuestion: true },
  })
  return { securityQuestion: user?.securityQuestion ?? decoyQuestion(email) }
}

export async function resetPassword(input: RecoveryResetInput): Promise<AuthSession> {
  const email = normalizeEmail(input.email)
  const user = await prisma.user.findUnique({ where: { email } })

  const answerMatched = await verifySecret(
    normalizeSecurityAnswer(input.securityAnswer),
    user?.securityAnswerHash ?? (await getDummyAnswerHash()),
  )

  if (!user || !answerMatched) {
    throw AppError.badRequest('密保答案不正确，无法重置密码', 'RECOVERY_FAILED')
  }

  const passwordHash = await hashSecret(input.newPassword)

  // 密码重置后撤销该用户的全部刷新令牌
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } })

  const refresh = await issueRefreshToken(user.id)
  return {
    accessToken: signAccessToken(user.id),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
    user: toAuthUser(user),
  }
}

export async function getProfile(userId: string): Promise<AuthUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, displayName: true, avatarUrl: true, createdAt: true, postcardTemplate: true, postcardTips: true },
  })
  if (!user) {
    throw AppError.notFound('用户不存在', 'USER_NOT_FOUND')
  }
  return toAuthUser(user)
}

/* ------------------------------------------------------------------ */
/* 个人资料 / 头像 / 改密                                               */
/* ------------------------------------------------------------------ */

const PROFILE_SELECT = {
  id: true,
  email: true,
  displayName: true,
  avatarUrl: true,
  createdAt: true,
  postcardTemplate: true,
  postcardTips: true,
} as const satisfies Prisma.UserSelect

export async function updateProfile(userId: string, input: UpdateProfileInput): Promise<AuthUser> {
  // 修改密保必须问题与答案同时提供
  if (Boolean(input.securityQuestion) !== Boolean(input.securityAnswer)) {
    throw AppError.badRequest('修改密保问题需要同时填写问题与答案', 'SECURITY_QUESTION_INCOMPLETE')
  }

  const data: Prisma.UserUpdateInput = {}
  if (input.displayName !== undefined) data.displayName = input.displayName
  if (input.securityQuestion !== undefined) data.securityQuestion = input.securityQuestion
  if (input.securityAnswer !== undefined) {
    data.securityAnswerHash = await hashSecret(normalizeSecurityAnswer(input.securityAnswer))
  }
  if (input.postcardTemplate !== undefined) data.postcardTemplate = input.postcardTemplate
  // tips 允许为空字符串（清空底部文案）；undefined 表示不修改
  if (input.postcardTips !== undefined) data.postcardTips = input.postcardTips

  // avatarUrl 仅允许置空（移除头像）；真实写入由上传接口负责
  if (input.avatarUrl !== undefined) {
    if (input.avatarUrl === null) {
      const current = await prisma.user.findUnique({
        where: { id: userId },
        select: { avatarUrl: true },
      })
      if (current?.avatarUrl) {
        await deleteStoredFiles(userId, [current.avatarUrl])
      }
      data.avatarUrl = null
    }
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: PROFILE_SELECT,
  })
  return toAuthUser(user)
}

export async function getOwnSecurityQuestion(userId: string): Promise<{ securityQuestion: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { securityQuestion: true },
  })
  if (!user) {
    throw AppError.notFound('用户不存在', 'USER_NOT_FOUND')
  }
  return { securityQuestion: user.securityQuestion }
}

export async function changePassword(userId: string, input: ChangePasswordInput): Promise<AuthSession> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      displayName: true,
      avatarUrl: true,
      createdAt: true,
      postcardTemplate: true,
      postcardTips: true,
      securityAnswerHash: true,
    },
  })
  if (!user) {
    throw AppError.notFound('用户不存在', 'USER_NOT_FOUND')
  }

  // 修改密码前先验证密保答案
  const answerMatched = await verifySecret(normalizeSecurityAnswer(input.securityAnswer), user.securityAnswerHash)
  if (!answerMatched) {
    throw AppError.badRequest('密保答案不正确，无法修改密码', 'CHANGE_PASSWORD_FAILED')
  }

  const passwordHash = await hashSecret(input.newPassword)

  // 改密后撤销该用户全部刷新令牌（登出其它设备），再为当前会话签发新令牌
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } })

  const refresh = await issueRefreshToken(userId)
  return {
    accessToken: signAccessToken(userId),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
    user: toAuthUser(user),
  }
}

export interface AvatarResult {
  avatarUrl: string
  mimeType: string
}

export async function uploadAvatar(userId: string, file: { path?: string; buffer?: Buffer; originalname: string; mimetype: string; size: number }): Promise<AvatarResult> {
  const stored = await saveImage(userId, {
    path: file.path,
    buffer: file.buffer,
    originalname: file.originalname,
    mimetype: file.mimetype,
    size: file.size,
  })

  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  })
  if (current?.avatarUrl) {
    await deleteStoredFiles(userId, [current.avatarUrl])
  }

  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: stored.storageName },
  })

  return { avatarUrl: stored.storageName, mimeType: stored.mimeType }
}

export interface AvatarFile {
  absolutePath: string
  extension: string
}

export async function getOwnAvatar(userId: string): Promise<AvatarFile> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  })
  if (!user?.avatarUrl) {
    throw AppError.notFound('尚未设置头像', 'AVATAR_NOT_SET')
  }
  const absolutePath = resolveStoredPath(userId, user.avatarUrl)
  const extension = user.avatarUrl.split('.').pop()?.toLowerCase() ?? 'bin'
  return { absolutePath, extension }
}
