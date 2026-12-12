import { parseArgs } from '../lib/args';
import { openUrl } from '../lib/browser';
import { findTool, suggestSlugs } from '../lib/catalog';
import { CliError, EXIT } from '../lib/errors';
import { SHOW_HELP } from '../lib/help';
import { readFileOrFail, resolveInput } from '../lib/io';
import { deliver } from '../lib/transport';

const KNOWN_FLAGS = new Set(['file', 'help', 'print-url', 'open', 'force', 'browser']);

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

  let input: string | undefined;
  if (typeof flags.file === 'string') input = readFileOrFail(flags.file);
  else input = await resolveInput(positionals[1]);
  // 键盘输入为空（或脚本里 stdin 是空管道）时，等同于「只打开页面」
  if (input !== undefined && input.trim() === '') input = undefined;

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
