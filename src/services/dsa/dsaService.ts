import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export interface Decision {
  id?: string; level: number; created_at: string; measure: string; review_result: string | null; basis: string; basis_reference: string | null;
  automated_detection: boolean; automated_decision: boolean; implementation: string; implementation_note?: string | null;
  facts: string | null; source_kind: string | null; explanation: string | null; reporter_note?: string | null; scope: string | null; duration: string | null;
  decided_by_me?: boolean; decider?: string | null; affected_notified?: boolean;
  duration_days?: number | null; duration_indefinite?: boolean; implementation_proof?: string | null; implementation_outcome?: string | null;
}
export interface ContentState {
  supported: boolean; reason?: string; kind?: string; deleted?: boolean; status?: string; revision?: string;
  hidden_by_this_case?: boolean; hidden_by_other_case?: boolean; edited_since_hidden?: boolean;
}
export interface Restriction { id: string; kind: string; hidden_at: string; ends_at: string | null; lifted_at: string | null; lift_reason: string | null; lift_outcome: string | null; period_ended: boolean }
export interface PartyView {
  id: string; ref: string; party: "reporter" | "affected"; status: string; kind: string; created_at: string;
  content_url: string | null; content_type: string | null; explanation: string | null; decisions: Decision[];
  appeal_open: boolean; own_appeal_open: boolean; can_appeal: boolean; appeal_until: string | null; review_blocked: boolean;
}
export interface QueueItem {
  id: string; ref: string; source: string; kind: string; category: string; status: string; priority: string; due_at: string | null; created_at: string;
  assignee: string | null; open_appeal: boolean; pending_implementation: boolean; restriction_ended?: boolean; review_blocked: boolean; needs_action: boolean;
}
export interface TrailEvent { at: string; kind: string; detail: Record<string, unknown>; actor: string | null }
export interface StaffCase {
  case: {
    id: string; ref: string; source: string; kind: string; category: string; content_url: string | null; content_type: string | null; content_id: string | null;
    explanation: string | null; country: string | null; language: string; status: string; priority: string; due_at: string | null; created_at: string;
    automated_detection: boolean; identity_withheld: boolean; reporter_kind: "member" | "external" | "none";
    reporter: { name: string | null; email: string | null; username: string | null } | null;
    affected_username: string | null; affected_remote: string | null; assignee: string | null; own_party: boolean | null; erased: boolean;
  };
  decisions: Decision[];
  appeals: { id: string; party: string; statement: string; status: string; created_at: string; level: number }[];
  events: TrailEvent[];
  mail: { party: string; template: string; state: string; attempts: number; created_at: string; sent_at: string | null }[];
  content?: ContentState; restrictions?: Restriction[];
  reviewer_available: boolean; next_level: number;
}
export interface Order {
  id: string; public_ref: string; article: string; authority_name: string; authority_country: string | null; authority_contact: string | null;
  order_reference: string | null; legal_basis: string; scope: string; territory: string | null; content_url: string | null; target_username: string | null;
  received_at: string; received_via: string | null; deadline_at: string | null; status: string; verification_note: string | null; verified_at: string | null;
  receipt_confirmed_at: string | null; effect_given: string | null; response_summary: string | null; responded_at: string | null;
  disclosure_delay_until: string | null; disclosure_delay_reason: string | null; disclosure_blocked: boolean; user_informed_at: string | null; events: TrailEvent[];
}
export type Cell = number | "<5" | null;
export interface Stats {
  from: string; to: string; public: boolean; cases: Cell; undecided: Cell; by_source: Record<string, Cell>; by_kind: Record<string, Cell>;
  by_category: Record<string, number> | null; by_measure: Record<string, Cell>; by_basis: Record<string, Cell>; median_hours_to_decision: number | null;
  automated_detection: Cell; automated_decisions: Cell; reviews_requested: Cell; reviews_open: Cell; review_results: Record<string, Cell>;
  orders: Record<string, Cell>; orders_by_country: Record<string, number> | null; orders_median_hours_to_answer: number | null;
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  // The generated types list these functions; the loose call keeps one helper for all of them.
  const { data, error } = await (supabase.rpc as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export type CallResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; fields?: Record<string, string> };
async function call<T>(fn: string, body: Record<string, unknown>): Promise<CallResult<T>> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (!error) return { ok: true, data: data as T };
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    const detail = await response.json().catch(() => ({}));
    return { ok: false, status: response.status, error: typeof detail.error === "string" ? detail.error : "unavailable", fields: detail.fields };
  }
  return { ok: false, status: 0, error: "unavailable" };
}

export const submitNotice = (notice: Record<string, unknown>) => call<{ ref: string; receipt_email: boolean }>("dsa-notice", notice);
export const openCaseLink = (token: string) => call<PartyView>("dsa-case", { token });
export const requestLinkReview = (token: string, statement: string) => call<{ ok: boolean; review_blocked: boolean }>("dsa-case", { token, action: "review", statement });
export const myCases = () => rpc<PartyView[]>("dsa_my_cases");
export const requestMyReview = (caseId: string, party: string, statement: string) => rpc<{ ok: boolean; review_blocked: boolean }>("dsa_my_appeal", { p_case: caseId, p_party: party, p_statement: statement });
export const staffQueue = (all: boolean) => rpc<QueueItem[]>("dsa_staff_queue", { p_all: all });
export const staffCase = (id: string) => rpc<StaffCase>("dsa_staff_case", { p_case: id });
export const staffTriage = (id: string, changes: Record<string, unknown>) => rpc<void>("dsa_staff_triage", { p_case: id, p: changes });
export const staffDecide = (id: string, decision: Record<string, unknown>) => rpc<{ level: number; implementation: string }>("dsa_staff_decide", { p_case: id, p: decision });
export const staffImplement = (decisionId: string, note: string, confirmUnverified: boolean) => rpc<void>("dsa_staff_implement", { p_decision: decisionId, p: { note, confirm_unverified: confirmUnverified } });
/** The database hides or restores the item itself, after checking it is the version the staff member confirmed. */
export const staffApplyContent = (decisionId: string, revision: string | undefined) => rpc<{ outcome: string; implemented: boolean }>("dsa_staff_apply_content", { p_decision: decisionId, p: { confirm: true, revision } });
export const staffEndRestriction = (restrictionId: string, revision: string | undefined) => rpc<{ outcome: string }>("dsa_staff_end_restriction", { p_restriction: restrictionId, p: { confirm: true, revision } });
export const staffOpen = (fields: Record<string, unknown>) => rpc<string>("dsa_staff_open", { p: fields });
export const listOrders = () => rpc<Order[]>("dsa_orders");
export const createOrder = (fields: Record<string, unknown>) => rpc<string>("dsa_order_create", { p: fields });
export const orderAction = (id: string, action: string, fields: Record<string, unknown>) => rpc<void>("dsa_order_action", { p_order: id, p_action: action, p: fields });
export const staffStats = (from: string, to: string) => rpc<Stats>("dsa_transparency", { p_from: from, p_to: to });
export const publicStats = (year: number) => rpc<Stats>("dsa_public_transparency", { p_year: year });

/** Flat rows for a downloadable report; contains counts only. */
export function statsRows(stats: Stats): [string, string][] {
  const rows: [string, string][] = [["period_from", stats.from], ["period_to", stats.to]];
  const add = (key: string, value: unknown) => rows.push([key, value === null || value === undefined ? "" : String(value)]);
  for (const [key, value] of Object.entries(stats)) {
    if (["from", "to", "public"].includes(key)) continue;
    if (value && typeof value === "object") for (const [inner, count] of Object.entries(value as Record<string, unknown>)) add(`${key}.${inner}`, count);
    else add(key, value);
  }
  return rows;
}
export const statsCsv = (stats: Stats) => ["measure,value", ...statsRows(stats).map(([key, value]) => `${key},${/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value}`)].join("\n");
