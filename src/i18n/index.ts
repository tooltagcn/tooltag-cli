import { CliError, EXIT } from '../lib/errors';
import en from './locales/en.json';
import zhCN from './locales/zh-CN.json';

export type Lang = 'zh-CN' | 'en';

const DICTS: Record<Lang, unknown> = { 'zh-CN': zhCN, en };

let current: Lang | null = null;

export function normalizeLang(value: string): Lang | null {
  const v = value.trim().toLowerCase();
  if (v.startsWith('zh')) return 'zh-CN';
  if (v.startsWith('en')) return 'en';
  return null;
}

function systemLocale(): string | undefined {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    if (locale) return locale;
  } catch {
    // 某些运行时没有 ICU，直接看环境变量
  }
  return process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG;
}

/** 解析并缓存语言：--lang → TOOLTAG_LANG → 系统 → en。 */
export function setLang(flag?: string): Lang {
  if (current) return current;
  if (flag !== undefined) {
    const normalized = normalizeLang(flag);
    if (!normalized) {
      throw new CliError(`Unsupported --lang value: ${flag} (expected zh or en)`, EXIT.USAGE);
    }
    current = normalized;
    return current;
  }
  const fromEnv = process.env.TOOLTAG_LANG;
  if (fromEnv) {
    const normalized = normalizeLang(fromEnv);
    if (normalized) {
      current = normalized;
      return current;
    }
  }
  const locale = systemLocale();
  current = locale ? normalizeLang(locale) ?? 'en' : 'en';
  return current;
}

export function currentLang(): Lang {
  return current ?? setLang();
}

type Dict = Record<string, unknown>;

/**
 * 按点号取节点。段内允许含点（如 `sub.json.fmt` 里的 `json.fmt` 是一个 key），
 * 因此每一层都尝试最长匹配。
 */
function lookup(dict: unknown, path: string): unknown {
  let node: unknown = dict;
  const parts = path.split('.');
  for (let i = 0; i < parts.length; i += 1) {
    if (node == null || typeof node !== 'object') return undefined;
    const record = node as Dict;
    let matched = false;
    for (let j = parts.length; j > i; j -= 1) {
      const key = parts.slice(i, j).join('.');
      if (Object.prototype.hasOwnProperty.call(record, key)) {
        node = record[key];
        i = j - 1;
        matched = true;
        break;
      }
    }
    if (!matched) return undefined;
  }
  return node;
}

export function get(path: string): unknown {
  return lookup(DICTS[currentLang()], path);
}

/** 文案取值；缺失时返回 key 本身，便于测试发现漏翻。 */
export function t(path: string, vars?: Record<string, string>): string {
  const value = get(path);
  if (typeof value !== 'string') return path;
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (match, name: string) => vars[name] ?? match);
}

export function list(path: string): string[] {
  const value = get(path);
  return Array.isArray(value) ? (value as string[]) : [];
}

export function pairs(path: string): { name: string; desc: string }[] {
  const value = get(path);
  return Array.isArray(value) ? (value as { name: string; desc: string }[]) : [];
}
