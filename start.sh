#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT/server"
export PYTHONPATH="$ROOT/server${PYTHONPATH:+:$PYTHONPATH}"
export PYTHONIOENCODING=utf-8
PORT="${PORT:-8000}"
echo ""
echo "  灵犀手机助手 v2.0"
echo "  本机访问：http://127.0.0.1:$PORT"
echo "  手机访问：http://<电脑局域网IP>:$PORT（需同一 Wi-Fi）"
echo ""
python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
