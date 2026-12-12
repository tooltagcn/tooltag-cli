/** 带退出码的命令错误。退出码约定见 README「退出码」。 */
export class CliError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode = 1) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
  }
}

export const EXIT = {
  OK: 0,
  USAGE: 1,
  /** 数据无法送达页面（暂存失败、文件不存在等） */
  DELIVERY: 2,
  /** 打开浏览器失败 */
  BROWSER: 3,
} as const;
