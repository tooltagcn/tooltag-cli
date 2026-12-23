import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { cacheDir, isOfflineEnv } from './manifest';

const RELEASES_LATEST_URL = 'https://github.com/tooltagcn/tooltag-cli/releases/latest';
const UPDATE_CACHE_FILE = 'update-check.json';
const CHECK_TTL_MS = 24 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 60 * 1000;

interface UpdateCache {
  checkedAt: number;
  latest: string | null;
}

function isTruthyEnv(value: string | undefined): boolean {
  const normalized = (value || '').trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function isUpdateCheckDisabled(): boolean {
  return isTruthyEnv(process.env.TOOLTAG_NO_UPDATE_CHECK) || isOfflineEnv();
}

function parseVersion(raw: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(raw.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** 仅在 latest 是合法的三段版本号且严格大于 current 时返回 true。 */
export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  const [aMajor, aMinor, aPatch] = a;
  const [bMajor, bMinor, bPatch] = b;
  if (aMajor !== bMajor) return aMajor > bMajor;
  if (aMinor !== bMinor) return aMinor > bMinor;
  return aPatch > bPatch;
}

function updateCachePath(): string {
  return path.join(cacheDir(), UPDATE_CACHE_FILE);
}

function readUpdateCache(file: string): UpdateCache | null {
  try {
    if (!fs.existsSync(file)) return null;
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const record = raw as Record<string, unknown>;
    const checkedAt =
      typeof record.checkedAt === 'number' && Number.isFinite(record.checkedAt)
        ? record.checkedAt
        : 0;
    const latest =
      typeof record.latest === 'string' && parseVersion(record.latest) ? record.latest : null;
    return { checkedAt, latest };
  } catch {
    return null;
  }
}

function isStale(cache: UpdateCache | null, now = Date.now()): boolean {
  if (!cache) return true;
  const ttl = cache.latest ? CHECK_TTL_MS : FAILURE_TTL_MS;
  return now - cache.checkedAt >= ttl;
}

/**
 * 后台刷新版本缓存：独立子进程、不阻塞当前命令、失败静默。
 * 使用纯 JS 字符串避免依赖 dist 路径，源码开发与发布包行为一致。
 */
function spawnRefresh(cacheFile: string): void {
  const script = `
const fs = require('node:fs');
const path = require('node:path');
const url = process.env.TOOLTAG_UPDATE_URL;
const file = process.env.TOOLTAG_UPDATE_CACHE;
(async () => {
  let latest = null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    let res = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: controller.signal });
    let location = res.headers.get('location') || '';
    if (!/\\/tag\\//.test(location)) {
      res = await fetch(url, { redirect: 'follow', signal: controller.signal });
      location = res.url || '';
    }
    const match = /\\/tag\\/([^/?#]+)/.exec(location);
    if (match) {
      const version = match[1].replace(/^v/, '');
      if (/^\\d+\\.\\d+\\.\\d+$/.test(version)) latest = version;
    }
  } catch {
    latest = null;
  } finally {
    clearTimeout(timer);
  }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ checkedAt: Date.now(), latest }), 'utf8');
    fs.renameSync(tmp, file);
  } catch {}
})();
`;
  try {
    const child = spawn(process.execPath, ['-e', script], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: {
        ...process.env,
        TOOLTAG_UPDATE_URL: RELEASES_LATEST_URL,
        TOOLTAG_UPDATE_CACHE: cacheFile,
      },
    });
    child.unref();
  } catch {
    // 后台检查失败不影响 CLI 本身
  }
}

function upgradeCommand(): string {
  if (process.platform === 'win32') {
    return 'irm https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.ps1 | iex';
  }
  return 'curl -fsSL https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.sh | sh';
}

/**
 * 更新提醒：读取本地缓存立即决定是否提示；缓存过期时启动后台刷新，下次运行生效。
 * 只写 stderr，不改变 stdout / 退出码，任何异常都静默忽略。
 */
export function maybeNotifyUpdate(currentVersion: string): void {
  try {
    if (isUpdateCheckDisabled()) return;
    const file = updateCachePath();
    const cached = readUpdateCache(file);
    if (isStale(cached)) spawnRefresh(file);
    if (cached?.latest && isNewerVersion(cached.latest, currentVersion)) {
      process.stderr.write(
        `Update available: ${currentVersion} -> ${cached.latest}\n` +
          `Upgrade with: ${upgradeCommand()}\n` +
          'Set TOOLTAG_NO_UPDATE_CHECK=1 to disable this notice.\n'
      );
    }
  } catch {
    // 更新提醒永远不能影响主命令
  }
}
