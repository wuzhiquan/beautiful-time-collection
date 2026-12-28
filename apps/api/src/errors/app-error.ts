export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNSUPPORTED_MEDIA_TYPE: 415,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
} as const

export interface AppErrorOptions {
  status?: number
  code?: string
  details?: unknown
  cause?: unknown
}

export class AppError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly details?: unknown
  public readonly isOperational = true

  constructor(message: string, options: AppErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'AppError'
    this.status = options.status ?? HTTP_STATUS.INTERNAL_SERVER_ERROR
    this.code = options.code ?? 'INTERNAL_ERROR'
    this.details = options.details
    Error.captureStackTrace?.(this, AppError)
  }

  static badRequest(message = '请求参数不正确', code = 'BAD_REQUEST', details?: unknown): AppError {
    return new AppError(message, { status: HTTP_STATUS.BAD_REQUEST, code, details })
  }

  static validation(message = '参数校验失败', details?: unknown): AppError {
    return new AppError(message, { status: HTTP_STATUS.BAD_REQUEST, code: 'VALIDATION_ERROR', details })
  }

  static unauthorized(message = '未认证或认证已失效', code = 'UNAUTHORIZED'): AppError {
    return new AppError(message, { status: HTTP_STATUS.UNAUTHORIZED, code })
  }

  static forbidden(message = '没有访问权限', code = 'FORBIDDEN'): AppError {
    return new AppError(message, { status: HTTP_STATUS.FORBIDDEN, code })
  }

  static notFound(message = '资源不存在', code = 'NOT_FOUND'): AppError {
    return new AppError(message, { status: HTTP_STATUS.NOT_FOUND, code })
  }

  static conflict(message = '资源冲突', code = 'CONFLICT'): AppError {
    return new AppError(message, { status: HTTP_STATUS.CONFLICT, code })
  }

  static unsupportedMediaType(message = '不支持的文件类型', code = 'UNSUPPORTED_MEDIA_TYPE'): AppError {
    return new AppError(message, { status: HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE, code })
  }

  static payloadTooLarge(message = '上传文件过大', code = 'FILE_TOO_LARGE'): AppError {
    return new AppError(message, { status: HTTP_STATUS.BAD_REQUEST, code })
  }

  static tooManyRequests(message = '操作过于频繁，请稍后再试', code = 'TOO_MANY_REQUESTS'): AppError {
    return new AppError(message, { status: HTTP_STATUS.TOO_MANY_REQUESTS, code })
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}
