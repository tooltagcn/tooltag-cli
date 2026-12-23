import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CliError } from './errors';

/** 暂存载荷目录：放在用户主目录的 ~/.tooltag-cli 下，便于在网页的文件选择器中找到。 */
export const STAGING_DIR = path.join(os.homedir(), '.tooltag-cli');

/** 暂存文件保留时间：2 小时，超过则在下次运行 CLI 时清理。 */
export const STAGING_TTL_MS = 2 * 60 * 60 * 1000;

/** 启动时清扫过期暂存文件；失败静默（主目录可能不可写）。 */
export function sweepStaging(now = Date.now()): void {
  try {
    if (!fs.existsSync(STAGING_DIR)) return;
    for (const name of fs.readdirSync(STAGING_DIR)) {
      const file = path.join(STAGING_DIR, name);
      try {
        const stat = fs.statSync(file);
        if (
          name.endsWith('.ttpayload') &&
          stat.isFile() &&
          now - stat.mtimeMs > STAGING_TTL_MS
        ) {
          fs.rmSync(file, { force: true });
        }
      } catch {
        // 单个文件失败不影响其它文件
      }
    }
  } catch {
    // 忽略
  }
}

/**
 * 把载荷写出为暂存文件，返回绝对路径。
 * 文件内容是压缩后的载荷（与 `#data=` 后面的内容同构），供页面用文件选择器读取。
 */
export function stagePayload(slug: string, payload: string): string {
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '-');
  const hash = crypto.createHash('sha1').update(payload).digest('hex').slice(0, 8);
  const file = path.join(STAGING_DIR, `${safeSlug}-${hash}.ttpayload`);
  try {
    fs.mkdirSync(STAGING_DIR, { recursive: true });
    fs.writeFileSync(file, payload, 'utf8');
  } catch (err) {
    throw new CliError(`Cannot write staging file: ${(err as Error).message}`, 2);
  }
  return file;
}
