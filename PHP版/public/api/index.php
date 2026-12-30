<?php
/**
 * 美好时光集 · PHP 版 - API 单入口（front controller）
 *
 * 所有 /api/* 请求经 .htaccess 重写到本文件，按路径分发到各模块。
 * 响应契约与 Node 版完全一致：
 *   成功 { data: T }，失败 { error: { code, message, requestId?, details? } }
 */

declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

require __DIR__ . '/src/Runtime.php';
require __DIR__ . '/src/Http.php';
require __DIR__ . '/src/Db.php';
require __DIR__ . '/src/Token.php';
require __DIR__ . '/src/Validation.php';
require __DIR__ . '/src/Mapper.php';
require __DIR__ . '/src/Multipart.php';
require __DIR__ . '/src/Storage.php';
require __DIR__ . '/src/RateLimit.php';
require __DIR__ . '/src/Auth.php';
require __DIR__ . '/src/Entries.php';
require __DIR__ . '/src/Events.php';
require __DIR__ . '/src/Dashboard.php';

Config::load();
Runtime::boot(bin2hex(random_bytes(6)));

/* ------------------------------------------------------------------ */
/* 路径解析                                                             */
/* ------------------------------------------------------------------ */

$uri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
$path = (string) (parse_url($uri, PHP_URL_PATH) ?: '/');
if (($pos = strpos($path, '/api')) !== false) {
    $path = substr($path, $pos + 4);
}
$path = '/' . trim($path, '/');

$method = Http::method();
$segments = explode('/', trim($path, '/'));
$p0 = (string) ($segments[0] ?? '');

/* ------------------------------------------------------------------ */
/* CORS（同域部署无需配置；web_origins 配置后生效）                      */
/* ------------------------------------------------------------------ */

$origins = array_values(array_filter(array_map('trim', (array) Config::get('web_origins', []))));
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? null;
if ($origins !== [] && $requestOrigin !== null && in_array($requestOrigin, $origins, true)) {
    header('Access-Control-Allow-Origin: ' . $requestOrigin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
    if ($method === 'OPTIONS') {
        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Request-Id');
        header('Access-Control-Expose-Headers: X-Request-Id');
        header('Access-Control-Max-Age: 600');
        http_response_code(204);
        exit;
    }
}

/* ------------------------------------------------------------------ */
/* 认证中间件                                                           */
/* ------------------------------------------------------------------ */

function requireUserId(): string
{
    $userId = Token::verify(Token::fromRequest());
    if ($userId === null) {
        throw AppException::unauthorized();
    }
    return $userId;
}

/* ------------------------------------------------------------------ */
/* 基础探活                                                             */
/* ------------------------------------------------------------------ */

if ($path === '/' || $path === '/health') {
    Http::ok([
        'status' => 'ok',
        'uptime' => round(microtime(true) - (float) ($_SERVER['REQUEST_TIME_FLOAT'] ?? microtime(true)), 3),
        'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
    ]);
    exit;
}

if ($path === '/ready') {
    try {
        $databaseUp = Db::ping();
    } catch (Throwable) {
        $databaseUp = false;
    }
    Http::ok([
        'status' => $databaseUp ? 'ready' : 'degraded',
        'database' => $databaseUp ? 'up' : 'down',
    ], $databaseUp ? 200 : 503);
    exit;
}

/* ------------------------------------------------------------------ */
/* 分发                                                                 */
/* ------------------------------------------------------------------ */

try {
    if ($p0 === 'auth') {
        $sub = (string) ($segments[1] ?? '');
        switch (true) {
            case $sub === 'register' && $method === 'POST':
                RateLimit::check('register');
                Auth::register(Http::jsonBody());
                break;
            case $sub === 'login' && $method === 'POST':
                RateLimit::check('sensitive');
                Auth::login(Http::jsonBody());
                break;
            case $sub === 'refresh' && $method === 'POST':
                RateLimit::check('refresh');
                Auth::refresh();
                break;
            case $sub === 'logout' && $method === 'POST':
                Auth::logout();
                break;
            case $sub === 'recovery' && ($segments[2] ?? '') === 'question' && $method === 'POST':
                RateLimit::check('sensitive');
                Auth::recoveryQuestion(Http::jsonBody());
                break;
            case $sub === 'recovery' && ($segments[2] ?? '') === 'reset' && $method === 'POST':
                RateLimit::check('sensitive');
                Auth::recoveryReset(Http::jsonBody());
                break;
            case $sub === 'me' && $method === 'GET':
                Auth::me(requireUserId());
                break;
            case $sub === 'security-question' && $method === 'GET':
                Auth::getSecurityQuestionSelf(requireUserId());
                break;
            case $sub === 'profile' && $method === 'PATCH':
                Auth::updateProfile(requireUserId(), Http::jsonBody());
                break;
            case $sub === 'password' && $method === 'POST':
                RateLimit::check('sensitive');
                Auth::changePassword(requireUserId(), Http::jsonBody());
                break;
            case $sub === 'avatar' && $method === 'POST':
                $userId = requireUserId();
                $parsed = Multipart::parse();
                Auth::uploadAvatar($userId, $parsed['files']);
                break;
            case $sub === 'avatar' && $method === 'GET':
                Auth::getAvatar(requireUserId());
                break;
            default:
                throw AppException::notFound('接口不存在', 'NOT_FOUND');
        }
        exit;
    }

    if ($p0 === 'entries') {
        $userId = requireUserId();
        $sub = (string) ($segments[1] ?? '');
        $id = (string) ($segments[2] ?? '');

        switch (true) {
            case $sub === '' && $method === 'GET':
                Entries::list($userId, [
                    'page' => Http::query('page'),
                    'pageSize' => Http::query('pageSize'),
                    'mood' => Http::query('mood'),
                    'favorite' => Http::query('favorite'),
                    'query' => Http::query('query'),
                ]);
                break;
            case $sub === '' && $method === 'POST':
                $parsed = Multipart::parse();
                Entries::create($userId, $parsed['fields'], $parsed['files']);
                break;
            case $sub === 'on-this-day' && $method === 'GET':
                Entries::onThisDay($userId, [
                    'month' => Http::query('month'),
                    'day' => Http::query('day'),
                ]);
                break;
            case $sub === 'mood-calendar' && $method === 'GET':
                Entries::moodCalendar($userId, [
                    'from' => Http::query('from'),
                    'to' => Http::query('to'),
                ]);
                break;
            case $sub === 'gallery' && $method === 'GET':
                Entries::gallery($userId, [
                    'page' => Http::query('page'),
                    'pageSize' => Http::query('pageSize'),
                    'from' => Http::query('from'),
                    'to' => Http::query('to'),
                ]);
                break;
            case $sub === 'images' && $id !== '' && $method === 'GET':
                Entries::serveImage($userId, $id);
                break;
            case $sub !== '' && $id === 'favorite' && $method === 'PATCH':
                Entries::setFavorite($userId, $sub, Http::jsonBody());
                break;
            case $sub !== '' && $id === '' && $method === 'PUT':
                $parsed = Multipart::parse();
                Entries::update($userId, $sub, $parsed['fields'], $parsed['files']);
                break;
            case $sub !== '' && $id === '' && $method === 'DELETE':
                Entries::remove($userId, $sub);
                break;
            default:
                throw AppException::notFound('接口不存在', 'NOT_FOUND');
        }
        exit;
    }

    if ($p0 === 'events') {
        $userId = requireUserId();
        $sub = (string) ($segments[1] ?? '');

        switch (true) {
            case $sub === '' && $method === 'GET':
                Events::list($userId, [
                    'from' => Http::query('from'),
                    'to' => Http::query('to'),
                    'query' => Http::query('query'),
                ]);
                break;
            case $sub === '' && $method === 'POST':
                Events::create($userId, Http::jsonBody());
                break;
            case $sub !== '' && $method === 'PUT':
                Events::update($userId, $sub, Http::jsonBody());
                break;
            case $sub !== '' && $method === 'DELETE':
                Events::remove($userId, $sub);
                break;
            default:
                throw AppException::notFound('接口不存在', 'NOT_FOUND');
        }
        exit;
    }

    if ($p0 === 'dashboard' && $method === 'GET') {
        Dashboard::get(requireUserId());
        exit;
    }

    throw AppException::notFound('接口不存在', 'NOT_FOUND');
} catch (Throwable $e) {
    // 统一交由 set_exception_handler 输出 JSON 错误体
    throw $e;
}
