import type { ApiErrorBody } from '@timebook/shared'

/**
 * 统一 API 客户端
 * - base URL 来自 VITE_API_BASE_URL（默认 /api），路径一律以 / 开头（如 /auth/login）
 * - access token 仅保存在模块内存中，不写入 localStorage / sessionStorage
 * - 401 时单飞（single-flight）调用 POST /auth/refresh 并只重试一次
 */

const RAW_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined | null)?.trim() || '/api'
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly details?: unknown

  constructor(payload: {
    status: number
    code: string
    message: string
    requestId?: string
    details?: unknown
  }) {
    super(payload.message)
    this.name = 'ApiError'
    this.status = payload.status
    this.code = payload.code
    this.requestId = payload.requestId
    this.details = payload.details
  }

  /** 登录态失效或权限不足，需要回到登录页 */
  get isAuthFailure(): boolean {
    return this.status === 401 || this.status === 403
  }
}

/* ------------------------------------------------------------------ */
/* Token：模块内存                                                      */
/* ------------------------------------------------------------------ */

let accessToken: string | null = null

export function getAccessToken(): string | null {
  return accessToken
}

export function setAccessToken(token: string | null): void {
  accessToken = token
}

/* ------------------------------------------------------------------ */
/* 会话失效广播                                                        */
/* ------------------------------------------------------------------ */

type SessionExpiredListener = () => void
const sessionExpiredListeners = new Set<SessionExpiredListener>()

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener)
  return () => {
    sessionExpiredListeners.delete(listener)
  }
}

function emitSessionExpired(): void {
  sessionExpiredListeners.forEach((listener) => listener())
}

/* ------------------------------------------------------------------ */
/* 错误归一化                                                          */
/* ------------------------------------------------------------------ */

const STATUS_MESSAGE: Record<number, string> = {
  400: '提交的内容不太对，请检查后重试',
  401: '登录状态已失效，请重新登录',
  403: '没有权限进行这个操作',
  404: '找不到对应的内容',
  405: '请求方式不被支持',
  409: '内容有冲突，请刷新后再试',
  413: '上传的文件太大了，请控制在 5MB 以内',
  415: '不支持的文件类型',
  422: '内容校验未通过，请检查填写的字段',
  429: '操作太频繁了，请稍后再试',
  500: '服务器出了点小状况，请稍后重试',
  502: '服务暂时不可用，请稍后重试',
  503: '服务暂时不可用，请稍后重试',
}

function messageForStatus(status: number): string {
  if (STATUS_MESSAGE[status]) return STATUS_MESSAGE[status]
  if (status >= 500) return '服务器出了点小状况，请稍后重试'
  if (status === 0) return '网络连接失败，请检查网络后重试'
  return `请求失败（${status}）`
}

function toApiError(status: number, payload: unknown): ApiError {
  const body = payload as ApiErrorBody | null | undefined
  const error = body && typeof body === 'object' ? body.error : undefined
  return new ApiError({
    status,
    code: error?.code ?? (status === 0 ? 'NETWORK_ERROR' : `HTTP_${status}`),
    message: error?.message ?? messageForStatus(status),
    requestId: error?.requestId,
    details: error?.details,
  })
}

const NETWORK_ERROR = () => new ApiError({ status: 0, code: 'NETWORK_ERROR', message: messageForStatus(0) })

/* ------------------------------------------------------------------ */
/* 刷新：单飞                                                          */
/* ------------------------------------------------------------------ */

let refreshPromise: Promise<string | null> | null = null
/** 最近一次刷新成功的时间戳：用于识别"旧令牌的滞后 401" */
let lastRefreshSuccessAt = 0

async function requestNewAccessToken(): Promise<string | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null

    const text = await response.text()
    if (!text) return null
    const payload = JSON.parse(text) as { data?: { accessToken?: string } } | null
    const token = payload?.data?.accessToken
    if (!token) return null

    accessToken = token
    lastRefreshSuccessAt = Date.now()
    return token
  } catch {
    return null
  }
}

function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    const pending = requestNewAccessToken()
    refreshPromise = pending.finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

/* ------------------------------------------------------------------ */
/* 请求                                                                */
/* ------------------------------------------------------------------ */

export type QueryValue = string | number | boolean | null | undefined

export interface RequestConfig {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  query?: Record<string, QueryValue>
  body?: unknown
  form?: FormData
  signal?: AbortSignal
  /** 401 时不做刷新重试（登录、刷新、找回密码等接口使用） */
  skipRefresh?: boolean
  /** 直接返回二进制内容（图片下载） */
  asBlob?: boolean
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
  if (!query) return url

  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const qs = search.toString()
  return qs ? `${url}?${qs}` : url
}

async function parseErrorPayload(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '')
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

async function request<T>(path: string, config: RequestConfig = {}, retried = false): Promise<T> {
  const { method = 'GET', query, body, form, signal, skipRefresh, asBlob } = config

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`

  let payload: BodyInit | undefined
  if (form) {
    // 交给浏览器自动写入 multipart boundary
    payload = form
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      credentials: 'include',
      body: payload,
      signal,
    })
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error
    throw NETWORK_ERROR()
  }

  // 401：单飞刷新后仅重试一次
  if (response.status === 401 && !retried && !skipRefresh && path !== '/auth/refresh') {
    let nextToken = await refreshAccessToken()
    if (!nextToken && accessToken && Date.now() - lastRefreshSuccessAt < 3000) {
      // 刚刚刷新成功过（刷新令牌已轮换作废），本次 401 是旧令牌发出的
      // 滞后响应（并发请求竞态），直接携带新令牌重试即可
      nextToken = accessToken
    }
    if (nextToken) {
      return request<T>(path, config, true)
    }
    accessToken = null
    emitSessionExpired()
  }

  if (asBlob) {
    if (!response.ok) throw toApiError(response.status, await parseErrorPayload(response))
    return (await response.blob()) as T
  }

  const text = await response.text()
  let parsed: unknown = null
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown
    } catch {
      parsed = text
    }
  }

  if (!response.ok) throw toApiError(response.status, parsed)

  // 契约：成功响应统一为 { data: T }
  if (parsed && typeof parsed === 'object' && 'data' in (parsed as Record<string, unknown>)) {
    return (parsed as { data: T }).data
  }
  return parsed as T
}

export const api = {
  get: <T>(path: string, query?: Record<string, QueryValue>, signal?: AbortSignal) =>
    request<T>(path, { method: 'GET', query, signal }),

  post: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(path, { method: 'POST', body, signal }),

  patch: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(path, { method: 'PATCH', body, signal }),

  put: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(path, { method: 'PUT', body, signal }),

  del: <T>(path: string, signal?: AbortSignal) => request<T>(path, { method: 'DELETE', signal }),

  /** multipart/form-data 提交 */
  form: <T>(path: string, form: FormData, method: 'POST' | 'PATCH' | 'PUT' = 'POST') =>
    request<T>(path, { method, form }),

  /** 二进制下载（图片等） */
  blob: (path: string, signal?: AbortSignal) =>
    request<Blob>(path, { method: 'GET', asBlob: true, signal }),
}
