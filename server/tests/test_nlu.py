"""意图与槽位抽取测试。"""
from datetime import datetime

from app import store
from app.config import TZ
from app.dialogue.engine import split_compound
from app.nlu.parser import parse

BASE = datetime(2026, 11, 21, 10, 0, tzinfo=TZ)


def u(text):
    return parse(text, BASE, store.list_contacts(), store.list_addresses())


def test_call_by_contact():
    x = u("给妈妈打个电话")
    assert x.intent == "call"
    assert x.slots["phone"] == "13800138001"
    assert not x.missing
    assert x.risk == "confirm"


def test_call_by_number():
    x = u("拨打13800138000")
    assert x.intent == "call"
    assert x.slots["phone"] == "13800138000"


def test_call_missing_contact():
    x = u("帮我打电话")
    assert x.intent == "call"
    assert x.missing == ["contact"]
    assert x.question


def test_sms_with_contact_and_body():
    x = u("给妈妈发短信说我晚点到")
    assert x.intent == "send_sms"
    assert x.slots["contact"]["name"] == "妈妈"
    assert x.slots["phone"] == "13800138001"
    assert x.slots["body"] == "我晚点到"
    assert not x.missing


def test_sms_with_number_and_content():
    x = u("帮我给13800138000发一条短信，内容是我马上到")
    assert x.slots["phone"] == "13800138000"
    assert x.slots["body"] == "我马上到"


def test_sms_missing_body():
    x = u("给妈妈发短信")
    assert x.intent == "send_sms"
    assert "body" in x.missing


def test_food_single_item_and_default_address():
    x = u("帮我点一份牛肉面")
    assert x.intent == "order_food"
    assert not x.missing
    assert x.slots["items"][0]["item_id"] == "n1"
    assert x.slots["address"]["label"] == "家"


def test_food_quantity_and_address():
    x = u("来两杯珍珠奶茶送到公司")
    assert x.slots["items"][0]["qty"] == 2
    assert x.slots["address"]["label"] == "公司"


def test_food_generic_asks_specific():
    x = u("点个汉堡")
    assert x.missing == ["items"]
    labels = [o["label"] for o in x.options]
    assert any("鸡腿堡" in label for label in labels)


def test_food_multi_merchant_requires_choice():
    x = u("点一份牛肉面和一杯奶茶")
    assert "merchant" in x.missing
    assert len(x.options) == 2


def test_reminder_time_and_title():
    x = u("明天下午三点提醒我开会")
    assert x.intent == "reminder_create"
    assert x.slots["title"] == "开会"
    assert x.slots["time"]["human"] == "明天 15:00"
    assert not x.missing


def test_reminder_missing_time():
    x = u("提醒我买牛奶")
    assert x.missing == ["time"]
    assert "什么时间" in x.question or "什么时候" in x.question


def test_reminder_list():
    assert u("我有哪些提醒").intent == "reminder_list"


def test_reminder_cancel():
    x = u("取消吃药提醒")
    assert x.intent == "reminder_cancel"
    assert x.slots["target"] == "吃药"


def test_weather_default_city():
    x = u("明天天气怎么样")
    assert x.intent == "weather"
    assert x.slots["city"] == "北京"
    assert "明天" in x.slots["date"]


def test_navigate():
    x = u("导航去首都机场")
    assert x.intent == "navigate"
    assert x.slots["destination"] == "首都机场"


def test_ride():
    x = u("打车去公司")
    assert x.intent == "ride"
    assert x.slots["destination"] == "公司"
    assert x.risk == "confirm"


def test_translate():
    x = u("把谢谢翻译成英文")
    assert x.intent == "translate"
    assert x.slots["target"] == "en"
    assert x.slots["text"] == "谢谢"


def test_translate_wins_over_weather_word():
    x = u("把今天天气很好翻译成英语")
    assert x.intent == "translate"
    assert x.slots["target"] == "en"


def test_platform_handoff_meituan():
    x = u("在美团点一份牛肉面")
    assert x.intent == "order_food"
    assert x.slots["handoff_only"] is True
    assert x.slots["platform"]["id"] == "meituan"
    assert x.slots["query"] == "牛肉面"
    assert not x.missing
    assert x.risk == "auto"


def test_platform_handoff_taobao():
    x = u("淘宝闪购买一瓶矿泉水")
    assert x.intent == "order_food"
    assert x.slots["handoff_only"] is True
    assert x.slots["platform"]["id"] == "taobao"
    assert "矿泉水" in x.slots["query"]


def test_open_meituan_is_open_app_not_handoff():
    x = u("打开美团")
    assert x.intent == "open_app"


def test_note():
    x = u("记一下：明天带身份证")
    assert x.intent == "note"
    assert "身份证" in x.slots["content"]


def test_open_app():
    x = u("打开微信")
    assert x.intent == "open_app"
    assert x.slots["app"] == "微信"


def test_blocked_transfer():
    assert u("帮我转账一千块").intent == "blocked"


def test_blocked_medical():
    assert u("我该吃多少药").intent == "blocked"


def test_emergency():
    assert u("救命，我胸口疼").intent == "emergency"


def test_unknown():
    x = u("今天心情不错")
    assert x.intent == "unknown"


def test_compound_split():
    parts = split_compound("帮我点一份牛肉面，再提醒我半小时后取外卖")
    assert len(parts) == 2


def test_compound_keeps_verb():
    parts = split_compound("点一份牛肉面，再提醒我半小时后取外卖")
    assert any("提醒" in p for p in parts)
