<?php
/**
 * HTTP 工具：统一响应 { data: T } / { error: {...} }、JSON 请求体解析
 */

declare(strict_types=1);

final class Http
{
    public static string $requestId = '';

    private static ?array $jsonBody = null;

    /** @var array<string, mixed>|null */
    public static ?array $config = null;

    /**
     * 成功响应（统一 { data: ... } 包装）
     * @param mixed $data
     */
    public static function ok($data, int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Request-Id: ' . self::$requestId);
        echo json_encode(['data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    /** 抛出统一异常，由异常处理器输出 JSON 错误体 */
    public static function fail(AppException $e): never
    {
        throw $e;
    }

    /** 统一异常输出 */
    public static function error(Throwable $e): void
    {
        if ($e instanceof AppException) {
            $status = $e->status;
            $code = $e->errorCode;
            $message = $e->getMessage();
            $details = $e->details;
        } else {
            $status = 500;
            $code = 'INTERNAL_ERROR';
            $message = '服务器内部错误';
            $details = null;
            error_log('[api] unhandled: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
        }

        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Request-Id: ' . self::$requestId);

        $error = [
            'code' => $code,
            'message' => $message,
        ];
        if (self::$requestId !== '') {
            $error['requestId'] = self::$requestId;
        }
        if ($details !== null && $details !== []) {
            $error['details'] = $details;
        }

        echo json_encode(['error' => $error], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    /**
     * 解析 JSON 请求体（空体返回 []，非法 JSON 报 400）
     * @return array<string, mixed>
     */
    public static function jsonBody(): array
    {
        if (self::$jsonBody !== null) {
            return self::$jsonBody;
        }

        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            self::$jsonBody = [];
            return self::$jsonBody;
        }

        $parsed = json_decode($raw, true);
        if (!is_array($parsed)) {
            throw AppException::badRequest('请求体不是合法的 JSON', 'INVALID_JSON');
        }

        self::$jsonBody = $parsed;
        return self::$jsonBody;
    }

    /** 统一读取查询参数 */
    public static function query(string $key, ?string $default = null): ?string
    {
        $value = $_GET[$key] ?? null;
        if ($value === null || !is_scalar($value)) {
            return $default;
        }
        $value = trim((string) $value);
        return $value === '' ? $default : $value;
    }

    public static function method(): string
    {
        return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    }
}
