import { parseArgs } from '../lib/args';
import { CliError, EXIT } from '../lib/errors';
import { readSource, readStdin, stdinIsPiped } from '../lib/io';

async function readInput(positional: string | undefined): Promise<string> {
  if (positional === '-') return readStdin();
  if (positional !== undefined) return readSource(positional);
  if (stdinIsPiped()) return readStdin();
  throw new CliError('No input. Pass a file, "-", or pipe data in.', EXIT.USAGE);
}

function parseJson(text: string, label: string): unknown {
  if (text.trim() === '') throw new CliError(`${label}: input is empty`, EXIT.USAGE);
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new CliError(`Invalid JSON: ${(err as Error).message}`, EXIT.USAGE);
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
  const [sub, ...rest] = positionals;

  if (!sub) throw new CliError('Missing subcommand. Run "tooltag help json".', EXIT.USAGE);

  const input = await readInput(rest[0]);

  if (sub === 'validate') {
    const value = parseJson(input, 'validate');
    process.stdout.write(`valid: ${jsonType(value)}\n`);
    return EXIT.OK;
  }

  const value = parseJson(input, sub);
  if (sub === 'fmt') {
    const indent = flags.indent === 4 || flags.indent === 8 ? flags.indent : 2;
    process.stdout.write(`${JSON.stringify(value, null, indent)}\n`);
    return EXIT.OK;
  }
  if (sub === 'min') {
    process.stdout.write(`${JSON.stringify(value)}\n`);
    return EXIT.OK;
  }

  throw new CliError(`Unknown subcommand: json ${sub}. Run "tooltag help json".`, EXIT.USAGE);
}
