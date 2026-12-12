import { codecCommand, diffCommand, hashCommand, tsCommand } from './codec';
import { helpCommand } from './help';
import { jsonCommand } from './json';
import { showCommand } from './show';
import { toolsCommand } from './tools';

export type Handler = (argv: string[]) => number | Promise<number>;

/**
 * 命令名 → 处理函数。与 registry.ts 的命令集合必须完全一致，
 * 由 scripts/check-help.ts 断言。
 */
export const handlers: Record<string, Handler> = {
  help: helpCommand,
  show: showCommand,
  tools: toolsCommand,
  json: jsonCommand,
  b64: (argv) => codecCommand('b64', argv),
  url: (argv) => codecCommand('url', argv),
  hash: hashCommand,
  ts: tsCommand,
  diff: diffCommand,
};
