/** 与后端 /api 对应的最小类型集。 */
export interface Option { label: string; value: string }

export interface Pending {
  intent: string;
  label: string;
  stage: string;
  question: string;
  missing: string[];
}

export interface Understanding {
  intent: string;
  label: string;
  confidence: number;
  slots: Record<string, unknown>;
  missing: string[];
  risk: string;
  risk_label: string;
  tool: string;
  reason: string;
  trace: string[];
  engine: string;
}

export interface Card {
  kind: string;
  [key: string]: any;
}

export interface ChatResponse {
  session_id: string;
  reply: string;
  speech: string;
  kind: string;
  cards: Card[];
  card: Card | null;
  understanding: Understanding | null;
  pending: Pending | null;
  suggestions: string[];
  options: Option[];
}

export interface Order {
  id: string;
  order_no: string;
  merchant_name: string;
  items: Array<{ name: string; qty: number; price: number; subtotal: number }>;
  pricing: { total: number; items_total: number; delivery_fee: number; packaging_fee: number };
  address: string;
  status: string;
  status_label: string;
  eta_text: string;
  progress: number;
  note?: string;
  timeline: Array<{ label: string; done: boolean; active: boolean; detail: string }>;
}

export interface Reminder {
  id: string;
  title: string;
  due_text: string;
  due_at: string;
  status: string;
}

export interface Health {
  ok: boolean;
  app: string;
  version: string;
  llm: { active: boolean; model: string };
  stats: { contacts: number; addresses: number; reminders: number; orders: number };
}
