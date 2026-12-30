-- =============================================================
-- 美好时光集 · PHP 版数据库初始化脚本（MySQL，utf8mb4）
-- 用法：在虚拟主机的 phpMyAdmin 中选择数据库后导入本文件
-- 注意：表结构为幂等设计（CREATE TABLE IF NOT EXISTS），可重复导入
-- =============================================================

SET NAMES utf8mb4;

-- -------------------------------------------------------------
-- 用户表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id`                   VARCHAR(32)  NOT NULL,
  `email`                VARCHAR(160) NOT NULL,
  `display_name`         VARCHAR(40)  NOT NULL,
  `password_hash`        VARCHAR(255) NOT NULL,
  `security_question`    VARCHAR(120) NOT NULL,
  `security_answer_hash` VARCHAR(255) NOT NULL,
  `avatar_url`           VARCHAR(120) DEFAULT NULL,
  `postcard_template`    VARCHAR(40)  NOT NULL DEFAULT 'kraft',
  `postcard_tips`        VARCHAR(60)  NOT NULL DEFAULT '美好时光集 · 留住此刻',
  `created_at`           DATETIME     NOT NULL,
  `updated_at`           DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- 刷新令牌表（轮换式，只存 SHA-256 指纹，不存原文）
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `refresh_tokens` (
  `id`         VARCHAR(32) NOT NULL,
  `token_hash` CHAR(64)    NOT NULL,
  `expires_at` DATETIME    NOT NULL,
  `revoked_at` DATETIME    DEFAULT NULL,
  `created_at` DATETIME    NOT NULL,
  `user_id`    VARCHAR(32) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_refresh_token_hash` (`token_hash`),
  KEY `idx_refresh_user` (`user_id`, `expires_at`),
  CONSTRAINT `fk_refresh_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- 生活记录表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `life_entries` (
  `id`          VARCHAR(32)  NOT NULL,
  `user_id`     VARCHAR(32)  NOT NULL,
  `content`     TEXT         NOT NULL,
  `mood`        VARCHAR(20)  NOT NULL,
  `tags_json`   TEXT         NOT NULL,
  `occurred_at` DATETIME     NOT NULL,
  `is_favorite` TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at`  DATETIME     NOT NULL,
  `updated_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_entries_user_time` (`user_id`, `occurred_at`),
  KEY `idx_entries_user_mood` (`user_id`, `mood`),
  KEY `idx_entries_user_fav`  (`user_id`, `is_favorite`),
  CONSTRAINT `fk_entries_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- 生活记录图片表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `entry_images` (
  `id`           VARCHAR(32)  NOT NULL,
  `entry_id`     VARCHAR(32)  NOT NULL,
  `storage_name` VARCHAR(80)  NOT NULL,
  `original_name` VARCHAR(190) NOT NULL,
  `mime_type`    VARCHAR(40)  NOT NULL,
  `size`         INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at`   DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_images_storage_name` (`storage_name`),
  KEY `idx_images_entry` (`entry_id`),
  CONSTRAINT `fk_images_entry` FOREIGN KEY (`entry_id`) REFERENCES `life_entries` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- 重要事件表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `important_events` (
  `id`         VARCHAR(32)  NOT NULL,
  `user_id`    VARCHAR(32)  NOT NULL,
  `title`      VARCHAR(120) NOT NULL,
  `event_at`   DATETIME     NOT NULL,
  `all_day`    TINYINT(1)   NOT NULL DEFAULT 0,
  `category`   VARCHAR(40)  NOT NULL,
  `priority`   VARCHAR(10)  NOT NULL DEFAULT 'MEDIUM',
  `notes`      VARCHAR(2000) DEFAULT NULL,
  `created_at` DATETIME     NOT NULL,
  `updated_at` DATETIME     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_events_user_time` (`user_id`, `event_at`),
  CONSTRAINT `fk_events_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
