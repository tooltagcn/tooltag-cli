import { parseArgs } from '../lib/args';
import { catalog, searchTools } from '../lib/catalog';
import { EXIT } from '../lib/errors';

/** CJK characters take two columns; keeps terminal tables aligned. */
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
  const query = positionals.join(' ');
  const results = searchTools(query);

  if (flags.json === true) {
    process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
    return EXIT.OK;
  }

  if (results.length === 0) {
    process.stderr.write(`No tools match "${query}".\n`);
    return EXIT.USAGE;
  }

  const slugWidth = Math.min(28, Math.max(...results.map((tool) => displayWidth(tool.slug))));
  const titleWidth = Math.min(24, Math.max(...results.map((tool) => displayWidth(tool.title['zh-CN']))));

  for (const tool of results) {
    const title = tool.title['zh-CN'] || tool.title['en-US'];
    process.stdout.write(
      `${pad(tool.slug, slugWidth)}  ${pad(title, titleWidth)}  ${tool.category}\n`
    );
  }
  process.stderr.write(`\n${results.length} of ${catalog.tools.length} tools.\n`);
  return EXIT.OK;
}
