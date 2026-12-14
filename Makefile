# ToolTag CLI 本地开发 / 部署
#
#   make run ARGS="show json ./a.json"   用源码直接跑，等同 tooltag
#   make build                           类型检查 + 编译 + 部署到本地
#   make deploy                          同上（build 的别名语义）
#   make test                            类型检查
#   make catalog                         从 ../tooltag-fe 重新生成 catalog.json
#   make tag [BUMP=patch|minor|major]    递增版本号并提交、打 tag、推送发布
#   make clean

SHELL := /bin/sh

ARGS ?=
FE ?= ../tooltag-fe

PKG_VERSION := $(shell node -p "require('./package.json').version")
TARBALL := tooltag-cli-$(PKG_VERSION).tgz
DEPLOY_HOME ?= $(HOME)/.local/share/tooltag
BIN_DIR ?= $(HOME)/.local/bin

# 版本自增策略：patch（默认）| minor | major；也可用 make tag VERSION=0.2.0 指定版本
BUMP ?= patch
VERSION ?=
BUMP_VERSION_JS = const fs=require("fs");const v=process.env.VERSION;for(const f of ["package.json","package-lock.json"]){const j=JSON.parse(fs.readFileSync(f,"utf8"));j.version=v;if(f==="package-lock.json"&&j.packages&&j.packages[""])j.packages[""].version=v;fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n");}

.DEFAULT_GOAL := help
.PHONY: help run compile test deploy build catalog tag clean

help:
	@echo '用法:'
	@echo '  make run ARGS="show json ./a.json"   用 tsx 直接跑源码（等同 tooltag）'
	@echo '  make build                           类型检查 + 编译 + 部署到本地'
	@echo '  make test                            类型检查'
	@echo '  make catalog                         重新生成 catalog.json'
	@echo '  make tag [BUMP=minor] [VERSION=x.y.z] 递增版本号、打 tag 并推送'
	@echo '  make clean'
	@echo ''
	@echo "部署目录: $(DEPLOY_HOME)/$(PKG_VERSION) -> $(BIN_DIR)/tooltag"

node_modules: package.json
	@npm install
	@touch node_modules

run: node_modules
	@./node_modules/.bin/tsx src/cli.ts $(ARGS)

test: node_modules
	@npm test

compile: node_modules test
	@npm run build

deploy: compile
	@rm -rf .deploy && mkdir -p .deploy
	@npm pack --pack-destination .deploy >/dev/null
	@rm -rf "$(DEPLOY_HOME)/$(PKG_VERSION)"
	@mkdir -p "$(DEPLOY_HOME)/$(PKG_VERSION)" "$(BIN_DIR)"
	@tar -xzf ".deploy/$(TARBALL)" -C "$(DEPLOY_HOME)/$(PKG_VERSION)"
	@ln -sfn "$(DEPLOY_HOME)/$(PKG_VERSION)" "$(DEPLOY_HOME)/current"
	@printf '#!/bin/sh\nexec node "%s/current/package/dist/cli.js" "$$@"\n' "$(DEPLOY_HOME)" > "$(BIN_DIR)/tooltag"
	@chmod 755 "$(BIN_DIR)/tooltag"
	@rm -rf .deploy
	@echo "已部署 $(PKG_VERSION) -> $(BIN_DIR)/tooltag"

build: deploy

catalog: node_modules
	@npm run gen:catalog -- --fe "$(FE)"

# 递增版本号 -> 同步 package.json / package-lock.json -> 提交版本变更 -> 打 tag -> 推送 commit 与 tag（触发 CI 发布）
tag:
	@git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "✗ 当前目录不是 git 仓库"; exit 1; }
	@if [ -n "$$(git status --porcelain)" ]; then echo "✗ 工作区存在未提交的改动，请先提交或 stash"; exit 1; fi
	@if [ -n "$(VERSION)" ]; then \
	  next="v$$(printf '%s' "$(VERSION)" | sed 's/^v//')"; \
	else \
	  latest=$$(git tag --list 'v*' --sort=-v:refname | head -n1); \
	  [ -n "$$latest" ] || latest="v0.0.0"; \
	  base=$${latest#v}; \
	  major=$$(echo "$$base" | cut -d. -f1); \
	  minor=$$(echo "$$base" | cut -d. -f2); \
	  patch=$$(echo "$$base" | cut -d. -f3); \
	  case "$(BUMP)" in \
	    major) major=$$((major + 1)); minor=0; patch=0 ;; \
	    minor) minor=$$((minor + 1)); patch=0 ;; \
	    patch) patch=$$((patch + 1)) ;; \
	    *) echo "✗ 未知 BUMP=$(BUMP)，可用 patch | minor | major"; exit 1 ;; \
	  esac; \
	  next="v$$major.$$minor.$$patch"; \
	fi; \
	if ! printf '%s' "$$next" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$$'; then \
	  echo "✗ 版本号格式无效: $$next（示例 VERSION=0.2.0）"; exit 1; \
	fi; \
	if git rev-parse -q --verify "refs/tags/$$next" >/dev/null; then echo "✗ tag $$next 已存在"; exit 1; fi; \
	echo "→ 目标版本: $$next"; \
	VERSION="$${next#v}" node -e '$(BUMP_VERSION_JS)' || exit 1; \
	git add package.json package-lock.json && \
	git commit -m "chore(release): $$next" && \
	git tag -a "$$next" -m "$$next" && \
	git push origin HEAD && \
	git push origin "$$next" && \
	echo "✓ 已推送 $$next，CI 将自动打包并发布 Release"

clean:
	@rm -rf dist .deploy *.tgz
