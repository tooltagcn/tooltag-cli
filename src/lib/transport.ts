import LZString from 'lz-string';
import { stagePayload } from './staging';

/**
 * 与 tooltag-fe/utils/shareLink.js 保持一致的三个阈值。
 * 注意：比较对象是「压缩后」的 URI 编码长度，不是原始内容长度。
 */
export const COMFORT_LIMIT = 1800;
export const WARN_LIMIT = 8000;

/** 与 fe 共享的信封格式；fe 无 `__tt` 时按旧格式处理，历史链接不破。 */
export interface Envelope {
  __tt: 1;
  /** 单输入工具是文本，双输入工具是字段映射对象 */
  input?: unknown;
  options?: Record<string, unknown>;
}

export interface Delivery {
  mode: 'data' | 'file';
  url: string;
  /** 压缩后载荷长度 */
  length: number;
  file?: string;
}

export function resolveBaseUrl(): string {
  const raw = (process.env.TOOLTAG_BASE_URL || '').trim();
  const base = raw.length > 0 ? raw : 'https://tooltag.cn';
  return base.replace(/\/+$/, '');
}

/** 与 fe `encodeLocalPayload` 完全一致：JSON.stringify 后 lz-string 压缩。 */
export function encodePayload(value: unknown): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(value));
}

/**
 * 组装最终要打开的 URL：小载荷走 `#data=`，超限走暂存文件 + `#file=`。
 *
 * 载荷形态：
 *   - 没有 options → 直接是内容本身（与线上分享链接格式一致，旧前端即可识别）
 *   - 有 options   → 包一层信封 `{ __tt: 1, input, options }`，需要新版前端解包
 */
export function deliver(
  toolPath: string,
  content: unknown,
  options: Record<string, unknown> = {}
): Delivery {
  const hasOptions = Object.keys(options).length > 0;
  const value: unknown = hasOptions ? ({ __tt: 1, input: content, options } as Envelope) : content;
  const payload = encodePayload(value);
  const base = `${resolveBaseUrl()}${toolPath}`;

  if (payload.length <= WARN_LIMIT) {
    return { mode: 'data', url: `${base}#data=${payload}`, length: payload.length };
  }

  const slug = toolPath.split('/').filter(Boolean).pop() || 'tool';
  const file = stagePayload(slug, payload);
  return {
    mode: 'file',
    url: `${base}#file=${encodeURIComponent(file)}`,
    length: payload.length,
    file,
  };
}
