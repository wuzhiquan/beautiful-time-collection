import { mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { unlink as unlinkP } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import multer from 'multer'
import type { NextFunction, Request, Response } from 'express'
import { AppError } from '../../errors/app-error.js'
import { env } from '../../config/env.js'
import { ALLOWED_IMAGE_MIME, looksLikeSupportedImageFile, uploadRoot } from '../entries/storage.js'

const AVATAR_FIELD = 'avatar'

/** 磁盘暂存目录：与 entries 上传共用根目录下的 .tmp，保存时由 saveImage 移走 */
const tempDir = path.join(uploadRoot(), '.tmp')
mkdirSync(tempDir, { recursive: true })

// 启动时清理上次异常退出残留的临时碎片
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
    files: 1,
    fields: 10,
    parts: 12,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_MIME[file.mimetype]) {
      callback(AppError.unsupportedMediaType('仅支持 jpeg / png / webp / gif 图片'))
      return
    }
    callback(null, true)
  },
})

export const parseAvatar = (req: Request, res: Response, next: NextFunction): void => {
  upload.single(AVATAR_FIELD)(req, res, (err) => {
    // 无论成功或失败，响应结束后清理仍留在临时目录的碎片
    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      const file = req.file as Express.Multer.File | undefined
      if (file?.path) unlinkP(file.path).catch(() => {})
    }
    res.once('finish', cleanup)
    res.once('close', cleanup)
    next(err)
  })
}

/** multer 之后的二次校验：真实文件内容（从磁盘读取文件头，不载入内存） */
export async function validateAvatar(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const file = req.file as Express.Multer.File | undefined
    if (!file) {
      next(AppError.badRequest('请选择要上传的图片', 'NO_AVATAR_FILE'))
      return
    }
    if (!(await looksLikeSupportedImageFile(file.path))) {
      unlinkP(file.path).catch(() => {})
      next(AppError.unsupportedMediaType('文件内容不是受支持的图片格式'))
      return
    }
    next()
  } catch (error) {
    next(error)
  }
}
