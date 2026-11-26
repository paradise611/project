"""测试夹具：使用独立的 SQLite 文件，避免污染演示数据。"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / "test_lingxi.db"
for suffix in ("", "-wal", "-shm"):
    p = Path(str(DB) + suffix)
    if p.exists():
        p.unlink()
os.environ["LINGXI_DB"] = str(DB)
os.environ["LINGXI_DATA_DIR"] = str(ROOT)
os.environ["LLM_MODE"] = "off"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import store  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def clean_db():
    store.init_db()
    store.reset_demo()
    yield
