import crypto from 'node:crypto';
import { parseArgs } from '../lib/args';
import { CliError, EXIT } from '../lib/errors';
import { readFileOrFail, readSource, readStdin, stdinIsPiped } from '../lib/io';

async function readInput(positional: string | undefined): Promise<string> {
  if (positional === '-') return readStdin();
  if (positional !== undefined) return readSource(positional);
  if (stdinIsPiped()) return readStdin();
  throw new CliError('No input. Pass a file, "-", or pipe data in.', EXIT.USAGE);
}

const CODECS = {
  b64: {
    enc: (text: string) => Buffer.from(text, 'utf8').toString('base64'),
    dec: (text: string) => Buffer.from(text.trim(), 'base64').toString('utf8'),
  },
  url: {
    enc: (text: string) => encodeURIComponent(text),
    dec: (text: string) => decodeURIComponent(text),
  },
} as const;

export async function codecCommand(kind: 'b64' | 'url', argv: string[]): Promise<number> {
  const { positionals } = parseArgs(argv);
  const [mode, ...rest] = positionals;

  if (mode !== 'enc' && mode !== 'dec') {
    throw new CliError(`Expected "enc" or "dec". Run "tooltag help ${kind}".`, EXIT.USAGE);
  }

  const input = await readInput(rest[0]);
  try {
    process.stdout.write(`${CODECS[kind][mode](input)}\n`);
    return EXIT.OK;
  } catch (err) {
    throw new CliError(`${kind} ${mode} failed: ${(err as Error).message}`, EXIT.USAGE);
  }
}

export async function hashCommand(argv: string[]): Promise<number> {
  const { positionals } = parseArgs(argv);
  const alg = positionals[0];
  const supported = ['md5', 'sha1', 'sha256', 'sha512'] as const;

  if (!alg || !(supported as readonly string[]).includes(alg)) {
    throw new CliError(`Supported algorithms: ${supported.join(', ')}. Run "tooltag help hash".`, EXIT.USAGE);
  }

  const input = await readInput(positionals[1]);
  const digest = crypto.createHash(alg).update(input, 'utf8').digest('hex');
  process.stdout.write(`${digest}\n`);
  return EXIT.OK;
}

export async function tsCommand(argv: string[]): Promise<number> {
  const { positionals } = parseArgs(argv);
  const raw = positionals[0];

  if (raw === undefined) {
    const now = Date.now();
    process.stdout.write(`unix: ${Math.floor(now / 1000)}\nms:   ${now}\niso:  ${new Date(now).toISOString()}\n`);
    return EXIT.OK;
  }

  if (/^\d+$/.test(raw)) {
    const numeric = Number(raw);
    const ms = raw.length <= 10 ? numeric * 1000 : numeric;
    process.stdout.write(`iso:  ${new Date(ms).toISOString()}\nunix: ${Math.floor(ms / 1000)}\n`);
    return EXIT.OK;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) throw new CliError(`Cannot parse time: ${raw}`, EXIT.USAGE);
  process.stdout.write(`unix: ${Math.floor(parsed.getTime() / 1000)}\nms:   ${parsed.getTime()}\n`);
  return EXIT.OK;
}

/** 逐行 LCS 差异，前缀与常见 diff 一致（`  `/`- `/`+ `）。 */
function lineDiff(a: string[], b: string[]): string[] {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push(`  ${a[i]}`);
      i += 1;
      j += 1;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      out.push(`- ${a[i]}`);
      i += 1;
    } else {
      out.push(`+ ${b[j]}`);
      j += 1;
    }
  }
  while (i < m) out.push(`- ${a[i++]}`);
  while (j < n) out.push(`+ ${b[j++]}`);
  return out;
}

export async function diffCommand(argv: string[]): Promise<number> {
  const { positionals } = parseArgs(argv);
  const [fileA, fileB] = positionals;

  if (!fileA || !fileB) {
    throw new CliError('Need two files. Run "tooltag help diff".', EXIT.USAGE);
  }

  const left = readFileOrFail(fileA).split(/\r?\n/);
  const right = readFileOrFail(fileB).split(/\r?\n/);
  process.stdout.write(`${lineDiff(left, right).join('\n')}\n`);
  return EXIT.OK;
}
