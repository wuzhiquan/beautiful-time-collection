import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import request from 'supertest'
import { resetMockPrisma } from '../../test/prisma.mock.js'
import { createApp } from '../../app.js'
import { TEST_UPLOAD_DIR } from '../../test/setup.js'
import { env } from '../../config/env.js'

vi.mock('../../lib/prisma.js', async () => {
  const { mockPrisma } = await import('../../test/prisma.mock.js')
  return {
    prisma: mockPrisma,
    disconnectPrisma: () => Promise.resolve(),
    checkDatabase: () => Promise.resolve(true),
  }
})

const app = createApp()

const jpeg = (size = 256): Buffer => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, 0x07)])
const fakePng = (): Buffer => Buffer.alloc(256, 0x00)

async function signUp(email: string): Promise<{ token: string; userId: string }> {
  const res = await request(app).post('/api/auth/register').send({
    email,
    displayName: `用户-${email}`,
    password: 'password123',
    securityQuestion: '我的宠物叫什么名字？',
    securityAnswer: 'mimi',
  })
  expect(res.status).toBe(201)
  return { token: res.body.data.accessToken as string, userId: res.body.data.user.id as string }
}

function userDir(userId: string): string {
  return path.join(env.UPLOAD_DIR, userId)
}

function fileCount(userId: string): number {
  const dir = userDir(userId)
  return existsSync(dir) ? readdirSync(dir).length : 0
}

async function createEntry(token: string, content: string, files: Buffer[] = []) {
  let req = request(app)
    .post('/api/entries')
    .set('Authorization', `Bearer ${token}`)
    .field('content', content)
    .field('mood', 'JOYFUL')
    .field('tags', JSON.stringify(['日常', '测试']))
    .field('occurredAt', new Date('2026-01-02T10:00:00.000Z').toISOString())

  files.forEach((buffer, index) => {
    req = req.attach('images', buffer, { filename: `photo-${index}.jpg`, contentType: 'image/jpeg' })
  })
  return req
}

describe('数据隔离（userId 维度）', () => {
  beforeEach(() => {
    resetMockPrisma()
    rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true })
    mkdirSync(TEST_UPLOAD_DIR, { recursive: true })
  })

  afterAll(() => {
    rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true })
  })

  it('生活记录：创建、列表分页与跨用户隔离', async () => {
    const alice = await signUp('alice@example.com')
    const bob = await signUp('bob@example.com')

    const created = await createEntry(alice.token, '今天去看了海', [jpeg()])
    expect(created.status).toBe(201)
    expect(created.body.data.images).toHaveLength(1)
    expect(created.body.data.images[0]).toMatchObject({ originalName: 'photo-0.jpg', mimeType: 'image/jpeg' })
    expect(created.body.data.tags).toEqual(['日常', '测试'])
    expect(fileCount(alice.userId)).toBe(1)

    const aliceList = await request(app).get('/api/entries?page=1&pageSize=12').set('Authorization', `Bearer ${alice.token}`)
    expect(aliceList.status).toBe(200)
    expect(aliceList.body.data).toMatchObject({ page: 1, pageSize: 12, total: 1, totalPages: 1 })
    expect(aliceList.body.data.items).toHaveLength(1)

    const bobList = await request(app).get('/api/entries').set('Authorization', `Bearer ${bob.token}`)
    expect(bobList.body.data.total).toBe(0)
    expect(bobList.body.data.items).toHaveLength(0)

    const entryId = created.body.data.id as string

    // Bob 不能改、不能删、不能看 Alice 的记录和图片
    const bobUpdate = await request(app)
      .put(`/api/entries/${entryId}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ content: '被篡改' })
    expect(bobUpdate.status).toBe(404)
    expect(bobUpdate.body.error.code).toBe('ENTRY_NOT_FOUND')

    const bobDelete = await request(app).delete(`/api/entries/${entryId}`).set('Authorization', `Bearer ${bob.token}`)
    expect(bobDelete.status).toBe(404)
    expect(bobDelete.body.error.code).toBe('ENTRY_NOT_FOUND')

    const imageId = created.body.data.images[0].id as string
    const bobImage = await request(app).get(`/api/entries/images/${imageId}`).set('Authorization', `Bearer ${bob.token}`)
    expect(bobImage.status).toBe(404)
    expect(bobImage.body.error.code).toBe('IMAGE_NOT_FOUND')

    const anonymous = await request(app).get('/api/entries')
    expect(anonymous.status).toBe(401)
  })

  it('更新时移除旧图片会同步清理磁盘文件', async () => {
    const alice = await signUp('alice@example.com')
    const created = await createEntry(alice.token, '带图的记录', [jpeg()])
    const entryId = created.body.data.id as string
    expect(fileCount(alice.userId)).toBe(1)

    const updated = await request(app)
      .put(`/api/entries/${entryId}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ content: '换个文字', keepImageIds: [] })

    expect(updated.status).toBe(200)
    expect(updated.body.data.content).toBe('换个文字')
    expect(updated.body.data.images).toHaveLength(0)
    expect(fileCount(alice.userId)).toBe(0)
  })

  it('上传校验：数量超限、伪装扩展名、体积超限', async () => {
    const alice = await signUp('alice@example.com')

    const tooMany = await createEntry(alice.token, '七张图', Array.from({ length: 7 }, () => jpeg()))
    expect(tooMany.status).toBe(400)
    expect(tooMany.body.error.code).toBe('TOO_MANY_FILES')

    const disguised = await request(app)
      .post('/api/entries')
      .set('Authorization', `Bearer ${alice.token}`)
      .field('content', '伪装 png')
      .field('mood', 'CALM')
      .attach('images', fakePng(), { filename: 'evil.png', contentType: 'image/png' })
    expect(disguised.status).toBe(415)
    expect(disguised.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE')

    const tooLarge = await request(app)
      .post('/api/entries')
      .set('Authorization', `Bearer ${alice.token}`)
      .field('content', '超大图')
      .field('mood', 'CALM')
      .attach('images', jpeg(3 * 1024 * 1024), { filename: 'big.jpg', contentType: 'image/jpeg' })
    expect(tooLarge.status).toBe(400)
    expect(tooLarge.body.error.code).toBe('FILE_TOO_LARGE')
  })

  it('事件：跨用户不可读写，列表按 userId 隔离', async () => {
    const alice = await signUp('alice@example.com')
    const bob = await signUp('bob@example.com')

    const created = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        title: '体检',
        eventAt: new Date('2026-05-01T02:00:00.000Z').toISOString(),
        allDay: true,
        category: '健康',
        priority: 'HIGH',
        notes: '别忘了带医保卡',
      })
    expect(created.status).toBe(201)
    expect(created.body.data).toMatchObject({ title: '体检', allDay: true, priority: 'HIGH' })

    const eventId = created.body.data.id as string

    const bobUpdate = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ title: '篡改' })
    expect(bobUpdate.status).toBe(404)
    expect(bobUpdate.body.error.code).toBe('EVENT_NOT_FOUND')

    const bobDelete = await request(app).delete(`/api/events/${eventId}`).set('Authorization', `Bearer ${bob.token}`)
    expect(bobDelete.status).toBe(404)

    const bobList = await request(app).get('/api/events').set('Authorization', `Bearer ${bob.token}`)
    expect(bobList.body.data).toHaveLength(0)

    const aliceList = await request(app).get('/api/events').set('Authorization', `Bearer ${alice.token}`)
    expect(aliceList.body.data).toHaveLength(1)

    const aliceDelete = await request(app).delete(`/api/events/${eventId}`).set('Authorization', `Bearer ${alice.token}`)
    expect(aliceDelete.status).toBe(200)
    expect(aliceDelete.body.data.id).toBe(eventId)
  })
})
