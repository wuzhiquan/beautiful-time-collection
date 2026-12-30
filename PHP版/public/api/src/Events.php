<?php
declare(strict_types=1);

/**
 * 重要事件模块：列表 / 创建 / 编辑 / 删除
 */

final class Events
{
    private const EVENT_COLUMNS = 'id, user_id, title, event_at, all_day, category, priority, notes, created_at, updated_at';

    public static function list(string $userId, array $query): void
    {
        $where = ['user_id = ?'];
        $params = [$userId];

        if ($query['from'] !== null) {
            $where[] = 'event_at >= ?';
            $params[] = Validation::dateTimeUtc($query['from'], 'from');
        }
        if ($query['to'] !== null) {
            $where[] = 'event_at <= ?';
            $params[] = Validation::dateTimeUtc($query['to'], 'to');
        }

        $search = $query['query'] ?? null;
        if ($search !== null) {
            if (mb_strlen($search) > 100) {
                throw AppException::validation([['path' => 'query', 'message' => '搜索关键词过长', 'code' => 'invalid_value']]);
            }
            $where[] = '(title LIKE ? OR category LIKE ? OR notes LIKE ?)';
            $params[] = '%' . $search . '%';
            $params[] = '%' . $search . '%';
            $params[] = '%' . $search . '%';
        }

        $whereSql = implode(' AND ', $where);
        $stmt = Db::pdo()->prepare(
            'SELECT ' . self::EVENT_COLUMNS . ' FROM important_events WHERE ' . $whereSql . ' ORDER BY event_at ASC, id ASC'
        );
        $stmt->execute($params);

        Http::ok(array_map([Mapper::class, 'event'], $stmt->fetchAll()));
    }

    public static function create(string $userId, array $body): void
    {
        $title = Validation::str($body['title'] ?? null, 'title', 1, 120);
        $eventAt = Validation::dateTimeUtc($body['eventAt'] ?? null, 'eventAt');
        $allDay = !isset($body['allDay']) ? false : Validation::bool($body['allDay'], 'allDay');
        $category = Validation::str($body['category'] ?? null, 'category', 1, 40);
        $priority = !isset($body['priority']) || $body['priority'] === null ? 'MEDIUM' : Validation::enum($body['priority'], Validation::PRIORITIES, 'priority', 'priority 取值不合法');
        $notes = isset($body['notes']) && $body['notes'] !== null && is_string($body['notes'])
            ? (mb_strlen(trim($body['notes'])) > 2000 ? throw AppException::validation([['path' => 'notes', 'message' => 'notes 过长', 'code' => 'invalid_value']]) : (trim($body['notes']) === '' ? null : trim($body['notes'])))
            : null;

        $id = Db::id();
        $now = Db::nowUtc();

        $stmt = Db::pdo()->prepare(
            'INSERT INTO important_events (id, user_id, title, event_at, all_day, category, priority, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $id,
            $userId,
            $title,
            $eventAt,
            $allDay ? 1 : 0,
            $category,
            $priority,
            $notes,
            $now,
            $now,
        ]);

        $row = self::fetchEvent($id, $userId);
        if ($row === null) {
            throw new AppException(500, 'INTERNAL_ERROR', '创建失败，请重试');
        }
        Http::ok(Mapper::event($row), 201);
    }

    public static function update(string $userId, string $eventId, array $body): void
    {
        $existing = self::fetchEvent($eventId, $userId);
        if ($existing === null) {
            throw AppException::notFound('事件不存在', 'EVENT_NOT_FOUND');
        }

        $updates = [];
        $params = [];
        if (array_key_exists('title', $body) && $body['title'] !== null) {
            $updates[] = 'title = ?';
            $params[] = Validation::str($body['title'], 'title', 1, 120);
        }
        if (array_key_exists('eventAt', $body) && $body['eventAt'] !== null) {
            $updates[] = 'event_at = ?';
            $params[] = Validation::dateTimeUtc($body['eventAt'], 'eventAt');
        }
        if (array_key_exists('allDay', $body) && $body['allDay'] !== null) {
            $updates[] = 'all_day = ?';
            $params[] = Validation::bool($body['allDay'], 'allDay') ? 1 : 0;
        }
        if (array_key_exists('category', $body) && $body['category'] !== null) {
            $updates[] = 'category = ?';
            $params[] = Validation::str($body['category'], 'category', 1, 40);
        }
        if (array_key_exists('priority', $body) && $body['priority'] !== null) {
            $updates[] = 'priority = ?';
            $params[] = Validation::enum($body['priority'], Validation::PRIORITIES, 'priority', 'priority 取值不合法');
        }
        if (array_key_exists('notes', $body)) {
            $notes = null;
            if ($body['notes'] !== null && is_string($body['notes'])) {
                if (mb_strlen(trim($body['notes'])) > 2000) {
                    throw AppException::validation([['path' => 'notes', 'message' => 'notes 过长', 'code' => 'invalid_value']]);
                }
                $notes = trim($body['notes']) === '' ? null : trim($body['notes']);
            }
            $updates[] = 'notes = ?';
            $params[] = $notes;
        }

        if ($updates !== []) {
            $updates[] = 'updated_at = ?';
            $params[] = Db::nowUtc();
            $params[] = $eventId;
            $stmt = Db::pdo()->prepare('UPDATE important_events SET ' . implode(', ', $updates) . ' WHERE id = ?');
            $stmt->execute($params);
        }

        $row = self::fetchEvent($eventId, $userId);
        if ($row === null) {
            throw AppException::notFound('事件不存在', 'EVENT_NOT_FOUND');
        }
        Http::ok(Mapper::event($row));
    }

    public static function remove(string $userId, string $eventId): void
    {
        $existing = self::fetchEvent($eventId, $userId);
        if ($existing === null) {
            throw AppException::notFound('事件不存在', 'EVENT_NOT_FOUND');
        }

        $stmt = Db::pdo()->prepare('DELETE FROM important_events WHERE id = ?');
        $stmt->execute([$eventId]);

        Http::ok(['id' => $eventId]);
    }

    private static function fetchEvent(string $eventId, string $userId): ?array
    {
        $stmt = Db::pdo()->prepare(
            'SELECT ' . self::EVENT_COLUMNS . ' FROM important_events WHERE id = ? AND user_id = ? LIMIT 1'
        );
        $stmt->execute([$eventId, $userId]);
        $row = $stmt->fetch();
        return $row === false ? null : $row;
    }
}
