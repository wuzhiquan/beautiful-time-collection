# 美好时光集 · PHP 版

面向**共享虚拟主机（PHP 8.2 + MySQL）**的独立完整项目，与 Node 版（本仓库 `apps/`）互不依赖。

- 后端：原生 PHP 8.2（无任何框架 / Composer 依赖），单入口 + PDO MySQL
- 前端：Vue 3 + TypeScript + Vite（完整源码在 `frontend/`，构建产物已预编译进 `public/`）
- 数据库：MySQL（建表脚本 `database.sql`，通过 phpMyAdmin 导入）
- 接口契约、错误码、安全策略与 Node 版完全一致（`{data:T}` / `{error:{code,message,requestId}}`、HS256 访问令牌、轮换式刷新令牌、bcrypt 密码、基于文件头的图片校验、限流）

## 目录结构

```
PHP版/
├── public/                 ← 整个目录上传到虚拟主机网站根目录（对外可见的全部内容）
│   ├── .htaccess           ← 重写规则：/api/* → PHP 后端，其余回退 index.html（SPA 路由）
│   ├── index.html          ← 前端构建产物入口（assets/ 为静态资源）
│   └── api/                ← PHP 后端
│       ├── index.php       ← API 单入口（路由分发）
│       ├── config.php      ← ★ 部署时唯一需要修改的文件
│       ├── src/            ← 后端代码（Auth/Entries/Events/Dashboard/…）
│       └── uploads/        ← 图片上传目录（运行时自动建子目录，已禁止直接访问）
├── frontend/               ← 前端完整源码（独立 Vue 工程，本地维护用，不随站点上传）
│   ├── src/
│   ├── package.json
│   └── …                   ← 构建命令见下文
└── database.sql            ← MySQL 建表脚本（phpMyAdmin 导入）
```

## 部署步骤（三步）

1. **导入数据库**
   在虚拟主机的 phpMyAdmin 中选中你的数据库（`qdm164682162_db`），导入 `database.sql`。
   脚本为幂等设计（`CREATE TABLE IF NOT EXISTS`），可重复导入。

2. **修改 `public/api/config.php`**
   ```php
   'db' => [
       'host'     => 'localhost',            // 主机控制台的数据库地址
       'database' => 'qdm164682162_db',
       'username' => 'qdm164682162',          // 按控制台实际值填写
       'password' => '填你的数据库密码',
   ],
   'jwt_secret' => '换成一段 32 字符以上的随机字符串',  // ★ 必改，泄露即可伪造登录态
   ```

3. **上传文件**
   把 `public/` 目录下的**全部内容**（含 `.htaccess`，注意 FTP/面板需显示隐藏文件）上传到网站根目录（如 `htdocs`）。
   上传后确认 `api/uploads/` 目录可写（Linux 权限建议 755，若面板有"目录权限"设置则设为可写）。

完成后访问你的域名即可使用。API 健康检查：`https://你的域名/api/health`。

## 注意事项

- **图片大小限制**：后端限制单张 5MB、单条记录 50 张；虚拟主机 PHP 的 `upload_max_filesize` / `post_max_size` 需 ≥ 6M（主机控制台 PHP 配置里可调，部分共享主机默认 2M，需要调大）。
- **HTTPS**：开启 HTTPS 后刷新令牌 Cookie 会自动带 `Secure`；如需强制关闭可设 `'cookie_secure' => false`。
- **数据库体积**：50MB 配额只存文本元数据，图片文件存磁盘（占用网页空间 1GB），正常使用足够。
- **换域名 / 子目录部署**：前端 API 地址默认为同域 `/api`，部署在域名根目录零配置；若要部署到子目录需在 `frontend/` 修改构建环境变量 `VITE_API_BASE_URL` 后重新构建。
- **管理员无预置账号**：注册第一个账号即可使用；注册 / 登录 / 改密等接口有同 IP 限流保护。

## 前端源码维护（frontend/）

```bash
cd frontend
npm install --legacy-peer-deps
npm run dev      # 本地开发（API 代理到 http://localhost:8000 的 PHP 服务）
npm run build    # 构建产物输出 dist/，把 dist/ 内容覆盖到 public/ 即完成前端更新
```

shared 类型库（`@timebook/shared`）已内联为 `frontend/src/shared/index.ts`，工程完全独立，不依赖外层 Node 仓库。

## 本地开发（可选）

后端支持 SQLite 便于本地调试（无需 MySQL）：

```bash
cd public/api
# 把 config.php 的 db 段改为：
'db' => ['driver' => 'sqlite', 'path' => __DIR__ . '/dev.db'],
# 启动：
php -S localhost:8000   # 在 public/api 目录下（PHP ≥ 8.2，需 pdo_sqlite）
```

MySQL 表结构与 Node 版（Prisma/SQLite）一致，字段全部对应：`users` / `refresh_tokens` / `life_entries` / `entry_images` / `important_events`。

## 接口清单（与 Node 版一致）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | /api/auth/register | 注册（密保问题+答案） |
| POST | /api/auth/login | 登录 |
| POST | /api/auth/refresh | 刷新令牌（HttpOnly Cookie 轮换） |
| POST | /api/auth/logout | 登出并撤销令牌 |
| POST | /api/auth/recovery/question · /reset | 密保找回密码 |
| GET | /api/auth/me · /security-question | 个人资料 / 当前密保问题 |
| PATCH | /api/auth/profile | 昵称 / 密保 / 明信片模板与文案 / 移除头像 |
| POST · GET | /api/auth/avatar | 头像上传 / 读取 |
| POST | /api/auth/password | 修改密码（需密保校验） |
| GET · POST | /api/entries | 记录列表（分页/搜索/心情/精选）· 创建（multipart 图片） |
| PUT · DELETE | /api/entries/:id | 编辑（含 keepImageIds 图片增删）· 删除 |
| PATCH | /api/entries/:id/favorite | 精选切换 |
| GET | /api/entries/on-this-day · /mood-calendar · /gallery | 那年今日 · 心情日历 · 相册 |
| GET | /api/entries/images/:id | 图片读取（带认证） |
| GET · POST | /api/events | 事件列表 · 创建 |
| PUT · DELETE | /api/events/:id | 事件编辑 · 删除 |
| GET | /api/dashboard | 看板聚合 |
| GET | /api/health · /ready | 探活 · 数据库检查 |
