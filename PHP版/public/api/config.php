<?php
/**
 * 美好时光集 · PHP 版 - 全局配置
 *
 * 部署到虚拟主机时只需要修改本文件：
 *   1. db.*          数据库连接信息（主机控制台可查）
 *   2. jwt_secret    改成一段 >= 32 字符的随机字符串（不要使用下面的默认值）
 *
 * 时间约定：数据库统一存 UTC，接口输出 ISO 8601（带 Z 后缀），
 * 与 Node 版行为一致；业务上"今天/那年今日"按 Asia/Shanghai 时区计算。
 */

declare(strict_types=1);

return [
    /* ---------- 数据库 ---------- */
    'db' => [
        'host'     => 'localhost',
        'port'     => 3306,
        'database' => 'beautiful_time_collection',
        'username' => 'root',
        'password' => 'password',
        'charset'  => 'utf8mb4',
    ],

    /* ---------- 会话与令牌 ---------- */
    // 用于签名 access token（HS256），务必改成随机长字符串
    // [...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('') // 控制台执行此行代码即可生成随机字符串，长度为 64 字符
    'jwt_secret'         => 'jwt_secret随机字符串', // 控制台执行此行代码即可生成随机字符串
    'access_token_ttl'   => 15 * 60,   // access token 有效期（秒），默认 15 分钟
    'refresh_token_days' => 7,         // refresh token 有效期（天）

    /* ---------- Cookie ---------- */
    // null = 自动检测 HTTPS；也可强制 true / false
    'cookie_secure' => null,

    /* ---------- 上传 ---------- */
    'max_file_size_mb' => 5,     // 单个图片上限（MB）
    'max_images'       => 50,    // 单条记录图片上限

    /* ---------- 限流 ---------- */
    'rate_limits' => [
        'sensitive' => ['window' => 900, 'max' => 10],  // 登录 / 找回 / 改密：15 分钟 10 次
        'register'  => ['window' => 3600, 'max' => 10], // 注册：1 小时 10 次
        'refresh'   => ['window' => 900, 'max' => 60],  // 刷新令牌：15 分钟 60 次
    ],

    /* ---------- 跨域（同域部署一般留空即可） ---------- */
    'web_origins' => [],

    /* ---------- 时区 ---------- */
    'timezone' => 'Asia/Shanghai',
];
