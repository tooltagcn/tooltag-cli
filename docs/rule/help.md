---
title: 帮助系统规格（tooltag-cli）
description: tooltag-cli 帮助系统的层次结构、注册表字段、文案规范、搜索索引与新增能力检查清单；新增或修改任何能力前必读
scope: tooltag-cli
source:
  - tooltag-cli/src/commands/registry.ts
  - tooltag-cli/src/i18n/locales/zh-CN.json
  - tooltag-cli/src/i18n/locales/en.json
  - tooltag-cli/src/lib/help-render.ts
updated: 2026-12-12
status: verified
---

# 帮助系统规格（tooltag-cli）

本文件是 `tooltag-cli` 帮助系统的唯一规格。`AGENTS.md` 只负责指向这里，不得在此之外的任何地方再写一份规则。

## 1. 目标

帮助必须同时满足两类读者：

- **人**：在终端里能快速找到"我要做的事对应哪条命令"，再深入到一个命令的参数与示例。
- **AI**：能用 `--json` 拿到稳定结构化描述，用搜索快速定位，不依赖自然语言猜测。

判断标准：任何用户可用的能力，都能通过 `tooltag help` 在三次翻页内到达；任何帮助内容都能被机器断言。

## 2. 层次结构

```
tooltag help                      总览：按分类列出命令 + 一行摘要
tooltag help <command>            命令页：子命令、参数、选项、示例、说明
tooltag help <command> <sub>      子命令页：只讲这一个
tooltag help --all                全部命令页（给 AI / grep）
tooltag help --json [<command>]   结构化输出（给 AI）
tooltag help <其他文本>           解析不到命令时自动退化为搜索
tooltag --help / -h               等价于 tooltag help
```

搜索与解析是一个入口：**先精确匹配命令名，匹配不到再搜索**。搜索无结果时给出提示，而不是静默返回空。

## 3. 数据来源

帮助内容分三处存放，职责严格分离：

| 位置 | 内容 | 语言 |
|---|---|---|
| `src/commands/registry.ts` | 命令名、分类、i18n key、示例、子命令结构 | 语言无关 |
| `src/i18n/locales/zh-CN.json` | 中文文案：摘要、用法、参数、选项、说明、关键词 | 中文 |
| `src/i18n/locales/en.json` | 同上 | 英文 |

**禁止**在渲染器或命令实现里硬编码帮助文案。

### 3.1 注册表字段

```ts
interface RegistryEntry {
  name: string;              // 命令名，与 handlers 的 key 一致
  category: 'local' | 'visual' | 'meta';
  i18nKey: string;           // 如 'cmd.json'，对应 locales 下的节点
  subcommands?: { name: string; i18nKey: string }[];
}
```

示例（`examples`）放在 locales 里而不是注册表：中英文示例本来就不相同（`tooltag tools 正则` vs `tooltag tools regex`），放两处必然漂移。

### 3.2 文案字段

每个 `i18nKey` 节点必须包含：

```jsonc
{
  "summary": "一行摘要，≤ 40 字",
  "usage": "tooltag xxx <参数>",
  "args":    [{ "name": "输入", "desc": "……" }],
  "flags":   [{ "name": "--indent", "desc": "……" }],
  "notes":   ["补充说明，可省略"],
  "keywords": ["便于搜索的中英文关键词"],
  "examples": ["至少 2 条，必须真实可运行"]
}
```

`args` / `flags` / `notes` 可为空数组，但 key 必须存在（两种语言都要有）。

## 4. 语言

### 4.1 解析顺序

```
1. --lang zh|en（也接受 zh-CN / en-US）
2. TOOLTAG_LANG
3. Intl.DateTimeFormat().resolvedOptions().locale
4. LC_ALL → LC_MESSAGES → LANG
5. 兜底 en
```

映射规则：`zh*` → `zh-CN`，其余一律 `en`（`ja_JP`、`de_DE` 也是英文，属预期行为）。`--lang` 收到不支持的值直接报错，不静默降级。

### 4.2 范围

- **只有 help 走 i18n**。
- 其余所有运行时输出（错误信息、二进制提示、暂存提示、tools 列表表头）统一英文。
- `--json` 只输出**解析后的语言**；需要全量时分别用 `--lang zh --json` / `--lang en --json`。

## 5. 输出规范

### 5.1 纯文本

- 区块顺序固定：用法 → 参数 → 选项 → 示例 → 说明 → 子命令。
- 不使用 ANSI 颜色，保证重定向到文件 / 管道时内容不变。
- 摘要一行，不做首字母大写以外的装饰。
- 空区块不打印标题。

### 5.2 `--json`

```jsonc
{
  "name": "show",
  "category": "visual",
  "summary": "…",
  "usage": "…",
  "args": [{ "name": "…", "desc": "…" }],
  "flags": [{ "name": "…", "desc": "…" }],
  "examples": ["…"],
  "subcommands": [{ "name": "…", "summary": "…" }]
}
```

字段名稳定，不随语言变化；只有值是本地化文本。

## 6. 搜索

- 实现沿用前端侧边栏的 Fuse.js 配置：`threshold: 0.4`、`ignoreLocation: true`、`minMatchCharLength: 1`。
- 索引字段：`name`、`keywords`、`summary`、`usage`、参数名、选项名、示例文本。
- 索引范围：命令与其子命令。**不包含** 70 个网页工具（那是 `tooltag tools` 的职责，混在一起会让 `help json` 出现两个 json）。
- 结果展示：`名称  面包屑路径` + 摘要首行；无结果时提示可用 `--all`。

## 7. 文案规范

1. 摘要 ≤ 40 字，动词开头，不重复命令名。
2. 每个命令至少 2 个示例，覆盖「参数」与「管道」两种用法（不适用时说明原因）。
3. 示例只用 `test/data/` 下的真实文件，禁止 `/tmp`、`foo.json` 之类占位。
4. 参数名用尖括号 `<文件>`，可选参数用 `[输入]`，多选一用 `<a|b>`。
5. 不写"功能强大""轻松"这类营销词。
6. 中英文一一对应，英文不是逐字直译，而是同义的终端表述。

## 8. 新增能力检查清单

新增或修改任何能力，必须全部完成：

- [ ] `registry.ts` 增加/更新条目（含 ≥2 条示例）
- [ ] `zh-CN.json` 与 `en.json` 同时补齐字段
- [ ] `src/commands/handlers.ts` 注册处理函数
- [ ] 运行时输出使用英文
- [ ] `make test` 通过（含帮助一致性检查）
- [ ] README 功能表同步
- [ ] 若涉及新的输出格式或协议，更新本文件

## 9. 机械保证（`make test`）

`scripts/check-help.ts` 断言以下不变量，任一失败即构建失败：

1. 注册表命令名集合 == `handlers` 的 key 集合（不允许有命令没帮助，或有帮助没实现）
2. 每个条目的 `i18nKey` 在中英文里都存在
3. `zh-CN.json` 与 `en.json` 的 key 集合完全一致
4. 每个命令的 `examples.length >= 2`
5. 每个条目必需的文案字段齐全（`summary` / `usage` / `args` / `flags` / `keywords`）
6. 子命令的 `i18nKey` 同样满足上述约束

## 10. 禁止项

- 没有帮助页的命令
- 只在报错信息里出现的用法说明
- 渲染器里的硬编码文案
- 示例使用不存在的文件或占位路径
- 中英文 key 不一致
- 用环境变量或隐藏开关才能开启的能力（必须出现在帮助里）
