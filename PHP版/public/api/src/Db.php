<?php
/**
 * 数据库连接（PDO MySQL 单例）+ 简易配置读取
 */

declare(strict_types=1);

final class Config
{
    private static ?array $data = null;

    public static function load(): void
    {
        if (self::$data !== null) {
            return;
        }
        $path = __DIR__ . '/../config.php';
        if (!is_file($path)) {
            self::$data = [];
        } else {
            self::$data = (array) require $path;
        }
        if (($tz = self::get('timezone')) !== null) {
            date_default_timezone_set((string) $tz);
        } else {
            date_default_timezone_set('Asia/Shanghai');
        }
    }

    /** @return mixed */
    public static function get(string $key, $default = null)
    {
        self::load();
        return self::$data[$key] ?? $default;
    }
}

final class Db
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo !== null) {
            return self::$pdo;
        }

        $db = (array) Config::get('db', []);
        $charset = (string) ($db['charset'] ?? 'utf8mb4');

        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ];

        try {
            if ((string) ($db['driver'] ?? 'mysql') === 'sqlite') {
                // 本地开发 / 测试可切 SQLite（生产保持 mysql）
                $path = (string) ($db['path'] ?? __DIR__ . '/../uploads/app.db');
                self::$pdo = new PDO('sqlite:' . $path, null, null, $options);
                self::$pdo->exec('PRAGMA foreign_keys = ON');
            } else {
                $host = (string) ($db['host'] ?? 'localhost');
                $port = (int) ($db['port'] ?? 3306);
                $name = (string) ($db['database'] ?? '');
                $dsn = "mysql:host={$host};port={$port};dbname={$name};charset={$charset}";
                self::$pdo = new PDO($dsn, (string) ($db['username'] ?? ''), (string) ($db['password'] ?? ''), $options);
            }
        } catch (PDOException $e) {
            error_log('[api] db connect failed: ' . $e->getMessage());
            throw new AppException(500, 'INTERNAL_ERROR', '数据库连接失败，请检查 api/config.php 中的数据库配置');
        }

        return self::$pdo;
    }

    /** 数据库健康检查 */
    public static function ping(): bool
    {
        try {
            self::pdo()->query('SELECT 1');
            return true;
        } catch (Throwable) {
            return false;
        }
    }

    public static function nowUtc(): string
    {
        return gmdate('Y-m-d H:i:s');
    }

    public static function id(): string
    {
        return bin2hex(random_bytes(12));
    }
}
