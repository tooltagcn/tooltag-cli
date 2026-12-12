import pkg from '../package.json';
import { codecCommand, diffCommand, hashCommand, tsCommand } from './commands/codec';
import { jsonCommand } from './commands/json';
import { showCommand } from './commands/show';
import { toolsCommand } from './commands/tools';
import { CliError, EXIT } from './lib/errors';
import { HELP, JSON_HELP, SHOW_HELP, TOOLS_HELP } from './lib/help';
import { sweepStaging } from './lib/staging';

async function dispatch(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;

  if (command === undefined || command === 'help') {
    if (command === 'help' && rest[0]) {
      const page = rest[0];
      if (page === 'show') process.stdout.write(SHOW_HELP);
      else if (page === 'tools') process.stdout.write(TOOLS_HELP);
      else if (page === 'json') process.stdout.write(JSON_HELP);
      else throw new CliError(`没有「${page}」的帮助。`, EXIT.USAGE);
      return EXIT.OK;
    }
    process.stdout.write(HELP);
    return EXIT.OK;
  }

  if (command === '--version' || command === '-v' || command === 'version') {
    process.stdout.write(`${pkg.version}\n`);
    return EXIT.OK;
  }

  switch (command) {
    case 'show':
      return showCommand(rest);
    case 'tools':
      return toolsCommand(rest);
    case 'json':
      return jsonCommand(rest);
    case 'b64':
    case 'url':
      return codecCommand(command, rest);
    case 'hash':
      return hashCommand(rest);
    case 'ts':
      return tsCommand(rest);
    case 'diff':
      return diffCommand(rest);
    default:
      throw new CliError(`未知命令: ${command}\n运行 tooltag help 查看用法。`, EXIT.USAGE);
  }
}

async function main(): Promise<void> {
  sweepStaging();
  try {
    process.exitCode = await dispatch(process.argv.slice(2));
  } catch (err) {
    if (err instanceof CliError) {
      process.stderr.write(`${err.message}\n`);
      process.exitCode = err.exitCode;
      return;
    }
    process.stderr.write(`意外错误: ${(err as Error).stack || String(err)}\n`);
    process.exitCode = EXIT.USAGE;
  }
}

void main();
