import { useState } from "react";
import {
  Braces, CheckCircle2, CircleDashed, Cpu, GitBranch, Layers, LockKeyhole,
  MessageSquareQuote, ShieldCheck, Sparkles, Wand2,
} from "lucide-react";
import type { Health, Pending, Understanding } from "./types";

interface Props {
  understanding: Understanding | null;
  pending: Pending | null;
  health: Health | null;
}

const SLOT_LABELS: Record<string, string> = {
  contact: "联系人", contact_name: "称呼", phone: "号码", body: "短信内容",
  items: "餐品", merchant: "商家", address: "地址", note: "备注",
  time: "时间", title: "事项", city: "城市", date: "日期", date_label: "日期",
  destination: "目的地", mode: "出行方式", query: "检索词", app: "应用",
  content: "内容", minutes: "时长", label: "名称", target: "目标语言",
  target_name: "目标语言", text: "原文", reason: "原因", item: "项目",
  day: "日期", iso: "时间", human: "时间",
};

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "contact" && typeof value === "object") return String((value as any).name || "");
  if (key === "address" && typeof value === "object") return String((value as any).label || "");
  if (key === "merchant" && typeof value === "object") return String((value as any).name || "");
  if (key === "platform" && typeof value === "object") return String((value as any).name || "");
  if (key === "time" && typeof value === "object") return String((value as any).human || "");
  if (key === "items" && Array.isArray(value)) {
    return value.map((v: any) => `${v.name || v.label || v}×${v.qty || 1}`).join("、");
  }
  if (Array.isArray(value)) return value.length ? `${value.length} 项` : "—";
  if (typeof value === "object") return JSON.stringify(value);
  if (key === "minutes") return `${value} 分钟`;
  return String(value);
}

const HIDDEN_SLOTS = new Set(["alternatives", "handoff_only", "address_assumed", "_multi_items"]);

export function Inspector({ understanding: u, pending, health }: Props) {
  const [showRaw, setShowRaw] = useState(false);
  const confidence = Math.round((u?.confidence ?? 0) * 100);
  const confClass = confidence >= 80 ? "high" : confidence >= 60 ? "mid" : "low";

  const slots = Object.entries(u?.slots || {}).filter(
    ([k, v]) => !k.startsWith("_") && !HIDDEN_SLOTS.has(k) && v !== null && v !== "" && v !== undefined
      && !(Array.isArray(v) && v.length === 0)
  );

  return (
    <aside className="inspector">
      <div className="inspector-head">
        <div className="inspector-title">
          <span className="inspector-icon"><Wand2 size={16} /></span>
          意图理解
        </div>
        <span className={`engine-badge ${u?.engine === "llm" ? "llm" : "rule"}`}>
          <Cpu size={12} />
          {u?.engine === "llm" ? "LLM + 规则" : u?.engine === "dialogue" ? "多轮对话" : "规则引擎"}
        </span>
      </div>

      {!u ? (
        <div className="inspector-empty">
          <p>每句话都会经过一条可解释的理解流水线，而不是直接丢给模型执行。</p>
          <div className="pipeline">
            {[
              ["归一化", "去噪、统一标点与数字"],
              ["意图识别", "23 类可执行意图"],
              ["槽位抽取", "联系人/时间/餐品/地址"],
              ["策略判定", "自动 / 确认 / 拦截"],
            ].map(([title, desc], i) => (
              <div className="pipeline-step" key={title}>
                <span className="pipeline-index">{i + 1}</span>
                <div>
                  <div className="pipeline-title">{title}</div>
                  <div className="pipeline-desc">{desc}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="inspector-tip">
            <Sparkles size={14} /> 说一句话，这里会实时显示意图、置信度和槽位。
          </div>
        </div>
      ) : (
        <div className="inspector-body">
          <div className="intent-headline">
            <div>
              <div className="intent-label">{u.label}</div>
              <div className="intent-key">{u.intent} · {u.tool || "chat"}</div>
            </div>
            <div className={`confidence ${confClass}`}>
              <span>{confidence}</span><small>%</small>
            </div>
          </div>
          <div className="confidence-bar">
            <span className={confClass} style={{ width: `${confidence}%` }} />
          </div>
          <div className="intent-badges">
            <span className={`risk risk-${u.risk}`}>{u.risk_label}</span>
            {pending?.stage === "confirm" && <span className="risk risk-confirm">等待确认</span>}
            {pending?.stage === "collect" && <span className="risk risk-collect">补全信息</span>}
          </div>

          <div className="inspector-section">
            <div className="section-label"><Layers size={13} /> 槽位</div>
            {slots.length === 0 ? (
              <div className="section-empty">这个意图不需要额外参数</div>
            ) : (
              <div className="slot-list">
                {slots.map(([k, v]) => (
                  <div className="slot" key={k}>
                    <span className="slot-key">{SLOT_LABELS[k] || k}</span>
                    <span className="slot-value">{formatValue(k, v)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {u.missing.length > 0 && (
            <div className="inspector-section">
              <div className="section-label"><CircleDashed size={13} /> 待补全</div>
              <div className="missing-list">
                {u.missing.map((m) => <span key={m}>{SLOT_LABELS[m] || m}</span>)}
              </div>
            </div>
          )}

          {u.reason && (
            <div className="reason-line">
              <MessageSquareQuote size={14} /> {u.reason}
            </div>
          )}

          <div className="inspector-section">
            <div className="section-label"><GitBranch size={13} /> 理解轨迹</div>
            <div className="trace">
              {(u.trace || []).map((t, i) => (
                <div className="trace-item" key={i}>
                  <CheckCircle2 size={12} />
                  <span>{t}</span>
                </div>
              ))}
            </div>
          </div>

          <button type="button" className="raw-toggle" onClick={() => setShowRaw((v) => !v)}>
            <Braces size={13} /> {showRaw ? "收起原始数据" : "查看原始 JSON"}
          </button>
          {showRaw && <pre className="raw-json">{JSON.stringify(u, null, 2)}</pre>}
        </div>
      )}

      <div className="policy-box">
        <div className="policy-box-title"><ShieldCheck size={14} /> 执行边界</div>
        <div className="policy-line"><span className="dot auto" /><span>只读/本地可逆动作直接执行</span></div>
        <div className="policy-line"><span className="dot confirm" /><span>电话、短信、下单、打车先确认</span></div>
        <div className="policy-line"><span className="dot blocked" /><span>转账、医疗诊断、隐私请求直接拦截</span></div>
        <div className="policy-engine">
          <LockKeyhole size={12} />
          {health?.llm?.active ? `LLM 兜底已启用 · ${health.llm.model}` : "规则引擎本地运行 · 未配置 LLM"}
        </div>
      </div>
    </aside>
  );
}
