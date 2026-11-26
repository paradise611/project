"""DeepSeek / OpenAI 兼容大模型适配层。

三种用途，彼此隔离：
1. route：低置信度口语 → 标准指令（只做改写，不执行）；
2. answer：开放式问答/解释/建议（不碰工具）；
3. translate：翻译（只返回译文）。

模型没有工具调用权限；所有手机动作仍由规则解析 + 白名单工具 + 风险策略完成。
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any

import httpx

from ..config import LLM_API_KEY, LLM_BASE_URL, LLM_MODEL, LLM_MODE, LLM_TIMEOUT, TZ
from .lexicon import INTENTS


def available() -> bool:
    return bool(LLM_API_KEY) and LLM_MODE != "off"


def status() -> dict[str, Any]:
    return {
        "configured": bool(LLM_API_KEY),
        "mode": LLM_MODE,
        "model": LLM_MODEL,
        "base_url": LLM_BASE_URL,
        "active": available(),
        "capabilities": ["intent_route", "open_qa", "translate"] if available() else [],
    }


def _post(payload: dict[str, Any], timeout: float | None = None) -> dict[str, Any] | None:
    if not available():
        return None
    try:
        with httpx.Client(timeout=timeout or LLM_TIMEOUT) as client:
            resp = client.post(
                f"{LLM_BASE_URL}/chat/completions",
                headers={
                    "Authorization": f"Bearer {LLM_API_KEY}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()
            return resp.json()
    except Exception:
        return None


def _content(data: dict[str, Any]) -> str:
    try:
        return str(data["choices"][0]["message"]["content"]).strip()
    except (KeyError, IndexError, TypeError):
        return ""


# ---------------------------------------------------------------------------
# 1) 意图路由：把口语改写成规则引擎能解析的标准指令
# ---------------------------------------------------------------------------
def _route_prompt(text: str) -> list[dict[str, str]]:
    catalog = "\n".join(
        f"- {key}（{meta['label']}）：{meta['desc']} 例：{' / '.join(meta['examples'][:2])}"
        for key, meta in INTENTS.items() if key not in ("unknown",)
    )
    system = (
        "你是中文手机助手的意图路由器。只输出 JSON，不要输出解释。\n"
        "任务：把用户口语改写为一条标准中文指令，并选择意图。\n"
        "可用意图：\n" + catalog + "\n"
        "输出格式：{\"intent\":\"意图 key\",\"normalized\":\"标准中文指令\",\"confidence\":0到1的小数}\n"
        "规则：不编造用户没说的联系人、时间、地址、商品；无法判断时 intent 用 unknown，normalized 保留原句。\n"
        "涉及转账、密码、医疗诊断时 intent 用 blocked。\n"
        "只做指令改写，不要回答问题，不要闲聊。"
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": text},
    ]


def route(text: str) -> dict[str, Any] | None:
    if not available():
        return None
    data = _post({
        "model": LLM_MODEL,
        "messages": _route_prompt(text),
        "temperature": 0,
        "max_tokens": 200,
        "response_format": {"type": "json_object"},
    })
    if not data:
        return {"error": "LLM 请求失败"}
    try:
        raw = re.sub(r"^```(?:json)?|```$", "", _content(data), flags=re.M).strip()
        parsed = json.loads(raw)
        intent = str(parsed.get("intent", "unknown"))
        if intent not in INTENTS:
            intent = "unknown"
        normalized = str(parsed.get("normalized") or text)[:120]
        try:
            confidence = max(0.0, min(1.0, float(parsed.get("confidence", 0.6))))
        except (TypeError, ValueError):
            confidence = 0.6
        return {"intent": intent, "normalized": normalized, "confidence": confidence}
    except Exception as exc:
        return {"error": f"LLM 返回格式异常：{type(exc).__name__}"}


# ---------------------------------------------------------------------------
# 2) 开放式问答：不执行任何动作
# ---------------------------------------------------------------------------
def answer(text: str, history: list[dict[str, str]] | None = None) -> dict[str, Any] | None:
    if not available():
        return None
    now = datetime.now(TZ)
    system = (
        "你是“灵犀”，一个中文手机助手。请用简洁、自然的中文回答，通常 2—5 句，先直接回答，必要时再给一步可执行建议。\n"
        f"当前时间：{now.strftime('%Y年%m月%d日 %H:%M')}（东八区）。\n"
        "你可以回答常识、解释概念、给生活建议、写作润色、翻译；但你无法实时上网、无法查询天气/订单/余额/新闻，"
        "不要编造实时数据，也不要假装已经执行了手机操作。\n"
        "如果用户要打电话、发短信、点外卖、设提醒、打车、导航，请提示他用一句话指令，例如"
        "“给妈妈打电话”“明天下午三点提醒我开会”“点一份牛肉面”。\n"
        "不要提供医疗诊断、转账、违法或侵犯隐私的建议；紧急情况建议拨打 120/110。\n"
        "不要提及底层模型或供应商，以“灵犀”的身份回答。不要使用 Markdown 表格。"
    )
    messages: list[dict[str, str]] = [{"role": "system", "content": system}]
    for item in (history or [])[-6:]:
        role = item.get("role")
        content = str(item.get("content", ""))[:600]
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": text[:1200]})
    data = _post({
        "model": LLM_MODEL,
        "messages": messages,
        "temperature": 0.35,
        "max_tokens": 700,
    })
    if not data:
        return None
    reply = _content(data)
    if not reply:
        return None
    return {"reply": reply[:1200], "model": data.get("model", LLM_MODEL)}


# ---------------------------------------------------------------------------
# 3) 翻译
# ---------------------------------------------------------------------------
def translate(text: str, target_name: str) -> str | None:
    if not available():
        return None
    data = _post({
        "model": LLM_MODEL,
        "messages": [
            {"role": "system", "content": "你是专业翻译。只输出译文，不要解释、不要加引号、不要Markdown。"},
            {"role": "user", "content": f"把下面内容翻译成{target_name}：\n{text}"},
        ],
        "temperature": 0,
        "max_tokens": 500,
    })
    if not data:
        return None
    translated = _content(data).strip().strip('"').strip("“”")
    return translated[:800] or None
