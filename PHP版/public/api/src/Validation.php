<?php
/**
 * 参数校验助手：语义对齐 Node 版 zod schema
 * 校验失败抛 AppException::validation（400 VALIDATION_ERROR）
 */

declare(strict_types=1);

final class Validation
{
    public const MOODS = ['JOYFUL', 'CALM', 'NEUTRAL', 'LOW', 'SAD'];
    public const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];

    /**
     * 字符串：trim + 长度区间校验
     */
    public static function str(mixed $value, string $path, int $min, int $max): string
    {
        if (!is_string($value)) {
            self::fail($path, $value === null || $value === '' ? '不能为空' : '必须是字符串');
        }
        $trimmed = trim($value);
        $len = mb_strlen($trimmed);
        if ($len < $min) {
            self::fail($path, $min === 1 ? '不能为空' : "长度至少 {$min} 字符");
        }
        if ($len > $max) {
            self::fail($path, "过长（最多 {$max} 字）");
        }
        return $trimmed;
    }

    /** 可选字符串（key 不存在 / null 时返回默认值） */
    public static function strOptional(array $body, string $key, string $path, int $min, int $max, ?string $default = null): ?string
    {
        if (!array_key_exists($key, $body) || $body[$key] === null) {
            return $default;
        }
        return self::str($body[$key], $path, $min, $max);
    }

    /** 允许空字符串的可选字符串（如 postcardTips 清空） */
    public static function strOptionalAllowEmpty(array $body, string $key, string $path, int $max, ?string $default = null): ?string
    {
        if (!array_key_exists($key, $body) || $body[$key] === null) {
            return $default;
        }
        $value = self::str($body[$key], $path, 0, $max);
        return $value;
    }

    public static function email(mixed $value, string $path = 'email'): string
    {
        $email = self::str($value, $path, 1, 160);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            self::fail($path, '邮箱格式不正确');
        }
        // 与 Node 版 normalizeEmail 对齐：统一转小写
        return strtolower($email);
    }

    public static function enum(mixed $value, array $allowed, string $path, ?string $message = null): string
    {
        $trimmed = self::str($value, $path, 1, 40);
        if (!in_array($trimmed, $allowed, true)) {
            self::fail($path, $message ?? '取值不合法');
        }
        return $trimmed;
    }

    /**
     * 字符串数组（JSON 字符串或原生数组均可，对应 multipart / JSON 两种提交方式）
     * @return string[]
     */
    public static function stringArray(mixed $value, string $path, int $maxItems): array
    {
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            if ($decoded === null) {
                self::fail($path, '必须是 JSON 字符串数组');
            }
            $value = $decoded;
        }
        if (!is_array($value)) {
            self::fail($path, '必须是字符串数组');
        }
        if (count($value) > $maxItems) {
            self::fail($path, "数量超过上限 {$maxItems}");
        }
        $items = [];
        foreach ($value as $item) {
            if (!is_string($item)) {
                self::fail($path, '元素必须是字符串');
            }
            $trimmed = trim($item);
            if ($trimmed === '') {
                self::fail($path, '元素不能为空');
            }
            $items[] = $trimmed;
        }
        return array_values(array_unique($items));
    }

    /**
     * ISO 时间 → MySQL UTC DATETIME 字符串
     */
    public static function dateTimeUtc(mixed $value, string $path): string
    {
        if (!is_string($value) || trim($value) === '') {
            self::fail($path, '不是合法的时间');
        }
        try {
            $dt = new DateTimeImmutable(trim($value));
        } catch (Exception) {
            self::fail($path, '不是合法的时间');
        }
        return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    }

    public static function int(mixed $value, string $path, int $min, int $max, int $default): int
    {
        if ($value === null || (is_string($value) && trim($value) === '')) {
            return $default;
        }
        if (!is_numeric($value)) {
            self::fail($path, '必须是整数');
        }
        $int = (int) $value;
        if ($int < $min || $int > $max) {
            self::fail($path, "取值需在 {$min} ~ {$max} 之间");
        }
        return $int;
    }

    public static function bool(mixed $value, string $path): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_int($value)) {
            return $value !== 0;
        }
        if (is_string($value)) {
            $lower = strtolower(trim($value));
            if ($lower === 'true' || $lower === '1') {
                return true;
            }
            if ($lower === 'false' || $lower === '0' || $lower === '') {
                return false;
            }
        }
        self::fail($path, '必须是布尔值');
    }

    private static function fail(string $path, string $message): never
    {
        throw AppException::validation([
            [
                'path' => $path,
                'message' => $message,
                'code' => 'invalid_value',
            ],
        ]);
    }
}
