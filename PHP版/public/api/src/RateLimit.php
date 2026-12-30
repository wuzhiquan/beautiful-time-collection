<?php
declare(strict_types=1);

/**
 * 基于 IP 的简易文件限流（对齐 Node 版三个限流器）
 * window/max 配置见 config.php rate_limits
 */

final class RateLimit
{
    public static function check(string $bucket): void
    {
        $limits = (array) Config::get('rate_limits', []);
        $rule = (array) ($limits[$bucket] ?? []);
        if ($rule === []) {
            return;
        }
        $window = (int) ($rule['window'] ?? 900);
        $max = (int) ($rule['max'] ?? 10);

        $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
        $dir = sys_get_temp_dir() . '/tb_ratelimit';
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $file = $dir . '/' . hash('sha256', $bucket . '|' . $ip) . '.json';

        $now = time();
        $state = ['start' => $now, 'count' => 0];
        if (is_file($file)) {
            $decoded = json_decode((string) file_get_contents($file), true);
            if (is_array($decoded) && isset($decoded['start'], $decoded['count'])
                && ($now - (int) $decoded['start']) < $window) {
                $state = ['start' => (int) $decoded['start'], 'count' => (int) $decoded['count']];
            }
        }

        $state['count'] += 1;
        @file_put_contents($file, json_encode($state), LOCK_EX);

        if ($state['count'] > $max) {
            $messages = [
                'sensitive' => '尝试次数过多，请稍后再试',
                'register' => '注册过于频繁，请稍后再试',
                'refresh' => '刷新过于频繁，请稍后再试',
            ];
            throw AppException::tooManyRequests((string) ($messages[$bucket] ?? '操作过于频繁，请稍后再试'));
        }
    }
}
