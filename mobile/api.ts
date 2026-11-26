import type { ChatResponse, Health, Order, Reminder } from "./types";

export class Api {
  constructor(public base: string) {}

  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(this.base.replace(/\/$/, "") + path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        const data = await res.json();
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail ?? data);
      } catch {
        /* ignore */
      }
      throw new Error(detail || `请求失败 ${res.status}`);
    }
    return res.json() as Promise<T>;
  }

  health() { return this.req<Health>("/api/health"); }
  session() { return this.req<ChatResponse>("/api/session", { method: "POST" }); }
  chat(session_id: string, text: string, device?: Record<string, unknown>) {
    return this.req<ChatResponse>("/api/chat", {
      method: "POST",
      body: JSON.stringify({ session_id, text, device }),
    });
  }
  action(session_id: string, action: "confirm" | "cancel") {
    return this.req<ChatResponse>("/api/action", {
      method: "POST",
      body: JSON.stringify({ session_id, action }),
    });
  }
  orders() { return this.req<Order[]>("/api/orders"); }
  advance(id: string) { return this.req<Order>(`/api/orders/${id}/advance`, { method: "POST" }); }
  reminders() { return this.req<Reminder[]>("/api/reminders"); }
  deleteReminder(id: string) {
    return this.req<{ ok: boolean }>(`/api/reminders/${id}`, { method: "DELETE" });
  }
}
