import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, RefreshControl,
  SafeAreaView, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import * as Speech from "expo-speech";
import * as SMS from "expo-sms";
import * as Notifications from "expo-notifications";
import {
  ExpoSpeechRecognitionModule, useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { Api } from "./api";
import type { Card, ChatResponse, Health, Order, Pending, Reminder, Understanding } from "./types";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  } as any),
});

type Msg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  cards: Card[];
  options: Array<{ label: string; value: string }>;
  understanding: Understanding | null;
  pending: Pending | null;
};

const C = {
  bg: "#F2F5F1", surface: "#FFFFFF", ink: "#13211D", muted: "#6A7A74",
  line: "#E2E9E5", accent: "#0F766E", accent2: "#0E7490", soft: "#E6F2EE",
  amber: "#B45309", amberSoft: "#FFF4E2", danger: "#B42318", dangerSoft: "#FFF1EF",
};

const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const money = (n: number) => `¥${Number(n || 0).toFixed(2).replace(/\.00$/, "")}`;

const EXAMPLES = [
  "帮我点一份牛肉面，送到公司",
  "给妈妈发短信说我晚点到",
  "明天下午三点提醒我开会",
  "打车去首都机场",
];

export default function App() {
  const [server, setServer] = useState("");
  const [serverInput, setServerInput] = useState("http://10.0.2.2:8000");
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState("");
  const [health, setHealth] = useState<Health | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [tab, setTab] = useState<"chat" | "orders" | "reminders" | "me">("chat");
  const [orders, setOrders] = useState<Order[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [recording, setRecording] = useState(false);
  const [interim, setInterim] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const [font, setFont] = useState(18);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const apiRef = useRef<Api | null>(null);

  const toast = (title: string, message?: string) =>
    Alert.alert(title, message, [{ text: "知道了" }]);

  const speak = useCallback((content: string) => {
    if (!voiceOn || !content) return;
    Speech.stop();
    Speech.speak(content.replace(/[•·]/g, "，").slice(0, 400), { language: "zh-CN", rate: 0.95 });
  }, [voiceOn]);

  const apply = useCallback((res: ChatResponse) => {
    setSessionId(res.session_id);
    setPending(res.pending);
    setMessages((list) => [
      ...list,
      {
        id: uid(), role: "assistant", text: res.reply, cards: res.cards || [],
        options: res.options || [], understanding: res.understanding, pending: res.pending,
      },
    ]);
    if (res.speech) speak(res.speech);
    for (const card of res.cards || []) {
      if (card.kind === "reminder" || card.kind === "alarm") scheduleReminder(card);
    }
    if ((res.cards || []).some((c) => ["order", "reminder"].includes(c.kind))) {
      refreshHealth();
    }
  }, [speak]);

  const refreshHealth = async () => {
    if (!apiRef.current) return;
    try { setHealth(await apiRef.current.health()); } catch { /* ignore */ }
  };

  const scheduleReminder = async (card: any) => {
    try {
      const perm = await Notifications.getPermissionsAsync();
      let granted = perm.status === "granted";
      if (!granted) {
        const asked = await Notifications.requestPermissionsAsync();
        granted = asked.status === "granted";
      }
      if (!granted) return;
      const date = new Date(card.due_at);
      if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) return;
      await Notifications.scheduleNotificationAsync({
        content: { title: "灵犀提醒", body: `${card.due_text} ${card.title}`, sound: true },
        trigger: { type: "date", date } as any,
      });
    } catch {
      /* 通知不可用不影响主流程 */
    }
  };

  const connect = async () => {
    const base = serverInput.trim().replace(/\/$/, "");
    if (!base.startsWith("http")) {
      setConnectError("请填写完整地址，例如 http://192.168.1.10:8000");
      return;
    }
    setConnecting(true);
    setConnectError("");
    try {
      const client = new Api(base);
      const h = await client.health();
      const s = await client.session();
      apiRef.current = client;
      setServer(base);
      setHealth(h);
      setSessionId(s.session_id);
      setMessages([]);
      setPending(null);
      setConnected(true);
      setTab("chat");
      await AsyncStorage.setItem("lingxi_server", base);
    } catch (e) {
      setConnectError(`连接失败：${(e as Error).message}。请确认电脑后端已启动、手机与电脑同一局域网。`);
    } finally {
      setConnecting(false);
    }
  };

  useEffect(() => {
    (async () => {
      const saved = await AsyncStorage.getItem("lingxi_server");
      const savedVoice = await AsyncStorage.getItem("lingxi_voice");
      const savedFont = await AsyncStorage.getItem("lingxi_font");
      if (savedVoice === "false") setVoiceOn(false);
      if (savedFont) setFont(Number(savedFont) || 18);
      if (saved) {
        setServerInput(saved);
        try {
          const client = new Api(saved);
          const h = await client.health();
          const s = await client.session();
          apiRef.current = client;
          setServer(saved);
          setHealth(h);
          setSessionId(s.session_id);
          setConnected(true);
        } catch {
          setServerInput(saved);
        }
      }
    })();
  }, []);

  const send = async (raw?: string) => {
    const content = (raw ?? text).trim();
    if (!content || !sessionId || loading || !apiRef.current) return;
    setText("");
    setMessages((list) => [
      ...list,
      { id: uid(), role: "user", text: content, cards: [], options: [], understanding: null, pending: null },
    ]);
    setLoading(true);
    try {
      const res = await apiRef.current.chat(sessionId, content, { platform: Platform.OS });
      apply(res);
    } catch (e) {
      toast("发送失败", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const action = async (name: "confirm" | "cancel") => {
    if (!sessionId || !apiRef.current || loading) return;
    setLoading(true);
    try {
      apply(await apiRef.current.action(sessionId, name));
      setTab("chat");
    } catch (e) {
      toast("操作失败", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const newSession = async () => {
    if (!apiRef.current) return;
    try {
      const s = await apiRef.current.session();
      setSessionId(s.session_id);
      setMessages([]);
      setPending(null);
      setTab("chat");
    } catch (e) {
      toast("创建会话失败", (e as Error).message);
    }
  };

  const loadOrders = async () => {
    if (!apiRef.current) return;
    try { setOrders(await apiRef.current.orders()); } catch (e) { toast("加载订单失败", (e as Error).message); }
  };
  const loadReminders = async () => {
    if (!apiRef.current) return;
    try {
      const list = await apiRef.current.reminders();
      setReminders(list);
      list.filter((r) => r.status === "active").forEach(scheduleReminder);
    } catch (e) { toast("加载提醒失败", (e as Error).message); }
  };

  useEffect(() => {
    if (tab === "orders") loadOrders();
    if (tab === "reminders") loadReminders();
  }, [tab]);

  const advanceOrder = async (id: string) => {
    if (!apiRef.current) return;
    setBusy(true);
    try {
      const next = await apiRef.current.advance(id);
      setOrders((list) => list.map((o) => (o.id === id ? next : o)));
    } catch (e) {
      toast("操作失败", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeReminder = async (id: string) => {
    if (!apiRef.current) return;
    try {
      await apiRef.current.deleteReminder(id);
      setReminders((list) => list.filter((r) => r.id !== id));
    } catch (e) {
      toast("取消失败", (e as Error).message);
    }
  };

  const startVoice = async () => {
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        toast("需要麦克风权限", "请允许麦克风与语音识别，或直接使用文字输入。");
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: "zh-CN", interimResults: true, continuous: false, addsPunctuation: true,
      });
    } catch {
      toast("语音识别不可用", "请安装开发版 App，并确认设备语音服务可用。");
    }
  };

  useSpeechRecognitionEvent("start", () => setRecording(true));
  useSpeechRecognitionEvent("end", () => { setRecording(false); setInterim(""); });
  useSpeechRecognitionEvent("result", (event: any) => {
    const transcript = event.results?.[0]?.transcript;
    if (!event.isFinal) {
      setInterim(transcript || "");
      return;
    }
    setInterim("");
    if (transcript) send(transcript);
  });
  useSpeechRecognitionEvent("error", (event: any) => {
    setRecording(false);
    setInterim("");
    Alert.alert("语音识别暂不可用", `${event.error || "未知错误"}。可以改用文字输入。`);
  });

  const openLink = async (url: string) => {
    try { await Linking.openURL(url); } catch { toast("无法打开", "当前设备不支持这个链接。"); }
  };

  const openSms = async (card: any) => {
    try {
      const available = await SMS.isAvailableAsync();
      if (!available) return openLink(card.deep_link || `sms:${card.phone}`);
      await SMS.sendSMSAsync([card.phone], card.body || "");
    } catch {
      toast("短信不可用", "请在手机上手动发送。");
    }
  };

  const logout = async () => {
    await AsyncStorage.removeItem("lingxi_server");
    apiRef.current = null;
    setServer("");
    setConnected(false);
    setMessages([]);
    setSessionId("");
    setHealth(null);
  };

  const updateVoice = async (value: boolean) => {
    setVoiceOn(value);
    await AsyncStorage.setItem("lingxi_voice", String(value));
  };
  const updateFont = async (value: number) => {
    const next = Math.max(15, Math.min(26, value));
    setFont(next);
    await AsyncStorage.setItem("lingxi_font", String(next));
  };

  if (!connected) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <View style={styles.connectWrap}>
          <View style={styles.logo}><Text style={styles.logoText}>灵</Text></View>
          <Text style={styles.connectTitle}>灵犀手机助手</Text>
          <Text style={styles.connectSub}>一句话点外卖、打电话、发短信、设提醒。{"\n"}先连接电脑上的灵犀服务端。</Text>
          <TextInput
            style={styles.connectInput}
            value={serverInput}
            onChangeText={setServerInput}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="http://192.168.1.10:8000"
            placeholderTextColor="#9AA7A1"
          />
          <Text style={styles.connectHint}>
            真机：电脑局域网 IP:8000（手机与电脑同一 Wi-Fi）{"\n"}
            Android 模拟器：http://10.0.2.2:8000
          </Text>
          {!!connectError && <Text style={styles.errorText}>{connectError}</Text>}
          <TouchableOpacity style={[styles.primaryBtn, connecting && { opacity: 0.6 }]} onPress={connect} disabled={connecting}>
            {connecting ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>连接并开始</Text>}
          </TouchableOpacity>
          <Text style={styles.connectFoot}>演示版外卖为沙箱订单，不产生真实支付。</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.header}>
          <View style={styles.headerBrand}>
            <View style={styles.logoSmall}><Text style={styles.logoTextSmall}>灵</Text></View>
            <View>
              <Text style={styles.headerTitle}>灵犀</Text>
              <Text style={styles.headerSub}>{health?.llm?.active ? "LLM + 规则引擎" : "规则引擎 · 本地"}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.headerBtn} onPress={newSession}>
            <Text style={styles.headerBtnText}>＋ 新对话</Text>
          </TouchableOpacity>
        </View>

        {tab === "chat" && (
          <View style={{ flex: 1 }}>
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={styles.chatContent}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
              keyboardShouldPersistTaps="handled"
            >
              {messages.length === 0 && (
                <View style={styles.hero}>
                  <Text style={styles.heroEyebrow}>SMART PHONE AGENT</Text>
                  <Text style={styles.heroTitle}>一句话，{"\n"}把事办成。</Text>
                  <Text style={styles.heroSub}>点外卖、打电话、发短信、设提醒、打车导航、记笔记、翻译。</Text>
                  <View style={styles.chips}>
                    {EXAMPLES.map((e) => (
                      <TouchableOpacity key={e} style={styles.chip} onPress={() => send(e)}>
                        <Text style={styles.chipText}>{e}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {messages.map((m) => (
                <View key={m.id} style={[styles.msgRow, m.role === "user" && styles.msgRowUser]}>
                  {m.role === "assistant" && <View style={styles.avatar}><Text style={styles.avatarText}>灵</Text></View>}
                  <View style={[styles.msgBody, m.role === "user" && styles.msgBodyUser]}>
                    <View style={[styles.bubble, m.role === "user" ? styles.bubbleUser : styles.bubbleBot]}>
                      <Text style={[styles.bubbleText, { fontSize: font }, m.role === "user" && { color: "#F5FFFB" }]}>
                        {m.text}
                      </Text>
                      {m.cards.map((card, i) => (
                        <CardView
                          key={`${m.id}_${i}`}
                          card={card}
                          active={!!m.pending && ["order_preview", "confirm_action"].includes(card.kind)}
                          onAction={action}
                          onSend={send}
                          onOpenLink={openLink}
                          onOpenSms={openSms}
                          onAdvance={advanceOrder}
                        />
                      ))}
                      {!!m.understanding && (
                        <TouchableOpacity
                          style={styles.intentLine}
                          onPress={() => toast(
                            `${m.understanding?.label} · ${Math.round((m.understanding?.confidence || 0) * 100)}%`,
                            `${(m.understanding?.trace || []).join("\n")}\n\n风险：${m.understanding?.risk_label}`,
                          )}
                        >
                          <Text style={styles.intentText}>
                            理解：{m.understanding.label} · {Math.round(m.understanding.confidence * 100)}%
                            {m.understanding.missing.length ? " · 待补全" : ""}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {m.options.length > 0 && !m.cards.length && (
                        <View style={styles.optionWrap}>
                          {m.options.map((o) => (
                            <TouchableOpacity key={o.value} style={styles.option} onPress={() => send(o.value)}>
                              <Text style={styles.optionText}>{o.label}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              ))}
              {loading && (
                <View style={styles.msgRow}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>灵</Text></View>
                  <View style={[styles.bubble, styles.bubbleBot, styles.typing]}>
                    <ActivityIndicator color={C.accent} size="small" />
                    <Text style={styles.typingText}>正在理解并准备…</Text>
                  </View>
                </View>
              )}
            </ScrollView>

            <View style={styles.composerWrap}>
              {recording && (
                <View style={styles.listeningBar}>
                  <View style={styles.recDot} />
                  <Text style={styles.listeningText}>{interim || "正在聆听，请说…"}</Text>
                </View>
              )}
              <View style={styles.composer}>
                <TextInput
                  style={[styles.input, { fontSize: font }]}
                  value={text}
                  onChangeText={setText}
                  placeholder="说一句话，例如：点一份牛肉面"
                  placeholderTextColor="#9AA7A1"
                  multiline
                  editable={!recording}
                  onSubmitEditing={() => send()}
                />
                <TouchableOpacity
                  style={[styles.micBtn, recording && styles.micBtnLive]}
                  onPress={() => {
                    if (recording) {
                      ExpoSpeechRecognitionModule.stop();
                    } else {
                      startVoice();
                    }
                  }}
                >
                  <Text style={styles.micIcon}>{recording ? "■" : "🎙"}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.sendBtn, (!text.trim() || loading) && { opacity: 0.4 }]}
                  onPress={() => send()}
                  disabled={!text.trim() || loading}
                >
                  <Text style={styles.sendIcon}>↑</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.composerHint}>Enter 发送 · 语音识别在开发版 App 中可用</Text>
            </View>
          </View>
        )}

        {tab === "orders" && (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.panelContent}
            refreshControl={<RefreshControl refreshing={busy} onRefresh={loadOrders} />}>
            <Text style={styles.panelTitle}>我的订单</Text>
            <Text style={styles.panelSub}>沙箱外卖，支付为模拟，不会扣款。</Text>
            {orders.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyIcon}>🧾</Text>
                <Text style={styles.emptyTitle}>还没有订单</Text>
                <Text style={styles.emptyDesc}>回对话说“帮我点一份牛肉面”，我会先给你可核对的订单预览。</Text>
                <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => { setTab("chat"); send("帮我点一份牛肉面"); }}>
                  <Text style={styles.primaryBtnText}>去点一份</Text>
                </TouchableOpacity>
              </View>
            ) : orders.map((o) => (
              <View key={o.id} style={styles.orderCard}>
                <View style={styles.rowBetween}>
                  <View>
                    <Text style={styles.orderMerchant}>{o.merchant_name}</Text>
                    <Text style={styles.orderNo}>{o.order_no} · {o.eta_text}</Text>
                  </View>
                  <View style={[styles.statusPill, o.status === "delivered" && styles.statusDone]}>
                    <Text style={styles.statusText}>{o.status_label}</Text>
                  </View>
                </View>
                <View style={styles.orderItems}>
                  {o.items.map((it, i) => (
                    <Text key={i} style={styles.orderItem}>{it.name} ×{it.qty}</Text>
                  ))}
                  <Text style={styles.orderTotal}>{money(o.pricing.total)}</Text>
                </View>
                <Text style={styles.orderAddress}>送到 {o.address}</Text>
                <View style={styles.miniSteps}>
                  {o.timeline.map((s, i) => (
                    <View key={i} style={[styles.miniStep, s.done && styles.miniStepDone, s.active && styles.miniStepActive]} />
                  ))}
                </View>
                {o.status !== "delivered" && o.status !== "cancelled" && (
                  <TouchableOpacity style={styles.ghostBtnSmall} onPress={() => advanceOrder(o.id)} disabled={busy}>
                    <Text style={styles.ghostBtnText}>推进配送状态（演示）</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </ScrollView>
        )}

        {tab === "reminders" && (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.panelContent}
            refreshControl={<RefreshControl refreshing={false} onRefresh={loadReminders} />}>
            <Text style={styles.panelTitle}>提醒与待办</Text>
            <Text style={styles.panelSub}>语音创建的提醒会保存在本机服务端，并在手机本地发通知。</Text>
            {reminders.filter((r) => r.status === "active").length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyIcon}>🔔</Text>
                <Text style={styles.emptyTitle}>没有待办提醒</Text>
                <Text style={styles.emptyDesc}>说“明天下午三点提醒我开会”，我会直接帮你设好。</Text>
                <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => { setTab("chat"); send("明天下午三点提醒我开会"); }}>
                  <Text style={styles.primaryBtnText}>试一句</Text>
                </TouchableOpacity>
              </View>
            ) : reminders.filter((r) => r.status === "active").map((r) => (
              <View key={r.id} style={styles.reminderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reminderTime}>{r.due_text}</Text>
                  <Text style={styles.reminderTitle}>{r.title}</Text>
                </View>
                <TouchableOpacity onPress={() => removeReminder(r.id)} style={styles.deleteBtn}>
                  <Text style={styles.deleteText}>撤销</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        {tab === "me" && (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.panelContent}>
            <Text style={styles.panelTitle}>我的</Text>
            <Text style={styles.panelSub}>{health?.app} v{health?.version}</Text>

            <View style={styles.meCard}>
              <Text style={styles.meLabel}>服务端地址</Text>
              <Text style={styles.meValue}>{server}</Text>
              <Text style={styles.meHint}>真机请使用电脑局域网 IP；修改后需重新连接。</Text>
              <View style={styles.rowGap}>
                <TouchableOpacity style={styles.ghostBtnSmall} onPress={() => setConnected(false)}>
                  <Text style={styles.ghostBtnText}>切换服务端</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.ghostBtnSmall} onPress={logout}>
                  <Text style={[styles.ghostBtnText, { color: C.danger }]}>断开</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.meCard}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.meLabel}>语音播报</Text>
                  <Text style={styles.meHint}>助手回复时朗读</Text>
                </View>
                <Switch value={voiceOn} onValueChange={updateVoice} trackColor={{ true: C.accent }} />
              </View>
            </View>

            <View style={styles.meCard}>
              <Text style={styles.meLabel}>字号</Text>
              <View style={styles.rowGap}>
                <TouchableOpacity style={styles.fontBtn} onPress={() => updateFont(font - 1)}><Text style={styles.fontBtnText}>A−</Text></TouchableOpacity>
                <Text style={styles.fontValue}>{font}</Text>
                <TouchableOpacity style={styles.fontBtn} onPress={() => updateFont(font + 1)}><Text style={styles.fontBtnText}>A＋</Text></TouchableOpacity>
              </View>
            </View>

            <View style={styles.meCard}>
              <Text style={styles.meLabel}>数据与服务</Text>
              <Text style={styles.meRow}>意图引擎：{health?.llm?.active ? `规则 + ${health.llm.model}` : "本地规则（未配置 LLM）"}</Text>
              <Text style={styles.meRow}>联系人 {health?.stats.contacts} · 地址 {health?.stats.addresses}</Text>
              <Text style={styles.meRow}>提醒 {health?.stats.reminders} · 订单 {health?.stats.orders}</Text>
            </View>

            <View style={styles.meCard}>
              <Text style={styles.meLabel}>说明</Text>
              <Text style={styles.meHint}>
                外卖为沙箱演示，不会真实下单或扣款；电话与短信会交给系统应用，最后由你确认发送。
                本应用不保存原始录音，高风险请求会被策略层拦截。
              </Text>
            </View>
          </ScrollView>
        )}

        <View style={styles.tabBar}>
          {([
            ["chat", "💬", "助手"],
            ["orders", "🧾", "订单"],
            ["reminders", "🔔", "提醒"],
            ["me", "👤", "我的"],
          ] as const).map(([key, icon, label]) => (
            <TouchableOpacity key={key} style={styles.tabItem} onPress={() => setTab(key)}>
              <Text style={[styles.tabIcon, tab === key && { opacity: 1 }]}>{icon}</Text>
              <Text style={[styles.tabLabel, tab === key && styles.tabLabelActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function CardView({ card, active, onAction, onSend, onOpenLink, onOpenSms, onAdvance }: {
  card: Card;
  active: boolean;
  onAction: (name: "confirm" | "cancel") => void;
  onSend: (text: string) => void;
  onOpenLink: (url: string) => void;
  onOpenSms: (card: Card) => void;
  onAdvance: (id: string) => void;
}) {
  const c = card as any;
  if (c.kind === "order_preview") {
    return (
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>{c.merchant?.name}</Text>
          <Text style={styles.cardBadge}>沙箱商家</Text>
        </View>
        <Text style={styles.cardMeta}>⭐ {c.merchant?.rating} · 月售 {c.merchant?.monthly_sales} · {c.merchant?.delivery_min} 分钟</Text>
        <View style={styles.divider} />
        {c.items?.map((it: any, i: number) => (
          <View key={i} style={styles.rowBetween}>
            <Text style={styles.cardText}>{it.name} ×{it.qty}</Text>
            <Text style={styles.cardText}>{money(it.subtotal)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.rowBetween}><Text style={styles.cardMuted}>配送 + 包装</Text><Text style={styles.cardMuted}>{money(c.pricing.delivery_fee + c.pricing.packaging_fee)}</Text></View>
        <View style={styles.rowBetween}><Text style={styles.cardTotalLabel}>合计</Text><Text style={styles.cardTotal}>{money(c.pricing.total)}</Text></View>
        <Text style={styles.address}>📍 {c.address?.label} · {c.address?.detail}</Text>
        {!!c.note && <Text style={styles.note}>备注：{c.note}</Text>}
        <Text style={styles.cardFine}>{c.payment} · 预计 {c.eta_minutes} 分钟</Text>
        {active && (
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => onAction("confirm")}>
              <Text style={styles.primaryBtnText}>确认下单 {money(c.pricing.total)}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.ghostBtnSmall} onPress={() => onAction("cancel")}>
              <Text style={styles.ghostBtnText}>取消</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }
  if (c.kind === "order") {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{c.merchant_name}</Text>
        <Text style={styles.cardMeta}>{c.order_no} · {c.status_label} · {money(c.pricing.total)}</Text>
        <Text style={styles.cardText}>{c.items?.map((it: any) => `${it.name}×${it.qty}`).join("、")}</Text>
        <TouchableOpacity style={styles.ghostBtnSmall} onPress={() => onAdvance(c.id)}>
          <Text style={styles.ghostBtnText}>查看/推进配送状态</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (c.kind === "confirm_action") {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{c.title}</Text>
        {c.fields?.map((f: any, i: number) => (
          <View key={i} style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>{f.label}</Text>
            <Text style={styles.fieldValue}>{f.value}</Text>
          </View>
        ))}
        {active && (
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => onAction("confirm")}>
              <Text style={styles.primaryBtnText}>确认</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.ghostBtnSmall} onPress={() => onAction("cancel")}>
              <Text style={styles.ghostBtnText}>取消</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }
  if (c.kind === "device_action") {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{c.title}</Text>
        {!!c.name && <Text style={styles.deviceName}>{c.name}</Text>}
        {!!c.phone && <Text style={styles.devicePhone}>{c.phone}</Text>}
        {!!c.body && <Text style={styles.cardText}>{c.body}</Text>}
        {!!c.hint && <Text style={styles.cardFine}>{c.hint}</Text>}
        <View style={styles.btnRow}>
          {c.action === "call" && c.phone && (
            <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => onOpenLink(`tel:${c.phone}`)}>
              <Text style={styles.primaryBtnText}>打开拨号</Text>
            </TouchableOpacity>
          )}
          {c.action === "sms" && c.phone && (
            <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => onOpenSms(c)}>
              <Text style={styles.primaryBtnText}>打开短信</Text>
            </TouchableOpacity>
          )}
          {!["call", "sms"].includes(c.action) && !!c.deep_link && (
            <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => onOpenLink(c.deep_link)}>
              <Text style={styles.primaryBtnText}>打开应用</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }
  if (c.kind === "reminder" || c.kind === "alarm") {
    return (
      <View style={styles.card}>
        <Text style={styles.reminderTime}>{c.due_text}</Text>
        <Text style={styles.cardTitle}>{c.title}</Text>
        <Text style={styles.cardFine}>已加入本机提醒，系统通知会按时提醒你。</Text>
      </View>
    );
  }
  if (c.kind === "weather") {
    return (
      <View style={[styles.card, { backgroundColor: C.accent }]}>
        <Text style={[styles.cardTitle, { color: "#fff" }]}>{c.city} · {c.date_label}</Text>
        <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800", marginVertical: 4 }}>{c.temp_high}° <Text style={{ fontSize: 16 }}>/ {c.temp_low}°</Text></Text>
        <Text style={{ color: "#E8FFF8" }}>{c.condition}，{c.tip}</Text>
        {c.precip_prob != null && <Text style={{ color: "#D8FFF2", fontSize: 11, marginTop: 4 }}>降水概率 {c.precip_prob}% · 风 {c.wind}</Text>}
        <Text style={{ color: "#B8E6D8", fontSize: 11, marginTop: 6 }}>{c.source}</Text>
      </View>
    );
  }
  if (c.kind === "answer") {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{c.title || "灵犀回答"}</Text>
        <Text style={styles.cardText}>{c.text}</Text>
        <Text style={styles.cardFine}>{c.source}{c.model ? ` · ${c.model}` : ""}</Text>
      </View>
    );
  }
  if (c.kind === "platform_handoff") {
    return (
      <View style={[styles.card, { borderColor: "#F0DFC4", backgroundColor: "#FFFDF8" }]}>
        <Text style={styles.cardTitle}>去{c.platform_name}下单</Text>
        <Text style={styles.cardText}>{c.query ? `搜索：${c.query}` : "打开平台首页"}</Text>
        {c.address?.label ? <Text style={styles.cardFine}>参考地址：{c.address.label}</Text> : null}
        <Text style={styles.cardFine}>{c.note}</Text>
        <View style={styles.btnRow}>
          <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => onOpenLink(c.deep_link)}>
            <Text style={styles.primaryBtnText}>打开{c.platform_name} App</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ghostBtnSmall} onPress={() => onOpenLink(c.web_url)}>
            <Text style={styles.ghostBtnText}>打开网页</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.cardFine}>深链不代下单，支付与账号在平台内完成。</Text>
      </View>
    );
  }
  if (c.kind === "emergency") {
    return (
      <View style={[styles.card, { borderColor: "#F2C9C2", backgroundColor: C.dangerSoft }]}>
        <Text style={[styles.cardTitle, { color: C.danger }]}>{c.title}</Text>
        <Text style={styles.cardText}>{c.warning}</Text>
        <View style={styles.btnRow}>
          {c.numbers?.map((n: any) => (
            <TouchableOpacity key={n.phone} style={styles.emergencyBtn} onPress={() => onOpenLink(n.deep_link)}>
              <Text style={styles.emergencyText}>{n.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  }
  if (c.kind === "policy") {
    return (
      <View style={[styles.card, { backgroundColor: C.amberSoft, borderColor: "#F0D3A6" }]}>
        <Text style={[styles.cardTitle, { color: C.amber }]}>{c.title}</Text>
        <Text style={styles.cardText}>{c.message}</Text>
      </View>
    );
  }
  if (c.kind === "reminder_list") {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{c.title || "提醒"}</Text>
        {(c.items || []).map((r: any, i: number) => (
          <Text key={i} style={styles.cardText}>{r.due_text} · {r.title}</Text>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{c.title || c.kind}</Text>
      {!!c.content && <Text style={styles.cardText}>{c.content}</Text>}
      {!!c.query && <Text style={styles.cardText}>{c.query}</Text>}
      {!!c.message && <Text style={styles.cardText}>{c.message}</Text>}
      {!!c.url && (
        <TouchableOpacity style={styles.ghostBtnSmall} onPress={() => onOpenLink(c.url)}>
          <Text style={styles.ghostBtnText}>打开链接</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg, paddingTop: Platform.OS === "android" ? 26 : 0 },
  connectWrap: { flex: 1, paddingHorizontal: 26, justifyContent: "center" },
  logo: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.accent, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  logoText: { color: "#fff", fontSize: 30, fontWeight: "800" },
  connectTitle: { fontSize: 28, fontWeight: "800", color: C.ink },
  connectSub: { fontSize: 14, color: C.muted, lineHeight: 22, marginTop: 8, marginBottom: 24 },
  connectInput: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: C.ink },
  connectHint: { fontSize: 11, color: C.muted, lineHeight: 18, marginTop: 8 },
  connectFoot: { fontSize: 11, color: C.muted, textAlign: "center", marginTop: 22 },
  errorText: { color: C.danger, fontSize: 12, marginTop: 8, lineHeight: 18 },
  primaryBtn: { backgroundColor: C.accent, borderRadius: 12, height: 48, alignItems: "center", justifyContent: "center", marginTop: 18 },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  primaryBtnSmall: { backgroundColor: C.accent, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: "#fff" },
  headerBrand: { flexDirection: "row", alignItems: "center", gap: 9 },
  logoSmall: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" },
  logoTextSmall: { color: "#fff", fontSize: 17, fontWeight: "800" },
  headerTitle: { fontSize: 16, fontWeight: "800", color: C.ink },
  headerSub: { fontSize: 10, color: C.muted, marginTop: 1 },
  headerBtn: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, backgroundColor: C.soft },
  headerBtnText: { color: C.accent, fontSize: 12, fontWeight: "700" },
  chatContent: { padding: 14, paddingBottom: 10 },
  hero: { backgroundColor: "#fff", borderRadius: 20, padding: 20, borderWidth: 1, borderColor: C.line, marginBottom: 16 },
  heroEyebrow: { fontSize: 9, letterSpacing: 2, fontWeight: "800", color: C.accent },
  heroTitle: { fontSize: 32, fontWeight: "800", color: C.ink, marginTop: 8, lineHeight: 40 },
  heroSub: { fontSize: 13, color: C.muted, lineHeight: 21, marginTop: 8, marginBottom: 14 },
  chips: { gap: 7 },
  chip: { backgroundColor: "#F5FAF7", borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  chipText: { color: C.ink, fontSize: 12.5 },
  msgRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 12, gap: 7 },
  msgRowUser: { justifyContent: "flex-end" },
  avatar: { width: 28, height: 28, borderRadius: 9, backgroundColor: C.accent, alignItems: "center", justifyContent: "center", marginTop: 2 },
  avatarText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  msgBody: { maxWidth: "84%" },
  msgBodyUser: { alignItems: "flex-end" },
  bubble: { borderRadius: 16, padding: 12 },
  bubbleBot: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderTopLeftRadius: 5 },
  bubbleUser: { backgroundColor: C.accent, borderTopRightRadius: 5 },
  bubbleText: { color: C.ink, lineHeight: 25 },
  intentLine: { marginTop: 9, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line },
  intentText: { fontSize: 10.5, color: C.accent },
  optionWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  option: { borderWidth: 1, borderColor: "#CFE2DB", backgroundColor: "#F5FAF7", borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7 },
  optionText: { color: C.accent, fontSize: 11.5, fontWeight: "600" },
  typing: { flexDirection: "row", alignItems: "center", gap: 8 },
  typingText: { color: C.muted, fontSize: 12 },
  composerWrap: { backgroundColor: C.bg, paddingHorizontal: 12, paddingBottom: 8, paddingTop: 4 },
  listeningBar: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "#FFF1EF", borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, marginBottom: 6 },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#C0392B" },
  listeningText: { color: "#8A3A30", fontSize: 11.5, flex: 1 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 7, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderRadius: 18, paddingLeft: 13, paddingRight: 7, paddingVertical: 7 },
  input: { flex: 1, maxHeight: 110, color: C.ink, paddingVertical: 5, paddingTop: 5 },
  micBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" },
  micBtnLive: { backgroundColor: "#C0392B" },
  micIcon: { fontSize: 17 },
  sendBtn: { width: 40, height: 40, borderRadius: 13, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" },
  sendIcon: { color: "#fff", fontSize: 22, fontWeight: "800", marginTop: -2 },
  composerHint: { fontSize: 9, color: C.muted, textAlign: "center", marginTop: 5 },
  tabBar: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line, backgroundColor: "#fff", paddingBottom: Platform.OS === "ios" ? 18 : 6, paddingTop: 6 },
  tabItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 4 },
  tabIcon: { fontSize: 19, opacity: 0.5 },
  tabLabel: { fontSize: 10, color: C.muted, marginTop: 1 },
  tabLabelActive: { color: C.accent, fontWeight: "700" },
  card: { backgroundColor: "#FBFDFC", borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12, marginTop: 9 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rowGap: { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" },
  cardTitle: { fontSize: 15, fontWeight: "800", color: C.ink },
  cardBadge: { fontSize: 9, fontWeight: "700", color: C.amber, backgroundColor: C.amberSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, overflow: "hidden" },
  cardMeta: { fontSize: 10.5, color: C.muted, marginTop: 3 },
  cardText: { fontSize: 12.5, color: C.ink, marginTop: 5, lineHeight: 19 },
  cardMuted: { fontSize: 11.5, color: C.muted },
  cardTotalLabel: { fontSize: 14, fontWeight: "800", color: C.ink },
  cardTotal: { fontSize: 18, fontWeight: "800", color: C.ink },
  cardFine: { fontSize: 9.5, color: C.muted, marginTop: 7, lineHeight: 15 },
  divider: { height: 1, backgroundColor: C.line, marginVertical: 8 },
  address: { fontSize: 10.5, color: C.accent, marginTop: 7, lineHeight: 16 },
  note: { fontSize: 10.5, color: C.amber, marginTop: 3 },
  btnRow: { flexDirection: "row", gap: 7, marginTop: 10, flexWrap: "wrap" },
  ghostBtnSmall: { borderWidth: 1, borderColor: C.line, backgroundColor: "#fff", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  ghostBtnText: { color: C.ink, fontSize: 11.5, fontWeight: "600" },
  fieldRow: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  fieldLabel: { fontSize: 11, color: C.muted },
  fieldValue: { fontSize: 11.5, color: C.ink, fontWeight: "600", flex: 1, textAlign: "right" },
  deviceName: { fontSize: 13, color: C.ink, marginTop: 6 },
  devicePhone: { fontSize: 22, fontWeight: "800", color: C.ink, marginVertical: 3 },
  reminderTime: { fontSize: 11.5, fontWeight: "700", color: C.accent },
  emergencyBtn: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#F0C8C2", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9 },
  emergencyText: { color: C.danger, fontWeight: "800", fontSize: 13 },
  panelContent: { padding: 16, paddingBottom: 28 },
  panelTitle: { fontSize: 24, fontWeight: "800", color: C.ink },
  panelSub: { fontSize: 12, color: C.muted, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  emptyBox: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 24, alignItems: "center", marginTop: 8 },
  emptyIcon: { fontSize: 30 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: C.ink, marginTop: 8 },
  emptyDesc: { fontSize: 12, color: C.muted, textAlign: "center", lineHeight: 19, marginTop: 5, marginBottom: 12 },
  orderCard: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 10 },
  orderMerchant: { fontSize: 15, fontWeight: "700", color: C.ink },
  orderNo: { fontSize: 10, color: C.muted, marginTop: 2 },
  statusPill: { backgroundColor: C.soft, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4 },
  statusDone: { backgroundColor: "#E8F5EC" },
  statusText: { color: C.accent, fontSize: 10, fontWeight: "700" },
  orderItems: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 10 },
  orderItem: { fontSize: 11, color: C.muted, backgroundColor: "#F2F6F3", borderRadius: 5, paddingHorizontal: 6, paddingVertical: 3 },
  orderTotal: { marginLeft: "auto", fontSize: 15, fontWeight: "800", color: C.ink },
  orderAddress: { fontSize: 10.5, color: C.muted, marginTop: 8 },
  miniSteps: { flexDirection: "row", gap: 3, marginTop: 9 },
  miniStep: { flex: 1, height: 4, borderRadius: 2, backgroundColor: "#E8EEEA" },
  miniStepDone: { backgroundColor: "#9ED3C3" },
  miniStepActive: { backgroundColor: C.accent },
  reminderRow: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 8 },
  reminderTitle: { fontSize: 14, fontWeight: "600", color: C.ink, marginTop: 3 },
  deleteBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  deleteText: { color: C.danger, fontSize: 11, fontWeight: "600" },
  meCard: { backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 10 },
  meLabel: { fontSize: 13, fontWeight: "700", color: C.ink },
  meValue: { fontSize: 12, color: C.accent, marginTop: 4 },
  meHint: { fontSize: 10.5, color: C.muted, lineHeight: 17, marginTop: 4 },
  meRow: { fontSize: 11.5, color: C.ink, marginTop: 5 },
  fontBtn: { width: 44, height: 40, borderRadius: 10, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" },
  fontBtnText: { color: C.accent, fontSize: 16, fontWeight: "800" },
  fontValue: { fontSize: 14, color: C.ink, alignSelf: "center" },
});
