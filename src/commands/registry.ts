/**
 * 命令注册表：帮助系统的单一事实来源。
 *
 * 这里只放语言无关的结构（名称、分类、文案 key、子命令），
 * 摘要 / 用法 / 参数 / 选项 / 示例 / 关键词都在 i18n locales 里。
 * 规则见 docs/rule/help.md。
 */

export type Category = 'local' | 'visual' | 'meta';

export interface SubcommandEntry {
  name: string;
  i18nKey: string;
}

export interface RegistryEntry {
  name: string;
  category: Category;
  i18nKey: string;
  subcommands?: SubcommandEntry[];
}

export const registry: RegistryEntry[] = [
  { name: 'help', category: 'meta', i18nKey: 'cmd.help' },
  {
    name: 'show',
    category: 'visual',
    i18nKey: 'cmd.show',
  },
  { name: 'tools', category: 'visual', i18nKey: 'cmd.tools' },
  {
    name: 'json',
    category: 'local',
    i18nKey: 'cmd.json',
    subcommands: [
      { name: 'fmt', i18nKey: 'sub.json.fmt' },
      { name: 'min', i18nKey: 'sub.json.min' },
      { name: 'validate', i18nKey: 'sub.json.validate' },
    ],
  },
  { name: 'diff', category: 'local', i18nKey: 'cmd.diff' },
  { name: 'b64', category: 'local', i18nKey: 'cmd.b64' },
  { name: 'url', category: 'local', i18nKey: 'cmd.url' },
  { name: 'hash', category: 'local', i18nKey: 'cmd.hash' },
  { name: 'ts', category: 'local', i18nKey: 'cmd.ts' },
];

export const CATEGORY_ORDER: Category[] = ['local', 'visual', 'meta'];

export function findEntry(name: string): RegistryEntry | undefined {
  return registry.find((entry) => entry.name === name);
}

export function findSubcommand(
  entry: RegistryEntry,
  name: string
): SubcommandEntry | undefined {
  return entry.subcommands?.find((sub) => sub.name === name);
}
