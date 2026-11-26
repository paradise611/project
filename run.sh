#!/usr/bin/env bash
# 灵犀手机助手 —— macOS/Linux 一键启动（只需要 Python 3.10+）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo ""
echo "  灵犀手机助手 · 一键启动"
echo ""

if ! command -v python3 >/dev/null 2>&1; then
  echo "没有找到 python3，请先安装 Python 3.10+：https://www.python.org/downloads/"
  exit 1
fi

if [ -d "$ROOT/server/.deps" ]; then
  export PYTHONPATH="$ROOT/server/.deps:$ROOT/server"
else
  export PYTHONPATH="$ROOT/server"
fi

if [ ! -f server/.env ]; then
  cp server/.env.example server/.env
  echo "已生成 server/.env（默认无 Key、无访问密码）"
fi

if ! python3 -c "import fastapi, uvicorn" >/dev/null 2>&1; then
  echo "首次运行，正在安装后端依赖..."
  python3 -m pip install -r server/requirements.txt
fi

if [ ! -f web/dist/index.html ]; then
  echo "缺少 web/dist，请让项目负责人重新上传，或安装 Node 后执行：cd web && pnpm install && pnpm build"
  exit 1
fi

PORT="${PORT:-8000}"
export PYTHONIOENCODING=utf-8

echo ""
echo "启动成功后，用浏览器打开：http://127.0.0.1:$PORT"
echo "提示：AI 问答/翻译需要在 server/.env 里填写 DeepSeek Key；不填也能用规则功能。"
echo "按 Ctrl+C 停止。"
echo ""

cd server
python3 -m uvicorn app.main:app --host 127.0.0.1 --port "$PORT"
