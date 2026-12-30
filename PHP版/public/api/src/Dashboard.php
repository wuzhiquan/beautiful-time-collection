<?php
declare(strict_types=1);

/**
 * 看板模块：最近事件 / 最近记录 / 30 天心情统计 / 汇总数
 */

final class Dashboard
{
    private const UPCOMING_EVENT_LIMIT = 6;
    private const RECENT_ENTRY_LIMIT = 5;
    private const MOOD_WINDOW_DAYS = 30;

    public static function get(string $userId): void
    {
        $pdo = Db::pdo();
        $nowUtc = Db::nowUtc();
        $since = gmdate('Y-m-d H:i:s', time() - self::MOOD_WINDOW_DAYS * 86400);

        // 即将到来的事件
        $eventStmt = $pdo->prepare(
            'SELECT id, user_id, title, event_at, all_day, category, priority, notes, created_at, updated_at
             FROM important_events WHERE user_id = ? AND event_at >= ?
             ORDER BY event_at ASC, id ASC LIMIT ' . self::UPCOMING_EVENT_LIMIT
        );
        $eventStmt->execute([$userId, $nowUtc]);
        $upcomingEvents = array_map([Mapper::class, 'event'], $eventStmt->fetchAll());

        // 最近记录
        $entryStmt = $pdo->prepare(
            'SELECT e.id, e.user_id, e.content, e.mood, e.tags_json, e.occurred_at, e.is_favorite, e.created_at, e.updated_at
             FROM life_entries e WHERE e.user_id = ?
             ORDER BY e.occurred_at DESC, e.id DESC LIMIT ' . self::RECENT_ENTRY_LIMIT
        );
        $entryStmt->execute([$userId]);
        $recentRows = $entryStmt->fetchAll();

        if ($recentRows !== []) {
            $ids = array_map(static fn ($r) => (string) $r['id'], $recentRows);
            $in = implode(',', array_fill(0, count($ids), '?'));
            $imgStmt = $pdo->prepare("SELECT id, entry_id, original_name, mime_type, size FROM entry_images WHERE entry_id IN ($in) ORDER BY created_at ASC, id ASC");
            $imgStmt->execute($ids);
            $images = [];
            foreach ($imgStmt->fetchAll() as $image) {
                $images[(string) $image['entry_id']][] = $image;
            }
            foreach ($recentRows as &$row) {
                $row['images'] = $images[$row['id']] ?? [];
            }
            unset($row);
        } else {
            foreach ($recentRows as &$row) {
                $row['images'] = [];
            }
            unset($row);
        }
        $recentEntries = array_map([Mapper::class, 'entry'], $recentRows);

        // 30 天心情统计
        $moodStmt = $pdo->prepare(
            'SELECT mood, COUNT(*) AS count FROM life_entries WHERE user_id = ? AND occurred_at >= ? GROUP BY mood'
        );
        $moodStmt->execute([$userId, $since]);
        $moodStats = [];
        foreach ($moodStmt->fetchAll() as $row) {
            if (in_array((string) $row['mood'], Validation::MOODS, true)) {
                $moodStats[] = ['mood' => (string) $row['mood'], 'count' => (int) $row['count']];
            }
        }
        usort($moodStats, static function ($a, $b) {
            $byCount = $b['count'] <=> $a['count'];
            return $byCount !== 0 ? $byCount : strcmp((string) $a['mood'], (string) $b['mood']);
        });

        // 汇总
        $entriesTotal = 0;
        $eventsTotal = 0;
        $imagesTotal = 0;

        $stmt = $pdo->prepare('SELECT COUNT(*) AS total FROM life_entries WHERE user_id = ?');
        $stmt->execute([$userId]);
        $entriesTotal = (int) ($stmt->fetch()['total'] ?? 0);

        $stmt = $pdo->prepare('SELECT COUNT(*) AS total FROM important_events WHERE user_id = ?');
        $stmt->execute([$userId]);
        $eventsTotal = (int) ($stmt->fetch()['total'] ?? 0);

        $stmt = $pdo->prepare(
            'SELECT COUNT(*) AS total FROM entry_images i JOIN life_entries e ON e.id = i.entry_id WHERE e.user_id = ?'
        );
        $stmt->execute([$userId]);
        $imagesTotal = (int) ($stmt->fetch()['total'] ?? 0);

        Http::ok([
            'upcomingEvents' => $upcomingEvents,
            'recentEntries' => $recentEntries,
            'moodStats' => $moodStats,
            'totals' => [
                'entries' => $entriesTotal,
                'events' => $eventsTotal,
                'images' => $imagesTotal,
            ],
        ]);
    }
}
