import { spawnSync } from 'node:child_process';
import { CliError, EXIT } from './errors';

/** 打开默认浏览器，跨 macOS / Linux / Windows；失败抛退出码 3。 */
export function openUrl(url: string): void {
  const browser = (process.env.BROWSER || '').trim();
  const [cmd, args] = browser
    ? [browser.split(/\s+/)[0]!, [...browser.split(/\s+/).slice(1), url]]
    : platformCommand(url);

  const result = spawnSync(cmd, args, { stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' });
  if (result.error) {
    throw new CliError(`Failed to open the browser: ${result.error.message}`, EXIT.BROWSER);
  }
  if (typeof result.status === 'number' && result.status !== 0) {
    throw new CliError(`Failed to open the browser: ${cmd} exited with ${result.status}`, EXIT.BROWSER);
  }
}

function platformCommand(url: string): [string, string[]] {
  if (process.platform === 'darwin') return ['open', [url]];
  if (process.platform === 'win32') return ['cmd.exe', ['/c', 'start', '""', url]];
  return ['xdg-open', [url]];
}
