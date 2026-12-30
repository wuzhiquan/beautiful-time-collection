<?php
declare(strict_types=1);

/**
 * 图片存储：uploads/<userId>/<uuid>.<ext>
 * - 只认文件真实内容（magic bytes），不信任客户端 MIME
 * - 路径解析防越界
 */

final class Storage
{
    public const ALLOWED_EXT = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    public static function uploadRoot(): string
    {
        $configured = (string) Config::get('upload_dir', __DIR__ . '/../uploads');
        return rtrim((string) realpath($configured) ?: $configured, '/\\');
    }

    public static function userDir(string $userId): string
    {
        return self::uploadRoot() . DIRECTORY_SEPARATOR . $userId;
    }

    /**
     * 保存一张图片（来源：multipart 解析出的临时文件）
     * @return array{storageName:string, originalName:string, mimeType:string, size:int}
     */
    public static function saveImage(string $userId, string $tmpPath, string $originalName, string $clientMime, int $size): array
    {
        $extByContent = self::sniff($tmpPath);
        if ($extByContent === null) {
            throw AppException::unsupportedMediaType('文件内容不是受支持的图片格式');
        }
        $extByMime = self::ALLOWED_EXT[$clientMime] ?? null;
        if ($extByMime === null) {
            throw AppException::unsupportedMediaType('仅支持 jpeg / png / webp / gif 图片');
        }

        $dir = self::userDir($userId);
        if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
            throw new AppException(500, 'INTERNAL_ERROR', '上传目录创建失败，请检查目录权限');
        }

        $storageName = bin2hex(random_bytes(16)) . '.' . $extByContent;
        $target = $dir . DIRECTORY_SEPARATOR . $storageName;

        if (!@move_uploaded_file($tmpPath, $target) && !@rename($tmpPath, $target) && !@copy($tmpPath, $target)) {
            throw new AppException(500, 'INTERNAL_ERROR', '图片保存失败');
        }
        if (function_exists('chmod')) {
            @chmod($target, 0644);
        }

        return [
            'storageName' => $storageName,
            'originalName' => self::safeOriginalName($originalName),
            'mimeType' => $clientMime,
            'size' => $size,
        ];
    }

    /** 由存储名解析绝对路径，确保不越出上传根目录 */
    public static function resolvePath(string $userId, string $storageName): string
    {
        $root = self::uploadRoot();
        $target = realpath($root . DIRECTORY_SEPARATOR . $userId . DIRECTORY_SEPARATOR . basename($storageName));
        if ($target === false || $target !== $root && !str_starts_with($target, $root . DIRECTORY_SEPARATOR)) {
            throw AppException::notFound('文件不存在', 'FILE_NOT_FOUND');
        }
        return $target;
    }

    /** 清理磁盘文件，失败不影响主流程 */
    public static function deleteFiles(string $userId, array $storageNames): void
    {
        foreach ($storageNames as $name) {
            try {
                $path = self::resolvePath($userId, $name);
                if (is_file($path)) {
                    @unlink($path);
                }
            } catch (Throwable) {
                // 忽略清理失败
            }
        }
    }

    /** 读文件头判断是否受支持图片，返回扩展名 */
    public static function sniff(string $path): ?string
    {
        $handle = @fopen($path, 'rb');
        if ($handle === false) {
            return null;
        }
        $bytes = (string) fread($handle, 12);
        fclose($handle);
        if (strlen($bytes) < 12) {
            return null;
        }
        $b = unpack('C12', $bytes);

        // jpeg: FF D8 FF
        if ($b[1] === 0xFF && $b[2] === 0xD8 && $b[3] === 0xFF) {
            return 'jpg';
        }
        // png
        if ($b[1] === 0x89 && $b[2] === 0x50 && $b[3] === 0x4E && $b[4] === 0x47
            && $b[5] === 0x0D && $b[6] === 0x0A && $b[7] === 0x1A && $b[8] === 0x0A) {
            return 'png';
        }
        // gif87a / gif89a
        if ($b[1] === 0x47 && $b[2] === 0x49 && $b[3] === 0x46 && $b[4] === 0x38
            && (($b[5] === 0x37 && $b[6] === 0x61) || ($b[5] === 0x39 && $b[6] === 0x61))) {
            return 'gif';
        }
        // webp: RIFF....WEBP
        if ($b[1] === 0x52 && $b[2] === 0x49 && $b[3] === 0x46 && $b[4] === 0x46
            && $b[9] === 0x57 && $b[10] === 0x45 && $b[11] === 0x42 && $b[12] === 0x50) {
            return 'webp';
        }
        return null;
    }

    public static function safeOriginalName(string $name): string
    {
        $base = basename(str_replace('\\', '/', $name));
        $base = trim($base);
        $cleaned = trim((string) preg_replace('/[^\w.\-一-龥]/u', '_', $base));
        $cleaned = mb_substr($cleaned, 0, 120);
        return $cleaned !== '' ? $cleaned : 'image';
    }

    /** 输出二进制文件（带认证的图片 / 头像响应） */
    public static function streamFile(string $absolutePath, string $mimeType, string $originalName): void
    {
        header('Content-Type: ' . $mimeType);
        header('Cache-Control: private, max-age=86400');
        header("Content-Disposition: inline; filename*=UTF-8''" . rawurlencode($originalName));
        header('X-Request-Id: ' . Http::$requestId);
        header('Content-Length: ' . (string) filesize($absolutePath));
        readfile($absolutePath);
    }
}
