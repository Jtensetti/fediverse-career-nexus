/**
 * One-time service notice about a terms version. No side effects at import; index.ts wires
 * the real dependencies. Recipients follow the digest's rules for a real address: an active
 * profile, a confirmed Auth address that is not a placeholder, and an account that is not
 * blocked. Each address is claimed in the database before its single private email.
 */
import { deliverableEmail } from "../_shared/deliverable-email.ts";

export const TERMS_VERSION = "2027-01-23";
export const CONFIRM_PHRASE = `send-terms-notice-${TERMS_VERSION}`;
export const CONTACT = "jtensetti@protonmail.com";

export interface AudienceRow { user_id: string; email: string | null; confirmed: boolean; banned: boolean; profile_state: "active" | "deleted" | "missing" }
export interface TermsNoticeDeps {
  audience(): Promise<AudienceRow[]>;
  recorded(): Promise<{ user_id: string; email_hash: string; state: "claimed" | "sent" | "failed"; attempts: number }[]>;
  hash(email: string): Promise<string>;
  claim(userId: string, emailHash: string): Promise<boolean>;
  finish(userId: string, sent: boolean): Promise<void>;
  send(to: string, idempotencyKey: string): Promise<void>;
  pause(): Promise<void>;
  log(message: string): void;
}
type Reason = "no_profile" | "deleted" | "blocked" | "unconfirmed" | "placeholder_or_invalid" | "duplicate_address" | "already_sent" | "in_progress" | "attempts_exhausted";

export interface TermsNoticeResult { success: true; version: string; dryRun: boolean; accounts: number; eligible: number; wouldSend?: number; refused?: "count_changed"; sent?: number; failed?: number; skipped: Partial<Record<Reason, number>> }
export async function runTermsNotice(deps: TermsNoticeDeps, options: { dryRun: boolean; expect?: number }): Promise<TermsNoticeResult> {
  const skipped: Partial<Record<Reason, number>> = {};
  const skip = (reason: Reason) => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  const rows = await deps.audience();
  const seen = new Set<string>();
  const eligible: { userId: string; email: string; hash: string }[] = [];
  for (const row of rows) {
    if (row.profile_state === "missing") { skip("no_profile"); continue; }
    if (row.profile_state === "deleted") { skip("deleted"); continue; }
    if (row.banned) { skip("blocked"); continue; }
    if (!row.confirmed) { skip("unconfirmed"); continue; }
    if (!deliverableEmail(row.email)) { skip("placeholder_or_invalid"); continue; }
    const email = row.email!.trim().toLowerCase();
    if (seen.has(email)) { skip("duplicate_address"); continue; }
    seen.add(email);
    eligible.push({ userId: row.user_id, email, hash: await deps.hash(email) });
  }

  const recorded = await deps.recorded();
  const byUser = new Map(recorded.map(r => [r.user_id, r]));
  const hashes = new Map(recorded.map(r => [r.email_hash, r]));
  const due = eligible.filter(person => {
    const line = byUser.get(person.userId) ?? hashes.get(person.hash);
    if (!line) return true;
    if (line.state === "sent") { skip("already_sent"); return false; }
    if (line.state === "claimed") { skip("in_progress"); return false; }
    if (line.attempts >= 3 || line.user_id !== person.userId) { skip("attempts_exhausted"); return false; }
    return true;
  });
  const base = { success: true as const, version: TERMS_VERSION, dryRun: options.dryRun, accounts: rows.length, eligible: eligible.length };
  if (options.dryRun) return { ...base, wouldSend: due.length, skipped };
  // The approved number of recipients must still be exact; otherwise nothing is claimed or sent.
  if (options.expect !== due.length) return { ...base, wouldSend: due.length, refused: "count_changed", sent: 0, failed: 0, skipped };

  let sent = 0, failed = 0;
  for (const person of due) {
    let claimed = false;
    try { claimed = await deps.claim(person.userId, person.hash); } catch { failed++; continue; }
    if (!claimed) { skip("in_progress"); continue; }
    try {
      await deps.send(person.email, `terms-notice/${TERMS_VERSION}/${person.userId}`);
    } catch {
      failed++;
      deps.log("Terms notice delivery failed");
      try { await deps.finish(person.userId, false); } catch { /* stays claimed: never resent automatically */ }
      continue;
    }
    sent++;
    try { await deps.finish(person.userId, true); } catch { deps.log("Terms notice ledger update failed after delivery"); }
    await deps.pause();
  }
  return { ...base, sent, failed, skipped };
}

/** Dry run unless the body says otherwise, with the exact confirmation phrase. */
export function termsNoticeOptions(text: string): { dryRun: boolean; expect?: number } | null {
  const trimmed = text.slice(0, 4096).trim();
  if (!trimmed) return { dryRun: true };
  let body: unknown;
  try { body = JSON.parse(trimmed); } catch { return null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { dryRun, confirm, version, expect } = body as Record<string, unknown>;
  if (version !== undefined && version !== TERMS_VERSION) return null;
  if (dryRun === undefined || dryRun === true) return { dryRun: true };
  if (dryRun !== false || confirm !== CONFIRM_PHRASE || version !== TERMS_VERSION) return null;
  if (typeof expect !== "number" || !Number.isInteger(expect) || expect < 1 || expect > 500) return null;
  return { dryRun: false, expect };
}

export const SUBJECT = "Nya användarvillkor för Nolto från 23 januari 2027 / New Nolto terms from 23 January 2027";

/** Plain text only: no images and no rewritten links, so nothing in the message can track a reader. */
export function termsNoticeText(site = "https://nolto.social") {
  return `Hej,

Du får det här mejlet eftersom du har ett konto på Nolto. Det är ett servicemeddelande, inte reklam, och det skickas en gång.

Från den 23 januari 2027 gäller nya användarvillkor.

Varför: Vi förtydligar hur dina inlägg sprids till andra servrar och vad som händer när du raderar dem. Reglerna för moderering, anmälan och omprövning ingår nu i villkoren, så att beslut blir lättare att förstå och ifrågasätta.

Villkoren: ${site}/terms/${TERMS_VERSION}
Moderering och DSA: ${site}/dsa

Mejlet kräver ingen åtgärd från dig. Vill du inte fortsätta använda Nolto kan du när som helst avsluta avtalet genom att radera ditt konto. Mejla oss om du vill få ut dina uppgifter eller begära radering, även om du inte kan logga in.

Kontakt: Jonatan Tensetti, ${CONTACT}

---

Hello,

You are receiving this email because you have an account on Nolto. It is a service notice, not marketing, and it is sent once.

New terms of service apply from 23 January 2027.

Why: We clarify how your posts travel to other servers and what happens when you delete them. The rules on moderation, reporting and review are now part of the terms, so that decisions are easier to understand and challenge.

The terms: ${site}/terms/${TERMS_VERSION}
Moderation and the DSA: ${site}/dsa

This email requires no action from you. If you do not want to keep using Nolto, you can end the agreement at any time by deleting your account. Email us for a copy of your data or to request deletion, even if you cannot sign in.

Contact: Jonatan Tensetti, ${CONTACT}
`;
}
