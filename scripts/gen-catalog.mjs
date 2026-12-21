#!/usr/bin/env node
/**
 * 生成内置兜底目录 catalog.json。
 *
 * 单一事实来源：tooltag-fe 的 public/tool-manifest.json（由
 * `npm run manifest` / prebuild 生成）。CLI 运行时优先拉取远端 manifest，
 * 失败时回退本地缓存，再回退到本文件打进二进制的内置目录。
 *
 * 用法:
 *   node scripts/gen-catalog.mjs [--fe <tooltag-fe 路径>] [--manifest <路径>] [--out catalog.json]
 *
 * 仓库布局假设（可用 --fe / --manifest 覆盖）:
 *   ../tooltag-fe/public/tool-manifest.json
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
function flag(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const scriptDir = path.dirname(new URL(import.meta.url).pathname);
const repoRoot = path.resolve(scriptDir, '..');
const feDir = path.resolve(repoRoot, flag('--fe', '../tooltag-fe'));
const manifestFile = path.resolve(
  repoRoot,
  flag('--manifest', path.join(feDir, 'public/tool-manifest.json'))
);
const outFile = path.resolve(repoRoot, flag('--out', 'catalog.json'));

if (!fs.existsSync(manifestFile)) {
  console.error(
    `[gen-catalog] 找不到 ${manifestFile}\n` +
      '请先在 tooltag-fe 中运行 npm run manifest 生成 public/tool-manifest.json，或用 --manifest 指定路径。'
  );
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
} catch (err) {
  console.error(`[gen-catalog] 无法解析 ${manifestFile}: ${err.message}`);
  process.exit(1);
}

if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.tools)) {
  console.error(
    `[gen-catalog] ${manifestFile} 不是有效的 tool manifest（需要 schemaVersion=1 且包含 tools 数组）。`
  );
  process.exit(1);
}

fs.writeFileSync(outFile, `${JSON.stringify(manifest, null, 2)}\n`);

const missing = manifest.tools.filter((tool) => !tool.title || !tool.title['zh-CN']);
console.log(
  `[gen-catalog] ${manifest.tools.length} 个工具（schemaVersion=${manifest.schemaVersion}）→ ${path.relative(repoRoot, outFile)}`
);
if (missing.length) {
  console.warn(
    `[gen-catalog] ${missing.length} 个工具缺少中文标题: ${missing.map((tool) => tool.slug).join(', ')}`
  );
}
