import { useTranslation } from "react-i18next";

export type Tr = (sv: string, en: string) => string;
/** DSA screens are written in Swedish and English; other interface languages read the English text. */
export function useTr(): Tr {
  const { i18n } = useTranslation();
  const sv = i18n.language.startsWith("sv");
  return (a, b) => (sv ? a : b);
}
type Pairs = Record<string, [string, string]>;
export const MEASURES: Pairs = {
  none: ["Ingen åtgärd", "No action"], warning: ["Varning", "Warning"], visibility_restricted: ["Begränsad synlighet", "Reduced visibility"],
  content_removed: ["Innehållet tas bort", "Content removed"], account_suspended: ["Kontot stängs av tillfälligt", "Account suspended"],
  account_terminated: ["Kontot avslutas", "Account terminated"], federation_restricted: ["Federation begränsas", "Federation restricted"],
};
export const REVIEW: Pairs = { upheld: ["Beslutet står fast", "Decision stands"], reversed: ["Beslutet ändras", "Decision changed"], partly_reversed: ["Beslutet ändras delvis", "Decision partly changed"] };
export const BASIS: Pairs = { law: ["Lag", "Law"], rules: ["Noltos regler", "Nolto's rules"], none: ["Ingen", "None"] };
export const STATUS: Pairs = { received: ["Mottaget", "Received"], triage: ["Bedöms", "Being assessed"], decided: ["Beslutat", "Decided"], review: ["Omprövning begärd", "Review requested"] };
export const PRIORITY: Pairs = { urgent: ["Akut", "Urgent"], high: ["Hög", "High"], normal: ["Normal", "Normal"], low: ["Låg", "Low"] };
export const SOURCE: Pairs = { notice: ["Anmälan utan konto", "No-login notice"], member_report: ["Rapport från medlem", "Member report"], own_initiative: ["Egen granskning", "Own review"], authority_order: ["Myndighetsbeslut", "Authority order"] };
export const KIND: Pairs = { illegal: ["Misstänkt olagligt", "Suspected illegal"], rules: ["Regelbrott", "Rule violation"] };
export const IMPLEMENTATION: Pairs = { not_required: ["Inget att genomföra", "Nothing to carry out"], pending_manual: ["Väntar på manuellt genomförande", "Waiting to be carried out manually"], implemented: ["Genomfört", "Carried out"], superseded: ["Aldrig genomfört, ersatt av senare beslut", "Never carried out, replaced by a later decision"] };
export const PROOF: Pairs = { system: ["genomfört och kontrollerat av Nolto", "carried out and checked by Nolto"], ban_list: ["kontrollerat mot avstängningslistan", "checked against the ban list"], manual: ["antecknat av medarbetare, inte kontrollerat", "recorded by staff, not verified"] };
export const OUTCOME: Pairs = {
  hidden: ["Innehållet är dolt", "The content is hidden"], restored: ["Innehållet är synligt igen", "The content is visible again"],
  restored_to_review: ["Begränsningen hävd; innehållet väntar på vanlig granskning", "Restriction lifted; the content awaits the ordinary check"],
  earlier_rejection_remains: ["Begränsningen hävd; innehållet var redan stoppat tidigare", "Restriction lifted; the content was already stopped earlier"],
  other_restriction_remains: ["Begränsningen hävd; ett annat ärende döljer fortfarande innehållet", "Restriction lifted; another case still hides the content"],
  content_deleted: ["Innehållet var redan borttaget; inget återställt", "The content was already deleted; nothing restored"],
  ban_active: ["Kontot är avstängt", "The account is suspended"], ban_lifted: ["Avstängningen är hävd", "The suspension is lifted"],
};
export const durationText = (tr: Tr, d: { duration?: string | null; duration_days?: number | null; duration_indefinite?: boolean }) =>
  d.duration_indefinite ? tr("tills vidare", "indefinite") : d.duration_days ? `${d.duration_days} ${tr("dagar", "days")}` : d.duration || "";
export const CATEGORIES: Pairs = {
  illegal_speech: ["Olagligt uttalande eller hets", "Illegal speech or incitement"], threats: ["Hot eller våld", "Threats or violence"], privacy: ["Intrång i privatliv eller personuppgifter", "Privacy or personal data"],
  intellectual_property: ["Upphovsrätt eller varumärke", "Copyright or trademark"], fraud: ["Bedrägeri", "Fraud or scam"], terrorism: ["Terrorism", "Terrorism"], other: ["Annat", "Other"],
};
export const label = (tr: Tr, pairs: Pairs, key: string | null | undefined) => (key && pairs[key] ? tr(pairs[key][0], pairs[key][1]) : key || "–");
export const date = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "–");
export const dateTime = (iso: string | null | undefined) => (iso ? iso.slice(0, 16).replace("T", " ") : "–");
