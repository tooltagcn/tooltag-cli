import catalogJson from '../../catalog.json';

export interface CatalogTool {
  slug: string;
  category: string;
  title: { 'zh-CN': string; 'en-US': string };
  description: { 'zh-CN': string; 'en-US': string };
  keywords: string[];
  path: string;
}

export interface Catalog {
  generatedAt: string;
  source: string;
  basePath: string;
  tools: CatalogTool[];
}

export const catalog = catalogJson as unknown as Catalog;

export function findTool(slug: string): CatalogTool | undefined {
  return catalog.tools.find((t) => t.slug === slug);
}

/** 大小写不敏感的子串匹配；不做模糊匹配（不引入 fuse.js）。 */
export function searchTools(query: string): CatalogTool[] {
  const q = query.trim().toLowerCase();
  if (!q) return catalog.tools;
  return catalog.tools.filter((t) => {
    const haystack = [t.slug, t.title['zh-CN'], t.title['en-US'], ...t.keywords]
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
export function suggestSlugs(slug: string, limit = 3): string[] {
  return catalog.tools
    .map((t) => ({ slug: t.slug, d: distance(slug, t.slug) }))
    .filter((x) => x.d <= Math.max(2, Math.floor(slug.length / 3)))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.slug);
}
