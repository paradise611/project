import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight, ArrowUp, Bell, Car, CheckCircle2, CloudSun, Languages, MapPin,
  MessageSquareText, Mic, MicOff, PanelRight, Phone, RefreshCw, Search, ShieldCheck,
  Sparkles, StickyNote, Utensils, Volume2, VolumeX, WifiOff, X,
} from "lucide-react";
import { api } from "./api";
import { CardView } from "./Cards";
import { Inspector } from "./Inspector";
import { MobileNav, Sidebar } from "./Sidebar";
import { OrdersPanel, RemindersPanel, ContactsPanel, SettingsPanel } from "./panels";
import { useSpeech } from "./useSpeech";
import type { ChatResponse, Health, Message, Pending, Preferences, Understanding } from "./types";

const uid = () =>
  (crypto as any).randomUUID?.() || `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const nowTime = () => new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });

const EXAMPLES = [
  { icon: Utensils, title: "点外卖", text: "帮我点一份牛肉面，送到公司", hint: "选店 · 算价 · 确认下单" },
  { icon: Phone, title: "打电话", text: "给妈妈打个电话", hint: "解析联系人 · 复述号码" },
  { icon: MessageSquareText, title: "发短信", text: "给妈妈发短信说我晚点到", hint: "收件人 + 正文一次说清" },
  { icon: Bell, title: "设提醒", text: "明天下午三点提醒我开会", hint: "口语时间直接解析" },
  { icon: Car, title: "打车", text: "打车去首都机场", hint: "跳转地图/打车 App" },
  { icon: CloudSun, title: "查天气", text: "明天天气怎么样", hint: "带来源标记的天气卡" },
];

const TITLES: Record<string, { title: string; sub: string }> = {
  chat: { title: "今天想办什么？", sub: "说一句自然语言，剩下交给我。" },
  orders: { title: "订单中心", sub: "沙箱外卖全链路，可追踪配送状态。" },
  reminders: { title: "提醒与待办", sub: "语音创建，本机保存，随时撤销。" },
  contacts: { title: "联系人与地址", sub: "让“妈妈”“公司”这类说法有明确指向。" },
  settings: { title: "设置", sub: "偏好、服务状态与数据。" },
};

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export default function App() {
  const [tab, setTab] = useState("chat");
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [offline, setOffline] = useState("");
  const [health, setHealth] = useState<Health | null>(null);
  const [prefs, setPrefs] = useState<Preferences>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [understanding, setUnderstanding] = useState<Understanding | null>(null);
  const [toasts, setToasts] = useState<Array<{ id: string; text: string }>>([]);
  const [showInspector, setShowInspector] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPrompt | null>(null);
  const [showAll, setShowAll] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const deviceRef = useRef<Record<string, unknown>>({});
  const installRef = useRef<InstallPrompt | null>(null);
  const sendRef = useRef<(text: string) => void>(() => undefined);

  const toast = useCallback((text: string) => {
    const id = uid();
    setToasts((list) => [...list, { id, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3200);
  }, []);

  const { supported, listening, interim, error: voiceError, voiceOn, setVoiceOn,
    start, stop, speak, setError: setVoiceError } = useSpeech((text) => sendRef.current(text));

  const send = useCallback(async (raw?: string, sidOverride?: string) => {
    const text = (raw ?? input).trim();
    const sid = sidOverride || sessionId;
    if (!text || !sid || loading) return;
    setTab("chat");
    setInput("");
    setLoading(true);
    setOffline("");
    setMessages((list) => [
      ...list,
      { id: uid(), role: "user", text, cards: [], options: [], suggestions: [],
        understanding: null, pending: null, time: nowTime() },
    ]);
    try {
      const res: ChatResponse = await api.chat(sid, text, deviceRef.current);
      applyResponse(res);
    } catch (e) {
      const msg = (e as Error).message || "网络异常";
      setOffline(`连接服务失败：${msg}`);
      setMessages((list) => [
        ...list,
        { id: uid(), role: "assistant", text: `抱歉，暂时连不上助手服务：${msg}。请确认后端已启动。`,
          cards: [], options: [], suggestions: [], understanding: null, pending: null, time: nowTime() },
      ]);
    } finally {
      setLoading(false);
    }
  }, [input, sessionId, loading]);

  useEffect(() => { sendRef.current = send; }, [send]);

  const applyResponse = (res: ChatResponse) => {
    setSessionId(res.session_id || sessionId);
    setMessages((list) => [
      ...list,
      {
        id: uid(), role: "assistant", text: res.reply, cards: res.cards || [],
        options: res.options || [], suggestions: res.suggestions || [],
        understanding: res.understanding, pending: res.pending, time: nowTime(),
      },
    ]);
    setPending(res.pending);
    setUnderstanding(res.understanding);
    if (res.speech) speak(res.speech);
    if ((res.cards || []).some((c) => ["order", "reminder", "alarm"].includes(c.kind))) {
      api.health().then(setHealth).catch(() => undefined);
    }
  };

  const doAction = async (action: "confirm" | "cancel") => {
    if (!sessionId || loading) return;
    setLoading(true);
    try {
      const res = await api.action(sessionId, action);
      applyResponse(res);
      api.health().then(setHealth).catch(() => undefined);
    } catch (e) {
      toast(`操作失败：${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const boot = useCallback(async () => {
    setBooting(true);
    setOffline("");
    try {
      const [h, p] = await Promise.all([api.health(), api.preferences()]);
      setHealth(h);
      setPrefs(p);
      if (p.voice_reply === "false") setVoiceOn(false);
      // 电量读取可能在某些浏览器里一直不 resolve，不能阻塞会话初始化
      deviceRef.current = { platform: navigator.platform, online: navigator.onLine };
      try {
        (navigator as any).getBattery?.()
          .then((battery: any) => {
            deviceRef.current = {
              ...deviceRef.current,
              battery: battery ? Math.round(battery.level * 100) : undefined,
            };
          })
          .catch(() => undefined);
      } catch {
        /* ignore */
      }
      const s = await api.newSession();
      setSessionId(s.session_id);
      setPending(null);
      setUnderstanding(null);
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (tabParam && TITLES[tabParam]) setTab(tabParam);
      const prompt = params.get("prompt");
      if (prompt) {
        window.setTimeout(() => send(prompt, s.session_id), 400);
      }
    } catch (e) {
      setOffline((e as Error).message || "无法连接后端服务");
    } finally {
      setBooting(false);
    }
  }, [send, setVoiceOn]);

  useEffect(() => {
    boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    document.documentElement.classList.toggle("big-font", prefs.big_font === "true");
  }, [prefs.big_font]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPrompt);
      installRef.current = e as InstallPrompt;
      setCanInstall(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", () => setCanInstall(false));
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (voiceError) {
      toast(voiceError);
      setVoiceError("");
    }
  }, [voiceError, setVoiceError, toast]);

  const install = async () => {
    const ev = installEvent || installRef.current;
    if (ev) {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice.outcome === "accepted") {
        setCanInstall(false);
        toast("正在安装到设备…");
      }
    } else {
      toast("请用浏览器菜单选择「安装应用 / 添加到主屏幕」。");
    }
  };

  const newChat = async () => {
    try {
      const s = await api.newSession();
      setSessionId(s.session_id);
      setMessages([]);
      setPending(null);
      setUnderstanding(null);
      setInput("");
      setTab("chat");
      toast("新对话已开始");
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const savePrefs = async (values: Record<string, string>) => {
    const next = await api.savePreferences(values);
    setPrefs(next);
    api.health().then(setHealth).catch(() => undefined);
  };

  const resetDemo = async () => {
    await api.resetDemo();
    const s = await api.newSession();
    setSessionId(s.session_id);
    setMessages([]);
    setPending(null);
    setUnderstanding(null);
    api.health().then(setHealth).catch(() => undefined);
  };

  const deleteReminder = async (id: string) => {
    try {
      await api.deleteReminder(id);
      toast("提醒已撤销");
      api.health().then(setHealth).catch(() => undefined);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const sendFromPanel = (text: string) => {
    setTab("chat");
    window.setTimeout(() => send(text), 60);
  };

  const latestAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const hasUser = messages.some((m) => m.role === "user");
  const header = TITLES[tab] || TITLES.chat;
  const hour = new Date().getHours();
  const hello = hour < 6 ? "夜深了" : hour < 11 ? "早上好" : hour < 14 ? "中午好" : hour < 18 ? "下午好" : "晚上好";
  const nickname = prefs.nickname || "朋友";

  return (
    <div className="app-shell">
      <Sidebar active={tab} onChange={setTab} health={health} canInstall={canInstall}
        onInstall={install} onNew={newChat} />

      <main className="main">
        <header className="topbar">
          <div className="topbar-title">
            <div className="topbar-eyebrow">{hello}，{nickname} · {new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" })}</div>
            <h1>{header.title}</h1>
            <p>{header.sub}</p>
          </div>
          <div className="topbar-actions">
            <span className="sandbox-chip"><ShieldCheck size={13} /> 沙箱演示</span>
            <button type="button" className={`icon-btn ${voiceOn ? "on" : ""}`} title={voiceOn ? "关闭语音播报" : "开启语音播报"}
              onClick={() => { setVoiceOn(!voiceOn); toast(voiceOn ? "语音播报已关闭" : "语音播报已开启"); speak("语音播报已开启"); }}>
              {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <button type="button" className="icon-btn inspector-toggle" title="查看意图理解"
              onClick={() => setShowInspector(true)}>
              <PanelRight size={18} />
            </button>
          </div>
        </header>

        {offline && (
          <div className="offline-banner">
            <WifiOff size={16} />
            <span>未连接后端服务：{offline}</span>
            <button type="button" onClick={boot}><RefreshCw size={14} /> 重试</button>
          </div>
        )}

        {booting ? (
          <div className="boot-screen">
            <span className="boot-orb"><Sparkles size={26} /></span>
            <div>正在唤醒灵犀…</div>
            <small>加载意图引擎与本地数据</small>
          </div>
        ) : tab === "chat" ? (
          <div className="chat-layout">
            <div className="chat-scroll" ref={scrollRef}>
              {!hasUser && (
                <section className="hero">
                  <div className="hero-eyebrow"><Sparkles size={14} /> SMART PHONE AGENT</div>
                  <h2>一句话，<span className="grad-text">把事办成。</span></h2>
                  <p className="hero-sub">
                    不只是聊天。点外卖、打电话、发短信、设提醒、打车导航、记笔记、翻译——
                    说一句，我先理解，再帮你执行。
                  </p>
                  <div className="example-grid">
                    {EXAMPLES.map(({ icon: Icon, title, text, hint }) => (
                      <button type="button" className="example-card" key={title} onClick={() => send(text)}>
                        <span className="example-icon"><Icon size={19} /></span>
                        <span className="example-main">
                          <strong>{title}</strong>
                          <span>{text}</span>
                          <em>{hint}</em>
                        </span>
                        <ArrowRight size={16} className="example-arrow" />
                      </button>
                    ))}
                  </div>
                  <div className="capability-row">
                    <span><StickyNote size={13} /> 记笔记</span>
                    <span><Languages size={13} /> 翻译</span>
                    <span><MapPin size={13} /> 导航</span>
                    <span><Search size={13} /> 搜索</span>
                    <span><Bell size={13} /> 闹钟/倒计时</span>
                    <span><CheckCircle2 size={13} /> 打开应用</span>
                  </div>
                  <div className="hero-note">
                    <ShieldCheck size={13} /> 对外发送与花钱的操作都会先给你看清单；外卖为沙箱订单，支付不扣款。
                  </div>
                </section>
              )}

              {messages.slice(showAll ? 0 : -40).map((m, i, arr) => {
                const isLast = i === arr.length - 1 && m.id === latestAssistant?.id;
                return (
                  <div className={`msg-row ${m.role}`} key={m.id}>
                    {m.role === "assistant" && <span className="avatar assistant"><Sparkles size={16} /></span>}
                    <div className="msg-content">
                      <div className={`bubble ${m.role}`}>
                        <div className="bubble-text">{m.text}</div>
                        {m.cards.length > 0 && (
                          <div className="bubble-cards">
                            {m.cards.map((card, ci) => (
                              <CardView key={ci} card={card} active={!!isLast && !!pending}
                                onAction={doAction} onSend={send} onNavigate={setTab}
                                onDeleteReminder={deleteReminder} onToast={toast} />
                            ))}
                          </div>
                        )}
                        {isLast && m.options.length > 0 && m.cards.length === 0 && (
                          <div className="option-row">
                            {m.options.map((o) => (
                              <button type="button" className="option-chip" key={o.value} onClick={() => send(o.value)}>
                                {o.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="msg-time">{m.time}</div>
                    </div>
                    {m.role === "user" && <span className="avatar user">{nickname.slice(0, 1)}</span>}
                  </div>
                );
              })}

              {messages.length > 40 && !showAll && (
                <button type="button" className="load-more" onClick={() => setShowAll(true)}>查看更早的对话</button>
              )}

              {loading && (
                <div className="msg-row assistant">
                  <span className="avatar assistant"><Sparkles size={16} /></span>
                  <div className="bubble assistant typing"><span /><span /><span /></div>
                </div>
              )}
            </div>

            <div className="composer-wrap">
              {!!latestAssistant?.suggestions.length && !loading && !pending && (
                <div className="suggestion-row">
                  {latestAssistant.suggestions.slice(0, 4).map((s) => (
                    <button type="button" key={s} onClick={() => send(s)}>{s}</button>
                  ))}
                </div>
              )}
              <div className={`composer ${listening ? "listening" : ""}`}>
                <textarea
                  ref={textareaRef}
                  value={listening && interim ? interim : input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    const el = e.target;
                    el.style.height = "auto";
                    el.style.height = `${Math.min(140, el.scrollHeight)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  placeholder={listening ? "正在聆听，请说…" : "说一句话，例如：帮我点一份牛肉面"}
                  disabled={listening}
                />
                <div className="composer-actions">
                  <button type="button" className={`mic-btn ${listening ? "live" : ""}`}
                    title={supported ? (listening ? "停止聆听" : "语音输入") : "当前浏览器不支持语音识别"}
                    onClick={() => {
                      if (!supported) {
                        toast("当前浏览器不支持语音识别，请使用文字输入（Chrome / Edge 手机版支持）。");
                        return;
                      }
                      listening ? stop() : start();
                    }}>
                    {listening ? <MicOff size={19} /> : <Mic size={19} />}
                    {listening && <span className="mic-ring" />}
                  </button>
                  <button type="button" className="send-btn" disabled={!input.trim() || loading} onClick={() => send()}>
                    <ArrowUp size={19} />
                  </button>
                </div>
              </div>
              <div className="composer-hint">
                <span>Enter 发送 · Shift + Enter 换行</span>
                <span className="hint-sep">·</span>
                <span>{supported ? "语音识别由浏览器提供" : "语音识别不可用，可文字输入"}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="panel-scroll">
            {tab === "orders" && <OrdersPanel onSend={sendFromPanel} onToast={toast} />}
            {tab === "reminders" && <RemindersPanel onSend={sendFromPanel} onToast={toast} />}
            {tab === "contacts" && <ContactsPanel onToast={toast} />}
            {tab === "settings" && (
              <SettingsPanel health={health} prefs={prefs} voiceOn={voiceOn} onVoiceOn={setVoiceOn}
                onSave={savePrefs} onInstall={install} canInstall={canInstall} onReset={resetDemo} onToast={toast} />
            )}
          </div>
        )}
      </main>

      <Inspector understanding={understanding} pending={pending} health={health} />

      {showInspector && (
        <div className="drawer-overlay" onClick={() => setShowInspector(false)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="drawer-close" onClick={() => setShowInspector(false)}><X size={18} /></button>
            <Inspector understanding={understanding} pending={pending} health={health} />
          </div>
        </div>
      )}

      <MobileNav active={tab} onChange={setTab} />

      <div className="toast-stack">
        {toasts.map((t) => (
          <div className="toast" key={t.id}><CheckCircle2 size={15} /> {t.text}</div>
        ))}
      </div>
    </div>
  );
}
