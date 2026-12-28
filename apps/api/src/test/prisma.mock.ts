/**
 * 轻量内存版 Prisma 客户端，仅覆盖本项目 service 用到的查询能力。
 * 目的是让测试在没有任何外部依赖（无 SQLite / 无 prisma engine）的情况下可运行。
 */

type Row = Record<string, unknown>

interface State {
  users: Row[]
  refreshTokens: Row[]
  entries: Row[]
  images: Row[]
  events: Row[]
}

type TableKey = keyof State

const TABLE_NAMES: Record<TableKey, string> = {
  users: 'User',
  refreshTokens: 'RefreshToken',
  entries: 'LifeEntry',
  images: 'EntryImage',
  events: 'ImportantEvent',
}

const state: State = { users: [], refreshTokens: [], entries: [], images: [], events: [] }

let counter = 0
const nextId = (prefix: string): string => `${prefix}_${++counter}`

export function resetMockPrisma(): void {
  state.users = []
  state.refreshTokens = []
  state.entries = []
  state.images = []
  state.events = []
  counter = 0
}

export function mockState(): State {
  return state
}

function rowsOf(key: TableKey): Row[] {
  return state[key]
}

/** 解析关系字段（如 EntryImage.entry）以支持嵌套 where 过滤 */
function resolveField(table: string, row: Row, key: string): unknown {
  if (table === 'EntryImage') {
    const entry = state.entries.find((candidate) => candidate.id === row.entryId)
    if (key === 'entry') return entry
    if (key === 'userId') return entry?.userId
  }
  if (table === 'LifeEntry' && key === 'user') {
    return state.users.find((user) => user.id === row.userId)
  }
  return row[key]
}

function compare(value: unknown, cond: unknown): boolean {
  // SQLite 中未写入的可空列等价于 null
  if (cond === null) return value === null || value === undefined
  if (cond === undefined) return value === undefined || value === null
  if (cond instanceof Date) return value instanceof Date && value.getTime() === cond.getTime()
  if (Array.isArray(cond)) return cond.includes(value)
  if (typeof cond === 'object') {
    const record = cond as Record<string, unknown>
    if ('in' in record) return (record.in as unknown[]).includes(value)
    if ('gte' in record) return Number(value) >= Number(record.gte)
    if ('lte' in record) return Number(value) <= Number(record.lte)
    if ('contains' in record) return String(value ?? '').includes(String(record.contains))
    if (value && typeof value === 'object') {
      return Object.entries(record).every(([k, c]) => compare((value as Row)[k], c))
    }
    return false
  }
  return value === cond
}

function matches(table: string, row: Row, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([key, cond]) => compare(resolveField(table, row, key), cond))
}

function hydrate(table: string, row: Row): Row {
  if (table === 'LifeEntry') {
    return { ...row, images: state.images.filter((image) => image.entryId === row.id) }
  }
  return { ...row }
}

function sortRows(rows: Row[], orderBy?: Array<Record<string, 'asc' | 'desc'>>): Row[] {
  if (!orderBy || orderBy.length === 0) return rows
  return [...rows].sort((a, b) => {
    for (const rule of orderBy) {
      for (const [field, dir] of Object.entries(rule)) {
        const av = a[field] instanceof Date ? (a[field] as Date).getTime() : (a[field] as number)
        const bv = b[field] instanceof Date ? (b[field] as Date).getTime() : (b[field] as number)
        if (av === bv) continue
        const less = av < bv
        return dir === 'desc' ? (less ? 1 : -1) : less ? -1 : 1
      }
    }
    return 0
  })
}

interface CreateArgs {
  data: Record<string, unknown>
}

function createRow(key: TableKey, args: CreateArgs): Row {
  const table = TABLE_NAMES[key]
  const row: Row = { id: nextId(key), createdAt: new Date(), updatedAt: new Date() }

  const nested: Row[] = []
  for (const [field, value] of Object.entries(args.data)) {
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>
      if (record.create && typeof record.create === 'object') {
        nested.push(...(Array.isArray(record.create) ? (record.create as Row[]) : [record.create as Row]))
        continue
      }
    }
    row[field] = value
  }

  rowsOf(key).push(row)

  if (table === 'LifeEntry') {
    for (const item of nested) {
      state.images.push({ id: nextId('images'), createdAt: new Date(), ...item, entryId: row.id })
    }
  }

  return hydrate(table, row)
}

function findOne(key: TableKey, args: { where: Record<string, unknown> }): Row | null {
  const table = TABLE_NAMES[key]
  const row = rowsOf(key).find((candidate) => matches(table, candidate, args.where))
  return row ? hydrate(table, row) : null
}

interface FindManyArgs {
  where?: Record<string, unknown>
  orderBy?: Array<Record<string, 'asc' | 'desc'>>
  skip?: number
  take?: number
}

function findMany(key: TableKey, args: FindManyArgs = {}): Row[] {
  const table = TABLE_NAMES[key]
  const filtered = rowsOf(key).filter((row) => matches(table, row, args.where ?? {}))
  const sorted = sortRows(filtered, args.orderBy)
  const start = args.skip ?? 0
  const end = args.take === undefined ? undefined : start + args.take
  return sorted.slice(start, end).map((row) => hydrate(table, row))
}

function count(key: TableKey, args: { where?: Record<string, unknown> } = {}): number {
  const table = TABLE_NAMES[key]
  return rowsOf(key).filter((row) => matches(table, row, args.where ?? {})).length
}

function update(key: TableKey, args: { where: Record<string, unknown>; data: Record<string, unknown> }): Row {
  const table = TABLE_NAMES[key]
  const row = rowsOf(key).find((candidate) => matches(table, candidate, args.where))
  if (!row) throw new Error(`mock prisma: ${table} record not found`)
  Object.assign(row, args.data, { updatedAt: new Date() })
  return hydrate(table, row)
}

function updateMany(
  key: TableKey,
  args: { where: Record<string, unknown>; data: Record<string, unknown> },
): { count: number } {
  const table = TABLE_NAMES[key]
  const rows = rowsOf(key).filter((candidate) => matches(table, candidate, args.where))
  for (const row of rows) {
    Object.assign(row, args.data, { updatedAt: new Date() })
  }
  return { count: rows.length }
}

function deleteOne(key: TableKey, args: { where: Record<string, unknown> }): Row {
  const table = TABLE_NAMES[key]
  const rows = rowsOf(key)
  const index = rows.findIndex((candidate) => matches(table, candidate, args.where))
  if (index < 0) throw new Error(`mock prisma: ${table} record not found`)
  const [removed] = rows.splice(index, 1)
  if (table === 'LifeEntry') {
    state.images = state.images.filter((image) => image.entryId !== removed!.id)
  }
  return hydrate(table, removed!)
}

function deleteMany(key: TableKey, args: { where?: Record<string, unknown> } = {}): { count: number } {
  const table = TABLE_NAMES[key]
  const rows = rowsOf(key)
  const keep = rows.filter((row) => !matches(table, row, args.where ?? {}))
  const removed = rows.length - keep.length
  state[key] = keep
  return { count: removed }
}

function createMany(key: TableKey, args: { data: Row[] }): { count: number } {
  for (const item of args.data) {
    rowsOf(key).push({ id: nextId(key), createdAt: new Date(), ...item })
  }
  return { count: args.data.length }
}

function model(key: TableKey) {
  return {
    create: (args: CreateArgs) => Promise.resolve(createRow(key, args)),
    createMany: (args: { data: Row[] }) => Promise.resolve(createMany(key, args)),
    findUnique: (args: { where: Record<string, unknown> }) => Promise.resolve(findOne(key, args)),
    findFirst: (args: { where: Record<string, unknown> }) => Promise.resolve(findOne(key, args)),
    findMany: (args?: FindManyArgs) => Promise.resolve(findMany(key, args)),
    count: (args?: { where?: Record<string, unknown> }) => Promise.resolve(count(key, args)),
    update: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) =>
      Promise.resolve(update(key, args)),
    updateMany: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) =>
      Promise.resolve(updateMany(key, args)),
    delete: (args: { where: Record<string, unknown> }) => Promise.resolve(deleteOne(key, args)),
    deleteMany: (args?: { where?: Record<string, unknown> }) => Promise.resolve(deleteMany(key, args)),
  }
}

export const mockPrisma = {
  user: model('users'),
  refreshToken: model('refreshTokens'),
  lifeEntry: model('entries'),
  entryImage: model('images'),
  importantEvent: model('events'),
  $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(mockPrisma),
  $queryRawUnsafe: () => Promise.resolve([{ '1': 1 }]),
  $disconnect: () => Promise.resolve(),
}

export type MockPrisma = typeof mockPrisma
