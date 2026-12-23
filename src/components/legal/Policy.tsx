import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { legalContact } from "./LegalDocument";
import NoticeForm from "@/components/dsa/NoticeForm";
import { PublicStats } from "@/components/dsa/DsaStats";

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

export default function Policy({ dsa=false }: { dsa?:boolean }) {
  const { i18n } = useTranslation();
  const [sv,set] = useState(i18n.language.startsWith("sv"));
  const tr:Translate = (a,b)=>sv?a:b;
  return <main lang={sv?"sv":"en"} className="container max-w-3xl px-5 py-12 space-y-7 leading-relaxed [&_a]:underline">
    <nav className="flex justify-between"><Link to="/">{"← Nolto"}</Link><button className="underline" onClick={()=>set(!sv)}>{tr("English","Svenska")}</button></nav>
    <h1 className="text-3xl font-bold">{dsa?tr("Moderering och DSA","Moderation and the DSA"):tr("Användarvillkor","Terms of service")}</h1>
    <p>{tr("Kontakt för användare och myndigheter på svenska och engelska","Contact for users and authorities in Swedish and English")}{" · Jonatan Tensetti · "}<a href={"mailto:"+legalContact}>{legalContact}</a></p>
    {dsa ? <>
      <p>{tr("Regelbrott rapporterar du via menyn vid innehållet när du är inloggad. Misstänkt olagligt innehåll kan vem som helst anmäla här, utan konto. Vi kan begränsa vad som visas på Nolto men kan inte radera original på andra servrar.","Report rule violations through the content menu when signed in. Anyone can report suspected illegal content here, without an account. We can restrict what is shown on Nolto but cannot delete originals on other servers.")}</p>
      <NoticeForm tr={tr} contact={legalContact}/>
      <h2 className="text-xl font-semibold">{tr("Vad händer sedan?","What happens next?")}</h2>
      <p>{tr("Du får ett ärendenummer direkt. Har du lämnat e-post får du en bekräftelse med en personlig länk där du kan följa ärendet. En människa bedömer anmälan utan onödigt dröjsmål. Du får beslutet, grunden för det och hur du begär omprövning, även när vi inte ingriper. Mejlar du i stället hanteras anmälan manuellt på samma sätt. Inloggade ser sina ärenden under","You get a case reference at once. If you gave an email address you get a confirmation with a personal link where you can follow the case. A person assesses the notice without undue delay. You get the decision, its basis and how to ask for review, also when we take no action. If you email instead, the notice is handled manually in the same way. Signed-in members see their cases under")}{" "}<Link to="/dsa/cases">{tr("Mina anmälningar och beslut","My reports and decisions")}</Link>{"."}</p>
      <p>{tr("Vi bedömer lag och regler var för sig. Tekniska filter kan hålla tillbaka inlägg för granskning och begränsa missbruk, men varje beslut i ett ärende fattas av en människa. Åtgärder kan vara varning, minskad synlighet, borttagning, kontoavstängning eller begränsad federation, och ska stå i proportion till det som hänt. När vi begränsar innehåll eller ett lokalt konto får den berörda ett besked med fakta, grund, omfattning, varaktighet, om automatik använts och hur beslutet kan omprövas. Beskedet nämner aldrig vem som anmält. Konton på andra servrar kan vi inte alltid nå; då antecknas det i ärendet.","We assess law and rules separately. Technical filters can hold posts for review and limit abuse, but every decision in a case is made by a person. Measures can be a warning, reduced visibility, removal, account suspension or restricted federation, and must be proportionate. When we restrict content or a local account, the affected person gets a statement with the facts, basis, scope, duration, whether automation was used and how the decision can be reviewed. It never says who reported. We cannot always reach accounts on other servers; the case then records that.")}</p>
      <h2 className="text-xl font-semibold">{tr("Begär omprövning","Request review")}</h2>
      <p>{tr("Både anmälaren och den som berörs kan kostnadsfritt begära omprövning inom sex månader från beslutet, via länken i mejlet, under Mina anmälningar och beslut eller genom att mejla oss. Det går även om kontot är avstängt. Omprövningen görs av en annan person än den som fattade beslutet, och kan därefter prövas en sista gång av en administratör som inte beslutat tidigare. Nolto är en liten tjänst: finns ingen oberoende granskare just då visar ärendet att omprövningen väntar, och den avgörs inte av samma person. Ändras ett beslut gäller ändringen först när den är genomförd, och du får besked när det är gjort. Du kan också vända dig till behörig domstol eller klaga på DSA-brister hos samordnaren för digitala tjänster i ditt land, i Sverige PTS.","Both the reporter and the affected person can ask for a free review within six months of the decision, through the link in the email, under My reports and decisions, or by emailing us. This works even if the account is suspended. The review is done by someone other than the person who decided, and can then be reviewed one last time by an administrator who has not decided before. Nolto is a small service: if no independent reviewer is available at that moment, the case shows that the review is waiting, and it is not decided by the same person. If a decision is changed, the change applies once it has been carried out, and you are told when that is done. You can also go to a competent court or complain about DSA failures to the Digital Services Coordinator in your country, PTS in Sweden.")}</p>
      <h2 className="text-xl font-semibold">{tr("Myndigheter","Authorities")}</h2>
      <p>{tr("Beslut från myndigheter om att agera mot olagligt innehåll eller lämna information skickas till adressen ovan på svenska eller engelska. Vi kontrollerar avsändare och rättslig grund, bekräftar mottagandet och svarar om vilken verkan beslutet fått. Inga uppgifter lämnas ut automatiskt. Den som berörs informeras, om inte myndigheten med lagstöd begär att det dröjer.","Orders from authorities to act against illegal content or to provide information are sent to the address above in Swedish or English. We check the sender and the legal basis, confirm receipt and answer what effect the order was given. No data is released automatically. The person concerned is informed, unless the authority lawfully asks for a delay.")}</p>
      <h2 className="text-xl font-semibold">{tr("Uppgifter i ärenden","Data in cases")}</h2>
      <p>{tr("Vi sparar länken, din förklaring och, om du lämnar dem, namn och e-post för att bedöma anmälan och svara dig. För att stoppa missbruk räknar vi anmälningar per avsändare med ett envägsvärde av nätverksadressen; adressen sparas inte. Ett avslutat ärende gallras 18 månader efter det sista beslutet, eller efter att ett beslut senast genomfördes eller en begränsning hävdes om det är senare. Då raderas länken, din förklaring, namn, e-post, kopplingen till konton och till den ursprungliga rapporten, de skrivna skälen och innehållet i händelseloggen. Ett ärende gallras inte så länge det är obeslutat, under omprövning, väntar på att genomföras, fortfarande döljer innehåll eller har ett besked som inte är skickat. Efter gallringen finns ärendenummer och datum kvar, kategori, typ och källa, för varje beslut åtgärd, typ av grund, varaktighet, uppgift om automatik, hur det genomfördes och vilken medarbetare som beslutade, att omprövning begärts och av vilken sida, samt händelsernas typ och tidpunkt.","We store the link, your explanation and, if you give them, name and email to assess the notice and answer you. To stop abuse we count notices per sender using a one-way value of the network address; the address is not stored. A closed case is erased 18 months after its last decision, or after a decision was last carried out or a restriction lifted if that is later. This removes the link, your explanation, name, email, the connection to accounts and to the original report, the written reasons and the content of the trail. A case is not erased while it is undecided, under review, waiting to be carried out, still hiding content or has a message that has not been sent. After erasure the case reference and dates remain, with category, type and source, for each decision the measure, kind of basis, duration, automation details, how it was carried out and which staff member decided, the fact that a review was requested and by which side, and the kind and time of trail entries.")}{" "}<Link to="/privacy">{tr("Integritetspolicy","Privacy policy")}</Link></p>
      <PublicStats tr={tr}/>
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