import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { legalContact } from "./LegalDocument";

export const effective = Date.parse("2027-01-23T00:00:00+01:00");
const next = "/terms/2027-01-23";
const sections = [
  [
    "Vem villkoren gäller för",
    "Who these terms cover",
    "Jonatan Tensetti driver nolto.social, ett kostnadsfritt yrkesnätverk för dig som fyllt 16 år. Avtalet gäller dig som registrerar ett konto här, även med extern inloggning. Den som bara interagerar från en annan server omfattas inte.",
    "Jonatan Tensetti operates nolto.social, a free professional network for people aged 16 or older. These terms cover accounts registered here, including through external sign-in. They do not cover people who only interact from another server."
  ],
  [
    "Ditt konto",
    "Your account",
    "Skydda din inloggning, använd gärna tvåfaktorsautentisering och kontakta oss vid misstänkt intrång. Utge dig inte för att vara någon annan eller företräda en organisation utan mandat. Kontrollera själv jobbannonser och erbjudanden. Din Nolto-adress är en social identitet, ingen brevlåda.",
    "Keep your login secure, use two-factor authentication where possible and report suspected compromise. Do not impersonate others or represent an organisation without authority. Check job offers independently. Your Nolto address is a social identity, not a mailbox."
  ],
  [
    "Det du publicerar",
    "What you publish",
    "Du behåller dina rättigheter. Du måste få publicera materialet och respektera andras rättigheter och privatliv. Du ger Nolto en icke-exklusiv, kostnadsfri rätt att lagra, tekniskt anpassa, visa, moderera, säkerhetskopiera och överföra innehållet bara för att driva tjänsten enligt dina val av synlighet.",
    "You retain your rights. You must have permission to publish and respect others’ rights and privacy. You give Nolto a non-exclusive, royalty-free licence to store, technically adapt, display, moderate, back up and transmit content only to run the service in accordance with your visibility settings."
  ],
  [
    "Andra servrar och radering",
    "Other servers and deletion",
    "Offentligt innehåll kan indexeras och kopieras. Vid federation kan andra servrar lagra innehåll och ha egna regler. Följningar överför inte hela din historik eller privata meddelanden. När du raderar innehåll upphör vår rätt att fortsätta publicera det. Kopior kan finnas kvar hos andra och tillfälligt i säkerhetskopior för återställning. Uppgifter kan behöva bevaras enligt lag.",
    "Public content can be indexed and copied. Federated servers may store content under their own rules. Following accounts does not transfer your full history or private messages. Deletion ends our permission to keep publishing that content. Copies may remain elsewhere and temporarily in recovery backups. Legal retention duties may apply."
  ],
  [
    "Regler och beslut",
    "Rules and decisions",
    "Uppförandekoden och informationen om moderering och DSA ingår i villkoren. Hot, trakasserier, hat, bedrägerier, spam och olagligt innehåll är förbjudna. Vi kan varna, begränsa synlighet, ta bort innehåll, stänga av konton eller begränsa federation. Vi väger in sammanhang, skada, upprepning och yttrandefrihet. Du kan begära mänsklig omprövning.",
    "The code of conduct and our moderation and DSA information form part of these terms. Threats, harassment, hate, fraud, spam and illegal content are prohibited. We may warn, reduce visibility, remove content, suspend accounts or restrict federation. We consider context, harm, repetition and freedom of expression. You can request human review."
  ],
  [
    "Drift och ansvar",
    "Availability and responsibility",
    "Underhåll och fel kan orsaka avbrott. Vi kan behöva ändra eller pausa tjänsten av drift-, säkerhets- eller rättsliga skäl. Vi informerar i förväg när det går. Vi garanterar inte ständig tillgång eller kompatibilitet med varje server. Svensk rätt gäller med förbehåll för tvingande skydd i ditt hemland. Dina lagstadgade rättigheter och din rätt att gå till behörig domstol påverkas inte.",
    "Maintenance and faults may interrupt access. We may change or pause the service for operational, security or legal reasons, with advance notice where possible. We cannot guarantee uptime or compatibility with every server. Swedish law applies subject to mandatory protections in your home country. Statutory rights and access to competent courts are preserved."
  ],
  [
    "Ändringar och avslut",
    "Changes and leaving",
    "Vi ändrar villkoren när tjänsten, säkerheten eller lagen kräver det. Vi förklarar väsentliga ändringar normalt minst 30 dagar i förväg, eller så snart som möjligt vid brådskande lagkrav. Vi ber om godkännande när det krävs. Du kan när som helst avsluta avtalet genom att radera kontot. Kontakta oss för att få ut dina uppgifter eller begära radering, även om du inte kan logga in.",
    "We revise terms when needed for service changes, security or legal obligations. We normally explain material changes at least 30 days in advance, or as soon as possible for urgent legal requirements. We ask for consent where required. You can end the agreement at any time by deleting your account. Contact us for a data export or deletion, even if you cannot sign in."
  ]
];

export function Notice() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { i18n } = useTranslation();
  const [closed, close] = useState(false);
  // Signed-out visitors get the notice inline on the sign-up page instead, where a floating box would cover the form.
  if (closed || !user || pathname.startsWith("/auth") || Date.now() >= effective || pathname === next) return null;
  return <aside className="flex w-full items-center justify-center gap-3 border-b bg-muted px-4 py-2 text-sm">
    <Link className="underline" to={next}>{i18n.language.startsWith("sv") ? "Nya villkor från 23 januari 2027" : "New terms from 23 January 2027"}</Link>
    <button className="rounded-full px-2 hover:bg-foreground/10" aria-label={i18n.language.startsWith("sv") ? "Stäng" : "Dismiss"} onClick={()=>close(true)}>×</button>
  </aside>;
}

type Translate = (sv:string,en:string)=>string;
function Intake({ tr }: { tr:Translate }) {
  const [exception, setException] = useState(false);
  const [draft,setDraft] = useState("");
  const input = "block w-full border rounded-lg bg-background p-2 mt-1";
  return <form className="grid gap-4 rounded-xl border p-5" onChange={()=>setDraft("")} onSubmit={event=>{
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const url = new URL(String(data.get("url")));
    if(!/^https?:$/.test(url.protocol) || url.username || url.password) {
      window.alert(tr("Ange en http- eller https-länk utan inloggningsuppgifter.","Enter an HTTP or HTTPS link without credentials."));
      return;
    }
    setDraft(["Nolto · DSA",url.href,data.get("why"),exception ? "Art. 16(2)(c) – exception" : [data.get("name"),data.get("email")].join(" · "),tr("Jag intygar i god tro att uppgifterna är riktiga och fullständiga.","I believe in good faith that the information is accurate and complete.")].join("\n\n"));
  }}>
    <h2 className="font-semibold text-xl">{tr("Anmäl misstänkt olagligt innehåll","Report suspected illegal content")}</h2>
    <p>{tr("Inget konto behövs. Bifoga inga bilder eller filer. Texten stannar här tills du själv för över den till e-post. Din avsändaradress syns när du mejlar.","No account needed. Do not attach images or files. The text stays here until you transfer it to email. Sending email reveals your sender address.")}</p>
    <label>{tr("Exakt länk till innehållet","Exact content URL")}<input type="url" required name="url" className={input}/></label>
    <label>{tr("Vad är olagligt och varför? Ange gärna land och var på sidan innehållet finns.","What is illegal and why? Include the country and location on the page if possible.")}<textarea required name="why" rows={4} className={input}/></label>
    <label><input type="checkbox" checked={exception} onChange={e=>setException(e.target.checked)}/> {tr("Gäller misstänkt sexualbrott mot barn enligt artikel 16.2 c DSA. Namn och kontaktuppgift kan utelämnas.","Concerns suspected child sexual offences under DSA Article 16(2)(c). Name and contact details may be omitted.")}</label>
    {!exception && <><label>{tr("Namn eller organisation","Name or organisation")}<input name="name" required className={input}/></label><label>{tr("E-post","Email")}<input type="email" name="email" required className={input}/></label></>}
    <label><input type="checkbox" required/> {tr("Jag intygar i god tro att uppgifterna är riktiga och fullständiga.","I believe in good faith that the information is accurate and complete.")}</label>
    <button className="bg-primary text-primary-foreground rounded-lg p-2">{tr("Förbered mejl","Prepare email")}</button>
    {draft && <div role="status" className="space-y-3"><strong>{tr("Inget har skickats. Kopiera texten och skicka den till","Nothing sent yet. Copy the text and email it to")} {legalContact}</strong>
      <textarea className={input} rows={8} readOnly aria-label="DSA" onFocus={e=>e.target.select()} value={draft}/>
      {encodeURIComponent(draft).length<1800 && <a className="underline" href={"mailto:"+legalContact+"?subject=Nolto%20DSA&body="+encodeURIComponent(draft)}>{tr("Öppna mejlutkast","Open email draft")}</a>}</div>}
  </form>;
}

export default function Policy({ dsa=false }: { dsa?:boolean }) {
  const { i18n } = useTranslation();
  const [sv,set] = useState(i18n.language.startsWith("sv"));
  const tr:Translate = (a,b)=>sv?a:b;
  return <main lang={sv?"sv":"en"} className="container max-w-3xl px-5 py-12 space-y-7 leading-relaxed [&_a]:underline">
    <nav className="flex justify-between"><Link to="/">{"← Nolto"}</Link><button className="underline" onClick={()=>set(!sv)}>{tr("English","Svenska")}</button></nav>
    <h1 className="text-3xl font-bold">{dsa?tr("Moderering och DSA","Moderation and the DSA"):tr("Användarvillkor","Terms of service")}</h1>
    <p>{tr("Kontakt för användare och myndigheter på svenska och engelska","Contact for users and authorities in Swedish and English")}{" · Jonatan Tensetti · "}<a href={"mailto:"+legalContact}>{legalContact}</a></p>
    {dsa ? <>
      <p>{tr("Använd menyn vid innehållet för regelbrott. Du kan också mejla direkt, även utan konto. Beskriv vad som hänt och länka till innehållet. Vi kan begränsa vad som visas på Nolto men kan inte radera original på andra servrar.","Use the content menu for rule violations or email us directly, even without an account. Explain what happened and include a link. We can restrict visibility on Nolto but cannot delete originals on other servers.")}</p>
      <Intake tr={tr}/>
      <h2 className="text-xl font-semibold">{tr("Vad händer sedan?","What happens next?")}</h2>
      <p>{tr("När du mejlar hanterar Jonatan din anmälan manuellt. Kontaktuppgifter och anmälan används för granskning och återkoppling. Vi bekräftar mottagandet utan onödigt dröjsmål och meddelar beslut och möjligheter till omprövning om vi kan nå dig, även om vi inte ingriper.","Jonatan reviews emailed notices manually. Contact details and reports are used for review and follow-up. If we can reach you, we acknowledge receipt without undue delay and explain the outcome and review options even when we take no action.")}</p>
      <p>{tr("Vi bedömer lag och regler var för sig. Tekniska filter kan begränsa missbruk. Åtgärder kan vara varning, minskad synlighet, borttagning, kontoavstängning eller serverbegränsning. När vi begränsar innehåll eller konton förklarar vi för berörda vad som hänt, grund, omfattning, tid och eventuell automatisering i den mån lagen tillåter.","We assess law and rules separately. Technical filters may restrict abuse. Actions include warnings, reduced visibility, removal, suspension or server restrictions. When restricting content or accounts we explain the facts, grounds, scope, duration and any automation to affected users as permitted by law.")}</p>
      <h2 className="text-xl font-semibold">{tr("Begär omprövning","Request review")}</h2>
      <p>{tr("Både anmälaren och den som berörs kan kostnadsfritt svara på beslutet eller mejla ovan. Ange beslut, datum och vad vi bör titta på igen. En människa bedömer frågan på nytt och meddelar resultatet. Du kan även vända dig till behörig domstol eller klaga på DSA-brister hos din nationella samordnare, i Sverige PTS.","Reporters and affected users can reply to the decision or email us above for free. Include the decision, date and what we should reconsider. A person reviews the matter again and informs you of the result. You can also go to a competent court or complain about DSA failures to your national Digital Services Coordinator, PTS in Sweden.")}</p>
    </> : <>
      <p className="border-l-4 border-primary pl-4">{tr("Gäller från 23 januari 2027. Vi förtydligar hur dina inlägg sprids och vad som händer när du raderar dem. För att göra beslut lättare att förstå och ifrågasätta ingår nu också reglerna för moderering, anmälan och omprövning.","Effective 23 January 2027. We clarify how posts travel and what happens after deletion. To make decisions easier to understand and challenge, these terms now include our rules on moderation, reporting and review.")}</p>
      {sections.map(([a,b,c,d])=><section className="space-y-2" key={b}><h2 className="text-xl font-semibold">{tr(a,b)}</h2><p>{tr(c,d)}</p></section>)}
    </>}
    <nav className="flex flex-wrap gap-4 border-t pt-5">
      <Link to="/code-of-conduct">{tr("Uppförandekod","Code of conduct")}</Link>
      <Link to={dsa?next:"/dsa"}>{dsa?tr("Villkor 2027","Terms 2027"):tr("Moderering och DSA","Moderation and DSA")}</Link>
      <Link to="/privacy">{tr("Integritet","Privacy")}</Link>
      <Link to="/terms/2026-09-22">{tr("Villkor 2026","Terms 2026")}</Link>
    </nav>
  </main>;
}