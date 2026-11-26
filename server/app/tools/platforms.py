"""美团 / 淘宝闪购 / 饿了么 的平台交接（deep link）。

说明：
- 这里只负责“带上搜索词打开平台 App/网页”，真实选店、下单、支付都在平台内完成；
- 不使用账号密码、模拟点击、无障碍自动化，也不保存支付凭据；
- 真正的 API 下单需要平台商户/ISV 授权，见 docs/平台接入说明.md。
"""
from __future__ import annotations

from typing import Any
from urllib.parse import quote

PLATFORMS: dict[str, dict[str, Any]] = {
    "meituan": {
        "id": "meituan",
        "name": "美团",
        "app_scheme": "imeituan://www.meituan.com/search?keyword={q}",
        "web_url": "https://waimai.meituan.com/search?keyword={q}",
        "home": "https://waimai.meituan.com/",
        "api_status": "requires_merchant_or_isv",
        "requirements": [
            "美团开放平台/外卖开放平台的企业开发者或服务商（ISV）资质",
            "app_id、app_secret、签约类目与权限",
            "可用的测试门店/品牌授权，门店 ID 与菜品数据",
            "公网 HTTPS 回调地址、签名与验签配置",
            "平台审核通过的下单、退款、订单状态接口权限",
        ],
    },
    "taobao": {
        "id": "taobao",
        "name": "淘宝闪购",
        "app_scheme": "taobao://s.taobao.com/search?q={q}",
        "web_url": "https://s.taobao.com/search?q={q}",
        "home": "https://www.taobao.com/",
        "api_status": "requires_enterprise_open_platform",
        "requirements": [
            "淘宝开放平台企业开发者认证与已审核应用",
            "app_key、app_secret、类目/商品/交易权限",
            "闪购/小时达业务入驻与店铺授权",
            "订单、支付、退款接口的单独权限与合规审核",
            "公网 HTTPS 回调、签名、隐私政策与用户授权",
        ],
    },
    "eleme": {
        "id": "eleme",
        "name": "饿了么",
        "app_scheme": "eleme://search?keyword={q}",
        "web_url": "https://www.ele.me/",
        "home": "https://www.ele.me/",
        "api_status": "requires_merchant_or_isv",
        "requirements": [
            "饿了么开放平台/服务商资质",
            "app_id、app_secret、门店与类目授权",
            "公网 HTTPS 回调与订单接口权限",
        ],
    },
}

ALIASES = {
    "美团": "meituan", "美团外卖": "meituan", "小美": "meituan",
    "淘宝": "taobao", "淘宝闪购": "taobao", "闪购": "taobao",
    "饿了么": "eleme", "饿了": "eleme",
}


def detect(text: str) -> dict[str, Any] | None:
    for alias in sorted(ALIASES, key=len, reverse=True):
        if alias in text:
            return PLATFORMS[ALIASES[alias]]
    return None


def list_platforms() -> list[dict[str, Any]]:
    return [
        {
            "id": p["id"], "name": p["name"], "mode": "deeplink",
            "api_status": p["api_status"], "api_ready": False,
            "requirements": p["requirements"],
        }
        for p in PLATFORMS.values()
    ]


def handoff(platform_id: str, query: str, address: dict[str, Any] | None = None) -> dict[str, Any]:
    platform = PLATFORMS.get(platform_id) or PLATFORMS["meituan"]
    q = (query or "").strip()
    encoded = quote(q)
    if q:
        deep_link = platform["app_scheme"].format(q=encoded)
        web_url = platform["web_url"].format(q=encoded)
    else:
        deep_link = platform["app_scheme"].format(q="")
        web_url = platform["home"]
    return {
        "kind": "platform_handoff",
        "platform": platform["id"],
        "platform_name": platform["name"],
        "query": q,
        "address": address,
        "deep_link": deep_link,
        "web_url": web_url,
        "mode": "deeplink",
        "api_ready": False,
        "note": "深链只负责打开平台搜索/点单入口；真实选店、下单、支付在平台内完成，应用不接触支付凭据。",
    }
