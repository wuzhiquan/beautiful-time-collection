#!/usr/bin/env node
/**
 * 全新环境一键初始化（不依赖任何旧的运行文件）
 *
 * 做的事：
 *   1) apps/api/.env 不存在 → 由 .env.example 生成，并写入新生成的随机 JWT_ACCESS_SECRET；
 *      已存在但密钥仍是占位符 / 不足 32 位 → 只替换该行。
 *   2) packages/shared/dist 不存在 → 构建 shared 包（仓库不跟踪 dist，后端运行时需要它）。
 *   3) apps/api/prisma/dev.db 不存在 → 执行 `npm run db:push` 建空库与表结构。
 *   4) 打印后续步骤。
 *
 * 用法：
 *   npm run setup              # 完整初始化
 *   npm run setup -- --no-db   # 只处理 .env，不建库（例如数据库稍后从备份恢复）
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'apps', 'api');
const envPath = path.join(apiDir, '.env');
const examplePath = path.join(apiDir, '.env.example');
const dbPath = path.join(apiDir, 'prisma', 'dev.db');
const sharedEntry = path.join(root, 'packages', 'shared', 'dist', 'index.js');
const noDb = process.argv.includes('--no-db');

function fail(msg) {
  console.error(`[setup] ${msg}`);
  process.exit(1);
}

function runNpm(args, label) {
  const res = spawnSync('npm', args, { cwd: root, stdio: 'inherit', shell: true });
  if (res.error) fail(`${label} 失败：${res.error.message}`);
  if (res.status !== 0) fail(`${label} 退出码 ${res.status}，请查看上方输出（若提示缺依赖，先 npm install --legacy-peer-deps）。`);
}

// ---------- 0) 前置检查 ----------
const major = Number(process.versions.node.split('.')[0]);
if (Number.isNaN(major) || major < 20) {
  fail(`Node 版本过低（当前 ${process.version}），本项目需要 Node >= 20。`);
}
if (!existsSync(examplePath)) {
  fail(`找不到模板 ${path.relative(root, examplePath)}，请确认在完整仓库中执行。`);
}

// ---------- 1) 生成 / 修正 apps/api/.env ----------
const fromExample = !existsSync(envPath);
let envText = readFileSync(fromExample ? examplePath : envPath, 'utf8');

const secretRe = /^\s*JWT_ACCESS_SECRET\s*=\s*(.*)$/m;
const matched = secretRe.exec(envText);
const current = matched ? matched[1].trim().replace(/^['"]|['"]$/g, '') : '';
const isPlaceholder = /change[_-]?me|replace[-_]|your[-_]|example/i.test(current);
const weak = !current || current.length < 32 || isPlaceholder;

if (!fromExample && !weak) {
  console.log(`[setup] 保留已有 ${path.relative(root, envPath)}（JWT_ACCESS_SECRET 有效，未改动）`);
} else {
  const secret = randomBytes(32).toString('hex');
  if (matched) {
    envText = envText.replace(secretRe, `JWT_ACCESS_SECRET=${secret}`);
  } else {
    envText = `${envText.trimEnd()}\nJWT_ACCESS_SECRET=${secret}\n`;
  }
  // 占位符提示注释已失效，顺手移除以避免误导
  envText = envText
    .split(/\r?\n/)
    .filter((line) => !/^#\s*(必填：|生成示例：)/.test(line))
    .join('\n');
  writeFileSync(envPath, envText, 'utf8');
  console.log(
    `[setup] 已${fromExample ? '生成' : '更新'} ${path.relative(root, envPath)}（写入新的随机 JWT_ACCESS_SECRET）`,
  );
  if (!fromExample) {
    console.log('[setup] 注意：更换密钥后，之前签发的登录态全部失效，需要重新登录。');
  }
}

// ---------- 2) 构建共享包（packages/shared/dist，仓库不跟踪） ----------
if (existsSync(sharedEntry)) {
  console.log('[setup] 已存在 packages/shared/dist，跳过构建（改了 shared 源码后请手动 npm run build -w @timebook/shared）。');
} else {
  console.log('[setup] 未发现 packages/shared/dist，执行 npm run build -w @timebook/shared…');
  runNpm(['run', 'build', '-w', '@timebook/shared'], '构建 shared');
}

// ---------- 3) 建空库 ----------
if (noDb) {
  console.log('[setup] 已指定 --no-db，跳过数据库检查。');
} else if (existsSync(dbPath)) {
  console.log(`[setup] 已存在 ${path.relative(root, dbPath)}，跳过 db:push（改了 schema.prisma 才需手动执行 npm run db:push）。`);
} else {
  console.log('[setup] 未发现数据库文件，执行 npm run db:push 创建空库与表结构…');
  runNpm(['run', 'db:push'], 'db:push');
}

// ---------- 4) 下一步 ----------
console.log('');
console.log('[setup] 完成。接下来：');
console.log('  1. npm run dev            # 同时启动 API(3000) 与 Web(5173)');
console.log('  2. 打开 http://localhost:5173 → 注册新账号（空库没有演示账号）并设置密保问题');
console.log('  3. 新建一条带图片的记录并刷新，确认图片仍能显示');
