import { ok as assert, deepStrictEqual as assertEquals } from "node:assert/strict";
import { validateNotice } from "../functions/dsa-notice/handler.ts";
import { dsaMail, runDsaWorker, type OutboxRow, type PartyView, type WorkerDeps } from "../functions/dsa-worker/handler.ts";
import { linkToken, rateKey, sha256Hex, TOKEN_PATTERN } from "../functions/_shared/dsa.ts";

const NOTICE = { url: "https://nolto.social/post/abc", explanation: "This is a threat against a named person.", name: "Nora Notice", email: "Nora@Real-Mail.se", good_faith: true };

Deno.test("a complete notice is accepted and normalised", () => {
  const result = validateNotice({ ...NOTICE, language: "en", category: "threats" });
  assert(result.ok);
  assertEquals(result.notice, { url: "https://nolto.social/post/abc", explanation: NOTICE.explanation, category: "threats", country: "", name: "Nora Notice", email: "nora@real-mail.se", identity_withheld: false, good_faith: true, language: "en" });
});

Deno.test("a notice needs an exact link, grounds, name, email and the good-faith statement", () => {
  const result = validateNotice({ url: "javascript:alert(1)", explanation: "short", good_faith: "yes" });
  assert(!result.ok);
  assertEquals(Object.keys(result.fields).sort(), ["email", "explanation", "good_faith", "name", "url"]);
  for (const url of ["ftp://nolto.social/x", "https://user:pw@nolto.social/x", "https://localhost/x", "not a link"]) {
    const bad = validateNotice({ ...NOTICE, url });
    assert(!bad.ok && bad.fields.url, url);
  }
});

Deno.test("the child-offence exemption drops name and email even when they are sent", () => {
  const result = validateNotice({ ...NOTICE, identity_withheld: true });
  assert(result.ok);
  assertEquals([result.notice.name, result.notice.email, result.notice.category, result.notice.identity_withheld], ["", "", "child_safety", true]);
  assert(validateNotice({ url: NOTICE.url, explanation: NOTICE.explanation, identity_withheld: true, good_faith: true }).ok);
});

Deno.test("files and automated form filling are refused", () => {
  const files = validateNotice({ ...NOTICE, files: ["x"] });
  assert(!files.ok && files.fields.files === "not_accepted");
  const bot = validateNotice({ ...NOTICE, fax_number: "1" });
  assert(!bot.ok);
});

Deno.test("link tokens are stable per message, unguessable in shape, and request keys hide their source", async () => {
  const token = await linkToken("secret", "outbox-1");
  assert(TOKEN_PATTERN.test(token));
  assertEquals(token, await linkToken("secret", "outbox-1"));
  assert(token !== await linkToken("secret", "outbox-2") && token !== await linkToken("other", "outbox-1"));
  assert(/^[0-9a-f]{64}$/.test(await sha256Hex(token)));
  const key = await rateKey("secret", "ip", "203.0.113.9");
  assert(!key.includes("203.0.113.9") && key.length <= 80);
});

const decision = { level: 1, created_at: "2027-02-01T10:00:00Z", measure: "account_suspended", review_result: null, basis: "rules", basis_reference: "Code of conduct", automated_detection: false, automated_decision: false, implementation: "implemented", scope: "Whole account", duration: "30 days" };
const affectedView: PartyView = { ref: "NOLTO-AAAAAA-BBBBBB-CCCCCC-DDDDDD", party: "affected", can_appeal: true, appeal_until: "2027-08-01T10:00:00Z",
  decisions: [{ ...decision, facts: "FACTS-FOR-AFFECTED", source_kind: "notice", explanation: "REASONS-FOR-AFFECTED" }] };
const reporterView: PartyView = { ref: affectedView.ref, party: "reporter", can_appeal: true, appeal_until: "2027-08-01T10:00:00Z",
  decisions: [{ ...decision, facts: null, source_kind: null, explanation: "NOTE-FOR-REPORTER" }] };
const row = (over: Partial<OutboxRow>): OutboxRow => ({ id: "m1", party: "reporter", template: "decision", attempts: 1, ref: affectedView.ref, case_kind: "illegal", case_source: "notice", created_at: "2027-01-30T08:00:00Z", email: "nora@real-mail.se", decision_level: 1, view: reporterView, ...over });

Deno.test("the affected person gets a full statement of reasons without the reporter", () => {
  const mail = dsaMail(row({ party: "affected", view: affectedView }), "https://nolto.social/dsa/case#TOKEN", "https://nolto.social", "contact@real-mail.se");
  for (const part of ["FACTS-FOR-AFFECTED", "REASONS-FOR-AFFECTED", "Whole account", "30 days", "Code of conduct", "we do not disclose who", "made by a person", "2027-08-01", "competent court", "https://nolto.social/dsa/case#TOKEN", "Fakta och omständigheter", "— English —"]) assert(mail.text.includes(part), part);
  assert(!mail.text.includes("NOTE-FOR-REPORTER") && !mail.text.includes("nora"));
});

Deno.test("the reporter gets the outcome and redress, not the statement written for the affected person", () => {
  const mail = dsaMail(row({}), "https://nolto.social/dsa/case#TOKEN", "https://nolto.social", "contact@real-mail.se");
  assert(mail.text.includes("NOTE-FOR-REPORTER") && mail.text.includes("Account suspended") && mail.text.includes("free review"));
  assert(!mail.text.includes("FACTS-FOR-AFFECTED") && !mail.text.includes("Facts and circumstances"));
});

Deno.test("a pending reversal is never described as carried out", () => {
  const view: PartyView = { ...affectedView, decisions: [...affectedView.decisions, { ...affectedView.decisions[0], level: 2, review_result: "reversed", measure: "none", implementation: "pending_manual" }] };
  const mail = dsaMail(row({ party: "affected", view, decision_level: 2 }), "L", "https://nolto.social", "c@real-mail.se");
  assert(mail.text.includes("has not been carried out yet") && mail.text.includes("The earlier decision was changed"));
  assert(!/restored|återställt/i.test(mail.text));
});

Deno.test("the operator alert names the case only", () => {
  const mail = dsaMail(row({ party: "operator", template: "operator_case", view: null, email: null }), null, "https://nolto.social", "c@real-mail.se");
  assert(mail.text.includes(affectedView.ref) && mail.text.includes("https://nolto.social/moderation"));
  assert(!mail.text.includes("NOTE") && !mail.text.includes("nora") && !mail.text.includes("#"));
});

function harness(rows: OutboxRow[], over: Partial<WorkerDeps> = {}) {
  const sends: { to: string; subject: string; text: string; key: string }[] = [];
  const finished: [string, string, string?][] = [];
  const tokens: [string, string][] = [];
  let claims = 0;
  const deps: WorkerDeps = {
    enabled: true, site: "https://nolto.social", contact: "operator@real-mail.se",
    pending: async () => ({ pending: rows.length }),
    claim: async () => { claims++; return rows; },
    finish: async (id, state, error) => { finished.push([id, state, error]); },
    token: async id => `token-${id}`, hash: async value => `hash(${value})`,
    issueToken: async (id, hash) => { tokens.push([id, hash]); },
    send: async (to, subject, text, key) => { sends.push({ to, subject, text, key }); },
    retention: async () => 0, pause: async () => {}, log: () => {}, ...over,
  };
  return { deps, sends, finished, tokens, claims: () => claims };
}

Deno.test("while mail is switched off, or in a dry run, nothing is claimed or sent", async () => {
  for (const [enabled, dryRun] of [[false, false], [true, true]] as const) {
    const h = harness([row({})], { enabled });
    const result = await runDsaWorker(h.deps, { dryRun });
    assertEquals([result.dryRun, result.claimed, result.sent, h.claims(), h.sends.length, h.finished.length], [true, 0, 0, 0, 0, 0]);
    assertEquals(result.queue, { pending: 1 });
  }
});

Deno.test("old cases are erased even while mail is off, but an explicit dry run changes nothing", async () => {
  let runs = 0;
  const off = harness([row({})], { enabled: false, retention: async () => { runs++; return 2; } });
  const result = await runDsaWorker(off.deps, { dryRun: false });
  assertEquals([runs, result.erased, off.claims(), off.sends.length], [1, 2, 0, 0]);
  const dry = harness([row({})], { retention: async () => { runs++; return 2; } });
  assertEquals([(await runDsaWorker(dry.deps, { dryRun: true })).erased, runs], [0, 1]);
});

Deno.test("a carried-out notice says what really happened and how it was checked", () => {
  const view: PartyView = { ...affectedView, decisions: [...affectedView.decisions, { ...affectedView.decisions[0], level: 2, review_result: "reversed", measure: "none", implementation: "implemented" }] };
  const mail = (over: Partial<OutboxRow>) => dsaMail(row({ party: "affected", template: "implemented", view, decision_level: 2, ...over }), "L", "https://[REDACTED]", "c@real-mail.se").text;
  assert(mail({ outcome: "restored", proof: "system" }).includes("The content is visible again.") && mail({ outcome: "restored", proof: "system" }).includes("checked it itself"));
  assert(mail({ outcome: "ban_lifted", proof: "ban_list" }).includes("suspension of the account has been lifted"));
  for (const outcome of ["content_deleted", "other_restriction_remains", "earlier_rejection_remains", "restored_to_review"]) assert(!/visible again|synligt igen/.test(mail({ outcome, proof: "system" })), outcome);
  const manual = mail({ outcome: null, proof: "manual" });
  assert(manual.includes("could not check it automatically") && !/visible again|lifted/.test(manual));
  const ended = dsaMail(row({ party: "affected", template: "restriction_ended", view: affectedView, outcome: "other_restriction_remains", proof: "system" }), "L", "https://[REDACTED]", "c@real-mail.se");
  assert(ended.subject.includes("restriction ended") && ended.text.includes("still hidden because of another case"));
});

Deno.test("durations are written out in both languages and a replaced decision is named as such", () => {
  const view: PartyView = { ...affectedView, decisions: [{ ...affectedView.decisions[0], duration_days: 7, duration: "7 days", implementation: "superseded" }] };
  const text = dsaMail(row({ party: "affected", view }), "L", "https://[REDACTED]", "c@real-mail.se").text;
  assert(text.includes("7 dagar") && text.includes("7 days") && text.includes("never carried out"));
  const open = dsaMail(row({ party: "affected", view: { ...affectedView, decisions: [{ ...affectedView.decisions[0], duration_indefinite: true, duration: "indefinite" }] } }), "L", "https://[REDACTED]", "c@real-mail.se").text;
  assert(open.includes("tills vidare") && open.includes("indefinite"));
});

Deno.test("each message goes to its own recipient with its own link", async () => {
  const h = harness([row({ id: "r" }), row({ id: "a", party: "affected", view: affectedView, email: "affected@real-mail.se" }), row({ id: "o", party: "operator", template: "operator_case", view: null, email: null })]);
  const result = await runDsaWorker(h.deps, { dryRun: false });
  assertEquals([result.sent, result.failed, result.skipped], [3, 0, 0]);
  assertEquals(h.sends.map(send => [send.to, send.key]), [["nora@real-mail.se", "dsa-r"], ["affected@real-mail.se", "dsa-a"], ["operator@real-mail.se", "dsa-o"]]);
  assert(h.sends[0].text.includes("/dsa/case#token-r") && h.sends[1].text.includes("/dsa/case#token-a") && !h.sends[2].text.includes("token-"));
  assert(!h.sends[0].text.includes("FACTS-FOR-AFFECTED") && !h.sends[1].text.includes("NOTE-FOR-REPORTER"));
  assertEquals(h.tokens, [["r", "hash(token-r)"], ["a", "hash(token-a)"]]);
  assertEquals(h.finished.map(line => line.slice(0, 2)), [["r", "sent"], ["a", "sent"], ["o", "sent"]]);
});

Deno.test("a provider failure is recorded for retry and a placeholder address is skipped", async () => {
  const h = harness([row({ id: "f" }), row({ id: "p", email: "x@signin.nolto.invalid" }), row({ id: "n", email: null })],
    { send: async () => { throw new Error("Email provider returned 500"); } });
  const result = await runDsaWorker(h.deps, { dryRun: false });
  assertEquals([result.sent, result.failed, result.skipped], [0, 1, 2]);
  assertEquals(h.finished, [["f", "failed", "provider_500"], ["p", "skipped", "no_deliverable_address"], ["n", "skipped", "no_deliverable_address"]]);
});

Deno.test("a retried message is identical, so the provider can drop the duplicate", async () => {
  const first = harness([row({ id: "same" })]); const second = harness([row({ id: "same", attempts: 2 })]);
  await runDsaWorker(first.deps, { dryRun: false }); await runDsaWorker(second.deps, { dryRun: false });
  assertEquals(first.sends[0], second.sends[0]);
});
