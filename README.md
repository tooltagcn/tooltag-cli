# tooltag-cli

常用命令行工具集：在终端里做 JSON 格式化、文件对比、编码 / 摘要 / 时间戳转换；
需要图形界面看结果时，用 `tooltag show` 把**本机**数据交给 ToolTag 网页工具打开。

**数据不出本机**：`show` 不经过任何服务端，`tooltag.cn` 只负责渲染页面；CLI 只会匿名拉取工具清单元数据（`--offline` 可关闭），不会上传用户内容。

## 安装

需要 Node.js **18 或更高**（`node -v` 检查）。

macOS / Linux：

```bash
curl -fsSL https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.sh | sh
```

Windows（PowerShell）：

```powershell
irm https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.ps1 | iex
```

安装脚本会检查 Node 版本、下载对应 Release、校验 SHA-256、解压到用户目录并建立 `tooltag` 入口：

| 平台 | 安装位置 | 入口 |
|---|---|---|
| macOS / Linux | `~/.local/share/tooltag/<version>` | `~/.local/bin/tooltag` |
| Windows | `%LOCALAPPDATA%\Programs\tooltag\<version>` | `tooltag.cmd`（写入用户 PATH） |

指定版本：`VERSION=0.1.0`。卸载：`uninstall.sh`。从源码开发见文末。

## 使用

### 先看帮助

```bash
$ tooltag help
tooltag — 常用命令行工具：本地处理 JSON / 文本，或把本机数据交给 ToolTag 可视化

用法: tooltag <command> [options]

命令
  本地工具
    json  格式化、压缩、校验 JSON
    diff  逐行对比两个文本文件
    b64   Base64 编解码
    url   URL 百分号编解码
    hash  计算 MD5 / SHA 摘要
    ts    Unix 时间戳与 ISO-8601 互转

  可视化（数据不出本机）
    show   用本机数据打开 ToolTag 网页工具
    tools  列出或搜索网页工具

  元命令
    help  查看帮助、搜索命令

退出码
  0  成功
  ...
```

逐层深入，任意层级都支持 `--help` / `-h`：

```bash
$ tooltag help show        # 命令页
$ tooltag help json fmt    # 子命令页
$ tooltag json fmt --help  # 同上
$ tooltag --help           # 总览
```

### 帮助的搜索、语言与机器可读输出

帮助是一个入口，不是只有总览：**命令名精确命中就打开页面，命中不到自动按关键词搜索**。

```bash
$ tooltag help 对比
匹配「对比」的帮助

  diff  逐行对比两个文本文件
```

| 用法 | 作用 |
|---|---|
| `tooltag help` | 总览 |
| `tooltag help <命令>` | 命令页 |
| `tooltag help <命令> <子命令>` | 子命令页 |
| `tooltag help <关键词>` | 搜索（命令名 / 摘要 / 参数 / 选项 / 示例） |
| `tooltag help --all` | 打印全部命令页 |
| `tooltag help --json` | 结构化输出，供脚本与 AI 使用 |
| `tooltag help --lang zh\|en` | 覆盖语言 |

帮助语言默认跟随系统（`zh*` → 中文，其余英文），可用 `--lang` 或 `TOOLTAG_LANG` 覆盖。其余所有运行时输出（错误、提示）统一英文。

### 输入怎么给

本地命令统一支持三种输入，优先级从高到低：

| 写法 | 含义 |
|---|---|
| `tooltag json fmt test/data/test_json.json` | 路径存在则读文件 |
| `tooltag json fmt '{"a":1}'` | 路径不存在则当作字面量内容 |
| `cat a.json \| tooltag json fmt` | 管道 |
| `... \| tooltag json fmt -` | `-` 显式指定 stdin |

下面的 demo 都给出「管道」和「参数」两种写法。示例数据都在 `test/data/` 下。

---

### `json` — 格式化 / 压缩 / 校验

格式化输出带缩进，`--indent` 支持 2 / 4 / 8，默认 2。

```bash
# 管道
$ cat test/data/test_json.json | tooltag json fmt --indent 2
{
  "name": "tooltag-cli-test",
  "version": "0.1.0",
  ...

# 参数（文件路径）
$ tooltag json fmt test/data/test_json.json --indent 4
{
    "name": "tooltag-cli-test",
    ...
```

压缩为单行：

```bash
$ cat test/data/test_json.json | tooltag json min
{"name":"tooltag-cli-test","version":"0.1.0",...}

$ tooltag json min test/data/test_json.json
{"name":"tooltag-cli-test","version":"0.1.0",...}
```

校验并输出类型；非法 JSON 以退出码 1 结束，可直接写进脚本：

```bash
$ tooltag json validate test/data/test_json.json
valid: object(15 keys)

$ echo '{"a":1}' | tooltag json validate
valid: object(1 keys)
```

---

### `diff` — 两个文件逐行对比

输出前缀与常见 diff 一致：`  ` 相同行、`- ` 只在 A 中、`+ ` 只在 B 中。

因为需要两个输入，只接受两个文件路径（管道只能提供一个来源）。

```bash
$ tooltag diff test/data/diff_before.json test/data/diff_after.json
  {
    "name": "order-service",
-   "version": "1.2.0",
-   "replicas": 2,
-   "env": ["prod"],
+   "version": "1.3.0",
+   "replicas": 3,
+   "env": ["prod", "canary"],
    "limits": {
-     "cpu": "500m",
+     "cpu": "750m",
      "memory": "512Mi"
    }
  }
```

---

### `b64` — Base64 编解码

```bash
# 管道
$ printf 'hello' | tooltag b64 enc
aGVsbG8=

$ printf 'aGVsbG8=' | tooltag b64 dec
hello

# 参数
$ tooltag b64 enc "hello"
aGVsbG8=

$ tooltag b64 dec "aGVsbG8="
hello
```

---

### `url` — URL 百分号编解码

```bash
# 管道
$ printf 'a=1&b=中文' | tooltag url enc
a%3D1%26b%3D%E4%B8%AD%E6%96%87

$ printf 'a%3D1%26b%3D%E4%B8%AD%E6%96%87' | tooltag url dec
a=1&b=中文

# 参数
$ tooltag url enc "a=1&b=中文"
a%3D1%26b%3D%E4%B8%AD%E6%96%87

$ tooltag url dec "a%3D1%26b%3D%E4%B8%AD%E6%96%87"
a=1&b=中文
```

---

### `hash` — 摘要（hex）

支持 `md5` / `sha1` / `sha256` / `sha512`。

```bash
# 管道
$ printf 'hello' | tooltag hash md5
5d41402abc4b2a76b9719d911017c592

$ cat test/data/test_json.json | tooltag hash sha256
1fc388e779c8eb5396e19ec2...

# 参数
$ tooltag hash md5 "hello"
5d41402abc4b2a76b9719d911017c592

$ tooltag hash sha256 test/data/test_json.json
1fc388e779c8eb5396e19ec2...
```

---

### `ts` — 时间戳互转

不带参数输出当前时间；数字输入自动识别秒 / 毫秒；ISO 字符串转时间戳。

```bash
$ tooltag ts
unix: 1797080589
ms:   1797080589740
iso:  2026-12-12T13:03:09.740Z

$ tooltag ts 1765500000
iso:  2025-12-12T00:40:00.000Z
unix: 1765500000

$ tooltag ts 2025-12-12T00:40:00.000Z
unix: 1765500000
ms:   1765500000000
```

---

### `show` — 用本机数据打开网页工具

数据通过链接片段传给页面，不发送到服务器。工具地址三种写法等价：`json`、`/tools/json`、`https://tooltag.cn/tools/json`。

```bash
# JSON：填充并打开
$ tooltag show json test/data/test_json.json

# 折线图：CSV 直接送进页面
$ tooltag show line-chart test/data/chart_series.csv

# 文本对比：两个文件一起送进页面
$ tooltag show diff test/data/diff_before.json test/data/diff_after.json

# JSON 结构化对比
$ tooltag show json-diff test/data/diff_before.json test/data/diff_after.json

# HTTP 请求：传入 URL 或 curl 命令（由页面解析后填入请求）
$ tooltag show http-client test/data/http_request.curl

# 一个来源可以是 stdin
$ cat test/data/diff_after.json | tooltag show diff test/data/diff_before.json -

# 管道
$ cat test/data/test_json.json | tooltag show json

# 字面量
$ tooltag show json '{"a":1}'

# 不带数据
$ tooltag show diff
```

`show` 只传文本内容：单输入工具传字符串，多字段工具按工具清单（`tool-manifest.json`）声明的字段映射为对象。表格类工具（折线图、数据分析等）接收 CSV / TSV 文本，列名由首行自动识别。

**输入协议由工具清单声明**：例如 `diff`、`json-diff` 声明为两个字段（`leftContent/rightContent`、`leftText/rightText`），在 slug 后写两个来源，`-` 表示 stdin；只给一个会直接报用法错误：

**二进制文件会被拦下并提示**：`.xlsx`、`.pdf`、图片等无法通过文本通道传输，CLI 不会发送垃圾数据，而是提示你在页面里手动上传：

```bash
$ tooltag show json report.xlsx
该文件是二进制（.xlsx），tooltag 只能传文本内容。
已打开工具页面，请在该页面里手动上传文件；表格类文件也可以先另存为 CSV。
```

同样的提示对本地命令生效（`tooltag json fmt report.xlsx` 会以退出码 2 结束），避免把二进制当文本读出一堆乱码。

常用选项：

| 选项 | 作用 |
|---|---|
| `--print-url` | 把最终 URL 打到 stdout（默认不输出） |
| `--no-open` | 只组装 URL，不打开浏览器 |
| `--force` | 跳过工具 slug 校验，直接按路径打开 |
| `--browser <名>` | 指定浏览器，等价于 `BROWSER` 环境变量 |
| `--refresh` | 忽略缓存 TTL，强制从远端刷新工具清单 |
| `--offline` | 不访问网络，仅使用本地缓存或内置目录 |
| 其它 `--flag` | 作为工具选项一并传递，会在 stderr 提示 |

---

### `tools` — 搜索工具

按 slug、中英文标题、关键词做子串匹配。

```bash
# 参数：关键词
$ tooltag tools 正则
regex  正则表达式测试  utility

# 无参数：列出全部
$ tooltag tools

# JSON 输出
$ tooltag tools json --json
[
  {
    "slug": "json",
    "category": "data-processing",
    ...
  }
]
```

`tooltag tools` 也支持 `--refresh`（强制刷新远端清单）与 `--offline`（禁用联网）。工具目录按以下优先级加载：

1. 远端 `tool-manifest.json`（默认 `https://tooltag.cn/tool-manifest.json`，带 ETag / 24h TTL / 2.5s 超时 / 严格校验）
2. 本地缓存（默认 `~/.cache/tooltag/manifest-<hash>.json`，允许使用过期缓存）
3. 随 CLI 发布的内置 `catalog.json`

远端只返回工具元数据，不包含任何用户数据；清单缺失或格式非法时自动回退。

---

## 目前支持的功能

| 命令 | 说明 |
|---|---|
| `tooltag json fmt [输入] [--indent 2\|4\|8]` | 格式化 JSON |
| `tooltag json min [输入]` | 压缩为单行 |
| `tooltag json validate [输入]` | 校验并输出类型 |
| `tooltag diff <文件A> <文件B>` | 逐行差异 |
| `tooltag b64 enc\|dec [输入]` | Base64 编解码 |
| `tooltag url enc\|dec [输入]` | URL 百分号编解码 |
| `tooltag hash md5\|sha1\|sha256\|sha512 [输入]` | 摘要 |
| `tooltag ts [时间戳\|ISO8601]` | 时间互转 |
| `tooltag show <工具\|URL> [输入]` | 打开 ToolTag 网页工具 |
| `tooltag tools [关键词] [--json]` | 列出 / 搜索 72 个工具 |
| `tooltag help [command]` | 帮助 |

`[输入]` 可以是文件路径、字面量内容、`-`（stdin），或省略并使用管道。

## 数据如何到页面（不出本机）

网页工具通过链接片段（`#` 之后的部分）接收内容，**片段不会发送到服务器**，不进 nginx 日志，也没有上传接口。

| 压缩后长度 | 方式 | 说明 |
|---|---|---|
| ≤ 1800 | `#data=<载荷>` | 舒适区，链接可在聊天工具中正常转发 |
| 1801–8000 | `#data=<载荷>` | 可用，会在 stderr 提示 |
| > 8000 | `#file=<路径>` | 载荷写入本机暂存文件，页面提示你选择该文件 |

暂存文件位于 `~/.tooltag-cli/` 下（Windows 为 `%USERPROFILE%\.tooltag-cli\`），便于在网页的文件选择器中找到；2 小时后在下次运行 CLI 时清理。
载荷是 `lz-string` 压缩的内容本身，与网页端分享链接格式一致；只有传入工具选项时才多包一层 `{"__tt":1,...}` 信封。

## 测试数据

`test/data/` 下的数据用于文档示例与手动验证：

| 文件 | 用途 |
|---|---|
| `test_json.json` | 通用 JSON 样本：嵌套、数组、Unicode、转义、null、超大整数 |
| `diff_before.json` / `diff_after.json` | 一组相近的部署配置，用于演示 `diff`、`show diff`、`show json-diff` |
| `chart_series.csv` | 六个月的下单量与营收，用于演示 `show line-chart` |
| `http_request.curl` | 一个示例 curl 命令，用于演示 `show http-client` |

```bash
tooltag json validate test/data/test_json.json
tooltag diff test/data/diff_before.json test/data/diff_after.json
tooltag show json test/data/test_json.json
```

## 退出码

| 码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | 用法错误（未知命令、未知工具、非法 JSON） |
| 2 | 数据无法送达页面（文件不可读、暂存写入失败） |
| 3 | 打开浏览器失败（URL 仍会打到 stdout，可手动打开或交给用户） |

## 环境变量

| 变量 | 作用 |
|---|---|
| `TOOLTAG_BASE_URL` | 覆盖站点 origin，默认 `https://tooltag.cn`。仅用于开发时验证前端改动 |
| `BROWSER` | 指定浏览器可执行文件 |
| `TOOLTAG_LANG` | 帮助语言：`zh` 或 `en`，默认跟随系统 |
| `TOOLTAG_OFFLINE` | 设为 `1` 时禁用远端工具清单请求，只用本地缓存 / 内置目录 |
| `TOOLTAG_MANIFEST_URL` | 覆盖远端工具清单地址（默认 `${TOOLTAG_BASE_URL}/tool-manifest.json`） |
| `TOOLTAG_CACHE_DIR` | 覆盖工具清单与版本检查本地缓存目录（默认 `~/.cache/tooltag`） |
| `TOOLTAG_NO_UPDATE_CHECK` | 设为 `1` 时禁用后台版本检查与升级提醒 |

### 升级提醒

CLI 启动时读取本地缓存（`~/.cache/tooltag/update-check.json`），发现 GitHub Release 有新版本就在 **stderr** 打印提示，stdout 与退出码不受影响；不会自动升级，需要重新执行安装脚本。缓存过期（24 小时）时会在后台子进程中请求 `releases/latest` 刷新，不阻塞当前命令；失败结果缓存 1 小时后再重试。设置 `TOOLTAG_NO_UPDATE_CHECK=1` 或 `TOOLTAG_OFFLINE=1` 可关闭检查与提醒。

## 开发

```bash
make                      # 列出所有目标
make run ARGS="json fmt test/data/test_json.json"    # 源码直跑，等同 tooltag
make test                 # 类型检查 + 帮助系统一致性检查
make build                # 类型检查 + 编译 + 部署到 ~/.local/bin/tooltag
make tag                  # 递增 patch 版本 -> 提交 -> 打 tag -> 推送（触发发布）
make tag BUMP=minor       # 递增 minor 版本（也支持 major）
make tag VERSION=0.2.0    # 指定版本号
make clean
```

**新增或修改任何能力前，先读 [`docs/rule/help.md`](./docs/rule/help.md)**：帮助内容由 `src/commands/registry.ts` 与 `src/i18n/locales/*.json` 驱动，`make test` 会断言「命令 ↔ 帮助 ↔ 中英文 key ↔ 示例」全部对齐，缺一项就构建失败。

`make build` 的部署布局与 `install.sh` 一致（`~/.local/share/tooltag/<version>` + `current` 软链 + `~/.local/bin/tooltag`），可用 `DEPLOY_HOME` / `BIN_DIR` 覆盖。

工具目录的唯一事实来源是 `tooltag-fe/public/tool-manifest.json`（由 `tooltag-fe` 的 `npm run manifest` 生成，随前端部署）。`catalog.json` 是打进 CLI 的内置兜底快照，由 `scripts/gen-catalog.mjs` 从该 manifest 生成并提交：

```bash
make catalog              # 等价于 npm run gen:catalog -- --fe ../tooltag-fe
```

运行时 `tools` / `show` 会优先加载远端 manifest 并写入本地缓存，失败时回退缓存与内置 `catalog.json`，因此 `tooltag-fe` 新增工具后无需等待 CLI 发版即可被发现；离线或 `--offline` 时仍可正常工作。

## 发布

打 tag 触发 `.github/workflows/release.yml`：构建 → `npm pack` → 生成 `SHASUMS256.txt` → 附到 GitHub Release。安装脚本只从 Release 下载，不依赖 npm 仓库。

日常发布直接运行 `make tag`（要求工作区干净）：读取最新 `v*` tag → 按 `BUMP`（默认 `patch`）递增或使用 `VERSION=x.y.z` → 同步 `package.json` 与 `package-lock.json` → 提交 `chore(release): vX.Y.Z` → 打附注 tag → 推送 `main` 与 tag。

## 许可

本项目代码采用 **MIT**。

打包产物 `dist/cli.js` 内联了两个第三方依赖，它们的许可证随发布包一并分发，详见 [`THIRD-PARTY-NOTICES.md`](./THIRD-PARTY-NOTICES.md)：

| 依赖 | 许可证 | 说明 |
|---|---|---|
| [lz-string](https://github.com/pieroxy/lz-string) | MIT | 链接载荷压缩，与网页端同库 |
| [fuse.js](https://github.com/krisk/Fuse) | Apache-2.0 | 帮助搜索，与前端侧边栏同配置 |

两者都是宽松许可证，允许商用与闭源分发；Apache-2.0 的附加义务仅限于保留版权声明、附带许可证副本，且 fuse.js 未提供 NOTICE 文件。本项目自身不因依赖 Apache-2.0 代码而需要开源。
