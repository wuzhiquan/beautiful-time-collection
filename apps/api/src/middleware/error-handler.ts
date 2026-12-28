import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { AppError, HTTP_STATUS, isAppError } from '../errors/app-error.js'
import { logger } from '../config/logger.js'
import type { ApiErrorBody } from '@timebook/shared'

interface ErrorLike {
  status?: number
  statusCode?: number
  code?: string
  message?: string
  details?: unknown
}

function normalize(error: unknown): { status: number; code: string; message: string; details?: unknown } {
  if (isAppError(error)) {
    return { status: error.status, code: error.code, message: error.message, details: error.details }
  }

  if (error instanceof ZodError) {
    return {
      status: HTTP_STATUS.BAD_REQUEST,
      code: 'VALIDATION_ERROR',
      message: '请求参数校验失败',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code,
      })),
    }
  }

  const candidate = error as ErrorLike

  // multer 的各类上传错误
  if (typeof candidate?.code === 'string' && candidate.code.startsWith('LIMIT_')) {
    const map: Record<string, { message: string; code: string }> = {
      LIMIT_FILE_SIZE: { message: '上传文件体积超出限制', code: 'FILE_TOO_LARGE' },
      LIMIT_FILE_COUNT: { message: '上传文件数量超出限制', code: 'TOO_MANY_FILES' },
      LIMIT_UNEXPECTED_FILE: { message: '上传字段不受支持或文件数量超出限制', code: 'TOO_MANY_FILES' },
      LIMIT_PART_COUNT: { message: '上传内容过于复杂', code: 'TOO_MANY_FILES' },
      LIMIT_FIELD_KEY: { message: '字段名过长', code: 'BAD_REQUEST' },
      LIMIT_FIELD_VALUE: { message: '字段值过长', code: 'BAD_REQUEST' },
      LIMIT_FIELD_COUNT: { message: '字段数量超出限制', code: 'BAD_REQUEST' },
    }
    const mapped = map[candidate.code]
    return {
      status: HTTP_STATUS.BAD_REQUEST,
      code: mapped?.code ?? 'BAD_REQUEST',
      message: mapped?.message ?? '上传内容不合法',
    }
  }

  // 请求体过大 / JSON 解析失败
  if (typeof candidate?.code === 'string' && ['ENTITY_TOO_LARGE', 'FST_ERR_CTP_INVALID_MEDIA_TYPE'].includes(candidate.code)) {
    return { status: HTTP_STATUS.BAD_REQUEST, code: candidate.code, message: '请求体过大' }
  }
  if (error instanceof SyntaxError && 'body' in (error as unknown as Record<string, unknown>)) {
    return { status: HTTP_STATUS.BAD_REQUEST, code: 'INVALID_JSON', message: '请求体不是合法的 JSON' }
  }

  const status = typeof candidate?.status === 'number' ? candidate.status : HTTP_STATUS.INTERNAL_SERVER_ERROR
  return {
    status,
    code: candidate?.code ?? 'INTERNAL_ERROR',
    message: status === HTTP_STATUS.INTERNAL_SERVER_ERROR ? '服务器内部错误' : (candidate?.message ?? '请求失败'),
    details: candidate?.details,
  }
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const { status, code, message, details } = normalize(err)
  const requestId = req.requestId ?? res.getHeader('x-request-id')?.toString()

  const logPayload = { err, status, code, requestId }
  if (status >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    logger.error(logPayload, 'unhandled request error')
  } else {
    logger.warn(logPayload, 'request rejected')
  }

  const body: ApiErrorBody = {
    error: {
      code,
      message,
      ...(requestId ? { requestId } : {}),
      ...(details === undefined ? {} : { details }),
    },
  }

  if (res.headersSent) {
    res.end()
    return
  }

  res.status(status).json(body)
}
