import fs from 'node:fs';
import { binaryNotice, isBinaryPath, looksBinary } from './binary';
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
export interface SourceResult {
  text?: string;
  /** 命中二进制时给出类型（扩展名，或 binary 表示内容嗅探） */
  binaryKind?: string;
}

/**
 * 与 readSource 相同的解析顺序，但不抛错：
 * 命中二进制时返回 binaryKind，由调用方决定是报错还是降级。
 */
export async function readSourceResult(raw: string): Promise<SourceResult> {
  if (raw === '-') return { text: await readStdin() };

  const binaryExt = isBinaryPath(raw);
  if (binaryExt) return { binaryKind: binaryExt };

  try {
    const stat = fs.statSync(raw);
    if (stat.isFile()) {
      const text = fs.readFileSync(raw, 'utf8');
      if (looksBinary(text)) return { binaryKind: 'binary' };
      return { text };
    }
    throw new CliError(`Not a file: ${raw}`, 2);
  } catch (err) {
    if (err instanceof CliError) throw err;
    return { text: raw };
  }
}

export async function readSource(raw: string): Promise<string> {
  const result = await readSourceResult(raw);
  if (result.binaryKind) throw new CliError(binaryNotice(result.binaryKind), 2);
  return result.text ?? '';
}

export function readFileOrFail(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    throw new CliError(`Cannot read file: ${file}`, 2);
  }
}

/** 按约定顺序取输入：位置参数 → 管道 → 无输入。 */
export async function resolveInput(positional: string | undefined): Promise<string | undefined> {
  if (positional === '-') return readStdin();
  if (positional !== undefined) return readSource(positional);
  if (stdinIsPiped()) return readStdin();
  return undefined;
}
