<?php
declare(strict_types=1);

/**
 * DTO 映射：数据库行 → 接口 JSON（时间统一 ISO 8601 UTC）
 */

final class Mapper
{
    /** DATETIME(UTC) → ISO 8601（带毫秒与 Z 后缀，与 Prisma 输出一致） */
    public static function iso(?string $dbTime): string
    {
        if ($dbTime === null) {
            return '';
        }
        $dt = DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $dbTime, new DateTimeZone('UTC'));
        if ($dt === false) {
            $dt = new DateTimeImmutable($dbTime, new DateTimeZone('UTC'));
        }
        return $dt->format('Y-m-d\TH:i:s.v\Z');
    }

    /** DATETIME(UTC) → 服务器业务时区（用于"那年今日"等按天判断） */
    public static function local(string $dbTime, string $format): string
    {
        $tz = new DateTimeZone((string) Config::get('timezone', 'Asia/Shanghai'));
        $dt = DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $dbTime, new DateTimeZone('UTC'));
        if ($dt === false) {
            $dt = new DateTimeImmutable($dbTime, new DateTimeZone('UTC'));
        }
        return $dt->setTimezone($tz)->format($format);
    }

    public static function tags(?string $tagsJson): array
    {
        if ($tagsJson === null || $tagsJson === '') {
            return [];
        }
        $parsed = json_decode($tagsJson, true);
        if (!is_array($parsed)) {
            return [];
        }
        $tags = [];
        foreach ($parsed as $tag) {
            if (is_string($tag) && $tag !== '') {
                $tags[] = $tag;
            }
        }
        return $tags;
    }

    public static function mood(?string $mood): string
    {
        return in_array($mood, Validation::MOODS, true) ? (string) $mood : 'NEUTRAL';
    }

    public static function priority(?string $priority): string
    {
        return in_array($priority, Validation::PRIORITIES, true) ? (string) $priority : 'MEDIUM';
    }

    public static function bool(mixed $value): bool
    {
        return (int) $value === 1;
    }

    /**
     * 生活记录 DTO（含 images 行）
     * @param array $row 必须包含 life_entries 全字段 + images 数组
     */
    public static function entry(array $row): array
    {
        $images = [];
        foreach ((array) ($row['images'] ?? []) as $image) {
            $images[] = [
                'id' => (string) $image['id'],
                'originalName' => (string) $image['original_name'],
                'mimeType' => (string) $image['mime_type'],
                'size' => (int) $image['size'],
            ];
        }

        return [
            'id' => (string) $row['id'],
            'content' => (string) $row['content'],
            'mood' => self::mood($row['mood'] ?? null),
            'tags' => self::tags($row['tags_json'] ?? null),
            'occurredAt' => self::iso($row['occurred_at'] ?? null),
            'isFavorite' => self::bool($row['is_favorite'] ?? 0),
            'createdAt' => self::iso($row['created_at'] ?? null),
            'updatedAt' => self::iso($row['updated_at'] ?? null),
            'images' => $images,
        ];
    }

    public static function event(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'title' => (string) $row['title'],
            'eventAt' => self::iso($row['event_at'] ?? null),
            'allDay' => self::bool($row['all_day'] ?? 0),
            'category' => (string) $row['category'],
            'priority' => self::priority($row['priority'] ?? null),
            'notes' => $row['notes'] ?? null,
            'createdAt' => self::iso($row['created_at'] ?? null),
            'updatedAt' => self::iso($row['updated_at'] ?? null),
        ];
    }
}
