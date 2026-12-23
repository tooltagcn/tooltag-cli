import pkg from '../package.json';
import { helpCommand } from './commands/help';
import { handlers } from './commands/handlers';
import { CliError, EXIT } from './lib/errors';
import { sweepStaging } from './lib/staging';
import { maybeNotifyUpdate } from './lib/update';

async function dispatch(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;

  if (!command) return helpCommand([]);

  if (command === '--version' || command === '-v' || command === 'version') {
    process.stdout.write(`${pkg.version}\n`);
    return EXIT.OK;
  }

  if (command === '--help' || command === '-h') return helpCommand([]);

  const handler = handlers[command];
  if (!handler) {
    throw new CliError(
      `Unknown command: ${command}\nRun "tooltag help" to see available commands.`,
      EXIT.USAGE
    );
  }

  // 任意层级都支持 --help / -h：tooltag json fmt --help → json fmt 的帮助页
  if (rest.includes('--help') || rest.includes('-h')) {
    const positionals = rest.filter((arg) => !arg.startsWith('-'));
    return helpCommand([command, ...positionals].slice(0, 2));
  }

  return handler(rest);
}

async function main(): Promise<void> {
  sweepStaging();
  maybeNotifyUpdate(pkg.version);
  try {
    process.exitCode = await dispatch(process.argv.slice(2));
  } catch (err) {
    if (err instanceof CliError) {
      process.stderr.write(`${err.message}\n`);
      process.exitCode = err.exitCode;
      return;
    }
    process.stderr.write(`Unexpected error: ${(err as Error).stack || String(err)}\n`);
    process.exitCode = EXIT.USAGE;
  }
}

void main();
