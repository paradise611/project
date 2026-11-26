"""中文时间解析测试。"""
from datetime import datetime

from app.config import TZ
from app.nlu.timeparse import parse_time, strip_time_expressions

BASE = datetime(2026, 11, 21, 10, 0, tzinfo=TZ)  # 周六


def test_tomorrow_afternoon():
    p = parse_time("明天下午三点半提醒我", BASE)
    assert p.dt == datetime(2026, 11, 22, 15, 30, tzinfo=TZ)
    assert p.has_time and p.precision == "minute"


def test_tonight_no_period_double_count():
    p = parse_time("今晚8点提醒我吃药", BASE)
    assert p.dt == datetime(2026, 11, 21, 20, 0, tzinfo=TZ)


def test_evening_today():
    p = parse_time("晚上7点", BASE)
    assert p.dt == datetime(2026, 11, 21, 19, 0, tzinfo=TZ)


def test_relative_minutes():
    assert parse_time("半小时后", BASE).dt == datetime(2026, 11, 21, 10, 30, tzinfo=TZ)
    assert parse_time("25分钟后", BASE).dt == datetime(2026, 11, 21, 10, 25, tzinfo=TZ)
    assert parse_time("一个半小时后", BASE).dt == datetime(2026, 11, 21, 11, 30, tzinfo=TZ)


def test_relative_days():
    p = parse_time("3天后提醒我", BASE)
    assert p.dt == datetime(2026, 11, 24, 10, 0, tzinfo=TZ)


def test_day_after_tomorrow_morning():
    p = parse_time("后天早上8点", BASE)
    assert p.dt == datetime(2026, 11, 23, 8, 0, tzinfo=TZ)


def test_next_monday():
    p = parse_time("下周一10点", BASE)
    assert p.dt == datetime(2026, 11, 23, 10, 0, tzinfo=TZ)


def test_sunday():
    p = parse_time("周日", BASE)
    assert p.dt.date() == datetime(2026, 11, 22).date()


def test_explicit_date_without_time():
    p = parse_time("12月3号", BASE)
    assert p.dt.date() == datetime(2026, 12, 3).date()
    assert p.has_time is False


def test_clock_only_rolls_to_tomorrow():
    p = parse_time("7点", BASE)
    assert p.dt == datetime(2026, 11, 22, 7, 0, tzinfo=TZ)


def test_period_only_marks_no_exact_time():
    p = parse_time("中午", BASE)
    assert p.dt.hour == 12
    assert p.has_time is False
    assert p.precision == "period"


def test_colon_time():
    p = parse_time("10:30 提醒我", BASE)
    assert p.dt == datetime(2026, 11, 21, 10, 30, tzinfo=TZ)


def test_strip_time_keeps_task():
    assert "开会" in strip_time_expressions("明天下午三点提醒我开会")
    assert "下午" not in strip_time_expressions("明天下午三点提醒我开会")


def test_empty_time():
    p = parse_time("提醒我买牛奶", BASE)
    assert p.dt is None
