import crypto from 'node:crypto';
import { parseArgs } from '../lib/args';
import { CliError, EXIT } from '../lib/errors';
import { readFileOrFail, readSource, readStdin, stdinIsPiped } from '../lib/io';

async function readInput(positional: string | undefined): Promise<string> {
  if (positional === '-') return readStdin();
  if (positional !== undefined) return readSource(positional);
  if (stdinIsPiped()) return readStdin();
  throw new CliError('没有输入。传入文件、- 或使用管道。', EXIT.USAGE);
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
  const { positionals, flags } = parseArgs(argv);
  const [mode, ...rest] = positionals;
  if (flags.help || (mode !== 'enc' && mode !== 'dec')) {
    process.stderr.write(`用法: tooltag ${kind} <enc|dec> [输入]\n`);
    return flags.help ? EXIT.OK : EXIT.USAGE;
  }
  const input = await readInput(rest[0]);
  try {
    process.stdout.write(`${CODECS[kind][mode](input)}\n`);
    return EXIT.OK;
  } catch (err) {
    throw new CliError(`${kind} ${mode} 失败: ${(err as Error).message}`, EXIT.USAGE);
  }
}

export async function hashCommand(argv: string[]): Promise<number> {
  const { positionals, flags } = parseArgs(argv);
  const alg = positionals[0];
  const supported = ['md5', 'sha1', 'sha256', 'sha512'] as const;
  if (flags.help || !alg || !(supported as readonly string[]).includes(alg)) {
    process.stderr.write(`用法: tooltag hash <${supported.join('|')}> [输入]\n`);
    return flags.help ? EXIT.OK : EXIT.USAGE;
  }
  const input = await readInput(positionals[1]);
  const digest = crypto.createHash(alg).update(input, 'utf8').digest('hex');
  process.stdout.write(`${digest}\n`);
  return EXIT.OK;
}

export async function tsCommand(argv: string[]): Promise<number> {
  const { positionals, flags } = parseArgs(argv);
  if (flags.help) {
    process.stderr.write('用法: tooltag ts [时间戳|ISO8601]\n');
    return EXIT.OK;
  }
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
  if (Number.isNaN(parsed.getTime())) throw new CliError(`无法解析时间: ${raw}`, EXIT.USAGE);
  process.stdout.write(`unix: ${Math.floor(parsed.getTime() / 1000)}\nms:   ${parsed.getTime()}\n`);
  return EXIT.OK;
}

/** 逐行 LCS 差异，输出前缀与常见 diff 一致（`- `/`+ `/`  `）。 */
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
  const { positionals, flags } = parseArgs(argv);
  if (flags.help || positionals.length < 2) {
    process.stderr.write('用法: tooltag diff <文件A> <文件B>\n');
    return flags.help ? EXIT.OK : EXIT.USAGE;
  }
  const [fileA, fileB] = positionals;
  const left = readFileOrFail(fileA!).split(/\r?\n/);
  const right = readFileOrFail(fileB!).split(/\r?\n/);
  process.stdout.write(`${lineDiff(left, right).join('\n')}\n`);
  return EXIT.OK;
}
