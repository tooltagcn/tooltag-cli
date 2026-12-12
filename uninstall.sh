#!/bin/sh
# 卸载 ToolTag CLI
set -eu

TOOLTAG_HOME="${TOOLTAG_HOME:-$HOME/.local/share/tooltag}"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"

rm -f "$BIN_DIR/tooltag"
rm -rf "$TOOLTAG_HOME"
rm -rf "${TMPDIR:-/tmp}/tooltag"

printf '已移除 %s 与 %s/tooltag\n' "$TOOLTAG_HOME" "$BIN_DIR"
