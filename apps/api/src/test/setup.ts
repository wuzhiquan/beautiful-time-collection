import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const uploadDir = mkdtempSync(path.join(tmpdir(), 'timebook-test-uploads-'))

process.env.NODE_ENV = 'test'
process.env.PORT ??= '3999'
process.env.DATABASE_URL ??= 'file:./test.db'
process.env.WEB_ORIGIN ??= 'http://localhost:5173'
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-please-do-not-use-in-prod'
process.env.ACCESS_TOKEN_TTL ??= '15m'
process.env.REFRESH_TOKEN_DAYS ??= '7'
process.env.UPLOAD_DIR ??= uploadDir
process.env.MAX_FILE_SIZE_MB ??= '2'
process.env.LOG_LEVEL ??= 'silent'
// 测试里放宽限流，避免用例之间互相影响
process.env.RATE_LIMIT_SENSITIVE_MAX ??= '1000'
process.env.RATE_LIMIT_REGISTER_MAX ??= '1000'
process.env.RATE_LIMIT_REFRESH_MAX ??= '1000'

export const TEST_UPLOAD_DIR = uploadDir
