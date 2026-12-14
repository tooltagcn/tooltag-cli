import { parseArgs } from '../lib/args';
import { openUrl } from '../lib/browser';
import { findTool, suggestSlugs } from '../lib/catalog';
import { CliError, EXIT } from '../lib/errors';
import { readSourceResult, readStdin, stdinIsPiped, type SourceResult } from '../lib/io';
import { deliver } from '../lib/transport';

const KNOWN_FLAGS = new Set(['file', 'help', 'print-url', 'open', 'force', 'browser']);

/**
 * Tools that take two inputs: slug → the two state fields on the web tool.
 * The payload is a plain object, which the page's apply / applyShareContent accepts.
 */
const MULTI_INPUT: Record<string, [string, string]> = {
  diff: ['leftContent', 'rightContent'],
  'json-diff': ['leftText', 'rightText'],
};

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

export async function showCommand(argv: string[]): Promise<number> {
  const { positionals, flags } = parseArgs(argv);

  const target = positionals[0];
  if (!target) throw new CliError('Missing tool name. Run "tooltag help show".', EXIT.USAGE);

  const slug = resolveSlug(target);
  const tool = findTool(slug);
  if (!tool && flags.force !== true) {
    const suggestions = suggestSlugs(slug);
    const hint = suggestions.length ? `\nDid you mean: ${suggestions.join(', ')}` : '';
    throw new CliError(
      `Unknown tool: ${slug}${hint}\nRun "tooltag tools" to list web tools, or add --force to open the path as-is.`,
      EXIT.USAGE
    );
  }

  let input: unknown;
  const multiFields = MULTI_INPUT[slug];

  if (multiFields) {
    const sources = positionals.slice(1, 3);
    if (sources.length !== 2) {
      throw new CliError(
        `tooltag show ${slug} needs two inputs (file, literal, or -).\n` +
          `Example: tooltag show ${slug} a.txt b.txt`,
        EXIT.USAGE
      );
    }
    const [left, right] = await Promise.all([
      readSourceResult(sources[0]!),
      readSourceResult(sources[1]!),
    ]);
    const binary = left.binaryKind || right.binaryKind;
    if (binary) {
      warnBinary(binary);
    } else {
      input = { [multiFields[0]]: left.text ?? '', [multiFields[1]]: right.text ?? '' };
    }
  } else {
    const source = typeof flags.file === 'string' ? flags.file : positionals[1];
    const resolved = await resolveForShow(source);
    if (resolved.binaryKind) {
      warnBinary(resolved.binaryKind);
    } else {
      input = resolved.text;
    }
  }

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
