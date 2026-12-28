import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import type { Response } from 'supertest'
import { resetMockPrisma } from '../../test/prisma.mock.js'
import { createApp } from '../../app.js'

vi.mock('../../lib/prisma.js', async () => {
  const { mockPrisma } = await import('../../test/prisma.mock.js')
  return {
    prisma: mockPrisma,
    disconnectPrisma: () => Promise.resolve(),
    checkDatabase: () => Promise.resolve(true),
  }
})

const app = createApp()

const REFRESH_COOKIE = 'tb_refresh'

function payload(email: string, overrides: Record<string, unknown> = {}) {
  return {
    email,
    displayName: '时光用户',
    password: 'password123',
    securityQuestion: '我的宠物叫什么名字？',
    securityAnswer: '  MiMi ',
    ...overrides,
  }
}

function cookieOf(res: Response, name = REFRESH_COOKIE): string {
  const raw = res.headers['set-cookie']
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  const found = list.find((cookie) => cookie.startsWith(`${name}=`))
  if (!found) throw new Error(`cookie ${name} not found: ${JSON.stringify(list)}`)
  return found.split(';')[0]!
}

async function register(email: string) {
  return request(app).post('/api/auth/register').send(payload(email))
}

describe('auth', () => {
  beforeEach(() => {
    resetMockPrisma()
  })

  it('注册成功：返回访问令牌与 httpOnly 刷新 cookie', async () => {
    const res = await register('alice@example.com')

    expect(res.status).toBe(201)
    expect(res.body.data.accessToken).toEqual(expect.any(String))
    expect(res.body.data.user).toMatchObject({ email: 'alice@example.com', displayName: '时光用户' })
    expect(res.body.data.user).not.toHaveProperty('passwordHash')

    const cookie = cookieOf(res)
    expect(cookie.startsWith(`${REFRESH_COOKIE}=`)).toBe(true)
    const raw = res.headers['set-cookie'] as string[]
    expect(raw.join(';')).toContain('HttpOnly')
    expect(raw.join(';')).toContain('SameSite=Lax')
    expect(raw.join(';')).toContain('Path=/api/auth')
  })

  it('邮箱重复注册返回 409', async () => {
    await register('alice@example.com')
    const res = await register('alice@example.com')

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('EMAIL_ALREADY_REGISTERED')
  })

  it('参数不合法返回 400 且带 details', async () => {
    const res = await request(app).post('/api/auth/register').send(payload('not-an-email', { password: '123' }))

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(Array.isArray(res.body.error.details)).toBe(true)
    expect(res.body.error.requestId).toEqual(expect.any(String))
  })

  it('登录成功，密码错误与账号不存在返回完全一致的模糊信息', async () => {
    await register('alice@example.com')

    const success = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'password123' })
    expect(success.status).toBe(200)
    expect(success.body.data.accessToken).toEqual(expect.any(String))

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'wrong-password' })
    const unknownAccount = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@example.com', password: 'wrong-password' })

    expect(wrongPassword.status).toBe(401)
    expect(unknownAccount.status).toBe(401)
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS')
    expect(unknownAccount.body.error).toMatchObject({
      code: wrongPassword.body.error.code,
      message: wrongPassword.body.error.message,
    })
  })

  it('GET /me：无令牌 401，有效令牌返回用户信息', async () => {
    const anonymous = await request(app).get('/api/auth/me')
    expect(anonymous.status).toBe(401)
    expect(anonymous.body.error.code).toBe('UNAUTHORIZED')

    const registered = await register('alice@example.com')
    const accessToken = registered.body.data.accessToken as string
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`)

    expect(me.status).toBe(200)
    expect(me.body.data).toMatchObject({ email: 'alice@example.com', id: registered.body.data.user.id })

    const tampered = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}x`)
    expect(tampered.status).toBe(401)
    expect(tampered.body.error.code).toBe('INVALID_ACCESS_TOKEN')
  })

  it('刷新令牌轮换：旧令牌只能使用一次', async () => {
    const registered = await register('alice@example.com')
    const firstCookie = cookieOf(registered)

    const refreshed = await request(app).post('/api/auth/refresh').set('Cookie', firstCookie)
    expect(refreshed.status).toBe(200)
    expect(refreshed.body.data.accessToken).toEqual(expect.any(String))

    const secondCookie = cookieOf(refreshed)
    expect(secondCookie).not.toBe(firstCookie)

    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', firstCookie)
    expect(reuse.status).toBe(401)
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_INVALID')
  })

  it('登出后刷新令牌失效，且清除 cookie', async () => {
    const registered = await register('alice@example.com')
    const cookie = cookieOf(registered)

    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie)
    expect(logout.status).toBe(200)
    expect((logout.headers['set-cookie'] ?? []).join(';')).toContain(`${REFRESH_COOKIE}=;`)

    const afterLogout = await request(app).post('/api/auth/refresh').set('Cookie', cookie)
    expect(afterLogout.status).toBe(401)
  })

  it('无刷新 cookie 时刷新返回 401', async () => {
    const res = await request(app).post('/api/auth/refresh')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('REFRESH_TOKEN_MISSING')
  })

  it('找回密码：未知邮箱同样返回 200，避免账号探测', async () => {
    await register('alice@example.com')

    const known = await request(app).post('/api/auth/recovery/question').send({ email: 'alice@example.com' })
    const unknown = await request(app).post('/api/auth/recovery/question').send({ email: 'ghost@example.com' })

    expect(known.status).toBe(200)
    expect(known.body.data.securityQuestion).toBe('我的宠物叫什么名字？')
    expect(unknown.status).toBe(200)
    expect(unknown.body.data.securityQuestion).toEqual(expect.any(String))
  })

  it('密保答案规范化（trim + 小写）后重置密码，并撤销全部刷新令牌', async () => {
    const registered = await register('alice@example.com')
    const oldCookie = cookieOf(registered)

    const wrongAnswer = await request(app)
      .post('/api/auth/recovery/reset')
      .send({ email: 'alice@example.com', securityAnswer: 'nope', newPassword: 'new-password-1' })
    expect(wrongAnswer.status).toBe(400)
    expect(wrongAnswer.body.error.code).toBe('RECOVERY_FAILED')

    const reset = await request(app)
      .post('/api/auth/recovery/reset')
      .send({ email: 'alice@example.com', securityAnswer: ' mimi ', newPassword: 'new-password-1' })
    expect(reset.status).toBe(200)
    expect(reset.body.data.accessToken).toEqual(expect.any(String))

    const reuseOldToken = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie)
    expect(reuseOldToken.status).toBe(401)

    const loginWithNewPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'new-password-1' })
    expect(loginWithNewPassword.status).toBe(200)
  })

  it('未知接口返回 404 且带 requestId', async () => {
    const res = await request(app).get('/api/not-exist')

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
    expect(res.body.error.requestId).toEqual(expect.any(String))
  })

  it('健康检查可用', async () => {
    const health = await request(app).get('/health')
    expect(health.status).toBe(200)
    expect(health.body.data.status).toBe('ok')

    const ready = await request(app).get('/ready')
    expect(ready.status).toBe(200)
    expect(ready.body.data.status).toBe('ready')
  })
})
