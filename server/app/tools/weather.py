"""真实天气：Open-Meteo（免 API Key）。

- 城市名先走 Open-Meteo Geocoding；
- 再取指定日期的日最高/最低温、天气码、降水概率、最大风速；
- 今天的相对湿度取 current；
- 任何网络失败都返回 None，由对话层回退到带“演示数据”标记的卡片。
"""
from __future__ import annotations

from datetime import datetime
from typing import Any
from urllib.parse import urlencode

import httpx

from ..config import TZ

GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

_CITY_CACHE: dict[str, dict[str, Any] | None] = {}
_WEATHER_CACHE: dict[tuple[str, str], dict[str, Any]] = {}

WEATHER_CODES = {
    0: ("晴", "天气晴朗，适合出门"),
    1: ("多云", "云量较多，体感舒适"),
    2: ("多云", "多云，适合日常出行"),
    3: ("阴", "阴天，光线偏暗"),
    45: ("雾", "有雾，出行注意能见度"),
    48: ("雾", "有雾，注意交通安全"),
    51: ("小雨", "有毛毛雨，带把伞更稳妥"),
    53: ("小雨", "有小雨，记得带伞"),
    55: ("中雨", "雨势较明显，注意防雨"),
    56: ("冻雨", "有冻雨，注意路面湿滑"),
    57: ("冻雨", "有冻雨，尽量减少外出"),
    61: ("小雨", "有小雨，记得带伞"),
    63: ("中雨", "有中雨，出行注意防雨"),
    65: ("大雨", "雨势较大，减少户外活动"),
    66: ("冻雨", "有冻雨，注意保暖和路滑"),
    67: ("冻雨", "有冻雨，尽量减少外出"),
    71: ("小雪", "有小雪，注意保暖"),
    73: ("中雪", "有中雪，注意路滑"),
    75: ("大雪", "有大雪，减少户外活动"),
    77: ("米雪", "有米雪，注意保暖"),
    80: ("阵雨", "有阵雨，带伞更稳妥"),
    81: ("阵雨", "有阵雨，注意防雨"),
    82: ("强阵雨", "有强阵雨，减少户外活动"),
    85: ("阵雪", "有阵雪，注意保暖和路滑"),
    86: ("阵雪", "有阵雪，减少户外活动"),
    95: ("雷阵雨", "有雷阵雨，尽量避免户外活动"),
    96: ("雷阵雨", "有雷阵雨，注意安全"),
    99: ("雷阵雨", "有强雷阵雨，尽量留在室内"),
}


def _get(url: str, params: dict[str, Any], timeout: float = 8.0) -> httpx.Response | None:
    """带一次重试的 GET；部分网络环境下参数式请求会握手超时，重试改为完整 URL。"""
    for attempt in range(2):
        try:
            if attempt == 0:
                resp = httpx.get(url, params=params, timeout=timeout, follow_redirects=True)
            else:
                resp = httpx.get(f"{url}?{urlencode(params)}", timeout=timeout, follow_redirects=True)
            if resp.status_code == 200:
                return resp
        except Exception:
            continue
    return None


def geocode(city: str) -> dict[str, Any] | None:
    city = (city or "").strip()
    if not city:
        return None
    if city in _CITY_CACHE:
        return _CITY_CACHE[city]
    data = None
    for query in (city, city.replace("市", ""), city + "市"):
        resp = _get(GEO_URL, {"name": query, "count": 1, "language": "zh", "format": "json"})
        if resp:
            try:
                results = resp.json().get("results") or []
                if results:
                    item = results[0]
                    data = {
                        "name": item.get("name") or city,
                        "latitude": item["latitude"],
                        "longitude": item["longitude"],
                        "country": item.get("country", ""),
                    }
                    break
            except Exception:
                continue
    _CITY_CACHE[city] = data
    return data


def _label(date_iso: str, now: datetime) -> str:
    try:
        target = datetime.fromisoformat(date_iso).date()
        delta = (target - now.date()).days
        return {0: "今天", 1: "明天", 2: "后天", 3: "大后天"}.get(
            delta, f"{target.month}月{target.day}日"
        )
    except ValueError:
        return date_iso


def get_weather(city: str, date_iso: str) -> dict[str, Any] | None:
    key = (city, date_iso)
    if key in _WEATHER_CACHE:
        return _WEATHER_CACHE[key]

    location = geocode(city)
    if not location:
        return None

    params = {
        "latitude": location["latitude"],
        "longitude": location["longitude"],
        "daily": "temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,wind_speed_10m_max",
        "current": "relative_humidity_2m",
        "timezone": "Asia/Shanghai",
        "start_date": date_iso,
        "end_date": date_iso,
    }
    resp = _get(FORECAST_URL, params, timeout=12)
    if not resp:
        return None
    try:
        payload = resp.json()
        daily = payload.get("daily") or {}
        idx = 0
        code = int((daily.get("weather_code") or [0])[idx])
        low = round(float((daily.get("temperature_2m_min") or [0])[idx]))
        high = round(float((daily.get("temperature_2m_max") or [0])[idx]))
        precip = (daily.get("precipitation_probability_max") or [None])[idx]
        wind = (daily.get("wind_speed_10m_max") or [0])[idx]
    except (ValueError, TypeError, IndexError, KeyError):
        return None

    condition, tip = WEATHER_CODES.get(code, ("未知", "注意天气变化"))
    now = datetime.now(TZ)
    date = datetime.fromisoformat(date_iso).date()
    humidity = None
    if date == now.date():
        try:
            humidity = round(float(payload["current"]["relative_humidity_2m"]))
        except (KeyError, TypeError, ValueError):
            humidity = None

    result = {
        "kind": "weather",
        "city": location["name"],
        "date": date_iso,
        "date_label": _label(date_iso, now),
        "condition": condition,
        "temp_low": low,
        "temp_high": high,
        "humidity": humidity,
        "wind": f"{round(float(wind))} km/h",
        "precip_prob": precip,
        "tip": tip,
        "source": "Open-Meteo 实时预报",
        "is_real": True,
    }
    _WEATHER_CACHE[key] = result
    return result
