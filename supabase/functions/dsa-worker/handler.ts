/**
 * DSA mail outbox. No side effects at import; index.ts wires the real dependencies.
 * Each queued message goes to exactly one side of a case, built only from what that side may
 * see. The operator alert carries no text written by a reporter or member.
 */
import { deliverableEmail } from "../_shared/deliverable-email.ts";

export interface Decision {
  level: number; created_at: string; measure: string; review_result: string | null; basis: string; basis_reference: string | null;
  automated_detection: boolean; automated_decision: boolean; implementation: string;
  facts: string | null; source_kind: string | null; explanation: string | null; scope: string | null; duration: string | null;
  duration_days?: number | null; duration_indefinite?: boolean;
}
export interface PartyView { ref: string; party: "reporter" | "affected"; decisions: Decision[]; appeal_until: string | null; can_appeal: boolean }
export interface OutboxRow {
  id: string; party: "reporter" | "affected" | "operator"; template: "receipt" | "decision" | "implemented" | "restriction_ended" | "operator_case" | "operator_appeal";
  attempts: number; ref: string; case_kind: string; case_source: string; created_at: string; email: string | null;
  decision_level: number | null; view: PartyView | null;
  outcome?: string | null; proof?: string | null;
}
export interface WorkerDeps {
  enabled: boolean; site: string; contact: string;
  pending(): Promise<Record<string, number>>;
  claim(limit: number): Promise<OutboxRow[]>;
  finish(id: string, state: "sent" | "failed" | "skipped", error?: string): Promise<void>;
  token(id: string): Promise<string>;
  hash(value: string): Promise<string>;
  issueToken(id: string, hash: string): Promise<void>;
  send(to: string, subject: string, text: string, idempotencyKey: string): Promise<void>;
  retention(): Promise<number>;
  pause(): Promise<void>;
  log(message: string): void;
}

const MEASURES: Record<string, [string, string]> = {
  none: ["Ingen åtgärd", "No action"], warning: ["Varning", "Warning"],
  visibility_restricted: ["Begränsad synlighet", "Reduced visibility"], content_removed: ["Innehållet har tagits bort", "Content removed"],
  account_suspended: ["Kontot har stängts av tillfälligt", "Account suspended"], account_terminated: ["Kontot har avslutats", "Account terminated"],
  federation_restricted: ["Begränsad federation med en annan server", "Federation with another server restricted"],
};
const REVIEW: Record<string, [string, string]> = {
  upheld: ["Det tidigare beslutet står fast", "The earlier decision stands"], reversed: ["Det tidigare beslutet har ändrats", "The earlier decision was changed"],
  partly_reversed: ["Det tidigare beslutet har delvis ändrats", "The earlier decision was partly changed"],
};
const BASIS: Record<string, [string, string]> = { law: ["Lag", "Law"], rules: ["Noltos regler", "Nolto's rules"], none: ["–", "–"] };
const SOURCE: Record<string, [string, string]> = {
  notice: ["En anmälan från någon annan (vi lämnar inte ut vem)", "A notice from someone else (we do not disclose who)"],
  own_initiative: ["Vår egen granskning", "Our own review"], authority_order: ["Ett myndighetsbeslut", "An order from an authority"],
};
// What really happened, as the database recorded it. Never a claim that content is visible again
// unless the database made it so.
const OUTCOME: Record<string, [string, string]> = {
  hidden: ["Innehållet är nu dolt för alla utom dig.", "The content is now hidden from everyone but you."],
  restored: ["Innehållet är synligt igen.", "The content is visible again."],
  restored_to_review: ["Begränsningen i det här ärendet är hävd. Innehållet väntar på Noltos vanliga granskning innan det visas igen.", "The restriction in this case has been lifted. The content is waiting for Nolto's ordinary check before it is shown again."],
  earlier_rejection_remains: ["Begränsningen i det här ärendet är hävd. Innehållet hade redan stoppats i en tidigare granskning och visas därför inte.", "The restriction in this case has been lifted. The content had already been stopped in an earlier check and is therefore not shown."],
  other_restriction_remains: ["Begränsningen i det här ärendet är hävd. Innehållet är fortfarande dolt på grund av ett annat ärende.", "The restriction in this case has been lifted. The content is still hidden because of another case."],
  content_deleted: ["Innehållet var redan borttaget och har inte återställts.", "The content had already been deleted and has not been restored."],
  ban_active: ["Kontot är avstängt.", "The account is suspended."],
  ban_lifted: ["Avstängningen av kontot är hävd.", "The suspension of the account has been lifted."],
};
const duration = (d: Decision, lang: 0 | 1) => d.duration_indefinite ? (lang === 0 ? "tills vidare" : "indefinite")
  : d.duration_days ? (lang === 0 ? `${d.duration_days} dagar` : `${d.duration_days} days`) : d.duration;
const pick = (table: Record<string, [string, string]>, key: string | null | undefined, lang: 0 | 1) => (key && table[key] ? table[key][lang] : "–");
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "–");

function decisionLines(view: PartyView, d: Decision, lang: 0 | 1): string[] {
  const sv = lang === 0;
  const lines: string[] = [];
  if (d.review_result) lines.push(`${sv ? "Omprövning" : "Review"}: ${pick(REVIEW, d.review_result, lang)}`);
  lines.push(`${sv ? "Åtgärd" : "Measure"}: ${pick(MEASURES, d.measure, lang)}`);
  if (view.party === "affected") {
    if (d.scope) lines.push(`${sv ? "Omfattning" : "Scope"}: ${d.scope}`);
    if (duration(d, lang)) lines.push(`${sv ? "Varaktighet" : "Duration"}: ${duration(d, lang)}`);
    lines.push(`${sv ? "Fakta och omständigheter" : "Facts and circumstances"}: ${d.facts ?? "–"}`);
    lines.push(`${sv ? "Hur vi fick kännedom" : "How we learned of it"}: ${pick(SOURCE, d.source_kind, lang)}`);
  }
  if (d.measure !== "none" || d.basis !== "none") lines.push(`${sv ? "Grund" : "Basis"}: ${pick(BASIS, d.basis, lang)}${d.basis_reference ? ` – ${d.basis_reference}` : ""}`);
  if (d.explanation) lines.push(`${sv ? "Skäl" : "Reasons"}: ${d.explanation}`);
  lines.push(sv
    ? `Automatik: ${d.automated_detection ? "automatiska verktyg användes för att upptäcka innehållet" : "inga automatiska verktyg användes för att upptäcka innehållet"}. Beslutet fattades av en människa.`
    : `Automation: ${d.automated_detection ? "automated tools were used to detect the content" : "no automated tools were used to detect the content"}. The decision was made by a person.`);
  if (d.implementation === "pending_manual") lines.push(sv
    ? "Beslutet är ännu inte genomfört. Det görs manuellt och du får besked när det är klart."
    : "The decision has not been carried out yet. That is done manually and you will be told when it is done.");
  if (d.implementation === "superseded") lines.push(sv
    ? "Det här beslutet genomfördes aldrig och har ersatts av ett senare beslut."
    : "This decision was never carried out and has been replaced by a later decision.");
  return lines;
}
function redress(view: PartyView, link: string, contact: string, lang: 0 | 1): string[] {
  const sv = lang === 0;
  const lines = view.can_appeal
    ? [sv ? `Du kan kostnadsfritt begära omprövning till och med ${day(view.appeal_until)}. En annan person än den som fattade beslutet prövar ärendet:` : `You can ask for a free review until ${day(view.appeal_until)}. Someone other than the person who decided will look at it:`, link]
    : [sv ? "Ärendet har prövats i sista interna steget. Du kan följa det här:" : "The case has been through the last internal step. You can follow it here:", link];
  lines.push(sv
    ? `Du kan också vända dig till behörig domstol, eller klaga hos samordnaren för digitala tjänster i ditt land (i Sverige PTS). Kontakt: ${contact}`
    : `You can also go to a competent court, or complain to the Digital Services Coordinator in your country (PTS in Sweden). Contact: ${contact}`);
  return lines;
}

export function dsaMail(row: OutboxRow, link: string | null, site: string, contact: string): { subject: string; text: string } {
  const both = (build: (lang: 0 | 1) => string[]) => [...build(0), "", "— English —", "", ...build(1)].join("\n");
  const footer = (lang: 0 | 1) => (lang === 0
    ? ["", "Länken är personlig. Dela den inte. Mejlet innehåller ingen spårning.", `Nolto · ${site}/dsa`]
    : ["", "The link is personal. Do not share it. This email contains no tracking.", `Nolto · ${site}/dsa`]);
  if (row.template === "operator_case" || row.template === "operator_appeal") {
    const review = row.template === "operator_appeal";
    return {
      subject: `Nolto DSA: ${review ? "omprövning begärd / review requested" : "nytt ärende / new case"} ${row.ref}`,
      text: both(lang => [lang === 0
        ? `${review ? "En omprövning har begärts i" : "Ett nytt ärende har kommit in:"} ${row.ref} (${row.case_source}, ${row.case_kind}).`
        : `${review ? "A review was requested in" : "A new case arrived:"} ${row.ref} (${row.case_source}, ${row.case_kind}).`,
      lang === 0 ? "Innehållet visas bara i modereringscentret:" : "The content is shown only in the moderation centre:", `${site}/moderation`]),
    };
  }
  const view = row.view!;
  if (row.template === "receipt") return {
    subject: `Nolto: anmälan mottagen / notice received ${row.ref}`,
    text: both(lang => [...(lang === 0
      ? [`Vi har tagit emot din anmälan den ${day(row.created_at)}. Ärendenummer: ${row.ref}`, "Vi bedömer den utan onödigt dröjsmål. Du får beslutet med skäl och information om omprövning, även om vi inte ingriper.", "Följ ärendet här:"]
      : [`We received your notice on ${day(row.created_at)}. Case reference: ${row.ref}`, "We assess it without undue delay. You will get the decision with reasons and how to ask for review, also when we take no action.", "Follow the case here:"]),
    link!, ...(lang === 0 ? [`Kontakt: ${contact}`] : [`Contact: ${contact}`]), ...footer(lang)]),
  };
  const decision = view.decisions.find(d => d.level === row.decision_level) ?? view.decisions.at(-1);
  if (!decision) throw new Error("decision_missing");
  if (row.template === "implemented" || row.template === "restriction_ended") {
    const ended = row.template === "restriction_ended";
    const known = row.outcome ? OUTCOME[row.outcome] : undefined;
    return {
      subject: `Nolto: ${ended ? "begränsning upphörd / restriction ended" : "beslut genomfört / decision carried out"} ${row.ref}`,
      text: both(lang => [
        ended ? (lang === 0 ? `Tiden för begränsningen i ärende ${row.ref} har gått ut.` : `The period of the restriction in case ${row.ref} has ended.`)
          : (lang === 0 ? `Beslutet i ärende ${row.ref} (${pick(MEASURES, decision.measure, 0)}) är genomfört.` : `The decision in case ${row.ref} (${pick(MEASURES, decision.measure, 1)}) has been carried out.`),
        known ? known[lang] : (lang === 0
          ? "En medarbetare har antecknat att detta är gjort. Nolto har inte kunnat kontrollera det automatiskt."
          : "A staff member has recorded that this was done. Nolto could not check it automatically."),
        ...(known && row.proof === "system" ? [lang === 0 ? "Nolto har själv genomfört och kontrollerat detta." : "Nolto carried this out and checked it itself."] : []),
        ...(known && row.proof === "ban_list" ? [lang === 0 ? "Detta är kontrollerat mot listan över avstängningar." : "This was checked against the list of suspensions."] : []),
        link!, ...footer(lang)]),
    };
  }
  return {
    subject: `Nolto: ${decision.review_result ? "omprövning klar / review completed" : "beslut / decision"} ${row.ref}`,
    text: both(lang => [lang === 0 ? `Beslut i ärende ${row.ref}, ${day(decision.created_at)}` : `Decision in case ${row.ref}, ${day(decision.created_at)}`, "",
      ...decisionLines(view, decision, lang), "", ...redress(view, link!, contact, lang), ...footer(lang)]),
  };
}

export interface WorkerResult { success: true; dryRun: boolean; enabled: boolean; queue: Record<string, number>; claimed: number; sent: number; failed: number; skipped: number; erased: number }
export async function runDsaWorker(deps: WorkerDeps, options: { dryRun: boolean }): Promise<WorkerResult> {
  const result: WorkerResult = { success: true, dryRun: options.dryRun || !deps.enabled, enabled: deps.enabled, queue: await deps.pending(), claimed: 0, sent: 0, failed: 0, skipped: 0, erased: 0 };
  // An explicit dry run changes nothing. Erasure does not depend on the mail switch.
  if (options.dryRun) return result;
  result.erased = await deps.retention();
  if (!deps.enabled) return result;
  const rows = await deps.claim(10);
  result.claimed = rows.length;
  for (const row of rows) {
    try {
      const to = row.party === "operator" ? deps.contact : row.email;
      if (!deliverableEmail(to)) { await deps.finish(row.id, "skipped", "no_deliverable_address"); result.skipped++; continue; }
      let link: string | null = null;
      if (row.party !== "operator") {
        const token = await deps.token(row.id);
        await deps.issueToken(row.id, await deps.hash(token));
        link = `${deps.site}/dsa/case#${token}`;
      }
      const mail = dsaMail(row, link, deps.site, deps.contact);
      await deps.send(to!, mail.subject, mail.text, `dsa-${row.id}`);
      await deps.finish(row.id, "sent");
      result.sent++;
    } catch (error) {
      deps.log(`message ${row.id} failed: ${error instanceof Error ? error.message.slice(0, 40) : "unknown"}`);
      await deps.finish(row.id, "failed", error instanceof Error && /returned (\d+)$/.test(error.message) ? `provider_${/(\d+)$/.exec(error.message)![1]}` : "send_failed").catch(() => {});
      result.failed++;
    }
    await deps.pause();
  }
  return result;
}
