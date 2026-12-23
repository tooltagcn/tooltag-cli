import Fuse from 'fuse.js';
import {
  CATEGORY_ORDER,
  findEntry,
  registry,
  type RegistryEntry,
  type SubcommandEntry,
} from '../commands/registry';
import { currentLang, list, pairs, t } from '../i18n';

/* ---------- 排版工具 ---------- */

function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    width += code > 0x2e80 && code < 0xa4d0 ? 2 : 1;
  }
  return width;
}

function pad(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)));
}

function section(title: string, body: string): string {
  return body ? `${title}\n${body}` : '';
}

function block(parts: string[]): string {
  return parts.filter(Boolean).join('\n\n');
}

/* ---------- 页面渲染 ---------- */

export function renderOverview(): string {
  const lines: string[] = [];

  for (const category of CATEGORY_ORDER) {
    const entries = registry.filter((entry) => entry.category === category);
    if (entries.length === 0) continue;
    lines.push(`  ${t(`categories.${category}`)}`);
    const nameWidth = Math.max(...entries.map((entry) => displayWidth(entry.name)));
    for (const entry of entries) {
      lines.push(`    ${pad(entry.name, nameWidth)}  ${t(`${entry.i18nKey}.summary`)}`);
    }
    lines.push('');
  }

  const exitCodes = ['0', '1', '2', '3']
    .map((code) => `  ${code}  ${t(`exitCodes.${code}`)}`)
    .join('\n');

  const envNames = [
    'TOOLTAG_BASE_URL',
    'TOOLTAG_LANG',
    'BROWSER',
    'TOOLTAG_OFFLINE',
    'TOOLTAG_MANIFEST_URL',
    'TOOLTAG_CACHE_DIR',
    'TOOLTAG_NO_UPDATE_CHECK',
  ];
  const envWidth = Math.max(...envNames.map((name) => displayWidth(name))) + 2;
  const env = envNames
    .map((name) => `  ${pad(name, envWidth)}${t(`env.${name}`)}`)
    .join('\n');

  return block([
    t('meta.title'),
    t('meta.usage'),
    section(t('meta.section.commands'), lines.join('\n').trimEnd()),
    section(t('meta.section.exit'), exitCodes),
    section(t('meta.section.env'), env),
    t('meta.hint'),
  ]);
}

function renderPairs(key: string): string {
  const items = pairs(key);
  if (items.length === 0) return '';
  const nameWidth = Math.max(...items.map((item) => displayWidth(item.name)));
  return items.map((item) => `  ${pad(item.name, nameWidth)}  ${item.desc}`).join('\n');
}

function renderExamples(key: string): string {
  return list(`${key}.examples`)
    .map((example) => `  ${example}`)
    .join('\n');
}

function renderNotes(key: string): string {
  return list(`${key}.notes`)
    .map((note) => `  - ${note}`)
    .join('\n');
}

function renderSubcommandList(entry: RegistryEntry): string {
  if (!entry.subcommands?.length) return '';
  const nameWidth = Math.max(...entry.subcommands.map((sub) => displayWidth(sub.name)));
  return entry.subcommands
    .map((sub) => `  ${pad(sub.name, nameWidth)}  ${t(`${sub.i18nKey}.summary`)}`)
    .join('\n');
}

export function renderCommand(entry: RegistryEntry): string {
  const key = entry.i18nKey;
  return block([
    `${entry.name} — ${t(`${key}.summary`)}`,
    section(t('meta.section.usage'), `  ${t(`${key}.usage`)}`),
    section(t('meta.section.args'), renderPairs(`${key}.args`)),
    section(t('meta.section.flags'), renderPairs(`${key}.flags`)),
    section(t('meta.section.subcommands'), renderSubcommandList(entry)),
    section(t('meta.section.examples'), renderExamples(key)),
    section(t('meta.section.notes'), renderNotes(key)),
  ]);
}

export function renderSubcommand(entry: RegistryEntry, sub: SubcommandEntry): string {
  const key = sub.i18nKey;
  return block([
    `${entry.name} ${sub.name} — ${t(`${key}.summary`)}`,
    section(t('meta.section.usage'), `  ${t(`${key}.usage`)}`),
    section(t('meta.section.args'), renderPairs(`${key}.args`)),
    section(t('meta.section.flags'), renderPairs(`${key}.flags`)),
    section(t('meta.section.examples'), renderExamples(key)),
    section(t('meta.section.notes'), renderNotes(key)),
  ]);
}

export function renderAll(): string {
  const pages: string[] = [renderOverview()];
  for (const entry of registry) {
    pages.push(renderCommand(entry));
    for (const sub of entry.subcommands ?? []) pages.push(renderSubcommand(entry, sub));
  }
  return pages.join('\n\n---\n\n');
}

/* ---------- 结构化输出 ---------- */

function describe(key: string) {
  return {
    summary: t(`${key}.summary`),
    usage: t(`${key}.usage`),
    args: pairs(`${key}.args`),
    flags: pairs(`${key}.flags`),
    examples: list(`${key}.examples`),
    notes: list(`${key}.notes`),
    keywords: list(`${key}.keywords`),
  };
}

function toJson(entry: RegistryEntry) {
  return {
    name: entry.name,
    category: entry.category,
    ...describe(entry.i18nKey),
    subcommands: (entry.subcommands ?? []).map((sub) => ({
      name: sub.name,
      ...describe(sub.i18nKey),
    })),
  };
}

export function renderJson(name?: string): unknown {
  if (name) {
    const entry = findEntry(name);
    if (!entry) return null;
    return toJson(entry);
  }
  return {
    language: currentLang(),
    commands: registry.map(toJson),
  };
}

/* ---------- 搜索（与前端侧边栏同一套 Fuse 配置） ---------- */

interface SearchDoc {
  name: string;
  path: string;
  summary: string;
  usage: string;
  keywords: string;
  extra: string;
  i18nKey: string;
  parent?: string;
  subName?: string;
}

function buildDocs(): SearchDoc[] {
  const docs: SearchDoc[] = [];
  for (const entry of registry) {
    const key = entry.i18nKey;
    docs.push({
      name: entry.name,
      path: entry.name,
      summary: t(`${key}.summary`),
      usage: t(`${key}.usage`),
      keywords: list(`${key}.keywords`).join(' '),
      extra: [
        ...pairs(`${key}.args`).map((item) => item.name),
        ...pairs(`${key}.flags`).map((item) => item.name),
      ].join(' '),
      i18nKey: key,
    });
    for (const sub of entry.subcommands ?? []) {
      docs.push({
        name: sub.name,
        path: `${entry.name} > ${sub.name}`,
        summary: t(`${sub.i18nKey}.summary`),
        usage: t(`${sub.i18nKey}.usage`),
        keywords: list(`${sub.i18nKey}.keywords`).join(' '),
        extra: [
          ...pairs(`${sub.i18nKey}.args`).map((item) => item.name),
          ...pairs(`${sub.i18nKey}.flags`).map((item) => item.name),
        ].join(' '),
        i18nKey: sub.i18nKey,
        parent: entry.name,
        subName: sub.name,
      });
    }
  }
  return docs;
}

export function searchHelp(query: string): SearchDoc[] {
  const fuse = new Fuse(buildDocs(), {
    keys: ['name', 'summary', 'keywords', 'usage', 'extra'],
    threshold: 0.4,
    ignoreLocation: true,
    minMatchCharLength: 1,
  });
  return fuse.search(query).map((result) => result.item);
}

export function renderSearch(query: string, results: SearchDoc[]): string {
  const nameWidth = Math.max(...results.map((item) => displayWidth(item.path)));
  const lines = results.map(
    (item) => `  ${pad(item.path, nameWidth)}  ${item.summary}`
  );
  return `${t('meta.searchHeader', { q: query })}\n\n${lines.join('\n')}\n\n${t('meta.hint')}`;
}
