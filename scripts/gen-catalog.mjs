#!/usr/bin/env node
/**
 * 生成 catalog.json。
 *
 * 从 tooltag-fe 仓库读取「工具注册表」与「中文/英文文案」，烤成静态 JSON，
 * 使 CLI 运行时零网络、零跨仓库依赖。
 *
 * 用法:
 *   node scripts/gen-catalog.mjs [--fe <tooltag-fe 路径>] [--out catalog.json]
 *
 * 仓库布局假设（可用 --fe 覆盖）:
 *   ../tooltag-fe
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
function flag(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const scriptDir = path.dirname(new URL(import.meta.url).pathname);
const repoRoot = path.resolve(scriptDir, '..');
const feDir = path.resolve(repoRoot, flag('--fe', '../tooltag-fe'));
const outFile = path.resolve(repoRoot, flag('--out', 'catalog.json'));

const toolsConfigPath = path.join(feDir, 'config/tools.config.js');
const registryPath = path.join(feDir, 'components/Tools/ToolRegistry.js');
const localesDir = path.join(feDir, 'public/locales');

for (const p of [toolsConfigPath, registryPath]) {
  if (!fs.existsSync(p)) {
    console.error(`[gen-catalog] 找不到 ${p}\n请用 --fe <tooltag-fe 路径> 指定前端仓库位置。`);
    process.exit(1);
  }
}

// —— 1. 取 CATEGORIES 定义，作为求值 tools.config.js 的最小垫片 ——
const registrySrc = fs.readFileSync(registryPath, 'utf8');
const categoriesBlock = registrySrc.match(/export const CATEGORIES = \{[\s\S]*?\};/);
if (!categoriesBlock) {
  console.error('[gen-catalog] 无法从 ToolRegistry.js 解析 CATEGORIES。');
  process.exit(1);
}
const categoriesSrc = categoriesBlock[0].replace(/^export /, '');

// —— 2. 把 tools.config.js 转成可直接求值的模块（去掉对 ToolRegistry 的真实依赖）——
const configSrc = fs.readFileSync(toolsConfigPath, 'utf8')
  .replace(/^import\s+.*?ToolRegistry';?\s*$/m, '')
  .replace(/export const /g, 'const ');

const tempFile = path.join(
  os.tmpdir(),
  `tooltag-catalog-${process.pid}-${Date.now()}.mjs`
);
fs.writeFileSync(
  tempFile,
  `${categoriesSrc}\nconst registerTool = () => {};\n${configSrc}\nexport { toolsConfig };\n`
);

let toolsConfig;
try {
  ({ toolsConfig } = await import(pathToFileURL(tempFile).href));
} finally {
  fs.rmSync(tempFile, { force: true });
}

// —— 3. 文案：i18n key → 实际文本 ——
function loadLocale(locale) {
  const file = path.join(localesDir, locale, 'common.json');
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
const locales = {
  'zh-CN': loadLocale('zh-CN'),
  'en-US': loadLocale('en-US'),
};

function text(locale, key) {
  if (!key) return '';
  return locales[locale][key] ?? '';
}

// —— 4. 组装 catalog ——
const tools = Object.entries(toolsConfig).map(([slug, config]) => {
  const keywords = [locales['zh-CN'], locales['en-US']]
    .flatMap((dict) => String(dict[config.keywords] ?? '').split(','))
    .map((k) => k.trim())
    .filter(Boolean);
  return {
    slug,
    category: config.category ?? 'utility',
    title: {
      'zh-CN': text('zh-CN', config.title),
      'en-US': text('en-US', config.title),
    },
    description: {
      'zh-CN': text('zh-CN', config.description),
      'en-US': text('en-US', config.description),
    },
    keywords: [...new Set(keywords)],
    path: `/tools/${slug}`,
  };
});

const catalog = {
  generatedAt: new Date().toISOString(),
  source: 'tooltag-fe/config/tools.config.js',
  basePath: '/tools',
  tools,
};

fs.writeFileSync(outFile, JSON.stringify(catalog, null, 2) + '\n');

const missing = tools.filter((t) => !t.title['zh-CN']);
console.log(`[gen-catalog] ${tools.length} 个工具 → ${path.relative(repoRoot, outFile)}`);
if (missing.length) {
  console.warn(`[gen-catalog] ${missing.length} 个工具缺少中文标题（可能是尚未补 i18n）: ${missing.map((t) => t.slug).join(', ')}`);
}
