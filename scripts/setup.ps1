# 一键安装依赖并构建前端（Windows PowerShell）
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

Write-Host "== 1/3 安装 Python 依赖 ==" -ForegroundColor Cyan
python -m pip install -r (Join-Path $root "server\requirements.txt")

Write-Host "== 2/3 安装前端依赖 ==" -ForegroundColor Cyan
Push-Location (Join-Path $root "web")
pnpm install

Write-Host "== 3/3 构建 PWA ==" -ForegroundColor Cyan
pnpm build
Pop-Location

Write-Host ""
Write-Host "完成。运行 .\start.ps1 启动，浏览器打开 http://127.0.0.1:8000" -ForegroundColor Green
