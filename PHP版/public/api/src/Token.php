<?php
/**
 * Access Token（HS256 JWT 手写实现，无第三方依赖）+ Refresh Token 生成
 * 与 Node 版 jsonwebtoken 签发的载荷兼容：{ userId, iat, exp }
 */

declare(strict_types=1);

final class Token
{
    public static function sign(string $userId, int $ttlSeconds): string
    {
        $now = time();
        $header = self::b64url(json_encode(['alg' => 'HS256', 'typ' => 'JWT'], JSON_UNESCAPED_SLASHES));
        $payload = self::b64url(json_encode([
            'userId' => $userId,
            'iat' => $now,
            'exp' => $now + $ttlSeconds,
        ], JSON_UNESCAPED_SLASHES));

        $signature = self::b64url(self::hmac("$header.$payload"));
        return "$header.$payload.$signature";
    }

    /** 校验签名与有效期，返回 userId；失败返回 null */
    public static function verify(?string $token): ?string
    {
        if ($token === null || $token === '') {
            return null;
        }
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }
        [$header, $payload, $signature] = $parts;

        $expected = self::b64url(self::hmac("$header.$payload"));
        if (!self::hashEquals($expected, $signature)) {
            return null;
        }

        $claims = json_decode(self::b64urlDecode($payload), true);
        if (!is_array($claims) || !isset($claims['userId']) || !is_string($claims['userId']) || $claims['userId'] === '') {
            return null;
        }
        if (!isset($claims['exp']) || !is_int($claims['exp']) || $claims['exp'] <= time()) {
            return null;
        }
        return $claims['userId'];
    }

    /** 从 Authorization: Bearer 头解析 */
    public static function fromRequest(): ?string
    {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if ($header === '' && function_exists('apache_request_headers')) {
            $headers = array_change_key_case((array) apache_request_headers(), CASE_LOWER);
            $header = (string) ($headers['authorization'] ?? '');
        }
        if (!preg_match('/^Bearer\s+(.+)$/i', trim($header), $m)) {
            return null;
        }
        return trim($m[1]);
    }

    /** 刷新令牌原文（只出现在 cookie 中，不落库） */
    public static function generateRefreshToken(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    }

    /** 落库 / 查询用的指纹 */
    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    private static function hmac(string $data): string
    {
        $secret = (string) Config::get('jwt_secret');
        return hash_hmac('sha256', $data, $secret, true);
    }

    private static function b64url(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function b64urlDecode(string $data): string
    {
        $pad = strlen($data) % 4;
        if ($pad !== 0) {
            $data .= str_repeat('=', 4 - $pad);
        }
        return (string) base64_decode(strtr($data, '-_', '+/'), true);
    }

    private static function hashEquals(string $a, string $b): bool
    {
        if (function_exists('hash_equals')) {
            return hash_equals($a, $b);
        }
        return $a === $b;
    }
}
