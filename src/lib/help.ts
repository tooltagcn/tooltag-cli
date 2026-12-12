export const HELP = `tooltag — 常用命令行工具：本地处理 JSON / 文本，或把数据交给 ToolTag 可视化打开

用法:
  tooltag <command> [options]

先看:
  tooltag help               命令总览
  tooltag help <command>     单个命令的用法

本地工具（支持管道）:
  json fmt|min|validate      格式化 / 压缩 / 校验 JSON
  diff <文件A> <文件B>       逐行差异
  b64 enc|dec                Base64 编解码
  url enc|dec                URL 百分号编解码
  hash <md5|sha1|sha256|sha512>
  ts [时间戳]                Unix 时间戳 ↔ ISO-8601

可视化（数据留在本机，不上传远端）:
  show <工具|URL> [输入]     用本地数据打开 ToolTag 工具页面
  tools [关键词]             列出 / 搜索工具

其它:
  --version                  显示版本

示例:
  tooltag json fmt ./data.json --indent 4
  cat a.json | tooltag json min
  tooltag diff a.json b.json
  tooltag show json ./data.json
  cat data.json | tooltag show json
  tooltag show json '{"a":1}'
  tooltag tools 正则

环境变量:
  TOOLTAG_BASE_URL  覆盖站点 origin（默认 https://tooltag.cn，仅用于开发验证）
  BROWSER           指定浏览器可执行文件
`;

export const SHOW_HELP = `用法: tooltag show <工具|URL> [输入] [options]

输入来源优先级:
  1. --file <路径>      强制读取文件
  2. 位置参数 '-'       读取 stdin
  3. 位置参数为文件     读取该文件
  4. 位置参数为字面量   直接作为内容
  5. 无位置参数 + 管道  读取 stdin
  6. 无位置参数 + 终端  打开空页面

双输入工具（diff / json-diff）在 slug 后写两个来源:
  tooltag show diff a.txt b.txt
  cat b.txt | tooltag show diff a.txt -

options:
  --file <路径>   强制从文件读取
  --print-url     把最终 URL 打到 stdout（默认不输出）
  --no-open       只组装 URL，不打开浏览器（调试用）
  --force         跳过工具 slug 校验
  --browser <名>  等价于设置 BROWSER
  <其它 --flag>   透传给工具，放进信封的 options

传输策略:
  压缩后 ≤1800 字符   #data=<载荷>
  压缩后 ≤8000 字符   #data=<载荷>，并在 stderr 警告
  超过 8000          写入暂存文件并以 #file=<路径> 打开，2 小时后自动清理

工具既可以是 slug（json），也可以是完整 URL（https://tooltag.cn/tools/json）。
`;

export const TOOLS_HELP = `用法: tooltag tools [关键词] [--json]

不带关键词时列出全部工具；带关键词时按 slug、中英文标题、关键词做子串匹配。
`;

export const JSON_HELP = `用法: tooltag json <fmt|min|validate> [输入] [--indent 2|4|8]

  fmt       格式化输出
  min       压缩为单行
  validate  校验并输出类型；非法 JSON 以退出码 1 结束

[输入] 可以是文件路径、字面量内容、-（stdin），或省略并使用管道。
`;
