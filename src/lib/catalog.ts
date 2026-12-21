import bundledCatalogJson from '../../catalog.json';

export const SUPPORTED_SCHEMA_VERSION = 1;

export interface LocalizedText {
  'zh-CN': string;
  'en-US': string;
}

export interface CatalogInputField {
  payloadKey: string;
  label: LocalizedText;
}

export type CatalogInputMode = 'single' | 'fields' | 'none';

/** 网页工具接收的可视化输入协议（由 tooltag-fe 的 manifest 生成） */
export interface CatalogInput {
  mode: CatalogInputMode;
  fields?: CatalogInputField[];
  label?: LocalizedText;
  accepts?: string[];
  /** 受控的输入适配器名，例如 curl-request；不含可执行代码 */
  adapter?: string;
}

export interface CatalogCategory {
  id: string;
  name: LocalizedText;
}

export interface CatalogTool {
  slug: string;
  category: string;
  title: LocalizedText;
  description: LocalizedText;
  keywords: string[];
  path: string;
  input?: CatalogInput;
}

export interface Catalog {
  schemaVersion: number;
  generatedAt: string;
  source: string;
  basePath: string;
  categories?: CatalogCategory[];
  tools: CatalogTool[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLocalized(value: unknown, where: string): LocalizedText {
  if (!isRecord(value)) throw new Error(`${where}: expected localized text object`);
  const zh = value['zh-CN'];
  const en = value['en-US'];
  if (typeof zh !== 'string' || typeof en !== 'string') {
    throw new Error(`${where}: expected zh-CN and en-US strings`);
  }
  return { 'zh-CN': zh, 'en-US': en };
}

function parseInput(raw: unknown, where: string): CatalogInput {
  if (!isRecord(raw)) throw new Error(`${where}: expected input protocol object`);
  const mode = raw.mode;
  if (mode !== 'single' && mode !== 'fields' && mode !== 'none') {
    throw new Error(`${where}: invalid input mode`);
  }
  const input: CatalogInput = { mode };

  if (raw.label !== undefined) input.label = parseLocalized(raw.label, `${where}.label`);

  if (raw.accepts !== undefined) {
    if (!Array.isArray(raw.accepts) || raw.accepts.some((item) => typeof item !== 'string')) {
      throw new Error(`${where}.accepts: expected string array`);
    }
    input.accepts = raw.accepts.map((item) => String(item));
  }

  if (raw.adapter !== undefined) {
    if (typeof raw.adapter !== 'string' || raw.adapter.trim() === '') {
      throw new Error(`${where}.adapter: expected non-empty string`);
    }
    input.adapter = raw.adapter;
  }

  if (mode === 'fields') {
    if (!Array.isArray(raw.fields) || raw.fields.length < 1 || raw.fields.length > 10) {
      throw new Error(`${where}.fields: expected 1-10 fields`);
    }
    input.fields = raw.fields.map((field, index) => {
      if (!isRecord(field)) throw new Error(`${where}.fields[${index}]: expected object`);
      if (typeof field.payloadKey !== 'string' || field.payloadKey.trim() === '') {
        throw new Error(`${where}.fields[${index}].payloadKey: expected non-empty string`);
      }
      return {
        payloadKey: field.payloadKey,
        label: parseLocalized(field.label, `${where}.fields[${index}].label`),
      };
    });
  }

  return input;
}

function parseCategory(raw: unknown, where: string): CatalogCategory {
  if (!isRecord(raw)) throw new Error(`${where}: expected category object`);
  if (typeof raw.id !== 'string' || raw.id.trim() === '') {
    throw new Error(`${where}.id: expected non-empty string`);
  }
  return {
    id: raw.id,
    name: parseLocalized(raw.name, `${where}.name`),
  };
}

function parseTool(raw: unknown, index: number): CatalogTool {
  const where = `tools[${index}]`;
  if (!isRecord(raw)) throw new Error(`${where}: expected tool object`);
  if (typeof raw.slug !== 'string' || raw.slug.trim() === '') {
    throw new Error(`${where}.slug: expected non-empty string`);
  }
  if (typeof raw.category !== 'string' || raw.category.trim() === '') {
    throw new Error(`${where}.category: expected non-empty string`);
  }
  if (
    typeof raw.path !== 'string' ||
    !raw.path.startsWith('/') ||
    /[\s\u0000-\u001f]/.test(raw.path)
  ) {
    throw new Error(`${where}.path: expected a same-origin path starting with /`);
  }
  if (!Array.isArray(raw.keywords) || raw.keywords.some((item) => typeof item !== 'string')) {
    throw new Error(`${where}.keywords: expected string array`);
  }
  const tool: CatalogTool = {
    slug: raw.slug,
    category: raw.category,
    title: parseLocalized(raw.title, `${where}.title`),
    description: parseLocalized(raw.description, `${where}.description`),
    keywords: raw.keywords.map((item) => String(item)),
    path: raw.path,
  };
  if (raw.input !== undefined) tool.input = parseInput(raw.input, `${where}.input`);
  return tool;
}

/** 严格校验并规范化 manifest；非法数据直接抛错，由调用方回退到本地缓存/内置目录。 */
export function parseManifest(raw: unknown): Catalog {
  if (!isRecord(raw)) throw new Error('manifest: expected object');
  if (raw.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    throw new Error(`manifest: unsupported schemaVersion ${String(raw.schemaVersion)}`);
  }
  if (!Array.isArray(raw.tools)) throw new Error('manifest: tools must be an array');
  if (raw.tools.length > 5000) throw new Error('manifest: too many tools');

  const seen = new Set<string>();
  const tools = raw.tools.map((item, index) => {
    const tool = parseTool(item, index);
    if (seen.has(tool.slug)) throw new Error(`manifest: duplicate tool slug "${tool.slug}"`);
    seen.add(tool.slug);
    return tool;
  });

  let categories: CatalogCategory[] | undefined;
  if (raw.categories !== undefined) {
    if (!Array.isArray(raw.categories)) throw new Error('manifest: categories must be an array');
    categories = raw.categories.map((item, index) => parseCategory(item, `categories[${index}]`));
  }

  return {
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : new Date(0).toISOString(),
    source: typeof raw.source === 'string' ? raw.source : '',
    basePath: typeof raw.basePath === 'string' ? raw.basePath : '/tools',
    ...(categories ? { categories } : {}),
    tools,
  };
}

export const bundledCatalog: Catalog = parseManifest(bundledCatalogJson);

export function findTool(slug: string, tools: CatalogTool[]): CatalogTool | undefined {
  return tools.find((tool) => tool.slug === slug);
}

/** 大小写不敏感的子串匹配；不做模糊匹配（不引入 fuse.js）。 */
export function searchTools(query: string, tools: CatalogTool[]): CatalogTool[] {
  const q = query.trim().toLowerCase();
  if (!q) return tools;
  return tools.filter((tool) => {
    const haystack = [
      tool.slug,
      tool.title['zh-CN'],
      tool.title['en-US'],
      tool.category,
      ...tool.keywords,
    ]
      .join('\n')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[a.length]![b.length]!;
}

/** 「你是不是想找…」，仅用于拼写错误提示。 */
export function suggestSlugs(slug: string, tools: CatalogTool[], limit = 3): string[] {
  return tools
    .map((tool) => ({ slug: tool.slug, d: distance(slug, tool.slug) }))
    .filter((x) => x.d <= Math.max(2, Math.floor(slug.length / 3)))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.slug);
}
