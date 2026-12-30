<?php
declare(strict_types=1);

/**
 * multipart/form-data 解析
 * - POST 请求：PHP 原生已解析出 $_POST / $_FILES，此处做归一化
 * - PUT/PATCH/DELETE 请求：PHP 不会解析 multipart，需读取 php://input 手工解析
 *
 * 统一输出：
 *   fields: array<string, string>
 *   files:  array<int, array{field:string, tmp:string, name:string, mime:string, size:int, error:int}>
 */

final class Multipart
{
    /** @return array{fields: array<string, string>, files: array<int, array{field:string, tmp:string, name:string, mime:string, size:int, error:int}>} */
    public static function parse(): array
    {
        $contentType = (string) ($_SERVER['CONTENT_TYPE'] ?? $_SERVER['HTTP_CONTENT_TYPE'] ?? '');
        $method = Http::method();

        if ($method === 'POST') {
            return self::fromGlobals();
        }
        if (!str_contains(strtolower($contentType), 'multipart/form-data')) {
            return ['fields' => [], 'files' => []];
        }
        return self::parseRaw($contentType);
    }

    /** POST：归一化 PHP 原生解析结果 */
    private static function fromGlobals(): array
    {
        $fields = [];
        foreach ($_POST as $key => $value) {
            $fields[(string) $key] = is_scalar($value) ? (string) $value : '';
        }

        $files = [];
        foreach ($_FILES as $field => $meta) {
            if (!is_array($meta)) {
                continue;
            }
            $names = (array) ($meta['name'] ?? []);
            $tmps = (array) ($meta['tmp_name'] ?? []);
            $types = (array) ($meta['type'] ?? []);
            $sizes = (array) ($meta['size'] ?? []);
            $errors = (array) ($meta['error'] ?? []);
            $count = count($names);
            for ($i = 0; $i < $count; $i++) {
                $tmp = (string) ($tmps[$i] ?? '');
                if ($tmp === '' || (int) ($errors[$i] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
                    continue;
                }
                $files[] = [
                    'field' => (string) $field,
                    'tmp' => $tmp,
                    'name' => (string) ($names[$i] ?? ''),
                    'mime' => (string) ($types[$i] ?? ''),
                    'size' => (int) ($sizes[$i] ?? 0),
                    'error' => (int) ($errors[$i] ?? UPLOAD_ERR_OK),
                ];
            }
        }

        return ['fields' => $fields, 'files' => $files];
    }

    /** PUT / PATCH：手工解析 php://input */
    private static function parseRaw(string $contentType): array
    {
        if (!preg_match('/boundary=(?:"([^"]+)"|([^;\s]+))/i', $contentType, $m)) {
            return ['fields' => [], 'files' => []];
        }
        $boundary = '--' . trim($m[1] !== '' ? $m[1] : $m[2]);

        $raw = (string) file_get_contents('php://input');
        if ($raw === '') {
            return ['fields' => [], 'files' => []];
        }

        $fields = [];
        $files = [];
        $parts = explode($boundary, $raw);
        array_shift($parts);
        $last = array_pop($parts); // 结束边界 "--\r\n"

        foreach ($parts as $part) {
            $part = ltrim($part, "\r\n");
            $headerEnd = strpos($part, "\r\n\r\n");
            if ($headerEnd === false) {
                continue;
            }
            $headerBlock = substr($part, 0, $headerEnd);
            $content = substr($part, $headerEnd + 4);
            // 去掉结尾的 \r\n（属于边界分隔符）
            $content = preg_replace('/\r\n$/', '', $content) ?? $content;

            $name = null;
            $filename = null;
            $mime = 'application/octet-stream';
            foreach (explode("\r\n", $headerBlock) as $line) {
                if (preg_match('/^content-disposition:\s*form-data/i', $line)) {
                    if (preg_match('/name="([^"]*)"/i', $line, $mm)) {
                        $name = stripslashes($mm[1]);
                    }
                    if (preg_match('/filename="([^"]*)"/i', $line, $mm)) {
                        $filename = stripslashes($mm[1]);
                    }
                } elseif (preg_match('/^content-type:\s*(.+)$/i', $line, $mm)) {
                    $mime = trim($mm[1]);
                }
            }

            if ($name === null) {
                continue;
            }
            if ($filename !== null) {
                // 文件落临时目录（后续由 Storage 校验并保存）
                $tmp = tempnam(sys_get_temp_dir(), 'tbup');
                if ($tmp === false) {
                    throw new AppException(500, 'INTERNAL_ERROR', '临时文件创建失败');
                }
                file_put_contents($tmp, $content);
                $files[] = [
                    'field' => $name,
                    'tmp' => $tmp,
                    'name' => $filename,
                    'mime' => $mime,
                    'size' => strlen($content),
                    'error' => UPLOAD_ERR_OK,
                ];
            } else {
                $fields[$name] = $content;
            }
        }

        unset($last);

        // 手工解析产生的临时文件兜底清理（已被 Storage 移走的会因文件不存在而跳过）
        register_shutdown_function(static function () use ($files): void {
            self::cleanup($files);
        });

        return ['fields' => $fields, 'files' => $files];
    }

    /** 上传体积 / 错误检查（对齐 multer LIMIT_* 映射） */
    public static function assertUploadOk(array $file): void
    {
        $code = (int) $file['error'];
        if ($code === UPLOAD_ERR_INI_SIZE || $code === UPLOAD_ERR_FORM_SIZE) {
            throw AppException::badRequest('上传文件体积超出限制', 'FILE_TOO_LARGE');
        }
        if ($code === UPLOAD_ERR_PARTIAL) {
            throw AppException::badRequest('上传不完整，请重试', 'BAD_REQUEST');
        }
        if ($code !== UPLOAD_ERR_OK) {
            throw AppException::badRequest('上传内容不合法', 'BAD_REQUEST');
        }
        $maxBytes = (int) Config::get('max_file_size_mb', 5) * 1024 * 1024;
        if ((int) $file['size'] > $maxBytes) {
            throw AppException::badRequest('上传文件体积超出限制', 'FILE_TOO_LARGE');
        }
    }

    public static function cleanup(array $files): void
    {
        foreach ($files as $file) {
            if (!empty($file['tmp']) && is_file($file['tmp']) && str_starts_with($file['tmp'], sys_get_temp_dir())) {
                @unlink($file['tmp']);
            }
        }
    }
}
