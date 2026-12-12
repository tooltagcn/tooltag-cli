# ToolTag CLI 本地开发 / 部署
#
#   make run ARGS="show json ./a.json"   用源码直接跑，等同 tooltag
#   make build                           类型检查 + 编译 + 部署到本地
#   make deploy                          同上（build 的别名语义）
#   make test                            类型检查
#   make catalog                         从 ../tooltag-fe 重新生成 catalog.json
#   make clean

SHELL := /bin/sh

ARGS ?=
FE ?= ../tooltag-fe

VERSION := $(shell node -p "require('./package.json').version")
TARBALL := tooltag-cli-$(VERSION).tgz
DEPLOY_HOME ?= $(HOME)/.local/share/tooltag
BIN_DIR ?= $(HOME)/.local/bin

.DEFAULT_GOAL := help
.PHONY: help run compile test deploy build catalog clean

help:
	@echo '用法:'
	@echo '  make run ARGS="show json ./a.json"   用 tsx 直接跑源码（等同 tooltag）'
	@echo '  make build                           类型检查 + 编译 + 部署到本地'
	@echo '  make test                            类型检查'
	@echo '  make catalog                         重新生成 catalog.json'
	@echo '  make clean'
	@echo ''
	@echo "部署目录: $(DEPLOY_HOME)/$(VERSION) -> $(BIN_DIR)/tooltag"

node_modules: package.json
	@npm install
	@touch node_modules

run: node_modules
	@./node_modules/.bin/tsx src/cli.ts $(ARGS)

test: node_modules
	@npm run typecheck

compile: node_modules test
	@npm run build

deploy: compile
	@rm -rf .deploy && mkdir -p .deploy
	@npm pack --pack-destination .deploy >/dev/null
	@rm -rf "$(DEPLOY_HOME)/$(VERSION)"
	@mkdir -p "$(DEPLOY_HOME)/$(VERSION)" "$(BIN_DIR)"
	@tar -xzf ".deploy/$(TARBALL)" -C "$(DEPLOY_HOME)/$(VERSION)"
	@ln -sfn "$(DEPLOY_HOME)/$(VERSION)" "$(DEPLOY_HOME)/current"
	@printf '#!/bin/sh\nexec node "%s/current/package/dist/cli.js" "$$@"\n' "$(DEPLOY_HOME)" > "$(BIN_DIR)/tooltag"
	@chmod 755 "$(BIN_DIR)/tooltag"
	@rm -rf .deploy
	@echo "已部署 $(VERSION) -> $(BIN_DIR)/tooltag"

build: deploy

catalog: node_modules
	@npm run gen:catalog -- --fe "$(FE)"

clean:
	@rm -rf dist .deploy *.tgz
