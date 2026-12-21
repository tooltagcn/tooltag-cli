export type FlagValue = string | number | boolean;

export interface ParsedArgs {
  positionals: string[];
  flags: Record<string, FlagValue>;
}

/** 已知的布尔开关：不会吞掉后面的位置参数（如 --offline http-client）。 */
const BOOLEAN_FLAGS = new Set([
  'help',
  'version',
  'all',
  'json',
  'print-url',
  'force',
  'refresh',
  'offline',
]);

/**
 * 极简参数解析：
 *   --key=value / --key value / --key（布尔）/ --no-key（false）
 *   -h / -v 短选项
 *   `-` 单独出现视为位置参数（stdin 约定）
 * 数字与 true/false 会被转换成对应类型，便于透传给工具 options。
 */
export function parseArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, FlagValue> = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;

    if (arg === '-h') {
      flags.help = true;
      continue;
    }
    if (arg === '-v') {
      flags.version = true;
      continue;
    }
    if (arg === '-' || !arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }

    const body = arg.slice(2);
    const eq = body.indexOf('=');
    if (eq >= 0) {
      flags[body.slice(0, eq)] = coerce(body.slice(eq + 1));
      continue;
    }
    if (body.startsWith('no-')) {
      flags[body.slice(3)] = false;
      continue;
    }

    if (BOOLEAN_FLAGS.has(body)) {
      flags[body] = true;
      continue;
    }

    const next = argv[i + 1];
    if (next !== undefined && (next === '-' || !next.startsWith('--'))) {
      flags[body] = coerce(next);
      i += 1;
    } else {
      flags[body] = true;
    }
  }

  return { positionals, flags };
}

function coerce(value: string): FlagValue {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+$/.test(value)) return Number(value);
  return value;
}
