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
export const IMPLEMENTATION: Pairs = { not_required: ["Inget att genomföra", "Nothing to carry out"], pending_manual: ["Väntar på manuellt genomförande", "Waiting to be carried out manually"], implemented: ["Genomfört", "Carried out"] };
export const CATEGORIES: Pairs = {
  illegal_speech: ["Olagligt uttalande eller hets", "Illegal speech or incitement"], threats: ["Hot eller våld", "Threats or violence"], privacy: ["Intrång i privatliv eller personuppgifter", "Privacy or personal data"],
  intellectual_property: ["Upphovsrätt eller varumärke", "Copyright or trademark"], fraud: ["Bedrägeri", "Fraud or scam"], terrorism: ["Terrorism", "Terrorism"], other: ["Annat", "Other"],
};
export const label = (tr: Tr, pairs: Pairs, key: string | null | undefined) => (key && pairs[key] ? tr(pairs[key][0], pairs[key][1]) : key || "–");
export const date = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "–");
export const dateTime = (iso: string | null | undefined) => (iso ? iso.slice(0, 16).replace("T", " ") : "–");
