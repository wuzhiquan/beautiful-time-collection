# 美好时光集

一个用来记录生活的小应用：写下文字与心情、上传照片、标记重要日子，并在看板上看着它们一点点临近。

- 前端：Vue 3 + TypeScript + Vite + Pinia + Vue Router
- 后端：Node.js + Express 5 + TypeScript + Prisma
- 数据库：SQLite（单文件，零配置）
- 结构：npm workspace 单仓库

## 功能特性

- **记录生活**：文字 + 心情 + 标签 + 多图，时间线卡片展示。
- **Markdown 富文本**：编辑器带工具栏与「编写 / 分屏 / 预览」模式；详情、卡片、回忆页以消毒后的富文本展示（marked 解析 + DOMPurify 过滤，防 XSS）；单条记录支持导出 / 导入 `.md` 文件。
- **明信片导出**：单条记录可一键生成「极简 / 心情 / 拼图」三种风格明信片，导出 PNG、复制到剪贴板或调用系统分享（Web Share API）。
- **回望与沉淀**：那年今日、心情日历热力图、精选收藏。
- **相册与搜索**：独立相册按月归档；记录与事件支持关键词搜索。

---

## 目录

- [功能特性](#功能特性)
- [1. 项目结构](#1-项目结构)
- [2. 环境要求](#2-环境要求)
- [3. 启动服务](#3-启动服务)
- [4. 停止服务](#4-停止服务)
- [5. 数据库](#5-数据库)
- [6. 图片存储](#6-图片存储)
- [7. 环境变量](#7-环境变量)
- [8. 常用命令](#8-常用命令)
- [9. 接口一览](#9-接口一览)
- [10. 备份与重置](#10-备份与重置)
- [11. 生产部署](#11-生产部署)
- [12. 常见问题](#12-常见问题)
- [13. 迁移到新电脑](#13-迁移到新电脑)

---

## 1. 项目结构

```text
美好时光集/
├─ apps/
│  ├─ api/                    # 后端服务
│  │  ├─ src/
│  │  │  ├─ modules/          # auth / entries / events / dashboard
│  │  │  ├─ middleware/       # 认证、限流、日志、错误处理
│  │  │  ├─ config/           # 环境变量校验、日志
│  │  │  ├─ lib/              # Prisma、响应封装等
│  │  │  ├─ app.ts            # Express 应用装配
│  │  │  └─ server.ts         # 启动入口
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma     # 数据模型
│  │  │  └─ dev.db            # SQLite 数据文件（运行时生成）
│  │  ├─ uploads/             # 上传的图片（按 userId 分目录）
│  │  ├─ .env                 # 本地环境变量（不提交）
│  │  └─ .env.example         # 环境变量模板
│  └─ web/                    # 前端
│     ├─ src/
│     │  ├─ api/              # 类型化 API 客户端
│     │  ├─ views/            # 登录、注册、找回、看板、记录、日历
│     │  ├─ components/       # 卡片、弹窗、倒计时、图片墙等
│     │  ├─ stores/           # Pinia
│     │  └─ router/           # 路由与登录守卫
│     └─ vite.config.ts       # 开发代理：/api -> localhost:3000
├─ packages/
│  └─ shared/                 # 前后端共享的 DTO 与枚举
└─ package.json               # workspace 脚本
```

---

## 2. 环境要求

| 项目 | 要求 |
| --- | --- |
| Node.js | >= 20（建议 22 LTS） |
| npm | >= 10 |
| 操作系统 | Windows / macOS / Linux 均可 |
| 数据库 | 无需单独安装，使用 SQLite 文件 |

---

## 3. 启动服务

### 3.1 首次安装

```bash
cd C:/study/美好时光集
npm install --legacy-peer-deps
npm run setup            # 一键初始化：生成 .env（随机密钥）+ 构建 shared + 建空库
```

> 必须加 `--legacy-peer-deps`：vitest 的可选 peer 依赖会触发 npm 10 的 arborist 报错（`Cannot read properties of null (reading 'edgesOut')`），这不是项目本身的问题。

> 仓库只保存源码与文档：`apps/api/.env`、`apps/api/prisma/dev.db`、`apps/api/uploads/` 里的图片都不在 Git 中。首次运行必须先执行 `npm run setup`（或按 3.2 手动两步），否则后端会报环境变量校验失败或找不到表。

### 3.2 初始化环境变量与数据库（手动方式）

`npm run setup` 已自动完成下面三步；需要自己控制每一步时：

```bash
cp apps/api/.env.example apps/api/.env    # 再把 JWT_ACCESS_SECRET 换成 ≥32 位随机串
npm run build -w @timebook/shared         # 构建 shared（dist 不入库，后端运行时需要）
npm run db:push                           # 需要先 npm install
```

- `npm run db:push` 首次运行会创建 `apps/api/prisma/dev.db` 并建表；修改 `schema.prisma` 后也需要再执行一次。仓库没有 `migrations/` 目录，新环境只能用 `db push`。
- `apps/api/uploads/` 无需手工创建，首次上传图片时后端会自动建好 `uploads/<userId>/` 与临时目录 `.tmp/`。
- 已有 `dev.db`（例如从备份恢复）时不要再执行 `db:push`。

### 3.3 启动前后端（推荐）

```bash
npm run dev
```

该命令通过 concurrently 同时启动两个服务：

| 服务 | 地址 | 实际命令 |
| --- | --- | --- |
| 后端 API | <http://localhost:3000> | `npm run dev -w @timebook/api` |
| 前端页面 | <http://localhost:5173> | `npm run dev -w @timebook/web` |
| 健康检查 | <http://localhost:3000/health> | — |

浏览器打开 <http://localhost:5173> 即可。

### 3.4 演示账号（仅旧 `dev.db` 有）

> ⚠️ 仓库**不包含** `dev.db`。按 3.1 全新初始化的空库中**没有**这个账号，登录会返回 401，请直接走「注册」；只有还在使用旧 `dev.db`（本机原有数据，或按 13.3 从旧电脑/备份恢复）时才能用它登录。

旧 `dev.db` 中预置了一个账号，可直接登录体验，无需注册：

| 项目 | 值 |
| --- | --- |
| 昵称 | 林小满 |
| 登录邮箱 | `demo@timebook.local` |
| 密码 | `Timebook#2026` |
| 密保问题 | 我最喜欢的一本书是？ |
| 密保答案 | `小王子` |
| 预置数据 | 8 条生活记录、6 个重要事件 |

说明：

- 密保答案做了「去空格 + 转小写」规范化，填写 `小王子`（前后空格或大小写不同均可）就能通过找回密码流程。
- 该账号仅用于本地体验，部署到生产环境前请删除：登录后在页面里删除记录与事件，或在 Prisma Studio 中删除该 User（级联清理其记录、事件与刷新令牌）。

### 3.5 分开启动

需要单独调试某一端时，各开一个终端：

```bash
# 终端 1：后端（tsx watch，改代码自动重启）
npm run dev -w @timebook/api

# 终端 2：前端（Vite HMR）
npm run dev -w @timebook/web
```

### 3.6 生产方式启动

```bash
npm run build                           # 依次构建 shared → api → web
npm run start -w @timebook/api          # 运行 dist/server.js
npm run preview -w @timebook/web        # 本地预览前端 dist
```

> Vite 的 `/api` 代理只在开发模式生效。生产环境需要由 Nginx 等把 `/api` 反向代理到后端，或通过 `VITE_API_BASE_URL` 指向后端地址。

---

## 4. 停止服务

### 4.1 前台终端

在运行 `npm run dev` 的终端按 `Ctrl + C`，concurrently 会同时结束后端与前端进程。

### 4.2 后台运行 / 端口被占用

先查占用端口的进程 PID（Windows）：

```bash
netstat -ano | findstr ":3000 :5173"
```

再结束对应进程：

```bash
taskkill /PID <PID> /F
```

PowerShell 一键结束 3000 与 5173 两个端口的监听进程：

```powershell
Get-NetTCPConnection -LocalPort 3000,5173 -State Listen |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force }
```

macOS / Linux：

```bash
lsof -ti:3000,5173 | xargs kill -9
```

---

## 5. 数据库

数据库是 **SQLite 单文件**，不需要安装或启动数据库服务。

| 项目 | 位置 |
| --- | --- |
| 数据文件 | `apps/api/prisma/dev.db` |
| 表结构定义 | `apps/api/prisma/schema.prisma` |
| 连接串 | `apps/api/.env` 中的 `DATABASE_URL="file:./dev.db"`（路径相对 `prisma/` 目录） |

### 5.1 可视化查看（推荐）

```bash
npm run db:studio
```

会启动 Prisma Studio（默认 <http://localhost:5555> ），可浏览和直接编辑数据。

### 5.2 其他方式

- **VS Code**：安装 “SQLite Viewer” 扩展，直接点开 `apps/api/prisma/dev.db`。
- **DB Browser for SQLite**：免费桌面工具，打开 `dev.db` 即可。
- **命令行**：需自行安装 `sqlite3`，例如 `sqlite3 apps/api/prisma/dev.db "select * from User;"`。

### 5.3 数据表

| 表 | 说明 |
| --- | --- |
| `User` | 账号、密码哈希、密保问题与答案哈希 |
| `RefreshToken` | 刷新令牌（存 sha256 哈希，可撤销） |
| `LifeEntry` | 生活记录（内容、心情、标签 JSON、发生时间） |
| `EntryImage` | 图片元数据（文件名、MIME、大小），关联 `LifeEntry` |
| `ImportantEvent` | 重要事件（标题、时间、分类、优先级、备注） |

所有业务表都带 `userId`，查询按用户隔离。

### 5.4 查看数据示例

不启动 UI 时，也可以用 Node 快速统计：

```bash
cd apps/api
node -r dotenv/config -e "const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.count().then(n=>{console.log('users:',n);return p.\$disconnect()})"
```

> `-r dotenv/config` 用于加载 `apps/api/.env` 中的 `DATABASE_URL`，否则 Prisma 客户端拿不到连接串。

---

## 6. 图片存储

图片保存在**本地文件系统**，数据库只存元数据。

```text
apps/api/uploads/<userId>/<uuid>.<扩展名>
```

- 每条记录最多 **50 张** 图片，单张默认上限 **5MB**。
- 允许格式：JPEG / PNG / WebP / GIF，并做文件头（魔数）校验，不信任客户端文件名。
- 访问方式：`GET /api/entries/images/:id`，**需要登录令牌**，不是公开静态 URL；前端取回二进制后转成 blob URL 展示。
- 存储目录可通过 `apps/api/.env` 的 `UPLOAD_DIR` 修改（相对后端启动目录）。
- `uploads/` 与 `dev.db` 都已在 `.gitignore` 中排除，不会进入版本库。

> 图片文件与数据库记录是一对：**备份时必须同时备份 `dev.db` 和 `uploads/` 目录**，只备份其中一个会导致图片丢失或出现空记录。

---

## 7. 环境变量

后端读取 `apps/api/.env`（从 `.env.example` 复制后修改）。启动时用 zod 校验，缺失或非法会直接报错退出。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `PORT` | `3000` | 后端端口 |
| `DATABASE_URL` | `file:./dev.db` | SQLite 路径，相对 `prisma/` |
| `WEB_ORIGIN` | `http://localhost:5173` | CORS 白名单，多个用逗号分隔 |
| `JWT_ACCESS_SECRET` | — | 必填，至少 32 字符；上线务必更换 |
| `ACCESS_TOKEN_TTL` | `15m` | 访问令牌有效期 |
| `REFRESH_TOKEN_DAYS` | `7` | 刷新令牌有效天数 |
| `UPLOAD_DIR` | `./uploads` | 图片存储目录 |
| `MAX_FILE_SIZE_MB` | `5` | 单张图片大小上限 |
| `LOG_LEVEL` | `info` | pino 日志级别 |
| `RATE_LIMIT_SENSITIVE_MAX` | `10` | 登录/找回接口限流阈值 |
| `RATE_LIMIT_REGISTER_MAX` | `10` | 注册接口限流阈值 |
| `RATE_LIMIT_REFRESH_MAX` | `60` | 刷新接口限流阈值 |

前端变量在 `apps/web/.env`：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VITE_API_BASE_URL` | `/api` | 开发时走 Vite 代理；生产可填后端完整地址 |

> 修改端口或域名后，记得同步 `WEB_ORIGIN`（后端 CORS）和 `apps/web/vite.config.ts` 中的代理 target。

---

## 8. 常用命令

在项目根目录执行：

| 命令 | 作用 |
| --- | --- |
| `npm run setup` | 一键初始化：缺 `.env` 则生成（写入随机密钥）；缺 `packages/shared/dist` 则构建 shared；`dev.db` 缺失则执行 `db:push` 建空库；可重复执行，支持 `-- --no-db` |
| `npm run dev` | 同时启动前后端（开发模式） |
| `npm run build` | 构建 shared、后端、前端 |
| `npm test` | 运行后端测试（Vitest） |
| `npm run db:push` | 同步 Prisma schema 到 SQLite |
| `npm run db:studio` | 打开 Prisma Studio |
| `npm run db:generate` | 重新生成 Prisma Client |
| `npm run db:migrate` | 创建并应用迁移（需要输入迁移名） |
| `npm run start -w @timebook/api` | 以构建产物启动后端 |
| `npm run preview -w @timebook/web` | 预览前端构建产物 |

---

## 9. 接口一览

统一响应：成功 `{ "data": ... }`，失败 `{ "error": { "code", "message", "requestId" } }`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health`、`/ready` | 存活 / 就绪检查（注意在根路径，不在 `/api` 下） |
| POST | `/api/auth/register` | 注册（昵称、邮箱、密码、密保问题、答案） |
| POST | `/api/auth/login` | 登录 |
| POST | `/api/auth/refresh` | 用 HttpOnly Cookie 换新访问令牌 |
| POST | `/api/auth/logout` | 退出并撤销刷新令牌 |
| GET | `/api/auth/me` | 当前用户 |
| POST | `/api/auth/recovery/question` | 按邮箱查询密保问题 |
| POST | `/api/auth/recovery/reset` | 校验密保答案并重置密码 |
| GET | `/api/entries` | 生活记录分页列表（`page`、`pageSize`、`mood`、`query`、`favorite`） |
| POST | `/api/entries` | 新增记录（multipart） |
| PUT | `/api/entries/:id` | 编辑记录（multipart，可带 `keepImageIds`） |
| DELETE | `/api/entries/:id` | 删除记录并清理图片 |
| GET | `/api/entries/images/:id` | 获取受保护的图片 |
| GET | `/api/entries/on-this-day` | 那年今日：同月同日的历史记录（可选 `month`、`day`） |
| GET | `/api/entries/mood-calendar` | 心情日历热力图（可选 `from`、`to`） |
| GET | `/api/entries/gallery` | 相册分页图片（`page`、`pageSize`、`from`、`to`） |
| PATCH | `/api/entries/:id/favorite` | 切换精选状态（body：`{ "favorite": boolean }`） |
| GET | `/api/events` | 事件列表（`from`、`to`、`query`） |
| POST | `/api/events` | 新增事件 |
| PUT | `/api/events/:id` | 编辑事件 |
| DELETE | `/api/events/:id` | 删除事件 |
| GET | `/api/dashboard` | 看板聚合数据 |

除注册、登录、找回密码与健康检查外，接口都需要 `Authorization: Bearer <accessToken>`。

---

## 10. 备份与重置

### 备份

1. 停止后端服务（避免 SQLite 写入中被复制）。
2. 复制 `apps/api/prisma/dev.db`。
3. 复制 `apps/api/uploads/` 整个目录。

两样放在一起存档即为一份完整备份。

> 注意：**备份不会进 Git 仓库**。`.gitignore` 已忽略 `apps/api/prisma/*.db` 与 `apps/api/uploads/*`（仅用 `!apps/api/uploads/.gitkeep` 保留空目录占位），所以备份只保存在你自己的 U 盘 / 网盘 / 私有位置；换电脑要带走数据请按[第 13.3 节](#133-方式二保留旧数据手工搬-devdb--uploads)手工搬运。

### 重置数据

```bash
# 停止后端后
rm apps/api/prisma/dev.db
rm -rf apps/api/uploads/*
npm run db:push
```

重启后端后即为空库。此操作不可恢复，执行前请先备份。

---

## 11. 生产部署

1. 服务器安装 Node.js 20+，拉取代码后 `npm install --legacy-peer-deps`。
2. 配置 `apps/api/.env`：`NODE_ENV=production`、强随机 `JWT_ACCESS_SECRET`、正确的 `WEB_ORIGIN`，并用绝对路径设置 `UPLOAD_DIR`。
3. `npm run build`。
4. 用进程管理器常驻后端：`pm2 start "npm run start -w @timebook/api" --name timebook-api`。
5. Nginx 托管 `apps/web/dist` 静态文件，并把 `/api` 反代到 `http://127.0.0.1:3000`：
6. 需迁移到 PostgreSQL 时，改 `schema.prisma` 的 `datasource.provider` 与 `DATABASE_URL`，再执行 `npm run db:push`（或迁移）。

```nginx
server {
  listen 80;
  server_name your-domain.com;

  root /srv/timebook/apps/web/dist;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

---

## 12. 常见问题

**`npm install` 报 arborist / edgesOut 错误**
加 `--legacy-peer-deps` 重装。

**启动报 `[env] 环境变量校验失败`**
`apps/api/.env` 缺失或字段非法。从 `.env.example` 复制，并确保 `JWT_ACCESS_SECRET` 至少 32 位。

**端口被占用（EADDRINUSE）**
按[第 4 节](#4-停止服务)结束占用进程，或改 `PORT` 并同步 Vite 代理。

**接口全部 401**
访问令牌默认 15 分钟过期，前端会自动刷新；若刷新 Cookie 也失效则需重新登录。跨域部署时确认 `WEB_ORIGIN` 与实际前端地址完全一致，且请求带 `credentials`。

**图片显示不出来（404）**
确认 `uploads/` 下有对应文件、数据库 `EntryImage` 记录存在，且请求带登录令牌。恢复备份时数据库与 `uploads/` 必须来自同一份。

**`PrismaClientInitializationError` / 找不到表**
执行 `npm run db:generate` 和 `npm run db:push`（新机器也可直接 `npm run setup` 一次补齐 `.env`、`shared/dist` 与空库）。

**`Cannot find module '@timebook/shared'`**
共享包 `packages/shared/dist` 没构建（它是构建产物，不入库）。执行 `npm run setup` 或 `npm run build -w @timebook/shared`。

**数据库被锁（SQLITE_BUSY）**
不要用外部工具在服务运行时长时间持有写事务；关闭 Prisma Studio 或其他编辑器后重试。

**健康检查访问 `/api/health` 返回 404**
健康检查在根路径：`http://localhost:3000/health`。

---

## 13. 迁移到新电脑

> **当前仓库策略：源码与文档入库，数据与密钥不入库。** `apps/api/prisma/dev.db`（全部账号、记录、事件）、`apps/api/uploads/` 里的图片与头像、`apps/api/.env` 都被根 `.gitignore` 排除，**不会出现在 Git 仓库里**。因此换电脑分两种目标：

| 目标 | 走哪条路 | 新电脑上的数据 |
| --- | --- | --- |
| 只要项目能跑起来（不保留旧数据） | [13.2 Git 克隆（默认推荐）](#132-方式一git-克隆默认不带备份数据) | 空库，重新注册账号 |
| 要把旧记录、旧图片一起带过去 | [13.3 手工搬数据](#133-方式二保留旧数据手工搬-devdb--uploads) | 与旧电脑一致（自己用 U 盘 / 网盘拷 `dev.db` + `uploads/`） |

不管哪条路，下面这些**都不用拷**，到新机器会自动生成或由命令重建：

| 内容 | 为什么不用拷 | 新机器怎么来 |
| --- | --- | --- |
| `node_modules/` | 原生二进制与 Node 版本绑定，拷了也可能跑不起来 | `npm install --legacy-peer-deps` |
| `dist/`、`packages/shared/dist` | 构建产物（后端运行时需要 shared 的 `dist`） | `npm run setup` 会自动构建 shared；完整产物用 `npm run build` |
| `apps/api/.env` | 无不可再生内容（只是模板值 + 随机密钥） | `npm run setup` 自动生成 |
| `apps/api/uploads/`（空目录） | 后端启动/上传时自动创建 | 无需处理 |
| `apps/web/.env` | 本地开发不需要（默认走 Vite 代理） | 无需处理 |

### 13.1 新电脑前置条件

| 项目 | 要求 |
| --- | --- |
| Node.js | >= 20（建议 22 LTS），Node 14 会报 `AbortController is not defined` |
| npm | >= 10（随 Node 安装，建议 10.x） |
| 磁盘 | 依赖约 580 MB（`node_modules` 实测约 534 MB）；空库几乎为 0，带旧数据另加 `dev.db`（当前约 0.2 MB）与图片体积 |
| Git | 仅 13.2 需要；13.3 也可直接把目录拷过来 |

### 13.2 方式一：Git 克隆（默认，不带备份数据）

新电脑只凭仓库地址即可，**不依赖旧电脑的任何文件**：

```bash
# 新电脑（Git Bash / PowerShell / 终端均可，目录自定）
git clone <仓库地址> 美好时光集
cd 美好时光集
npm install --legacy-peer-deps   # 必须带 --legacy-peer-deps（npm 10 peer 依赖 bug，见 3.1）
npm run setup                    # 生成 .env（随机 64 位密钥）+ 构建 shared + 执行 db:push 建空库
npm run dev                      # 启动 API(3000) + Web(5173)
```

`npm run setup`（脚本 `scripts/setup.mjs`）做的事，可重复执行，已有合法 `.env`、`shared/dist` 与 `dev.db` 时什么都不改：

1. `apps/api/.env` 不存在 → 由 `.env.example` 生成，并写入新生成的随机 `JWT_ACCESS_SECRET`；
2. 已有 `.env` 但密钥是占位符（`CHANGE_ME`）或不足 32 位 → 只替换这一行；
3. `packages/shared/dist` 不存在 → 执行 `npm run build -w @timebook/shared`（后端运行时从 `@timebook/shared` 导入 `MOODS` 等常量，缺了 `dist` 会报 `Cannot find module '@timebook/shared'`；`dist/` 是构建产物，不入库）；
4. `apps/api/prisma/dev.db` 不存在 → 执行 `npm run db:push` 建空库；已存在则跳过，不碰现有数据。

然后浏览器打开 <http://localhost:5173>，**点「注册」创建新账号并设置密保问题**——空库里没有任何用户，3.4 的演示账号 `demo@timebook.local` 只存在于旧 `dev.db`，此时登录会返回 401。`apps/api/uploads/` 无需手工创建，首次上传图片时后端自动建目录。

> **还没有 Git 仓库？** 在旧电脑项目根目录执行 `git init` → `git add .` → `git commit -m "初始化"` → 推到私有远程仓库（如 GitHub/Gitee Private）后再 clone。`.gitignore` 已排除 `.env`、`*.db`、`uploads/`、`node_modules/`、`dist/`，提交时不会把密钥与数据带上去。
> 选了这条路就等于**从零开始**：旧电脑的数据若没另做备份（第 10 节），不会跟着过来；需要旧数据请看 13.3。

### 13.3 方式二：保留旧数据（手工搬 `dev.db` + `uploads/`）

如果旧电脑还能开机，或你此前导出过备份（第 10 节），把两样数据单独拷过去即可——它们**不经过 Git**，与 13.2 的代码准备互不影响：

```bash
# 1) 旧电脑：先停服务（第 4 节），避免 SQLite 写入中复制损坏
#    然后打包两样数据（不带 node_modules / dist）
tar -czf timebook-data.tar.gz -C <旧项目目录>/apps/api prisma/dev.db uploads
#    或直接手动拷这两个路径：apps/api/prisma/dev.db、apps/api/uploads/

# 2) 新电脑：先准备代码（git clone + npm install，或整目录拷过来、排除 node_modules 与 dist）
cd 美好时光集
npm install --legacy-peer-deps

# 3) 把旧数据放回原位置
#    apps/api/prisma/dev.db
#    apps/api/uploads/          （.gitkeep 留着无妨）

# 4) 初始化：检测到 dev.db 已存在会自动跳过 db:push，只补齐 .env
npm run setup

# 5) 启动
npm run dev
```

说明：

- **已有 `dev.db` 时不要再手工执行 `npm run db:push`**（结构一致时虽无害，但没必要）；`npm run setup` 已做判断，直接跑它即可。
- 只想生成 `.env`、明确不碰数据库：`npm run setup -- --no-db`。
- 想保留旧电脑的登录态（不用重新登录）：把旧 `apps/api/.env` 里的 `JWT_ACCESS_SECRET` 值填到新 `.env` 同一行；不保留也没关系——**换密钥只会让旧登录态失效，数据不受影响**，重新登录即可。
- 旧 `.env` 若改过 `DATABASE_URL`、`UPLOAD_DIR` 等自定义值，照抄到新 `.env` 对应行；默认值适用于本地开发。
- 旧电脑已打不开、也没有第 10 节的备份：这两样数据无法凭空恢复，只能按 13.2 从空库开始。

### 13.4 数据迁移的三条铁律

1. **`dev.db` 与 `uploads/` 必须来自同一份时间点的备份**，否则数据库里有记录但图片文件不存在（反之则产生孤儿文件）。
2. 复制数据前**先停止后端服务**，SQLite 写入过程中复制容易损坏。
3. 换了 `JWT_ACCESS_SECRET` 后，所有登录态立即失效，用户需要重新登录——这是预期行为。

### 13.5 迁移后自检清单

- [ ] `node -v` >= 20，`npm install --legacy-peer-deps` 无报错
- [ ] `npm run setup` 输出显示：`.env` 已生成/保留、shared 已构建/跳过、数据库「跳过 db:push」或「已执行 db:push」
- [ ] `apps/api/.env` 存在且 `JWT_ACCESS_SECRET` 至少 32 位（不再是 `CHANGE_ME`）；`packages/shared/dist/index.js` 存在
- [ ] `http://localhost:3000/health` 返回 `{"data":{"status":"ok"...}}`
- [ ] **13.2 空库路线**：能注册新账号；新建一条带图片的记录，刷新后图片仍在
- [ ] **13.3 带数据路线**：能登录旧账号，生活记录与事件条数一致；有图片的旧记录能显示图片；日历能看到原有重要事件

### 13.6 其他电脑/手机访问本机服务

默认只监听本机，同一局域网内其他设备访问需要：

1. 前端：`vite.config.ts` 的 `server.host` 设为 `true`，或用 `npm run dev -w @timebook/web -- --host`。
2. 后端：`apps/api/.env` 的 `WEB_ORIGIN` 加上访问用的地址，例如 `http://localhost:5173,http://192.168.1.20:5173`。
3. Windows 防火墙放行 3000 与 5173 端口。
