#!/usr/bin/env tsx
/**
 * 工具目录 / manifest 协议校验（npm test 的一部分）。
 * 断言内置 catalog 可被严格解析、关键工具的 input 协议存在，且非法 manifest 会被拒绝。
 */
import { bundledCatalog, findTool, parseManifest, searchTools } from '../src/lib/catalog';

const problems: string[] = [];

function expectThrow(label: string, fn: () => unknown): void {
  try {
    fn();
    problems.push(`${label}: expected throw`);
  } catch {
    // ok
  }
}

if (bundledCatalog.schemaVersion !== 1) problems.push('bundled catalog schemaVersion != 1');
if (bundledCatalog.tools.length === 0) problems.push('bundled catalog has no tools');

const diff = findTool('diff', bundledCatalog.tools);
if (!diff || diff.input?.mode !== 'fields') {
  problems.push('diff must declare input.mode = fields');
} else {
  const keys = (diff.input.fields ?? []).map((field) => field.payloadKey);
  if (!keys.includes('leftContent') || !keys.includes('rightContent')) {
    problems.push('diff fields must include leftContent / rightContent');
  }
}

const jsonDiff = findTool('json-diff', bundledCatalog.tools);
if (!jsonDiff || jsonDiff.input?.mode !== 'fields') {
  problems.push('json-diff must declare input.mode = fields');
} else {
  const keys = (jsonDiff.input.fields ?? []).map((field) => field.payloadKey);
  if (!keys.includes('leftText') || !keys.includes('rightText')) {
    problems.push('json-diff fields must include leftText / rightText');
  }
}

const httpClient = findTool('http-client', bundledCatalog.tools);
if (!httpClient || httpClient.input?.mode !== 'single' || httpClient.input.adapter !== 'curl-request') {
  problems.push('http-client must declare input.mode=single + adapter=curl-request');
}

if (searchTools('http-client', bundledCatalog.tools).length !== 1) {
  problems.push('searchTools should find http-client');
}

// 解析器安全性：非法 schema / 重复 slug / 外部路径必须拒绝
expectThrow('wrong schemaVersion', () => parseManifest({ schemaVersion: 2, tools: [] }));
expectThrow('non-array tools', () => parseManifest({ schemaVersion: 1, tools: {} }));
expectThrow('bad tool', () =>
  parseManifest({ schemaVersion: 1, tools: [{ slug: 'x', category: 'c', path: '/tools/x' }] })
);
expectThrow('external path', () =>
  parseManifest({
    schemaVersion: 1,
    tools: [
      {
        slug: 'x',
        category: 'c',
        path: 'https://evil.example/x',
        title: { 'zh-CN': 'x', 'en-US': 'x' },
        description: { 'zh-CN': '', 'en-US': '' },
        keywords: [],
      },
    ],
  })
);
expectThrow('duplicate slug', () => {
  const tool = {
    slug: 'dup',
    category: 'c',
    path: '/tools/dup',
    title: { 'zh-CN': 'd', 'en-US': 'd' },
    description: { 'zh-CN': '', 'en-US': '' },
    keywords: [],
  };
  parseManifest({ schemaVersion: 1, tools: [tool, { ...tool }] });
});

if (problems.length > 0) {
  console.error(`catalog checks failed (${problems.length}):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  `catalog checks passed: ${bundledCatalog.tools.length} tools, ${bundledCatalog.categories?.length ?? 0} categories`
);
