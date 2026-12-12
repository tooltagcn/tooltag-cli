# tooltag-cli AI 协作指南

本文件是 `tooltag-cli` 的 AI 协作前置约定。

## 必读

> **新增或修改任何命令、参数、子命令、输出格式之前，必须先阅读并遵循 [`docs/rule/help.md`](./docs/rule/help.md)。**

`help.md` 定义了帮助系统的层次结构、注册表字段、文案规范、搜索索引与检查清单。任何"能给用户用"的能力，如果没在注册表里登记、没有可运行示例、`make test` 检查不过，就不算完成。

## 关键约定

- **帮助是唯一入口**：不允许存在没有帮助页的命令，也不允许只在报错里出现用法。帮助内容由 `src/commands/registry.ts` + `src/i18n/locales/*.json` 驱动，不手写散落字符串。
- **help 跟随系统语言**（中文 / 英文），其余所有运行时输出（错误、提示）统一英文。
- **示例必须可运行**，数据来自 `test/data/`，禁止使用 `/tmp` 路径或编造数据。
- **命令与文档同步**：改命令必须同一个提交里改注册表与文案，README 功能表随之更新。

## 常用命令

```bash
make run ARGS="help"        # 源码直跑
make test                   # 类型检查 + 帮助系统一致性检查
make build                  # 编译并部署到 ~/.local/bin/tooltag
make catalog                # 从 ../tooltag-fe 重新生成 catalog.json
```
