# tooltag-cli

常用命令行工具集：在终端里做 JSON 格式化、文件对比、编码 / 摘要 / 时间戳转换；
需要图形界面看结果时，用 `tooltag show` 把**本机**数据交给 ToolTag 网页工具打开。

**数据不出本机**：`show` 不经任何服务端，`tooltag.cn` 只负责渲染页面。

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

先看总览：

```bash
tooltag help
```

再看某个命令的细节：

```bash
tooltag help show
tooltag json --help          # 任意子命令都支持 --help
```

### 几个例子

```bash
# JSON 格式化：文件、stdin、缩进
tooltag json fmt test/data/test_json.json --indent 4
cat test/data/test_json.json | tooltag json fmt
tooltag json min test/data/test_json.json

# 校验（非法 JSON 以退出码 1 结束，可以写进脚本）
tooltag json validate test/data/test_json.json

# 两个文件逐行对比
tooltag diff a.json b.json

# 编码、摘要、时间戳
echo -n 'hello' | tooltag b64 enc
echo 'aGVsbG8=' | tooltag b64 dec
tooltag hash sha256 test/data/test_json.json
tooltag ts 1765500000

# 打开可视化：把本机数据交给网页工具
tooltag show json test/data/test_json.json
cat test/data/test_json.json | tooltag show json
tooltag show diff            # 不带数据，只打开空白工具页

# 找工具
tooltag tools 正则
tooltag tools --json
```

管道贯穿所有本地命令，数据只写 stdout，提示与错误只写 stderr。

## 目前支持的功能

### 本地工具

| 命令 | 说明 |
|---|---|
| `tooltag json fmt [文件\|-] [--indent 2\|4\|8]` | 格式化 JSON（默认缩进 2） |
| `tooltag json min [文件\|-]` | 压缩为单行 |
| `tooltag json validate [文件\|-]` | 校验并输出类型 |
| `tooltag diff <文件A> <文件B>` | 逐行差异，`- ` / `+ ` / 空格前缀 |
| `tooltag b64 enc\|dec [文件\|-]` | Base64 编解码 |
| `tooltag url enc\|dec [文件\|-]` | URL 百分号编解码 |
| `tooltag hash md5\|sha1\|sha256\|sha512 [文件\|-]` | 摘要，输出 hex |
| `tooltag ts [时间戳\|ISO8601]` | 时间互转；不带参数输出当前时间 |

### 可视化（打开 ToolTag 网页工具）

| 命令 | 说明 |
|---|---|
| `tooltag show <工具\|URL> [输入]` | 用本机数据打开工具页面 |
| `tooltag tools [关键词] [--json]` | 列出 / 搜索全部 70 个工具 |

工具地址三种写法等价：`json`、`/tools/json`、`https://tooltag.cn/tools/json`。

`show` 的输入来源优先级：

1. `--file <路径>` — 强制读文件
2. `-` — 读 stdin
3. 位置参数是已存在的文件 — 读该文件
4. 位置参数不是文件 — 当作字面量内容
5. 无位置参数且 stdin 是管道 — 读 stdin
6. 无位置参数且 stdin 是终端 — 打开空白工具页

其它选项：

| 选项 | 作用 |
|---|---|
| `--print-url` | 把最终 URL 打到 stdout（默认不输出） |
| `--no-open` | 只组装 URL，不打开浏览器 |
| `--force` | 跳过工具 slug 校验，直接按路径打开 |
| `--browser <名>` | 指定浏览器，等价于 `BROWSER` 环境变量 |
| 其它 `--flag` | 作为工具选项一并传递，会在 stderr 提示 |

## 数据如何到页面（不出本机）

网页工具通过链接片段（`#` 之后的部分）接收内容，**片段不会发送到服务器**，不会进 nginx 日志，也没有任何上传接口。

| 压缩后长度 | 方式 | 说明 |
|---|---|---|
| ≤ 1800 | `#data=<载荷>` | 舒适区，链接可在聊天工具中正常转发 |
| 1801–8000 | `#data=<载荷>` | 可用，会在 stderr 提示 |
| > 8000 | `#file=<路径>` | 载荷写入本机临时文件，页面提示你选择该文件 |

暂存文件放在系统临时目录的 `tooltag/` 下，**2 小时后**在下次运行 CLI 时清理。
载荷是 `lz-string` 压缩的内容本身，与网页端自己的分享链接格式一致；只有传入工具选项时才会多包一层 `{"__tt":1,...}` 信封（旧前端不受影响）。

## 测试数据

`test/data/test_json.json` 覆盖了常见 JSON 形态（嵌套、数组、Unicode、转义、null、超大整数），可直接用于验证上述命令：

```bash
tooltag json validate test/data/test_json.json
tooltag show json test/data/test_json.json
```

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
make run ARGS="json fmt test/data/test_json.json"    # 源码直跑，等同 tooltag
make test                 # 类型检查
make build                # 类型检查 + 编译 + 部署到 ~/.local/bin/tooltag
make clean
```

`make build` 的部署布局与 `install.sh` 一致（`~/.local/share/tooltag/<version>` + `current` 软链 + `~/.local/bin/tooltag`），可用 `DEPLOY_HOME` / `BIN_DIR` 覆盖。

工具目录 `catalog.json` 由 `scripts/gen-catalog.mjs` 从 `tooltag-fe` 生成并提交，运行时零网络、零跨仓库依赖：

```bash
make catalog              # 等价于 npm run gen:catalog -- --fe ../tooltag-fe
```

## 发布

打 tag 触发 `.github/workflows/release.yml`：构建 → `npm pack` → 生成 `SHASUMS256.txt` → 附到 GitHub Release。安装脚本只从 Release 下载，不依赖 npm 仓库。

## 许可

MIT
