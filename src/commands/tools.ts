import { parseArgs } from '../lib/args';
import { catalog, searchTools } from '../lib/catalog';
import { EXIT } from '../lib/errors';
import { TOOLS_HELP } from '../lib/help';

/** 中文字符按 2 列宽计算，保证终端表格对齐。 */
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

export function toolsCommand(argv: string[]): number {
  const { positionals, flags } = parseArgs(argv);
  if (flags.help) {
    process.stdout.write(TOOLS_HELP);
    return EXIT.OK;
  }

  const query = positionals.join(' ');
  const results = searchTools(query);

  if (flags.json === true) {
    process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
    return EXIT.OK;
  }

  if (results.length === 0) {
    process.stderr.write(`没有匹配「${query}」的工具。\n`);
    return EXIT.USAGE;
  }

  const slugWidth = Math.min(28, Math.max(...results.map((t) => displayWidth(t.slug))));
  const titleWidth = Math.min(24, Math.max(...results.map((t) => displayWidth(t.title['zh-CN']))));

  for (const tool of results) {
    const title = tool.title['zh-CN'] || tool.title['en-US'];
    process.stdout.write(
      `${pad(tool.slug, slugWidth)}  ${pad(title, titleWidth)}  ${tool.category}\n`
    );
  }
  process.stderr.write(`\n共 ${results.length} / ${catalog.tools.length} 个工具。\n`);
  return EXIT.OK;
}
