import { ok as assert, deepStrictEqual as assertEquals } from "node:assert/strict";
import { CONFIRM_PHRASE, runTermsNotice, termsNoticeOptions, termsNoticeText, type AudienceRow, type TermsNoticeDeps } from "../functions/send-terms-notice/handler.ts";

const row = (id: string, email: string | null, over: Partial<AudienceRow> = {}): AudienceRow => ({ user_id: id, email, confirmed: true, banned: false, profile_state: "active", ...over });
const AUDIENCE = [
  row("a", "Ada@Real-Mail.se"), row("b", "ben@real-mail.se"),
  row("c", "ada@real-mail.se"),                                  // same mailbox as a
  row("d", "dan@real-mail.se", { confirmed: false }),
  row("e", "eve@real-mail.se", { banned: true }),
  row("f", "fay@real-mail.se", { profile_state: "deleted" }),
  row("g", "gus@real-mail.se", { profile_state: "missing" }),
  row("h", "h@mastodon.social.federated.local"), row("i", "x@signin.nolto.invalid"), row("j", null),
];

function harness(sendFails: string[] = []) {
  const ledger = new Map<string, { user_id: string; email_hash: string; state: "claimed" | "sent" | "failed"; attempts: number }>();
  const sends: { to: string; key: string }[] = [];
  const deps: TermsNoticeDeps = {
    audience: async () => AUDIENCE,
    recorded: async () => [...ledger.values()],
    hash: async email => `h:${email}`,
    claim: async (userId, emailHash) => {
      const line = ledger.get(userId);
      if (!line) { ledger.set(userId, { user_id: userId, email_hash: emailHash, state: "claimed", attempts: 1 }); return true; }
      if (line.state !== "failed" || line.attempts >= 3) return false;
      line.state = "claimed"; line.attempts++; return true;
    },
    finish: async (userId, sent) => { ledger.get(userId)!.state = sent ? "sent" : "failed"; },
    send: async (to, key) => { if (sendFails.includes(to)) throw new Error("provider"); sends.push({ to, key }); },
    pause: async () => {}, log: () => {},
  };
  return { deps, sends, ledger };
}

Deno.test("a dry run counts the audience and sends nothing", async () => {
  const h = harness();
  const result = await runTermsNotice(h.deps, { dryRun: true });
  assertEquals(result, { success: true, version: "2027-01-23", dryRun: true, accounts: 10, eligible: 2, wouldSend: 2,
    skipped: { duplicate_address: 1, unconfirmed: 1, blocked: 1, deleted: 1, no_profile: 1, placeholder_or_invalid: 3 } });
  assertEquals(h.sends.length, 0);
  assertEquals(h.ledger.size, 0);
  assert(!JSON.stringify(result).includes("@"), "totals never contain an address");
});

Deno.test("each real mailbox gets one private email, and a second run sends none", async () => {
  const h = harness();
  const first = await runTermsNotice(h.deps, { dryRun: false, expect: 2 });
  assertEquals([first.sent, first.failed], [2, 0]);
  assertEquals(h.sends, [{ to: "ada@real-mail.se", key: "terms-notice/2027-01-23/a" }, { to: "ben@real-mail.se", key: "terms-notice/2027-01-23/b" }]);
  const second = await runTermsNotice(h.deps, { dryRun: false, expect: 2 });
  assertEquals([second.sent, second.refused, second.skipped.already_sent], [0, "count_changed", 2]);
  assertEquals(h.sends.length, 2);
});

Deno.test("a failed delivery is retried at most three times and an interrupted one never", async () => {
  const h = harness(["ben@real-mail.se"]);
  await runTermsNotice(h.deps, { dryRun: false, expect: 2 });
  for (let i = 0; i < 4; i++) await runTermsNotice(h.deps, { dryRun: false, expect: 1 });
  assertEquals(h.ledger.get("b"), { user_id: "b", email_hash: "h:ben@real-mail.se", state: "failed", attempts: 3 });
  h.ledger.get("a")!.state = "claimed";
  const again = await runTermsNotice(h.deps, { dryRun: false, expect: 1 });
  assertEquals([again.sent, again.refused, again.skipped.in_progress, again.skipped.attempts_exhausted], [0, "count_changed", 1, 1]);
  assertEquals(h.sends.length, 1);
});

Deno.test("a changed number of recipients is refused before anything is claimed or sent", async () => {
  const h = harness();
  const result = await runTermsNotice(h.deps, { dryRun: false, expect: 3 });
  assertEquals([result.refused, result.sent, h.sends.length, h.ledger.size], ["count_changed", 0, 0, 0]);
});

Deno.test("sending needs the exact confirmation; everything else is a dry run or rejected", () => {
  assertEquals(termsNoticeOptions(""), { dryRun: true });
  assertEquals(termsNoticeOptions("{}"), { dryRun: true });
  assertEquals(termsNoticeOptions('{"dryRun":false}'), null);
  assertEquals(termsNoticeOptions('{"dryRun":false,"confirm":"yes"}'), null);
  assertEquals(termsNoticeOptions('{"dryRun":true,"version":"2026-09-22"}'), null);
  assertEquals(termsNoticeOptions(JSON.stringify({ dryRun: false, confirm: CONFIRM_PHRASE, version: "2027-01-23" })), null);
  assertEquals(termsNoticeOptions(JSON.stringify({ dryRun: false, confirm: CONFIRM_PHRASE, expect: 18 })), null);
  assertEquals(termsNoticeOptions(JSON.stringify({ dryRun: false, confirm: CONFIRM_PHRASE, version: "2027-01-23", expect: 18 })), { dryRun: false, expect: 18 });
});

Deno.test("the notice names the date, both pages, the contact and how to leave, in both languages", () => {
  const text = termsNoticeText();
  for (const part of ["23 januari 2027", "23 January 2027", "https://nolto.social/terms/2027-01-23", "https://nolto.social/dsa", "jtensetti@protonmail.com", "radera ditt konto", "deleting your account"]) assert(text.includes(part), part);
  assert(!/<[a-z]|utm_|http:\/\//i.test(text), "plain text without markup or tagged links");
});
