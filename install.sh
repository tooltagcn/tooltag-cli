#!/bin/sh
# ToolTag CLI 安装脚本
#
#   curl -fsSL https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.sh | sh
#
# 环境变量:
#   VERSION        指定版本（默认取最新 Release）
#   TOOLTAG_HOME   安装根目录（默认 ~/.local/share/tooltag）
#   BIN_DIR        可执行文件目录（默认 ~/.local/bin）
set -eu

REPO="tooltagcn/tooltag-cli"
TOOLTAG_HOME="${TOOLTAG_HOME:-$HOME/.local/share/tooltag}"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"
VERSION="${VERSION:-}"

info() { printf '%s\n' "$*"; }
fail() { printf '错误: %s\n' "$*" >&2; exit 1; }

# —— 前置检查 ——
command -v node >/dev/null 2>&1 || fail "需要 Node.js 18+，请先安装：https://nodejs.org"
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "$NODE_MAJOR" -ge 18 ] || fail "需要 Node.js 18+，当前为 $(node -v)"
command -v curl >/dev/null 2>&1 || fail "需要 curl"
command -v tar >/dev/null 2>&1 || fail "需要 tar"

# —— 解析版本 ——
if [ -z "$VERSION" ]; then
  VERSION=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest" \
    | sed -e 's#.*/tag/##' -e 's#^v##')
  [ -n "$VERSION" ] || fail "无法解析最新版本，请用 VERSION=x.y.z 指定"
fi
VERSION="${VERSION#v}"
TAG="v$VERSION"
ASSET="tooltag-cli-$VERSION.tgz"
BASE="https://github.com/$REPO/releases/download/$TAG"

info "安装 @tooltag/cli $VERSION"

TMP=$(mktemp -d 2>/dev/null || mktemp -d -t tooltag)
trap 'rm -rf "$TMP"' EXIT INT TERM

curl -fsSL "$BASE/SHASUMS256.txt" -o "$TMP/SHASUMS256.txt" || fail "下载校验文件失败: $BASE/SHASUMS256.txt"
curl -fsSL "$BASE/$ASSET" -o "$TMP/$ASSET" || fail "下载安装包失败: $BASE/$ASSET"

# —— 校验 ——
EXPECTED=$(awk -v name="$ASSET" '$2 == name || $2 == "*"name { print $1 }' "$TMP/SHASUMS256.txt")
[ -n "$EXPECTED" ] || fail "校验文件中没有 $ASSET"
if command -v shasum >/dev/null 2>&1; then
  ACTUAL=$(shasum -a 256 "$TMP/$ASSET" | awk '{ print $1 }')
elif command -v sha256sum >/dev/null 2>&1; then
  ACTUAL=$(sha256sum "$TMP/$ASSET" | awk '{ print $1 }')
else
  ACTUAL=$(node -e 'const c=require("crypto"),f=require("fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync(process.argv[1])).digest("hex"))' "$TMP/$ASSET")
fi
[ "$EXPECTED" = "$ACTUAL" ] || fail "校验失败（期望 $EXPECTED，实际 $ACTUAL）"

# —— 解压安装 ——
rm -rf "$TOOLTAG_HOME/$VERSION"
mkdir -p "$TOOLTAG_HOME/$VERSION" "$BIN_DIR"
tar -xzf "$TMP/$ASSET" -C "$TOOLTAG_HOME/$VERSION"
ln -sfn "$TOOLTAG_HOME/$VERSION" "$TOOLTAG_HOME/current"

# —— 写入可执行入口 ——
cat > "$BIN_DIR/tooltag" <<EOF
#!/bin/sh
exec node "$TOOLTAG_HOME/current/package/dist/cli.js" "\$@"
EOF
chmod 755 "$BIN_DIR/tooltag"

info "已安装到 $TOOLTAG_HOME/$VERSION"
info "可执行文件: $BIN_DIR/tooltag"

case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *)
    info ""
    info "注意: $BIN_DIR 不在 PATH 中，请把下面一行加入 shell 配置："
    info "  export PATH=\"$BIN_DIR:\$PATH\""
    ;;
esac

"$BIN_DIR/tooltag" --version >/dev/null 2>&1 && info "验证通过: tooltag $("$BIN_DIR/tooltag" --version)"
