/**
 * 二进制输入的统一识别与提示。
 *
 * CLI 走的是文本通道（链接片段 / 暂存文本文件），无法携带二进制内容。
 * 这里集中判断，避免各命令各写一套提示文案。
 */

/** 常见二进制扩展名：认识这些就足够覆盖用户很可能尝试的场景。 */
export const BINARY_EXTENSIONS = new Set([
  // 表格 / 文档
  'xlsx', 'xls', 'xlsb', 'xlsm', 'ods', 'docx', 'doc', 'pptx', 'ppt', 'pdf', 'rtf', 'epub',
  // 压缩包
  'zip', 'gz', 'tgz', 'bz2', 'xz', 'tar', '7z', 'rar',
  // 图片 / 音视频
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'tif', 'tiff', 'heic', 'mp3', 'mp4',
  'mov', 'avi', 'wav', 'mkv', 'webm', 'flac',
  // 字体 / 其它
  'ttf', 'otf', 'woff', 'woff2', 'sqlite', 'db', 'bin', 'exe', 'dll', 'dmg', 'iso', 'class',
  'jar', 'wasm', 'so', 'dylib',
]);

/** 取扩展名（不含点，小写）；没有扩展名返回 null。 */
export function extensionOf(path: string): string | null {
  const match = /\.([a-z0-9]+)$/i.exec(path);
  return match ? match[1]!.toLowerCase() : null;
}

export function isBinaryPath(path: string): string | null {
  const ext = extensionOf(path);
  return ext && BINARY_EXTENSIONS.has(ext) ? ext : null;
}

/** 内容嗅探：出现 NUL 或大量替换字符，基本可以断定是二进制被当成 UTF-8 读了。 */
export function looksBinary(text: string): boolean {
  if (text.includes('\u0000')) return true;
  const sample = text.slice(0, 4096);
  if (sample.length === 0) return false;
  let replacement = 0;
  for (let i = 0; i < sample.length; i += 1) {
    if (sample.charCodeAt(i) === 0xfffd) replacement += 1;
  }
  return replacement / sample.length > 0.1;
}

export function binaryNotice(kind: string): string {
  const label = kind === 'binary' ? '该文件看起来是二进制' : `该文件是二进制（.${kind}）`;
  return `${label}，tooltag 只能处理文本内容。\n` +
    '如需在网页工具中查看，请在页面里手动上传该文件；表格类文件也可以先另存为 CSV。';
}
