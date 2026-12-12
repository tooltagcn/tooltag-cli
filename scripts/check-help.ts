#!/usr/bin/env tsx
/**
 * 帮助系统一致性检查（docs/rule/help.md 第 9 节）。
 * 任何一条不变量失败都以非零退出码结束，供 make test 使用。
 */
import { handlers } from '../src/commands/handlers';
import { registry } from '../src/commands/registry';
import en from '../src/i18n/locales/en.json';
import zhCN from '../src/i18n/locales/zh-CN.json';

type Dict = Record<string, unknown>;

const REQUIRED_FIELDS = ['summary', 'usage', 'args', 'flags', 'notes', 'keywords', 'examples'] as const;

const problems: string[] = [];

function fail(message: string): void {
  problems.push(message);
}

function keyPaths(node: unknown, prefix = ''): string[] {
  if (node && typeof node === 'object' && !Array.isArray(node)) {
    return Object.entries(node as Dict).flatMap(([key, value]) =>
      keyPaths(value, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [prefix];
}

function lookup(dictionary: unknown, path: string): unknown {
  let node: unknown = dictionary;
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

function checkKeys(dictionary: unknown, dictionaryName: string, i18nKey: string): void {
  for (const field of REQUIRED_FIELDS) {
    const value = lookup(dictionary, `${i18nKey}.${field}`);
    if (value === undefined) {
      fail(`${dictionaryName}: missing "${field}" for ${i18nKey}`);
      continue;
    }
    if (field === 'examples') {
      if (!Array.isArray(value) || value.length < 2) {
        fail(`${dictionaryName}: ${i18nKey}.examples needs at least 2 runnable examples`);
      }
    }
  }
  const summary = lookup(dictionary, `${i18nKey}.summary`);
  if (typeof summary === 'string' && summary.length > 60) {
    fail(`${dictionaryName}: ${i18nKey}.summary is ${summary.length} chars (keep it short)`);
  }
}

/* 1. 命令集合一致 */
const registryNames = registry.map((entry) => entry.name).sort();
const handlerNames = Object.keys(handlers).sort();
if (registryNames.join(',') !== handlerNames.join(',')) {
  fail(`registry commands (${registryNames.join(', ')}) != handlers (${handlerNames.join(', ')})`);
}

/* 2. 中英文 key 集合一致 */
const zhKeys = new Set(keyPaths(zhCN));
const enKeys = new Set(keyPaths(en));
for (const key of zhKeys) if (!enKeys.has(key)) fail(`en.json is missing key: ${key}`);
for (const key of enKeys) if (!zhKeys.has(key)) fail(`zh-CN.json has extra key: ${key}`);

/* 3. 每个条目字段齐全、示例足够 */
const seen = new Set<string>();
for (const entry of registry) {
  if (seen.has(entry.name)) fail(`duplicate command: ${entry.name}`);
  seen.add(entry.name);
  checkKeys(zhCN, 'zh-CN.json', entry.i18nKey);
  checkKeys(en, 'en.json', entry.i18nKey);

  const declaredSubs = (entry.subcommands ?? []).map((sub) => sub.name);
  for (const sub of entry.subcommands ?? []) {
    if (!declaredSubs.includes(sub.name)) fail(`${entry.name}: broken subcommand list`);
    checkKeys(zhCN, 'zh-CN.json', sub.i18nKey);
    checkKeys(en, 'en.json', sub.i18nKey);
  }
}

if (problems.length > 0) {
  console.error(`help checks failed (${problems.length}):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const subCount = registry.reduce((total, entry) => total + (entry.subcommands?.length ?? 0), 0);
console.log(`help checks passed: ${registry.length} commands, ${subCount} subcommands, ${zhKeys.size} locale keys`);
