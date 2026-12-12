import { parseArgs } from '../lib/args';
import { openUrl } from '../lib/browser';
import { findTool, suggestSlugs } from '../lib/catalog';
import { CliError, EXIT } from '../lib/errors';
import { SHOW_HELP } from '../lib/help';
import { readSourceResult, readStdin, stdinIsPiped, type SourceResult } from '../lib/io';
import { deliver } from '../lib/transport';

const KNOWN_FLAGS = new Set(['file', 'help', 'print-url', 'open', 'force', 'browser']);

/**
 * 需要两段输入的工具：slug → 工具状态里的两个字段名。
 * 载荷直接是对象，网页端的 apply / applyShareContent 都能接收。
 */
const MULTI_INPUT: Record<string, [string, string]> = {
  diff: ['leftContent', 'rightContent'],
  'json-diff': ['leftText', 'rightText'],
};

/** 工具既可以是 slug，也可以是完整 URL 或 /tools/<slug> 路径。 */
function resolveSlug(target: string): string {
  const value = target.trim();
  if (/^https?:\/\//i.test(value)) {
    const match = new URL(value).pathname.match(/\/tools\/([^/]+)/);
    if (!match) throw new CliError(`URL 里没有 /tools/<工具> 段: ${value}`, EXIT.USAGE);
    return decodeURIComponent(match[1]!);
  }
  if (value.startsWith('/tools/')) return value.slice('/tools/'.length).replace(/\/+$/, '');
  return value.replace(/^\/+/, '');
}

/** 二进制文件无法通过文本通道传输：提示用户到页面里手动上传。 */
function warnBinary(kind: string): void {
  const label = kind === 'binary' ? '该文件看起来是二进制' : `该文件是二进制（.${kind}）`;
  process.stderr.write(
    `${label}，tooltag 只能传文本内容。\n` +
      '已打开工具页面，请在该页面里手动上传文件；表格类文件也可以先另存为 CSV。\n'
  );
}

/** 输入来源：显式路径 → stdin（管道）→ 无输入。二进制不抛错，交给调用方降级。 */
async function resolveForShow(source: string | undefined): Promise<SourceResult> {
  if (source !== undefined) return readSourceResult(source);
  if (stdinIsPiped()) return { text: await readStdin() };
  return {};
}

export async function showCommand(argv: string[]): Promise<number> {
  const { positionals, flags } = parseArgs(argv);
  if (flags.help) {
    process.stdout.write(SHOW_HELP);
    return EXIT.OK;
  }

  const target = positionals[0];
  if (!target) throw new CliError('缺少工具名。用法: tooltag show <工具|URL>', EXIT.USAGE);

  const slug = resolveSlug(target);
  const tool = findTool(slug);
  if (!tool && flags.force !== true) {
    const suggestions = suggestSlugs(slug);
    const hint = suggestions.length ? `\n你是不是想找: ${suggestions.join(', ')}` : '';
    throw new CliError(`未知工具: ${slug}${hint}\n用 tooltag tools 查看全部工具，或加 --force 直接按路径打开。`, EXIT.USAGE);
  }

  let input: unknown;
  const multiFields = MULTI_INPUT[slug];

  if (multiFields) {
    const sources = positionals.slice(1, 3);
    if (sources.length !== 2) {
      throw new CliError(
        `tooltag show ${slug} 需要两个输入源（文件、字面量或 -）。\n` +
          `例: tooltag show ${slug} a.txt b.txt`,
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

  // 键盘输入为空（或脚本里 stdin 是空管道）时，等同于「只打开页面」
  if (typeof input === 'string' && input.trim() === '') input = undefined;

  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flags)) {
    if (!KNOWN_FLAGS.has(key)) options[key] = value;
  }
  if (Object.keys(options).length > 0) {
    const names = Object.keys(options)
      .map((key) => `--${key}`)
      .join(', ');
    process.stderr.write(`以下参数作为工具选项一并传递: ${names}\n`);
  }

  const toolPath = tool?.path ?? `/tools/${slug}`;
  let url: string;

  if (input === undefined && Object.keys(options).length === 0) {
    url = `${(process.env.TOOLTAG_BASE_URL || 'https://tooltag.cn').replace(/\/+$/, '')}${toolPath}`;
  } else {
    const delivery = deliver(toolPath, input, options);
    if (delivery.mode === 'file') {
      process.stderr.write(
        `内容过大（压缩后 ${delivery.length} 字符 > 8000），已写入暂存文件：\n  ${delivery.file}\n` +
          `页面打开后按提示选择该文件。文件 2 小时后自动清理。\n`
      );
    } else if (delivery.length > 1800) {
      process.stderr.write(
        `提示：压缩后 ${delivery.length} 字符，超过 1800 的舒适上限，链接可能无法在部分浏览器或聊天工具中正常打开。\n`
      );
    }
    url = delivery.url;
  }

  if (typeof flags.browser === 'string') process.env.BROWSER = flags.browser;

  if (flags['print-url'] === true) process.stdout.write(`${url}\n`);
  if (flags.open !== false) openUrl(url);

  return EXIT.OK;
}
