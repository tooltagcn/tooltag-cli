import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bundledCatalog, parseManifest, type Catalog } from './catalog';
import { resolveBaseUrl } from './transport';

export type CatalogSource = 'remote' | 'cache' | 'bundled';

export interface LoadCatalogOptions {
  /** 忽略 TTL，强制向远端查询（仍失败时回退缓存/内置目录） */
  refresh?: boolean;
  /** 不访问网络，只用本地缓存或内置目录 */
  offline?: boolean;
}

export interface LoadedCatalog {
  catalog: Catalog;
  source: CatalogSource;
}

const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 2500;
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
  etag?: string;
  fetchedAt: number;
  manifest: Catalog;
}

function isTruthyEnv(value: string | undefined): boolean {
  const normalized = (value || '').trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function numericEnv(name: string, fallback: number): number {
  const raw = (process.env[name] || '').trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function isOfflineEnv(): boolean {
  return isTruthyEnv(process.env.TOOLTAG_OFFLINE);
}

/** 远端 manifest 地址：默认 `${TOOLTAG_BASE_URL || https://tooltag.cn}/tool-manifest.json` */
export function manifestUrl(): string {
  const explicit = (process.env.TOOLTAG_MANIFEST_URL || '').trim();
  if (explicit) return explicit;
  return `${resolveBaseUrl()}/tool-manifest.json`;
}

export function cacheDir(): string {
  const override = (process.env.TOOLTAG_CACHE_DIR || '').trim();
  if (override) return override;
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(base, 'tooltag', 'cache');
  }
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(base, 'tooltag');
}

function cacheFileFor(url: string): string {
  const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
  return path.join(cacheDir(), `manifest-${hash}.json`);
}

function readCache(file: string): CacheEntry | null {
  try {
    if (!fs.existsSync(file)) return null;
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const record = raw as Record<string, unknown>;
    const manifest = parseManifest(record.manifest);
    const fetchedAt =
      typeof record.fetchedAt === 'number' && Number.isFinite(record.fetchedAt)
        ? record.fetchedAt
        : 0;
    const etag = typeof record.etag === 'string' && record.etag ? record.etag : undefined;
    return { ...(etag ? { etag } : {}), fetchedAt, manifest };
  } catch {
    return null;
  }
}

function writeCache(file: string, entry: CacheEntry): void {
  let tmp = '';
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(entry), 'utf8');
    fs.renameSync(tmp, file);
  } catch {
    if (tmp) {
      try {
        fs.rmSync(tmp, { force: true });
      } catch {
        // ignore
      }
    }
  }
}

interface RemoteResult {
  catalog?: Catalog;
  notModified?: boolean;
  etag?: string;
}

async function fetchRemote(url: string, etag?: string): Promise<RemoteResult> {
  const timeoutMs = numericEnv('TOOLTAG_MANIFEST_TIMEOUT_MS', DEFAULT_TIMEOUT_MS);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (etag) headers['If-None-Match'] = etag;
    const response = await fetch(url, {
      headers,
      signal: controller.signal,
      redirect: 'follow',
    });
    if (response.status === 304) {
      return { notModified: true, ...(etag ? { etag } : {}) };
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentLength = response.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_MANIFEST_BYTES) {
      throw new Error('manifest too large');
    }
    const text = await response.text();
    if (text.length > MAX_MANIFEST_BYTES) throw new Error('manifest too large');
    const catalog = parseManifest(JSON.parse(text));
    const responseEtag = response.headers.get('etag');
    return {
      catalog,
      ...(responseEtag ? { etag: responseEtag } : {}),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 加载工具目录：
 * 1. 未过期缓存（非 --refresh）直接使用
 * 2. 否则尝试远端 manifest（支持 ETag / 超时 / 大小上限 / 严格校验）
 * 3. 远端失败回退到本地缓存（允许过期）
 * 4. 无可用缓存回退到随 CLI 发布的内置 catalog.json
 * 离线（--offline / TOOLTAG_OFFLINE=1）时跳过远端。
 */
export async function loadCatalog(options: LoadCatalogOptions = {}): Promise<LoadedCatalog> {
  const url = manifestUrl();
  const file = cacheFileFor(url);
  const cached = readCache(file);
  const ttl = numericEnv('TOOLTAG_MANIFEST_TTL_MS', DEFAULT_TTL_MS);
  const fresh = !!cached && ttl > 0 && Date.now() - cached.fetchedAt < ttl;

  if (!options.refresh && fresh && cached) {
    return { catalog: cached.manifest, source: 'cache' };
  }

  const offline = options.offline === true || isOfflineEnv();
  if (!offline) {
    try {
      const remote = await fetchRemote(url, cached?.etag);
      if (remote.notModified && cached) {
        writeCache(file, { ...cached, fetchedAt: Date.now() });
        return { catalog: cached.manifest, source: 'cache' };
      }
      if (remote.catalog) {
        writeCache(file, {
          ...(remote.etag ? { etag: remote.etag } : {}),
          fetchedAt: Date.now(),
          manifest: remote.catalog,
        });
        return { catalog: remote.catalog, source: 'remote' };
      }
    } catch {
      // 网络失败、超时、非 2xx 或 manifest 非法：静默回退
    }
  }

  if (cached) return { catalog: cached.manifest, source: 'cache' };
  return { catalog: bundledCatalog, source: 'bundled' };
}
