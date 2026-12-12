/**
 * Binary input detection and messaging.
 *
 * The CLI transfers text only (URL fragment or a staged text file), so binary
 * payloads are rejected up front instead of being read as garbage.
 */

/** Common binary extensions, enough to cover what users are likely to try. */
export const BINARY_EXTENSIONS = new Set([
  // spreadsheets and documents
  'xlsx', 'xls', 'xlsb', 'xlsm', 'ods', 'docx', 'doc', 'pptx', 'ppt', 'pdf', 'rtf', 'epub',
  // archives
  'zip', 'gz', 'tgz', 'bz2', 'xz', 'tar', '7z', 'rar',
  // images, audio, video
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'tif', 'tiff', 'heic', 'mp3', 'mp4',
  'mov', 'avi', 'wav', 'mkv', 'webm', 'flac',
  // fonts and others
  'ttf', 'otf', 'woff', 'woff2', 'sqlite', 'db', 'bin', 'exe', 'dll', 'dmg', 'iso', 'class',
  'jar', 'wasm', 'so', 'dylib',
]);

export function extensionOf(filePath: string): string | null {
  const match = /\.([a-z0-9]+)$/i.exec(filePath);
  return match ? match[1]!.toLowerCase() : null;
}

export function isBinaryPath(filePath: string): string | null {
  const ext = extensionOf(filePath);
  return ext && BINARY_EXTENSIONS.has(ext) ? ext : null;
}

/** NUL bytes or many replacement characters mean the file was decoded as text by mistake. */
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
  const label = kind === 'binary' ? 'This file looks binary' : `This file is binary (.${kind})`;
  return (
    `${label}; tooltag can only process text.\n` +
    'To view it in a web tool, upload it in the page instead. Spreadsheets can also be saved as CSV first.'
  );
}
