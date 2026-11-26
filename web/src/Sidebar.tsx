import {
  Bell, Download, MessageSquare, Plus, ReceiptText, Settings, Sparkles, Users,
} from "lucide-react";
import type { Health } from "./types";

const NAV = [
  { key: "chat", label: "对话", icon: MessageSquare },
  { key: "orders", label: "订单", icon: ReceiptText },
  { key: "reminders", label: "提醒", icon: Bell },
  { key: "contacts", label: "联系人", icon: Users },
  { key: "settings", label: "设置", icon: Settings },
];

interface Props {
  active: string;
  onChange: (key: string) => void;
  health: Health | null;
  canInstall: boolean;
  onInstall: () => void;
  onNew: () => void;
}

export function Sidebar({ active, onChange, health, canInstall, onInstall, onNew }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark"><Sparkles size={19} /></span>
        <div>
          <div className="brand-name">灵犀</div>
          <div className="brand-sub">会办事的手机助手</div>
        </div>
      </div>

      <button type="button" className="new-chat" onClick={onNew}>
        <Plus size={16} /> 开始新对话
      </button>

      <nav className="nav">
        {NAV.map(({ key, label, icon: Icon }) => (
          <button
            type="button"
            key={key}
            className={`nav-item ${active === key ? "active" : ""}`}
            onClick={() => onChange(key)}
          >
            <Icon size={18} />
            <span>{label}</span>
            {key === "orders" && health?.stats?.orders ? (
              <span className="nav-count">{health.stats.orders}</span>
            ) : null}
            {key === "reminders" && health?.stats?.reminders ? (
              <span className="nav-count">{health.stats.reminders}</span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="sidebar-spacer" />

      {canInstall && (
        <button type="button" className="install-card" onClick={onInstall}>
          <span className="install-icon"><Download size={17} /></span>
          <span>
            <strong>安装到手机</strong>
            <small>像原生 App 一样使用</small>
          </span>
        </button>
      )}

      <div className="side-status">
        <div className="side-status-row">
          <span className={`live-dot ${health ? "on" : ""}`} />
          <span>{health ? "服务已连接" : "正在连接服务"}</span>
          <span className="version">v{health?.version || "2.0"}</span>
        </div>
        <div className="side-status-sub">
          {health?.llm?.active ? `LLM 兜底 · ${health.llm.model}` : "规则引擎 · 离线可用"}
        </div>
      </div>
    </aside>
  );
}

export function MobileNav({ active, onChange }: { active: string; onChange: (key: string) => void }) {
  return (
    <nav className="mobile-nav">
      {NAV.map(({ key, label, icon: Icon }) => (
        <button
          type="button"
          key={key}
          className={`mobile-nav-item ${active === key ? "active" : ""}`}
          onClick={() => onChange(key)}
        >
          <Icon size={20} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
