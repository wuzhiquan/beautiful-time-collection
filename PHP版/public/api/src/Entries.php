<?php
declare(strict_types=1);

/**
 * 生活记录模块：列表 / 创建 / 编辑 / 删除 / 精选 / 那年今日 / 心情日历 / 相册 / 图片输出
 */

final class Entries
{
    private const MAX_CONTENT_LENGTH = 5000;
    private const MAX_TAGS = 20;
    private const MAX_TAG_LENGTH = 24;

    /* ------------------------------------------------------------------ */
    /* 基础查询                                                             */
    /* ------------------------------------------------------------------ */

    private const ENTRY_COLUMNS = 'e.id, e.user_id, e.content, e.mood, e.tags_json, e.occurred_at, e.is_favorite, e.created_at, e.updated_at';

    /**
     * 取多条记录并附带图片行
     * @return array<int, array<string, mixed>>
     */
    private static function fetchEntries(string $whereSql, array $params, string $orderSql = ' ORDER BY e.occurred_at DESC, e.id DESC', string $limitSql = ''): array
    {
        $pdo = Db::pdo();
        $stmt = $pdo->prepare('SELECT ' . self::ENTRY_COLUMNS . ' FROM life_entries e WHERE ' . $whereSql . $orderSql . $limitSql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        if ($rows === []) {
            return [];
        }

        $ids = array_map(static fn ($r) => (string) $r['id'], $rows);
        $in = implode(',', array_fill(0, count($ids), '?'));
        $imgStmt = $pdo->prepare(
            "SELECT id, entry_id, storage_name, original_name, mime_type, size FROM entry_images WHERE entry_id IN ($in) ORDER BY created_at ASC, id ASC"
        );
        $imgStmt->execute($ids);
        $images = [];
        foreach ($imgStmt->fetchAll() as $image) {
            $images[(string) $image['entry_id']][] = $image;
        }

        foreach ($rows as &$row) {
            $row['images'] = $images[$row['id']] ?? [];
        }
        unset($row);

        return $rows;
    }

    private static function fetchEntry(string $entryId, string $userId): ?array
    {
        $rows = self::fetchEntries('e.id = ? AND e.user_id = ?', [$entryId, $userId], ' LIMIT 1');
        return $rows[0] ?? null;
    }

    /* ------------------------------------------------------------------ */
    /* 列表                                                                 */
    /* ------------------------------------------------------------------ */

    public static function list(string $userId, array $query): void
    {
        $page = Validation::int($query['page'] ?? null, 'page', 1, 10000, 1);
        $pageSize = Validation::int($query['pageSize'] ?? null, 'pageSize', 1, 50, 12);

        $where = ['e.user_id = ?'];
        $params = [$userId];

        $mood = $query['mood'] ?? null;
        if ($mood !== null) {
            $where[] = 'e.mood = ?';
            $params[] = Validation::enum($mood, Validation::MOODS, 'mood', '心情取值不合法');
        }

        $favorite = strtolower((string) ($query['favorite'] ?? ''));
        if ($favorite === 'true' || $favorite === '1') {
            $where[] = 'e.is_favorite = 1';
        }

        $search = $query['query'] ?? null;
        if ($search !== null) {
            if (mb_strlen($search) > 100) {
                throw AppException::validation([['path' => 'query', 'message' => '搜索关键词过长', 'code' => 'invalid_value']]);
            }
            $where[] = '(e.content LIKE ? OR e.tags_json LIKE ?)';
            $params[] = '%' . $search . '%';
            $params[] = '%' . $search . '%';
        }

        $whereSql = implode(' AND ', $where);

        $countStmt = Db::pdo()->prepare('SELECT COUNT(*) AS total FROM life_entries e WHERE ' . $whereSql);
        $countStmt->execute($params);
        $total = (int) ($countStmt->fetch()['total'] ?? 0);

        $offset = ($page - 1) * $pageSize;
        $rows = self::fetchEntries($whereSql, $params, ' ORDER BY e.occurred_at DESC, e.id DESC', " LIMIT {$pageSize} OFFSET {$offset}");

        Http::ok([
            'items' => array_map([Mapper::class, 'entry'], $rows),
            'page' => $page,
            'pageSize' => $pageSize,
            'total' => $total,
            'totalPages' => $total === 0 ? 0 : (int) ceil($total / $pageSize),
        ]);
    }

    /* ------------------------------------------------------------------ */
    /* 创建                                                                 */
    /* ------------------------------------------------------------------ */

    public static function create(string $userId, array $fields, array $files): void
    {
        $content = self::contentField($fields, true);
        $mood = Validation::enum($fields['mood'] ?? null, Validation::MOODS, 'mood', '心情取值不合法');
        $tags = Validation::stringArray($fields['tags'] ?? null, 'tags', self::MAX_TAGS);
        $occurredAt = Validation::dateTimeUtc($fields['occurredAt'] ?? null, 'occurredAt');

        $images = self::imageFiles($files);
        if (count($images) > self::maxImages()) {
            throw AppException::badRequest('单次最多上传 ' . self::maxImages() . ' 张图片', 'TOO_MANY_IMAGES');
        }

        $pdo = Db::pdo();
        $entryId = Db::id();
        $now = Db::nowUtc();
        $savedNames = [];

        try {
            $pdo->beginTransaction();

            $stmt = $pdo->prepare(
                'INSERT INTO life_entries (id, user_id, content, mood, tags_json, occurred_at, is_favorite, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)'
            );
            $stmt->execute([$entryId, $userId, $content, $mood, json_encode($tags, JSON_UNESCAPED_UNICODE), $occurredAt, $now, $now]);

            if ($images !== []) {
                $imgStmt = $pdo->prepare(
                    'INSERT INTO entry_images (id, entry_id, storage_name, original_name, mime_type, size, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)'
                );
                foreach ($images as $image) {
                    $stored = Storage::saveImage($userId, $image['tmp'], $image['name'], $image['mime'], $image['size']);
                    $savedNames[] = $stored['storageName'];
                    $imgStmt->execute([
                        Db::id(),
                        $entryId,
                        $stored['storageName'],
                        $stored['originalName'],
                        $stored['mimeType'],
                        $stored['size'],
                        $now,
                    ]);
                }
            }

            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            Storage::deleteFiles($userId, $savedNames);
            throw $e;
        }

        $row = self::fetchEntry($entryId, $userId);
        if ($row === null) {
            throw new AppException(500, 'INTERNAL_ERROR', '创建失败，请重试');
        }
        Http::ok(Mapper::entry($row), 201);
    }

    /* ------------------------------------------------------------------ */
    /* 编辑                                                                 */
    /* ------------------------------------------------------------------ */

    public static function update(string $userId, string $entryId, array $fields, array $files): void
    {
        $existing = self::fetchEntry($entryId, $userId);
        if ($existing === null) {
            throw AppException::notFound('生活记录不存在', 'ENTRY_NOT_FOUND');
        }

        $newImages = self::imageFiles($files);
        if (count($newImages) > self::maxImages()) {
            throw AppException::badRequest('单次最多上传 ' . self::maxImages() . ' 张图片', 'TOO_MANY_IMAGES');
        }

        // keepImageIds：缺省 = 保留全部现有图片
        $existingImages = (array) $existing['images'];
        if (isset($fields['keepImageIds'])) {
            $keepIds = Validation::stringArray($fields['keepImageIds'], 'keepImageIds', self::maxImages() + 50);
        } else {
            $keepIds = array_map(static fn ($img) => (string) $img['id'], $existingImages);
        }
        $keepSet = array_flip($keepIds);
        $removed = [];
        foreach ($existingImages as $image) {
            if (!isset($keepSet[(string) $image['id']])) {
                $removed[] = $image;
            }
        }

        // 部分更新字段
        $updates = [];
        $params = [];
        if (isset($fields['content'])) {
            $updates[] = 'content = ?';
            $params[] = self::contentField($fields, false);
        }
        if (isset($fields['mood'])) {
            $updates[] = 'mood = ?';
            $params[] = Validation::enum($fields['mood'], Validation::MOODS, 'mood', '心情取值不合法');
        }
        if (isset($fields['tags'])) {
            $tags = Validation::stringArray($fields['tags'], 'tags', self::MAX_TAGS);
            $updates[] = 'tags_json = ?';
            $params[] = json_encode($tags, JSON_UNESCAPED_UNICODE);
        }
        if (isset($fields['occurredAt'])) {
            $updates[] = 'occurred_at = ?';
            $params[] = Validation::dateTimeUtc($fields['occurredAt'], 'occurredAt');
        }

        $pdo = Db::pdo();
        $savedNames = [];

        try {
            $pdo->beginTransaction();

            if ($removed !== []) {
                $removedIds = array_map(static fn ($img) => (string) $img['id'], $removed);
                $in = implode(',', array_fill(0, count($removedIds), '?'));
                $delStmt = $pdo->prepare("DELETE FROM entry_images WHERE entry_id = ? AND id IN ($in)");
                $delStmt->execute([$entryId, ...$removedIds]);
            }

            if ($newImages !== []) {
                $imgStmt = $pdo->prepare(
                    'INSERT INTO entry_images (id, entry_id, storage_name, original_name, mime_type, size, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)'
                );
                $now = Db::nowUtc();
                foreach ($newImages as $image) {
                    $stored = Storage::saveImage($userId, $image['tmp'], $image['name'], $image['mime'], $image['size']);
                    $savedNames[] = $stored['storageName'];
                    $imgStmt->execute([
                        Db::id(),
                        $entryId,
                        $stored['storageName'],
                        $stored['originalName'],
                        $stored['mimeType'],
                        $stored['size'],
                        $now,
                    ]);
                }
            }

            if ($updates !== []) {
                $updates[] = 'updated_at = ?';
                $params[] = Db::nowUtc();
                $params[] = $entryId;
                $updStmt = $pdo->prepare('UPDATE life_entries SET ' . implode(', ', $updates) . ' WHERE id = ?');
                $updStmt->execute($params);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            Storage::deleteFiles($userId, $savedNames);
            throw $e;
        }

        // 数据库记录已删除成功，再清理磁盘文件
        Storage::deleteFiles(
            $userId,
            array_map(static fn ($img) => (string) $img['storage_name'], $removed)
        );

        $row = self::fetchEntry($entryId, $userId);
        if ($row === null) {
            throw AppException::notFound('生活记录不存在', 'ENTRY_NOT_FOUND');
        }
        Http::ok(Mapper::entry($row));
    }

    /* ------------------------------------------------------------------ */
    /* 删除                                                                 */
    /* ------------------------------------------------------------------ */

    public static function remove(string $userId, string $entryId): void
    {
        $existing = self::fetchEntry($entryId, $userId);
        if ($existing === null) {
            throw AppException::notFound('生活记录不存在', 'ENTRY_NOT_FOUND');
        }

        $stmt = Db::pdo()->prepare('DELETE FROM life_entries WHERE id = ?');
        $stmt->execute([$entryId]);

        Storage::deleteFiles(
            $userId,
            array_map(static fn ($img) => (string) $img['storage_name'], (array) $existing['images'])
        );

        Http::ok(['id' => $entryId]);
    }

    /* ------------------------------------------------------------------ */
    /* 精选切换                                                             */
    /* ------------------------------------------------------------------ */

    public static function setFavorite(string $userId, string $entryId, array $body): void
    {
        $favorite = Validation::bool($body['favorite'] ?? null, 'favorite');

        $existing = self::fetchEntry($entryId, $userId);
        if ($existing === null) {
            throw AppException::notFound('生活记录不存在', 'ENTRY_NOT_FOUND');
        }

        $stmt = Db::pdo()->prepare('UPDATE life_entries SET is_favorite = ?, updated_at = ? WHERE id = ?');
        $stmt->execute([$favorite ? 1 : 0, Db::nowUtc(), $entryId]);

        $row = self::fetchEntry($entryId, $userId);
        if ($row === null) {
            throw AppException::notFound('生活记录不存在', 'ENTRY_NOT_FOUND');
        }
        Http::ok(Mapper::entry($row));
    }

    /* ------------------------------------------------------------------ */
    /* 图片输出（带认证）                                                    */
    /* ------------------------------------------------------------------ */

    public static function serveImage(string $userId, string $imageId): void
    {
        $stmt = Db::pdo()->prepare(
            'SELECT i.storage_name, i.mime_type, i.original_name FROM entry_images i
             JOIN life_entries e ON e.id = i.entry_id
             WHERE i.id = ? AND e.user_id = ? LIMIT 1'
        );
        $stmt->execute([$imageId, $userId]);
        $image = $stmt->fetch();
        if ($image === false) {
            throw AppException::notFound('图片不存在', 'IMAGE_NOT_FOUND');
        }

        $absolutePath = Storage::resolvePath($userId, (string) $image['storage_name']);
        if (!is_file($absolutePath)) {
            throw AppException::notFound('图片文件不存在', 'IMAGE_NOT_FOUND');
        }

        Storage::streamFile($absolutePath, (string) $image['mime_type'], (string) $image['original_name']);
    }

    /* ------------------------------------------------------------------ */
    /* 那年今日                                                             */
    /* ------------------------------------------------------------------ */

    public static function onThisDay(string $userId, array $query): void
    {
        $nowLocal = new DateTimeImmutable('now', new DateTimeZone((string) Config::get('timezone', 'Asia/Shanghai')));
        $month = $query['month'] !== null ? Validation::int($query['month'], 'month', 1, 12, (int) $nowLocal->format('n')) : (int) $nowLocal->format('n');
        $day = $query['day'] !== null ? Validation::int($query['day'], 'day', 1, 31, (int) $nowLocal->format('j')) : (int) $nowLocal->format('j');
        $currentYear = (int) $nowLocal->format('Y');

        $stmt = Db::pdo()->prepare(
            'SELECT id, occurred_at FROM life_entries WHERE user_id = ? ORDER BY occurred_at DESC, id DESC'
        );
        $stmt->execute([$userId]);

        $matched = [];
        foreach ($stmt->fetchAll() as $row) {
            $local = Mapper::local((string) $row['occurred_at'], 'n-j-Y');
            [$m, $d, $y] = array_map('intval', explode('-', $local));
            if ($m === $month && $d === $day && $y < $currentYear) {
                $matched[] = (string) $row['id'];
                if (count($matched) >= 30) {
                    break;
                }
            }
        }

        if ($matched === []) {
            Http::ok([]);
            return;
        }

        $in = implode(',', array_fill(0, count($matched), '?'));
        $rows = self::fetchEntries("e.id IN ($in) AND e.user_id = ?", [...$matched, $userId]);
        Http::ok(array_map([Mapper::class, 'entry'], $rows));
    }

    /* ------------------------------------------------------------------ */
    /* 心情日历                                                             */
    /* ------------------------------------------------------------------ */

    public static function moodCalendar(string $userId, array $query): void
    {
        $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
        $to = $query['to'] !== null ? Validation::dateTimeUtc($query['to'], 'to') : $now->format('Y-m-d H:i:s');
        $from = $query['from'] !== null
            ? Validation::dateTimeUtc($query['from'], 'from')
            : $now->modify('-371 days')->format('Y-m-d H:i:s');

        $stmt = Db::pdo()->prepare(
            'SELECT occurred_at, mood FROM life_entries WHERE user_id = ? AND occurred_at >= ? AND occurred_at <= ? ORDER BY occurred_at ASC'
        );
        $stmt->execute([$userId, $from, $to]);

        /** @var array<string, array<string, int>> $byDate */
        $byDate = [];
        foreach ($stmt->fetchAll() as $row) {
            $dateKey = Mapper::local((string) $row['occurred_at'], 'Y-m-d');
            $mood = Mapper::mood($row['mood']);
            $byDate[$dateKey][$mood] = ($byDate[$dateKey][$mood] ?? 0) + 1;
        }

        $items = [];
        foreach ($byDate as $date => $moodMap) {
            $dominant = 'NEUTRAL';
            $max = -1;
            $total = 0;
            foreach ($moodMap as $mood => $count) {
                $total += $count;
                if ($count > $max) {
                    $max = $count;
                    $dominant = $mood;
                }
            }
            $items[] = ['date' => $date, 'total' => $total, 'mood' => $dominant];
        }
        usort($items, static fn ($a, $b) => strcmp((string) $a['date'], (string) $b['date']));

        Http::ok($items);
    }

    /* ------------------------------------------------------------------ */
    /* 相册                                                                 */
    /* ------------------------------------------------------------------ */

    public static function gallery(string $userId, array $query): void
    {
        $page = Validation::int($query['page'] ?? null, 'page', 1, 10000, 1);
        $pageSize = Validation::int($query['pageSize'] ?? null, 'pageSize', 1, 200, 60);

        $where = ['e.user_id = ?'];
        $params = [$userId];

        if ($query['from'] !== null) {
            $where[] = 'e.occurred_at >= ?';
            $params[] = Validation::dateTimeUtc($query['from'], 'from');
        }
        if ($query['to'] !== null) {
            $where[] = 'e.occurred_at <= ?';
            $params[] = Validation::dateTimeUtc($query['to'], 'to');
        }

        $whereSql = implode(' AND ', $where);

        $countStmt = Db::pdo()->prepare(
            "SELECT COUNT(*) AS total FROM entry_images i JOIN life_entries e ON e.id = i.entry_id WHERE $whereSql"
        );
        $countStmt->execute($params);
        $total = (int) ($countStmt->fetch()['total'] ?? 0);

        $offset = ($page - 1) * $pageSize;
        $stmt = Db::pdo()->prepare(
            "SELECT i.id, i.entry_id, i.original_name, i.mime_type, i.size, e.occurred_at, e.mood
             FROM entry_images i JOIN life_entries e ON e.id = i.entry_id
             WHERE $whereSql
             ORDER BY i.created_at DESC, i.id DESC
             LIMIT $pageSize OFFSET $offset"
        );
        $stmt->execute($params);

        $items = [];
        foreach ($stmt->fetchAll() as $row) {
            $items[] = [
                'id' => (string) $row['id'],
                'entryId' => (string) $row['entry_id'],
                'occurredAt' => Mapper::iso($row['occurred_at']),
                'mood' => Mapper::mood($row['mood']),
                'originalName' => (string) $row['original_name'],
                'mimeType' => (string) $row['mime_type'],
                'size' => (int) $row['size'],
            ];
        }

        Http::ok([
            'items' => $items,
            'page' => $page,
            'pageSize' => $pageSize,
            'total' => $total,
            'totalPages' => $total === 0 ? 0 : (int) ceil($total / $pageSize),
        ]);
    }

    /* ------------------------------------------------------------------ */
    /* 内部工具                                                             */
    /* ------------------------------------------------------------------ */

    private static function maxImages(): int
    {
        return (int) Config::get('max_images', 50);
    }

    private static function contentField(array $fields, bool $required): string
    {
        $value = $fields['content'] ?? null;
        if (!is_string($value) || trim($value) === '') {
            throw AppException::validation([['path' => 'content', 'message' => 'content 不能为空', 'code' => 'invalid_value']]);
        }
        $trimmed = trim($value);
        if (mb_strlen($trimmed) > self::MAX_CONTENT_LENGTH) {
            throw AppException::validation([['path' => 'content', 'message' => 'content 最多 ' . self::MAX_CONTENT_LENGTH . ' 字', 'code' => 'invalid_value']]);
        }
        return $trimmed;
    }

    /**
     * 提取图片文件（字段名 images / images[]），并做体积与内容校验
     * @return array<int, array{tmp:string, name:string, mime:string, size:int}>
     */
    private static function imageFiles(array $files): array
    {
        $result = [];
        foreach ($files as $file) {
            if (!in_array($file['field'], ['images', 'images[]'], true)) {
                continue;
            }
            Multipart::assertUploadOk($file);
            if ($file['size'] <= 0) {
                continue;
            }
            $result[] = $file;
        }
        return $result;
    }
}
