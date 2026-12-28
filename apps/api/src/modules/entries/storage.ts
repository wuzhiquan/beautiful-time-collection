import { randomUUID } from 'node:crypto'
import { mkdir, unlink, writeFile, rename as renameP, copyFile, unlink as unlinkP, open } from 'node:fs/promises'
import path from 'node:path'
import { env } from '../../config/env.js'
import { logger } from '../../config/logger.js'

export const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export interface IncomingImage {
  /** 磁盘暂存路径（multer diskStorage 写入），二选一 */
  path?: string
  /** 内存缓冲（测试 / 非磁盘来源回退），二选一 */
  buffer?: Buffer
  originalname: string
  mimetype: string
  size: number
}

export interface StoredImage {
  /** 落库名（uuid），不含目录 */
  storageName: string
  originalName: string
  mimeType: string
  size: number
}

/** 按文件内容判断是否为受支持的图片格式，避免只信任客户端声明的 mime */
export function looksLikeSupportedImage(buffer: Buffer | Uint8Array): boolean {
  const b = buffer as Uint8Array
  if (b.length < 12) return false
  // jpeg: FF D8 FF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true
  // png: 89 50 4E 47 0D 0A 1A 0A
  if (
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return true
  }
  // gif: GIF87a / GIF89a
  if (
    b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 &&
    ((b[4] === 0x37 && b[5] === 0x61) || (b[4] === 0x39 && b[5] === 0x61))
  ) {
    return true
  }
  // webp: RIFF....WEBP
  if (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return true
  }
  return false
}

/** 从磁盘读取文件头（最多 12 字节）判断图片格式，避免把整文件读进内存 */
export async function looksLikeSupportedImageFile(filePath: string): Promise<boolean> {
  let handle: Awaited<ReturnType<typeof open>> | undefined
  try {
    handle = await open(filePath, 'r')
    const buf = Buffer.alloc(12)
    const { bytesRead } = await handle.read(buf, 0, 12, 0)
    return looksLikeSupportedImage(buf.subarray(0, bytesRead))
  } catch {
    return false
  } finally {
    await handle?.close()
  }
}

/** 只保留文件基名，忽略客户端可能传入的路径 */
export function safeOriginalName(name: string): string {
  const base = path.basename(name.replace(/\\/g, '/')).trim()
  const cleaned = base.replace(/[^\w.\-一-龥]/g, '_')
  return cleaned.slice(0, 120) || 'image'
}

export function uploadRoot(): string {
  return path.resolve(process.cwd(), env.UPLOAD_DIR)
}

export function userUploadDir(userId: string): string {
  return path.join(uploadRoot(), userId)
}

/** 由存储名解析绝对路径，并确保不会越出上传根目录 */
export function resolveStoredPath(userId: string, storageName: string): string {
  const root = path.resolve(uploadRoot())
  const target = path.resolve(path.join(root, userId, path.basename(storageName)))
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error('resolved path escapes upload directory')
  }
  return target
}

/**
 * 将临时文件移到最终位置：同盘直接 rename（原子、零拷贝），
 * 跨设备时回退为 copy + unlink，全程不把文件内容载入内存。
 */
async function moveFile(src: string, dest: string): Promise<void> {
  try {
    await renameP(src, dest)
  } catch (error) {
    if ((error as { code?: string }).code === 'EXDEV') {
      await copyFile(src, dest)
      await unlinkP(src)
    } else {
      throw error
    }
  }
}

export async function saveImage(userId: string, file: IncomingImage): Promise<StoredImage> {
  const dir = userUploadDir(userId)
  await mkdir(dir, { recursive: true })

  const ext = ALLOWED_IMAGE_MIME[file.mimetype] ?? 'bin'
  const storageName = `${randomUUID()}.${ext}`
  const target = path.join(dir, storageName)

  if (file.path) {
    // 磁盘暂存：直接移动，不把文件内容读进内存
    await moveFile(file.path, target)
  } else {
    // 兼容测试 / 非磁盘来源：回退为写入 buffer
    await writeFile(target, file.buffer as Buffer, { flag: 'wx' })
  }

  return {
    storageName,
    originalName: safeOriginalName(file.originalname),
    mimeType: file.mimetype,
    size: file.size,
  }
}

/** 清理磁盘文件，失败只记录日志，不影响主流程 */
export async function deleteStoredFiles(userId: string, storageNames: string[]): Promise<void> {
  await Promise.all(
    storageNames.map(async (storageName) => {
      try {
        await unlink(resolveStoredPath(userId, storageName))
      } catch (error) {
        const code = (error as { code?: string }).code
        if (code !== 'ENOENT') {
          logger.warn({ err: error, userId, storageName }, 'failed to remove uploaded file')
        }
      }
    }),
  )
}
