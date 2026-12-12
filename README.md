# tooltag-cli

用本地数据打开 [ToolTag](https://tooltag.cn) 在线工具，外加一组可管道使用的本地文本工具。

```bash
tooltag show json ./data.json     # 把本地 JSON 直接送进在线 JSON 工具
cat data.json | tooltag show json
tooltag show diff                 # 打开一个空白工具页
cat a.json | tooltag json fmt --indent 4
```

## 环境要求

- Node.js **18 或更高**（`node -v` 检查）

## 安装

macOS / Linux：

```bash
curl -fsSL https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.sh | sh
```

Windows（PowerShell）：

```powershell
irm https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.ps1 | iex
```

安装脚本会：检查 Node 版本 → 下载对应 Release → 校验 SHA-256 → 解压到用户目录 → 建立 `tooltag` 入口。

| 平台 | 安装位置 | 入口 |
|---|---|---|
| macOS / Linux | `~/.local/share/tooltag/<version>` | `~/.local/bin/tooltag` |
| Windows | `%LOCALAPPDATA%\Programs\tooltag\<version>` | `tooltag.cmd`（并写入用户 PATH） |

指定版本：`VERSION=0.1.0`。卸载：`uninstall.sh`。

## 命令

### 网页工具

```bash
tooltag show <工具|URL> [输入] [--file <路径>] [--print-url] [--no-open]
tooltag tools [关键词] [--json]
```

`show` 的输入来源优先级：

1. `--file <路径>` — 强制读文件
2. `-` — 读 stdin
3. 位置参数是已存在的文件 — 读该文件
4. 位置参数不是文件 — 当作字面量内容
5. 无位置参数且 stdin 是管道 — 读 stdin
6. 无位置参数且 stdin 是终端 — 打开空白工具页

工具地址既可以用 slug，也可以用完整 URL：`json`、`/tools/json`、`https://tooltag.cn/tools/json` 三者等价。

未知 flag 会透传给工具，放进信封的 `options`：

```bash
tooltag show json ./data.json --path '$.items[0]'
```

### 本地工具

| 命令 | 说明 |
|---|---|
| `tooltag json fmt [文件\|-] [--indent 2\|4\|8]` | 格式化 JSON |
| `tooltag json min [文件\|-]` | 压缩 JSON |
| `tooltag json validate [文件\|-]` | 校验并输出类型 |
| `tooltag b64 enc\|dec [文件\|-]` | Base64 编解码 |
| `tooltag url enc\|dec [文件\|-]` | URL 百分号编解码 |
| `tooltag hash md5\|sha1\|sha256\|sha512 [文件\|-]` | 摘要 |
| `tooltag ts [时间戳\|ISO8601]` | 时间互转；不带参数输出当前时间 |
| `tooltag diff <文件A> <文件B>` | 逐行差异 |

数据只写 stdout，提示与错误只写 stderr，退出码见下。

## 数据如何送到页面

ToolTag 前端支持两种「带内容打开」的链接，CLI 与其共用同一套协议：

| 压缩后长度 | 方式 | 说明 |
|---|---|---|
| ≤ 1800 | `#data=<载荷>` | 舒适区，可在聊天工具中正常转发 |
| 1801–8000 | `#data=<载荷>` | 可用，但会在 stderr 提示 |
| > 8000 | `#file=<路径>` | 载荷写入暂存文件，页面提示你选择该文件 |

载荷是 `lz-string` 压缩的内容本身，与网页端自己的分享链接格式完全一致（旧前端可直接识别）：

```json
"{ \"a\": 1 }"
```

只有传入工具选项（`--path` 等）时才包一层信封，此时需要新版前端解包：

```json
{ "__tt": 1, "input": "……", "options": { "path": "$.items[0]" } }
```

> 信封没有 `__tt` 时前端按旧格式处理，因此历史分享链接与不带选项的链接都不受影响。

大文件走**本地文件加载**：内容不会上传到任何服务端。CLI 把载荷写到系统临时目录下的 `tooltag/`，页面打开后按提示用文件选择器载入。暂存文件会在**下次运行 CLI 时**清理（超过 2 小时的文件），不会常驻。

## 退出码

| 码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | 用法错误（未知命令、未知工具、非法 JSON） |
| 2 | 数据无法送达页面（文件不可读、暂存写入失败） |
| 3 | 打开浏览器失败 |

## 环境变量

| 变量 | 作用 |
|---|---|
| `TOOLTAG_BASE_URL` | 覆盖站点 origin，默认 `https://tooltag.cn`。仅用于开发时验证前端改动 |
| `BROWSER` | 指定浏览器可执行文件 |

## 开发

```bash
make                      # 列出所有目标
make run ARGS="show json ./data.json"    # 源码直跑，等同 tooltag
make run ARGS="--version"
cat data.json | make run ARGS="json fmt --indent 4"
make test                 # 类型检查
make build                # 类型检查 + 编译 + 部署到 ~/.local/bin/tooltag
make clean
```

`make build` 的部署布局与 `install.sh` 完全一致（`~/.local/share/tooltag/<version>` + `current` 软链 + `~/.local/bin/tooltag`），可用 `DEPLOY_HOME` / `BIN_DIR` 覆盖。

### 工具目录

`catalog.json` 由 `scripts/gen-catalog.mjs` 从 `tooltag-fe` 仓库生成，产物**提交进本仓库**，运行时零网络、零跨仓库依赖：

```bash
npm run gen:catalog -- --fe ../tooltag-fe
```

工具增删后重新生成并提交即可。前端仓库不在同级目录时用 `--fe` 指定路径。

### 发布

打 tag 触发 `.github/workflows/release.yml`：构建 → `npm pack` → 生成 `SHASUMS256.txt` → 附到 GitHub Release。安装脚本只从 Release 下载，不依赖 npm 仓库。

## 许可

MIT
