<?php
/**
 * 全局运行时：错误处理、异常 → 统一 JSON 错误体
 * 错误响应格式：{ error: { code, message, requestId?, details? } }
 */

declare(strict_types=1);

// mbstring 缺失时的兜底（个别 PHP 环境未启用 mbstring）
if (!function_exists('mb_strlen')) {
    function mb_strlen(string $string, ?string $encoding = null): int
    {
        return (int) preg_match_all('/./us', $string);
    }
}
if (!function_exists('mb_substr')) {
    function mb_substr(string $string, int $start, ?int $length = null, ?string $encoding = null): string
    {
        $chars = preg_split('/(.)/us', $string, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) ?: [];
        $slice = array_slice($chars, $start, $length);
        return implode('', $slice);
    }
}

final class AppException extends RuntimeException
{
    public int $status;
    public string $errorCode;
    /** @var mixed */
    public $details;

    /**
     * @param mixed $details
     */
    public function __construct(int $status, string $code, string $message, $details = null)
    {
        parent::__construct($message);
        $this->status = $status;
        $this->errorCode = $code;
        $this->details = $details;
    }

    public static function badRequest(string $message = '请求参数不正确', string $code = 'BAD_REQUEST', $details = null): self
    {
        return new self(400, $code, $message, $details);
    }

    public static function validation(array $details = []): self
    {
        return new self(400, 'VALIDATION_ERROR', '请求参数校验失败', $details);
    }

    public static function unauthorized(string $message = '未认证或认证已失效', string $code = 'UNAUTHORIZED'): self
    {
        return new self(401, $code, $message);
    }

    public static function notFound(string $message = '资源不存在', string $code = 'NOT_FOUND'): self
    {
        return new self(404, $code, $message);
    }

    public static function conflict(string $message, string $code): self
    {
        return new self(409, $code, $message);
    }

    public static function unsupportedMediaType(string $message = '不支持的文件类型'): self
    {
        return new self(415, 'UNSUPPORTED_MEDIA_TYPE', $message);
    }

    public static function tooManyRequests(string $message = '操作过于频繁，请稍后再试'): self
    {
        return new self(429, 'TOO_MANY_REQUESTS', $message);
    }
}

final class Runtime
{
    public static function boot(string $requestId): void
    {
        Http::$requestId = $requestId;

        // 把 PHP warning/notice 也转成异常，避免半截输出破坏 JSON 响应
        set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
            if (!(error_reporting() & $severity)) {
                return false;
            }
            throw new ErrorException($message, 0, $severity, $file, $line);
        });

        set_exception_handler(static function (Throwable $e): void {
            Http::error($e);
        });

        // 致命错误兜底
        register_shutdown_function(static function (): void {
            $error = error_get_last();
            if ($error !== null && ($error['type'] & (E_ERROR | E_PARSE | E_CORE_ERROR | E_COMPILE_ERROR)) !== 0) {
                http_response_code(500);
                header('Content-Type: application/json; charset=utf-8');
                echo json_encode([
                    'error' => [
                        'code' => 'INTERNAL_ERROR',
                        'message' => '服务器内部错误',
                        'requestId' => Http::$requestId,
                    ],
                ], JSON_UNESCAPED_UNICODE);
            }
        });
    }
}
