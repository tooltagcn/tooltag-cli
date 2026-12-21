import { parseArgs } from '../lib/args';
import { openUrl } from '../lib/browser';
import { findTool, suggestSlugs, type CatalogInput } from '../lib/catalog';
import { CliError, EXIT } from '../lib/errors';
import { readSourceResult, readStdin, stdinIsPiped, type SourceResult } from '../lib/io';
import { loadCatalog } from '../lib/manifest';
import { deliver } from '../lib/transport';

const KNOWN_FLAGS = new Set([
  'file',
  'help',
  'print-url',
  'open',
  'force',
  'browser',
  'refresh',
  'offline',
]);

/** Manifest 中声明的受控输入适配器；CLI 只执行这里白名单内的语义。 */
const SUPPORTED_ADAPTERS = new Set(['curl-request']);

const DEFAULT_INPUT: CatalogInput = { mode: 'single', accepts: ['text'] };

/** Accepts a slug, /tools/<slug>, or a full URL. */
function resolveSlug(target: string): string {
  const value = target.trim();
  if (/^https?:\/\//i.test(value)) {
    const match = new URL(value).pathname.match(/\/tools\/([^/]+)/);
    if (!match) throw new CliError(`URL has no /tools/<tool> segment: ${value}`, EXIT.USAGE);
    return decodeURIComponent(match[1]!);
  }
  if (value.startsWith('/tools/')) return value.slice('/tools/'.length).replace(/\/+$/, '');
  return value.replace(/^\/+/, '');
}

/** Binary input cannot travel through the text channel: tell the user to upload it. */
function warnBinary(kind: string): void {
  const label = kind === 'binary' ? 'This file looks binary' : `This file is binary (.${kind})`;
  process.stderr.write(
    `${label}; tooltag can only transfer text.\n` +
      'The tool page has been opened — please upload the file there. Spreadsheets can also be saved as CSV first.\n'
  );
}

async function resolveForShow(source: string | undefined): Promise<SourceResult> {
  if (source !== undefined) return readSourceResult(source);
  if (stdinIsPiped()) return { text: await readStdin() };
  return {};
}

function baseUrl(): string {
  return (process.env.TOOLTAG_BASE_URL || 'https://tooltag.cn').replace(/\/+$/, '');
}

/**
 * 根据 manifest 声明的 input 协议收集输入并构造分享载荷：
 *   - single：单个文本输入，载荷为字符串（http-client 的 curl 适配由页面解析）
 *   - fields：多个输入映射成对象，key 为 manifest 里的 payloadKey
 *   - none：不需要输入，只打开工具页
 */
async function collectInput(
  slug: string,
  inputSpec: CatalogInput,
  positionals: string[],
  fileFlag: unknown
): Promise<unknown> {
  if (inputSpec.adapter && !SUPPORTED_ADAPTERS.has(inputSpec.adapter)) {
    process.stderr.write(
      `Note: tool "${slug}" declares input adapter "${inputSpec.adapter}" which this CLI version does not support; passing raw input.\n`
    );
  }

  if (inputSpec.mode === 'none') {
    if (positionals.length > 1 || typeof fileFlag === 'string' || stdinIsPiped()) {
      process.stderr.write(
        `Note: tool "${slug}" does not accept input; opening the page without a payload.\n`
      );
    }
    return undefined;
  }

  if (inputSpec.mode === 'fields') {
    const fields = inputSpec.fields ?? [];
    const sources = positionals.slice(1, 1 + fields.length);
    if (sources.length !== fields.length) {
      const labels = fields.map((field) => field.label['en-US'] || field.payloadKey).join(', ');
      const placeholders = fields.map((_, index) => `<input${index + 1}>`).join(' ');
      throw new CliError(
        `tooltag show ${slug} needs ${fields.length} inputs (${labels}).\n` +
          `Example: tooltag show ${slug} ${placeholders}`,
        EXIT.USAGE
      );
    }
    const results = await Promise.all(sources.map((source) => readSourceResult(source)));
    const binary = results.map((result) => result.binaryKind).find(Boolean);
    if (binary) {
      warnBinary(binary);
      return undefined;
    }
    const payload: Record<string, string> = {};
    fields.forEach((field, index) => {
      payload[field.payloadKey] = results[index]!.text ?? '';
    });
    return payload;
  }

  const source = typeof fileFlag === 'string' ? fileFlag : positionals[1];
  const resolved = await resolveForShow(source);
  if (resolved.binaryKind) {
    warnBinary(resolved.binaryKind);
    return undefined;
  }
  return resolved.text;
}

export async function showCommand(argv: string[]): Promise<number> {
  const { positionals, flags } = parseArgs(argv);

  const target = positionals[0];
  if (!target) throw new CliError('Missing tool name. Run "tooltag help show".', EXIT.USAGE);

  const slug = resolveSlug(target);
  const refresh = flags.refresh === true;
  const offline = flags.offline === true;
  const { catalog } = await loadCatalog({ refresh, offline });
  const tool = findTool(slug, catalog.tools);
  if (!tool && flags.force !== true) {
    const suggestions = suggestSlugs(slug, catalog.tools);
    const hint = suggestions.length ? `\nDid you mean: ${suggestions.join(', ')}` : '';
    throw new CliError(
      `Unknown tool: ${slug}${hint}\nRun "tooltag tools" to list web tools, or add --force to open the path as-is.`,
      EXIT.USAGE
    );
  }

  const inputSpec = tool?.input ?? DEFAULT_INPUT;
  let input: unknown = await collectInput(slug, inputSpec, positionals, flags.file);

  // Empty stdin (or an empty pipe in scripts) means "just open the page".
  if (typeof input === 'string' && input.trim() === '') input = undefined;

  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flags)) {
    if (!KNOWN_FLAGS.has(key)) options[key] = value;
  }
  if (Object.keys(options).length > 0) {
    const names = Object.keys(options)
      .map((key) => `--${key}`)
      .join(', ');
    process.stderr.write(`Passing through as tool options: ${names}\n`);
  }

  const toolPath = tool?.path ?? `/tools/${slug}`;
  let url: string;

  if (input === undefined && Object.keys(options).length === 0) {
    url = `${baseUrl()}${toolPath}`;
  } else {
    const delivery = deliver(toolPath, input, options);
    if (delivery.mode === 'file') {
      process.stderr.write(
        `Payload too large for a URL (${delivery.length} chars after compression > 8000). Written to a local staging file:\n` +
          `  ${delivery.file}\n` +
          'Pick that file in the page when prompted. Staging files are cleaned up after 2 hours.\n'
      );
    } else if (delivery.length > 1800) {
      process.stderr.write(
        `Note: compressed payload is ${delivery.length} chars, above the 1800 comfort limit; some browsers or chat apps may truncate the link.\n`
      );
    }
    url = delivery.url;
  }

  if (typeof flags.browser === 'string') process.env.BROWSER = flags.browser;

  if (flags['print-url'] === true) process.stdout.write(`${url}\n`);
  if (flags.open !== false) {
    try {
      openUrl(url);
    } catch (error) {
      // Sandboxed / headless environments cannot launch the GUI browser, but the
      // payload is still delivered through the URL: always surface it on stdout.
      if (flags['print-url'] !== true) process.stdout.write(`${url}\n`);
      const message = error instanceof CliError ? error.message : String(error);
      throw new CliError(
        `${message}\nOpen the URL printed on stdout manually, or re-run with --no-open --print-url.`,
        EXIT.BROWSER
      );
    }
  }

  return EXIT.OK;
}
