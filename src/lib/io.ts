import fs from 'node:fs';
import { CliError } from './errors';

export function stdinIsPiped(): boolean {
  return !process.stdin.isTTY;
}

export function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
}

/**
 * 读取一个输入来源，优先级由调用方决定：
 *   - `-` 表示 stdin
 *   - 存在同名文件 → 读文件
 *   - 否则视为字面量
 */
export async function readSource(raw: string): Promise<string> {
  if (raw === '-') return readStdin();
  try {
    const stat = fs.statSync(raw);
    if (stat.isFile()) return fs.readFileSync(raw, 'utf8');
    throw new CliError(`不是文件: ${raw}`, 2);
  } catch (err) {
    if (err instanceof CliError) throw err;
    return raw;
  }
}

export function readFileOrFail(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    throw new CliError(`无法读取文件: ${file}`, 2);
  }
}

/** 按约定顺序取输入：位置参数 → 管道 → 无输入。 */
export async function resolveInput(positional: string | undefined): Promise<string | undefined> {
  if (positional === '-') return readStdin();
  if (positional !== undefined) return readSource(positional);
  if (stdinIsPiped()) return readStdin();
  return undefined;
}
