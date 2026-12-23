import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SEOHead } from "@/components/common/SEOHead";
import { LegalKind, LegalDocumentContent, legalOperator, legalPaths } from "@/components/legal/legalContent";

export const legalContact = "jtensetti@protonmail.com";
export default function LegalDocument({ kind, embedded = false }: { kind: LegalKind; embedded?: boolean }) {
  const { t, i18n } = useTranslation();
  const sv = i18n.language.startsWith("sv");
  const load = (k: LegalKind) => t(`legalDocs.${k}`, { returnObjects: true }) as LegalDocumentContent;
  const doc = load(kind);
  const content = <article className="prose dark:prose-invert max-w-none">
    {kind === "terms" && <p><Link className="underline" to="/terms/2027-01-23">{sv ? "Nya villkor från 23 januari 2027" : "New terms from 23 January 2027"}</Link></p>}
    <p><Link className="underline" to="/dsa">{sv ? "Moderering och anmälan (DSA)" : "Moderation and reporting (DSA)"}</Link></p>
    {kind === "privacy" && <section className="mb-8"><h2>{sv ? "Anmälningar och modereringsärenden (DSA)" : "Notices and moderation cases (DSA)"}</h2><p>{sv
      ? "När du anmäler innehåll, eller när ett beslut gäller ditt konto, sparas ett ärende: länk eller innehåll, din förklaring, beslut med skäl och, om du lämnar dem, namn och e-post. Syftet är att bedöma anmälan, svara parterna och kunna ompröva beslut; grunden är rättsliga skyldigheter enligt EU:s förordning om digitala tjänster och vårt berättigade intresse av en säker tjänst. Bara Noltos granskare ser ärendet, och vem som anmält visas bara för administratör och aldrig för den som berörs. Besked skickas med e-post via vår e-postleverantör, utan spårning. För att begränsa missbruk räknas anmälningar med ett envägsvärde av nätverksadressen, som raderas efter två dagar. Fritext och kontaktuppgifter raderas 18 månader efter sista beslutet; kategori och utfall behålls som statistik utan personuppgifter."
      : "When you report content, or when a decision concerns your account, a case is stored: the link or content, your explanation, the decision with reasons and, if you give them, name and email. The purpose is to assess the notice, answer the parties and allow review; the basis is legal obligations under the EU Digital Services Act and our legitimate interest in a safe service. Only Nolto's reviewers see the case, and who reported is shown only to an administrator and never to the affected person. Notices are emailed through our email provider, without tracking. To limit abuse, notices are counted using a one-way value of the network address, erased after two days. Free text and contact details are erased 18 months after the last decision; category and outcome are kept as statistics without personal data."}</p></section>}
    {doc.sections.map(([heading, text]) => <section key={heading} className="mb-8"><h2>{heading}</h2><p>{text}</p></section>)}
    <section><h2>{t("ui.legalDocument.contact")}</h2><p>{legalOperator}<br /><a href={`mailto:${legalContact}`}>{legalContact}</a></p></section>
  </article>;
  if (embedded) return content;
  return <div className="container max-w-3xl px-4 py-10 sm:py-16">
    <SEOHead title={doc.title} description={doc.intro} />
    <Link to="/" className="text-sm underline">← {t("ui.legalDocument.backToHome")}</Link>
    <header className="my-8 space-y-3"><h1 className="text-3xl font-bold">{doc.title}</h1><p className="text-lg text-muted-foreground">{doc.intro}</p><p className="text-sm text-muted-foreground">{t("ui.legalDocument.lastRevised")}: {kind === "cookies" ? "2026-09-27" : "2026-09-22"}</p>{!sv && !i18n.language.startsWith("en") && <p className="text-sm text-muted-foreground">{t("ui.legalDocument.translationNotice")}</p>}</header>
    <p className="mb-6"><Link className="text-primary underline" to="/trust-center">{t("trust.title")}</Link></p>
    <nav aria-label={t("ui.legalDocument.policies")} className="flex flex-wrap gap-x-5 gap-y-2 border-y py-4 mb-8 text-sm">
      {(Object.keys(legalPaths) as LegalKind[]).map(key => [key, { ...load(key), path: legalPaths[key] }] as const).map(([key, value]) => <NavLink key={key} to={value.path} className={({ isActive }) => isActive ? "font-semibold underline" : "text-muted-foreground hover:underline"}>{value.title}</NavLink>)}
    </nav>
    {content}
    <p className="mt-10 text-sm"><Link className="underline" to="/federation">{t("ui.legalDocument.howNoltoAndMastodon")}</Link></p>
  </div>;
}
