import { parseArgs } from '../lib/args';
import { CliError, EXIT } from '../lib/errors';
import { JSON_HELP } from '../lib/help';
import { readFileOrFail, readStdin, stdinIsPiped } from '../lib/io';

async function readInput(positional: string | undefined): Promise<string> {
  if (positional === '-') return readStdin();
  if (positional !== undefined) return readFileOrFail(positional);
  if (stdinIsPiped()) return readStdin();
  throw new CliError('没有输入。传入文件、- 或使用管道。', EXIT.USAGE);
}

function parseJson(text: string, label: string): unknown {
  if (text.trim() === '') throw new CliError(`${label}: 内容为空`, EXIT.USAGE);
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new CliError(`非法 JSON: ${(err as Error).message}`, EXIT.USAGE);
  }
}

function jsonType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return `array(${value.length})`;
  if (typeof value === 'object') return `object(${Object.keys(value as object).length} keys)`;
  return typeof value;
}

export async function jsonCommand(argv: string[]): Promise<number> {
  const { positionals, flags } = parseArgs(argv);
  if (flags.help || positionals.length === 0) {
    process.stdout.write(JSON_HELP);
    return flags.help ? EXIT.OK : EXIT.USAGE;
  }

  const [sub, ...rest] = positionals;
  const input = await readInput(rest[0]);

  if (sub === 'validate') {
    const value = parseJson(input, 'validate');
    process.stdout.write(`valid: ${jsonType(value)}\n`);
    return EXIT.OK;
  }

  const value = parseJson(input, sub!);
  if (sub === 'fmt') {
    const indent = flags.indent === 4 || flags.indent === 8 ? flags.indent : 2;
    process.stdout.write(`${JSON.stringify(value, null, indent)}\n`);
    return EXIT.OK;
  }
  if (sub === 'min') {
    process.stdout.write(`${JSON.stringify(value)}\n`);
    return EXIT.OK;
  }

  throw new CliError(`未知子命令: json ${sub}`, EXIT.USAGE);
}
