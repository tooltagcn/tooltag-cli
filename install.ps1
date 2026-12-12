# ToolTag CLI 安装脚本（Windows / PowerShell）
#
#   irm https://raw.githubusercontent.com/tooltagcn/tooltag-cli/main/install.ps1 | iex
#
# 环境变量:
#   VERSION   指定版本（默认取最新 Release）
$ErrorActionPreference = 'Stop'

$Repo = 'tooltagcn/tooltag-cli'
$Version = $env:VERSION
$InstallRoot = Join-Path $env:LOCALAPPDATA 'Programs\tooltag'

function Fail($Message) {
  Write-Error $Message
  exit 1
}

# —— 前置检查 ——
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Fail "需要 Node.js 18+，请先安装：https://nodejs.org" }
$major = & node -p 'process.versions.node.split(".")[0]'
if ([int]$major -lt 18) { Fail "需要 Node.js 18+，当前为 $(& node -v)" }

# —— 解析版本 ——
if (-not $Version) {
  $resp = Invoke-WebRequest -Uri "https://github.com/$Repo/releases/latest" -MaximumRedirection 5 -UseBasicParsing
  $Version = ($resp.BaseResponse.RequestMessage.RequestUri.AbsoluteUri -split '/tag/')[-1]
  if (-not $Version) { Fail '无法解析最新版本，请设置环境变量 VERSION=x.y.z' }
}
$Version = $Version.TrimStart('v')
$Tag = "v$Version"
$Asset = "tooltag-cli-$Version.tgz"
$Base = "https://github.com/$Repo/releases/download/$Tag"

Write-Host "安装 @tooltag/cli $Version"

$Tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("tooltag-" + [System.Guid]::NewGuid())
New-Item -ItemType Directory -Path $Tmp | Out-Null

try {
  Invoke-WebRequest -Uri "$Base/SHASUMS256.txt" -OutFile (Join-Path $Tmp 'SHASUMS256.txt') -UseBasicParsing
  Invoke-WebRequest -Uri "$Base/$Asset" -OutFile (Join-Path $Tmp $Asset) -UseBasicParsing

  # —— 校验 ——
  $sums = Get-Content (Join-Path $Tmp 'SHASUMS256.txt')
  $line = $sums | Where-Object { $_ -match "\s\*?$([regex]::Escape($Asset))$" } | Select-Object -First 1
  if (-not $line) { Fail "校验文件中没有 $Asset" }
  $expected = ($line -split '\s+')[0]
  $actual = (Get-FileHash -Path (Join-Path $Tmp $Asset) -Algorithm SHA256).Hash.ToLower()
  if ($expected.ToLower() -ne $actual) { Fail "校验失败（期望 $expected，实际 $actual）" }

  # —— 解压安装 ——
  $target = Join-Path $InstallRoot $Version
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  New-Item -ItemType Directory -Path $target -Force | Out-Null
  tar -xzf (Join-Path $Tmp $Asset) -C $target
  if ($LASTEXITCODE -ne 0) { Fail '解压失败（需要 Windows 10 1803+ 自带的 tar）' }

  # —— 生成 shim ——
  $cli = Join-Path $target 'package\dist\cli.js'
  $shim = Join-Path $InstallRoot 'tooltag.cmd'
  Set-Content -Path $shim -Encoding ASCII -Value "@echo off`r`nnode `"$cli`" %*"

  # —— 写入用户级 PATH ——
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  $parts = @($userPath -split ';' | Where-Object { $_ -and $_.Trim() })
  if ($parts -notcontains $InstallRoot) {
    $newPath = (@($parts) + $InstallRoot) -join ';'
    [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
    Write-Host ''
    Write-Host "已把 $InstallRoot 加入用户 PATH，请重新打开终端后生效。"
  }

  Write-Host "已安装到 $target"
  Write-Host "可执行文件: $shim"
} finally {
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
