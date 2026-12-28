import { mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { unlink as unlinkP } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import multer from 'multer'
import type { NextFunction, Request, Response } from 'express'
import { AppError } from '../../errors/app-error.js'
import { env } from '../../config/env.js'
import { ALLOWED_IMAGE_MIME, looksLikeSupportedImageFile, uploadRoot } from './storage.js'
import { MAX_IMAGES } from './entries.schemas.js'

export const IMAGE_FIELD = 'images'

/** 磁盘暂存目录：放在上传根目录下，与最终落库目录同盘，move 即可原子重命名 */
const tempDir = path.join(uploadRoot(), '.tmp')
mkdirSync(tempDir, { recursive: true })

// 启动时清理上次异常退出残留的临时碎片；正常流程由响应结束时的 cleanup 处理
try {
  for (const name of readdirSync(tempDir)) {
    try {
      unlinkSync(path.join(tempDir, name))
    } catch {
      /* 忽略单个文件删除失败 */
    }
  }
} catch {
  /* 目录不存在等，忽略 */
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, tempDir),
    filename: (_req, _file, cb) => cb(null, randomUUID()),
  }),
  limits: {
    fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024,
    files: MAX_IMAGES,
    fields: 20,
    parts: MAX_IMAGES + 20,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_MIME[file.mimetype]) {
      callback(AppError.unsupportedMediaType('仅支持 jpeg / png / webp / gif 图片'))
      return
    }
    callback(null, true)
  },
})

export const parseImages = (req: Request, res: Response, next: NextFunction): void => {
  // 确保 multer 的临时目录存在：测试或运行时若被清理（如 rm -rf 上传根目录），
  // 缺席会导致写入 ENOENT → 500。此处幂等重建，避免依赖启动时的一次性创建。
  mkdirSync(tempDir, { recursive: true })
  upload.array(IMAGE_FIELD, MAX_IMAGES)(req, res, (err) => {
    // 无论成功或失败，响应结束后清理仍留在临时目录的碎片文件；
    // 已成功落库的文件会被 saveImage 重命名移走，这里 unlink 会命中 ENOENT 被忽略。
    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      const files = (req.files as Express.Multer.File[] | undefined) ?? []
      for (const file of files) {
        if (file.path) unlinkP(file.path).catch(() => {})
      }
    }
    res.once('finish', cleanup)
    res.once('close', cleanup)
    next(err)
  })
}

/** multer 之后的二次校验：数量 + 真实文件内容（从磁盘读取文件头，不载入内存） */
export async function validateUploadedImages(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const files = (req.files as Express.Multer.File[] | undefined) ?? []

    if (files.length > MAX_IMAGES) {
      next(AppError.badRequest(`单次最多上传 ${MAX_IMAGES} 张图片`, 'TOO_MANY_IMAGES'))
      return
    }

    for (const file of files) {
      if (!(await looksLikeSupportedImageFile(file.path))) {
        next(AppError.unsupportedMediaType(`文件内容不是受支持的图片格式: ${file.originalname}`))
        return
      }
    }

    next()
  } catch (error) {
    next(error)
  }
}
