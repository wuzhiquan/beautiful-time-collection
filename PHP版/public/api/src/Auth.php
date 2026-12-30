<?php
declare(strict_types=1);

/**
 * 认证模块：注册 / 登录 / 刷新 / 登出 / 密保找回 / 个人资料 / 头像 / 改密
 * 逻辑与响应契约与 Node 版 auth.service 完全对齐
 */

final class Auth
{
    public const REFRESH_COOKIE = 'tb_refresh';
    public const REFRESH_COOKIE_PATH = '/api/auth';

    private static ?string $dummyHash = null;

    /* ------------------------------------------------------------------ */
    /* 用户映射                                                             */
    /* ------------------------------------------------------------------ */

    private const USER_FIELDS = 'id, email, display_name, avatar_url, created_at, postcard_template, postcard_tips';

    private static function toAuthUser(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'email' => (string) $row['email'],
            'displayName' => (string) $row['display_name'],
            'avatarUrl' => $row['avatar_url'] ?? null,
            'createdAt' => Mapper::iso($row['created_at'] ?? null),
            'postcardTemplate' => (string) $row['postcard_template'],
            'postcardTips' => (string) $row['postcard_tips'],
        ];
    }

    private static function findUserFull(string $column, string $value): ?array
    {
        $stmt = Db::pdo()->prepare('SELECT * FROM users WHERE ' . $column . ' = ? LIMIT 1');
        $stmt->execute([$value]);
        $row = $stmt->fetch();
        return $row === false ? null : $row;
    }

    private static function findUserById(string $userId): ?array
    {
        $stmt = Db::pdo()->prepare('SELECT ' . self::USER_FIELDS . ' FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $row = $stmt->fetch();
        return $row === false ? null : $row;
    }

    /* ------------------------------------------------------------------ */
    /* Cookie                                                              */
    /* ------------------------------------------------------------------ */

    private static function cookieSecure(): bool
    {
        $forced = Config::get('cookie_secure');
        if (is_bool($forced)) {
            return $forced;
        }
        $https = ($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off';
        $proto = strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
        return $https || $proto === 'https';
    }

    public static function setRefreshCookie(string $token, int $expiresAt): void
    {
        setcookie(self::REFRESH_COOKIE, $token, [
            'expires' => $expiresAt,
            'path' => self::REFRESH_COOKIE_PATH,
            'secure' => self::cookieSecure(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    public static function clearRefreshCookie(): void
    {
        setcookie(self::REFRESH_COOKIE, '', [
            'expires' => 1,
            'path' => self::REFRESH_COOKIE_PATH,
            'secure' => self::cookieSecure(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    private static function readRefreshToken(): ?string
    {
        $raw = $_COOKIE[self::REFRESH_COOKIE] ?? '';
        return $raw !== '' ? $raw : null;
    }

    /* ------------------------------------------------------------------ */
    /* 刷新令牌签发 / 撤销                                                   */
    /* ------------------------------------------------------------------ */

    private static function issueRefreshToken(string $userId): array
    {
        $token = Token::generateRefreshToken();
        $days = (int) Config::get('refresh_token_days', 7);
        $expiresAt = time() + $days * 86400;

        $stmt = Db::pdo()->prepare(
            'INSERT INTO refresh_tokens (id, token_hash, expires_at, revoked_at, created_at, user_id) VALUES (?, ?, ?, NULL, ?, ?)'
        );
        $stmt->execute([Db::id(), Token::hashToken($token), gmdate('Y-m-d H:i:s', $expiresAt), Db::nowUtc(), $userId]);

        return ['token' => $token, 'expiresAt' => $expiresAt];
    }

    private static function revokeAllTokens(string $userId): void
    {
        $stmt = Db::pdo()->prepare(
            'UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL'
        );
        $stmt->execute([Db::nowUtc(), $userId]);
    }

    private static function revokeToken(string $rawToken): void
    {
        $stmt = Db::pdo()->prepare(
            'UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL'
        );
        $stmt->execute([Db::nowUtc(), Token::hashToken($rawToken)]);
    }

    /* ------------------------------------------------------------------ */
    /* 密码与密保                                                           */
    /* ------------------------------------------------------------------ */

    private static function hashSecret(string $value): string
    {
        return password_hash($value, PASSWORD_BCRYPT, ['cost' => 10]);
    }

    private static function verifySecret(string $value, ?string $hash): bool
    {
        return $hash !== null && password_verify($value, $hash);
    }

    private static function dummyPasswordHash(): string
    {
        if (self::$dummyHash === null) {
            self::$dummyHash = password_hash('__no_such_password__', PASSWORD_BCRYPT, ['cost' => 10]);
        }
        return self::$dummyHash;
    }

    public static function normalizeAnswer(string $answer): string
    {
        return strtolower(trim($answer));
    }

    /* ------------------------------------------------------------------ */
    /* 会话响应组装                                                          */
    /* ------------------------------------------------------------------ */

    private static function sessionResponse(array $user, int $status): void
    {
        $refresh = self::issueRefreshToken((string) $user['id']);
        self::setRefreshCookie($refresh['token'], $refresh['expiresAt']);

        Http::ok([
            'accessToken' => Token::sign((string) $user['id'], (int) Config::get('access_token_ttl', 900)),
            'user' => self::toAuthUser($user),
        ], $status);
    }

    /* ------------------------------------------------------------------ */
    /* 注册 / 登录 / 刷新 / 登出                                             */
    /* ------------------------------------------------------------------ */

    public static function register(array $body): void
    {
        $email = Validation::email($body['email'] ?? null);
        $displayName = Validation::str($body['displayName'] ?? null, 'displayName', 1, 40);
        $password = self::passwordField($body);
        $securityQuestion = Validation::str($body['securityQuestion'] ?? null, 'securityQuestion', 1, 120);
        $securityAnswer = Validation::str($body['securityAnswer'] ?? null, 'securityAnswer', 1, 120);

        if (self::findUserFull('email', $email) !== null) {
            throw AppException::conflict('该邮箱已被注册', 'EMAIL_ALREADY_REGISTERED');
        }

        $now = Db::nowUtc();
        $id = Db::id();
        $stmt = Db::pdo()->prepare(
            'INSERT INTO users (id, email, display_name, password_hash, security_question, security_answer_hash, avatar_url, postcard_template, postcard_tips, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $id,
            $email,
            $displayName,
            self::hashSecret($password),
            $securityQuestion,
            self::hashSecret(self::normalizeAnswer($securityAnswer)),
            'kraft',
            '美好时光集 · 留住此刻',
            $now,
            $now,
        ]);

        $user = self::findUserById($id);
        if ($user === null) {
            throw new AppException(500, 'INTERNAL_ERROR', '注册失败，请重试');
        }
        self::sessionResponse($user, 201);
    }

    public static function login(array $body): void
    {
        $email = Validation::email($body['email'] ?? null);
        $password = self::loginPasswordField($body);

        $user = self::findUserFull('email', $email);
        $matched = self::verifySecret($password, $user['password_hash'] ?? self::dummyPasswordHash());

        if ($user === null || !$matched) {
            // 与"账号不存在"返回完全一致，避免账号探测
            throw AppException::unauthorized('邮箱或密码不正确', 'INVALID_CREDENTIALS');
        }

        self::sessionResponse($user, 200);
    }

    public static function refresh(): void
    {
        $raw = self::readRefreshToken();
        if ($raw === null) {
            throw AppException::unauthorized('缺少刷新令牌', 'REFRESH_TOKEN_MISSING');
        }

        $stmt = Db::pdo()->prepare('SELECT * FROM refresh_tokens WHERE token_hash = ? LIMIT 1');
        $stmt->execute([Token::hashToken($raw)]);
        $record = $stmt->fetch();

        if ($record === false || $record['revoked_at'] !== null || strtotime($record['expires_at'] . ' UTC') <= time()) {
            throw AppException::unauthorized('刷新令牌无效或已过期', 'REFRESH_TOKEN_INVALID');
        }

        // 轮换：旧令牌立即失效
        $stmt = Db::pdo()->prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?');
        $stmt->execute([Db::nowUtc(), $record['id']]);

        $user = self::findUserById((string) $record['user_id']);
        if ($user === null) {
            throw AppException::unauthorized('刷新令牌无效或已过期', 'REFRESH_TOKEN_INVALID');
        }

        self::sessionResponse($user, 200);
    }

    public static function logout(): void
    {
        $raw = self::readRefreshToken();
        if ($raw !== null) {
            self::revokeToken($raw);
        }
        self::clearRefreshCookie();
        Http::ok(['success' => true]);
    }

    /* ------------------------------------------------------------------ */
    /* 密保找回                                                             */
    /* ------------------------------------------------------------------ */

    private const DECOY_QUESTIONS = [
        '你童年最好的朋友叫什么名字？',
        '你就读的第一所学校叫什么名字？',
        '你最喜欢的一本书叫什么名字？',
        '你小时候的昵称是什么？',
    ];

    private static function decoyQuestion(string $email): string
    {
        $digest = hash('sha256', $email);
        $index = (int) hexdec(substr($digest, 0, 2)) % count(self::DECOY_QUESTIONS);
        return self::DECOY_QUESTIONS[$index];
    }

    public static function recoveryQuestion(array $body): void
    {
        $email = Validation::email($body['email'] ?? null);
        $user = self::findUserFull('email', $email);
        $question = $user !== null ? (string) $user['security_question'] : self::decoyQuestion($email);
        Http::ok(['securityQuestion' => $question]);
    }

    public static function recoveryReset(array $body): void
    {
        $email = Validation::email($body['email'] ?? null);
        $securityAnswer = Validation::str($body['securityAnswer'] ?? null, 'securityAnswer', 1, 120);
        $newPassword = Validation::str($body['newPassword'] ?? null, 'newPassword', 8, 128);

        $user = self::findUserFull('email', $email);
        $matched = self::verifySecret(self::normalizeAnswer($securityAnswer), $user['security_answer_hash'] ?? null);

        if ($user === null || !$matched) {
            throw AppException::badRequest('密保答案不正确，无法重置密码', 'RECOVERY_FAILED');
        }

        $stmt = Db::pdo()->prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?');
        $stmt->execute([self::hashSecret($newPassword), Db::nowUtc(), $user['id']]);

        self::revokeAllTokens((string) $user['id']);

        $fresh = self::findUserById((string) $user['id']);
        if ($fresh === null) {
            throw new AppException(500, 'INTERNAL_ERROR', '重置失败，请重试');
        }
        self::sessionResponse($fresh, 200);
    }

    /* ------------------------------------------------------------------ */
    /* 个人资料 / 密保 / 改密                                                */
    /* ------------------------------------------------------------------ */

    public static function me(string $userId): void
    {
        $user = self::findUserById($userId);
        if ($user === null) {
            throw AppException::notFound('用户不存在', 'USER_NOT_FOUND');
        }
        Http::ok(self::toAuthUser($user));
    }

    public static function getSecurityQuestionSelf(string $userId): void
    {
        $user = self::findUserFull('id', $userId);
        if ($user === null) {
            throw AppException::notFound('用户不存在', 'USER_NOT_FOUND');
        }
        Http::ok(['securityQuestion' => (string) $user['security_question']]);
    }

    public static function updateProfile(string $userId, array $body): void
    {
        $updates = [];
        $params = [];

        // 昵称
        if (array_key_exists('displayName', $body) && $body['displayName'] !== null) {
            $updates[] = 'display_name = ?';
            $params[] = Validation::str($body['displayName'], 'displayName', 1, 40);
        }

        // 修改密保：问题与答案必须同时提供
        $hasQuestion = array_key_exists('securityQuestion', $body) && $body['securityQuestion'] !== null;
        $hasAnswer = array_key_exists('securityAnswer', $body) && $body['securityAnswer'] !== null;
        if ($hasQuestion !== $hasAnswer) {
            throw AppException::badRequest('修改密保问题需要同时填写问题与答案', 'SECURITY_QUESTION_INCOMPLETE');
        }
        if ($hasQuestion) {
            $updates[] = 'security_question = ?';
            $params[] = Validation::str($body['securityQuestion'], 'securityQuestion', 1, 120);
        }
        if ($hasAnswer) {
            $updates[] = 'security_answer_hash = ?';
            $params[] = self::hashSecret(self::normalizeAnswer(Validation::str($body['securityAnswer'], 'securityAnswer', 1, 120)));
        }

        // 明信片模板 / tips（tips 允许空字符串 = 隐藏底部文案）
        if (array_key_exists('postcardTemplate', $body) && $body['postcardTemplate'] !== null) {
            $updates[] = 'postcard_template = ?';
            $params[] = Validation::str($body['postcardTemplate'], 'postcardTemplate', 1, 40);
        }
        if (array_key_exists('postcardTips', $body) && $body['postcardTips'] !== null) {
            $updates[] = 'postcard_tips = ?';
            $params[] = Validation::str($body['postcardTips'], 'postcardTips', 0, 60);
        }

        // 头像：仅允许显式传 null（移除头像），真实写入由上传接口负责
        if (array_key_exists('avatarUrl', $body) && $body['avatarUrl'] === null) {
            $stmt = Db::pdo()->prepare('SELECT avatar_url FROM users WHERE id = ? LIMIT 1');
            $stmt->execute([$userId]);
            $current = $stmt->fetch();
            $avatar = $current['avatar_url'] ?? null;
            if (is_string($avatar) && $avatar !== '') {
                Storage::deleteFiles($userId, [$avatar]);
            }
            $updates[] = 'avatar_url = NULL';
        }

        if ($updates !== []) {
            $updates[] = 'updated_at = ?';
            $params[] = Db::nowUtc();
            $params[] = $userId;
            $stmt = Db::pdo()->prepare('UPDATE users SET ' . implode(', ', $updates) . ' WHERE id = ?');
            $stmt->execute($params);
        }

        $user = self::findUserById($userId);
        if ($user === null) {
            throw AppException::notFound('用户不存在', 'USER_NOT_FOUND');
        }
        Http::ok(self::toAuthUser($user));
    }

    public static function changePassword(string $userId, array $body): void
    {
        $user = self::findUserFull('id', $userId);
        if ($user === null) {
            throw AppException::notFound('用户不存在', 'USER_NOT_FOUND');
        }

        $securityAnswer = Validation::str($body['securityAnswer'] ?? null, 'securityAnswer', 1, 120);
        $newPassword = Validation::str($body['newPassword'] ?? null, 'newPassword', 8, 128);

        // 修改密码前先验证密保答案
        if (!self::verifySecret(self::normalizeAnswer($securityAnswer), $user['security_answer_hash'] ?? null)) {
            throw AppException::badRequest('密保答案不正确，无法修改密码', 'CHANGE_PASSWORD_FAILED');
        }

        $stmt = Db::pdo()->prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?');
        $stmt->execute([self::hashSecret($newPassword), Db::nowUtc(), $userId]);

        // 改密后撤销全部刷新令牌（登出其它设备），再为当前会话签发新令牌
        self::revokeAllTokens($userId);

        $fresh = self::findUserById($userId);
        if ($fresh === null) {
            throw new AppException(500, 'INTERNAL_ERROR', '修改失败，请重试');
        }
        self::sessionResponse($fresh, 200);
    }

    /* ------------------------------------------------------------------ */
    /* 头像                                                                 */
    /* ------------------------------------------------------------------ */

    public static function uploadAvatar(string $userId, array $files): void
    {
        $file = null;
        foreach ($files as $candidate) {
            if (in_array($candidate['field'], ['avatar', 'avatar[]'], true)) {
                $file = $candidate;
                break;
            }
        }
        if ($file === null) {
            throw AppException::badRequest('请选择要上传的图片', 'NO_AVATAR_FILE');
        }
        Multipart::assertUploadOk($file);
        if ($file['size'] <= 0) {
            throw AppException::badRequest('请选择要上传的图片', 'NO_AVATAR_FILE');
        }

        $stored = Storage::saveImage($userId, $file['tmp'], $file['name'], $file['mime'], $file['size']);

        // 删除旧头像文件
        $stmt = Db::pdo()->prepare('SELECT avatar_url FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $current = $stmt->fetch();
        $old = $current['avatar_url'] ?? null;
        if (is_string($old) && $old !== '') {
            Storage::deleteFiles($userId, [$old]);
        }

        $stmt = Db::pdo()->prepare('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?');
        $stmt->execute([$stored['storageName'], Db::nowUtc(), $userId]);

        Http::ok(['avatarUrl' => $stored['storageName'], 'mimeType' => $stored['mimeType']]);
    }

    public static function getAvatar(string $userId): void
    {
        $user = self::findUserById($userId);
        if ($user === null || !is_string($user['avatar_url']) || $user['avatar_url'] === '') {
            throw AppException::notFound('尚未设置头像', 'AVATAR_NOT_SET');
        }
        $storageName = $user['avatar_url'];
        $absolutePath = Storage::resolvePath($userId, $storageName);
        if (!is_file($absolutePath)) {
            throw AppException::notFound('头像文件不存在', 'AVATAR_NOT_FOUND');
        }
        $ext = strtolower(pathinfo($storageName, PATHINFO_EXTENSION));
        $mime = [
            'jpg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
        ][$ext] ?? 'application/octet-stream';

        Storage::streamFile($absolutePath, $mime, 'avatar.' . $ext);
    }

    /* ------------------------------------------------------------------ */
    /* 字段私有校验                                                          */
    /* ------------------------------------------------------------------ */

    private static function passwordField(array $body): string
    {
        $value = $body['password'] ?? null;
        if (!is_string($value) || trim($value) === '') {
            throw AppException::validation([['path' => 'password', 'message' => '密码不能为空', 'code' => 'invalid_value']]);
        }
        $len = strlen($value);
        if ($len < 8) {
            throw AppException::validation([['path' => 'password', 'message' => '密码至少 8 位', 'code' => 'invalid_value']]);
        }
        if ($len > 128) {
            throw AppException::validation([['path' => 'password', 'message' => '密码过长', 'code' => 'invalid_value']]);
        }
        return $value;
    }

    private static function loginPasswordField(array $body): string
    {
        $value = $body['password'] ?? null;
        if (!is_string($value) || trim($value) === '') {
            throw AppException::validation([['path' => 'password', 'message' => '密码不能为空', 'code' => 'invalid_value']]);
        }
        if (strlen($value) > 128) {
            throw AppException::validation([['path' => 'password', 'message' => '密码过长', 'code' => 'invalid_value']]);
        }
        return $value;
    }
}
