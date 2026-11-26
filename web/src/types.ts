/** 与后端 /api 响应保持一致的类型定义。 */

export type Risk = "auto" | "confirm" | "blocked";

export interface Option {
  label: string;
  value: string;
}

export interface Understanding {
  intent: string;
  label: string;
  confidence: number;
  slots: Record<string, unknown>;
  missing: string[];
  risk: Risk;
  risk_label: string;
  tool: string;
  reason: string;
  question: string;
  options: Option[];
  alternatives: Array<Record<string, unknown>>;
  trace: string[];
  engine: "rule" | "llm" | "dialogue" | string;
}

export interface Pending {
  intent: string;
  label: string;
  stage: "collect" | "confirm" | string;
  question: string;
  missing: string[];
}

export interface Card {
  kind: string;
  title?: string;
  [key: string]: unknown;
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

export interface Reminder {
  id: string;
  title: string;
  due_at: string;
  due_text: string;
  repeat_rule: string;
  status: string;
  source?: string;
  created_at: string;
}

export interface OrderItem {
  item_id?: string;
  name: string;
  price: number;
  qty: number;
  subtotal: number;
}

export interface Pricing {
  items_total: number;
  delivery_fee: number;
  packaging_fee: number;
  discount: number;
  total: number;
}

export interface Order {
  id: string;
  order_no: string;
  merchant_name: string;
  items: OrderItem[];
  pricing: Pricing;
  address: string;
  phone?: string;
  note?: string;
  status: string;
  status_label: string;
  progress: number;
  eta_minutes: number;
  eta_text: string;
  created_at: string;
  timeline: Array<{ status: string; label: string; detail: string; done: boolean; active: boolean }>;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  alias: string[];
  relation: string;
  color: string;
  favorite: boolean;
}

export interface Address {
  id: string;
  label: string;
  detail: string;
  contact_name: string;
  phone: string;
  is_default: boolean;
}

export interface Preferences {
  [key: string]: string;
}

export interface Health {
  ok: boolean;
  app: string;
  version: string;
  time: string;
  llm: { configured: boolean; mode: string; model: string; active: boolean };
  web: boolean;
  stats: { contacts: number; addresses: number; reminders: number; orders: number };
  city: string;
}

export interface Dashboard {
  reminders: Reminder[];
  orders: Order[];
  contacts: Contact[];
  addresses: Address[];
  tasks: Array<Record<string, unknown>>;
  notes: Array<Record<string, unknown>>;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  cards: Card[];
  options: Option[];
  suggestions: string[];
  understanding: Understanding | null;
  pending: Pending | null;
  time: string;
  welcome?: boolean;
}
