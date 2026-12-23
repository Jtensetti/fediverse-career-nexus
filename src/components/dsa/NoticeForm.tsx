import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { submitNotice } from "@/services/dsa/dsaService";
import { CATEGORIES, label, type Tr } from "./lang";

const FIELD_TEXT: Record<string, [string, string]> = {
  url: ["Ange den exakta http- eller https-länken till innehållet, utan inloggningsuppgifter.", "Enter the exact http or https link to the content, without credentials."],
  explanation: ["Förklara med 20 till 5000 tecken varför innehållet är olagligt.", "Explain in 20 to 5000 characters why the content is illegal."],
  name: ["Ange ditt namn eller din organisation.", "Enter your name or organisation."],
  email: ["Ange en giltig e-postadress.", "Enter a valid email address."],
  good_faith: ["Du behöver intyga uppgifterna.", "You need to confirm the statement."],
};

/** Article 16 notice without an account. Falls back to an email draft when the direct route cannot be used. */
export default function NoticeForm({ tr, contact }: { tr: Tr; contact: string }) {
  const [form, setForm] = useState({ url: "", explanation: "", country: "", name: "", email: "" });
  const [category, setCategory] = useState("other");
  const [withheld, setWithheld] = useState(false);
  const [goodFaith, setGoodFaith] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "limited" | "fallback">("idle");
  const [receipt, setReceipt] = useState<{ ref: string; email: boolean } | null>(null);
  const [draft, setDraft] = useState("");
  const summary = useRef<HTMLDivElement>(null);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: event.target.value });
  const text = (key: string) => (FIELD_TEXT[key] ? tr(FIELD_TEXT[key][0], FIELD_TEXT[key][1]) : tr("Kontrollera fältet.", "Check this field."));
  const statement = tr("Jag intygar i god tro att uppgifterna är riktiga och fullständiga.", "I believe in good faith that the information is accurate and complete.");

  function check(): Record<string, string> {
    const found: Record<string, string> = {};
    try {
      const url = new URL(form.url.trim());
      if (!/^https?:$/.test(url.protocol) || url.username || url.password || !url.hostname.includes(".")) throw new Error("url");
    } catch { found.url = text("url"); }
    const length = form.explanation.trim().length;
    if (length < 20 || length > 5000) found.explanation = text("explanation");
    if (!withheld) {
      if (form.name.trim().length < 2) found.name = text("name");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = text("email");
    }
    if (!goodFaith) found.good_faith = text("good_faith");
    return found;
  }
  function emailDraft() {
    setDraft(["Nolto · DSA", form.url.trim(), label(tr, CATEGORIES, withheld ? "other" : category), form.explanation.trim(), form.country.trim(),
      withheld ? "Art. 16(2)(c)" : [form.name.trim(), form.email.trim()].join(" · "), statement].filter(Boolean).join("\n\n"));
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = check();
    setErrors(found);
    if (Object.keys(found).length) { setTimeout(() => summary.current?.focus()); return; }
    setState("sending");
    const result = await submitNotice({ ...form, category, identity_withheld: withheld, good_faith: true, language: tr("sv", "en") });
    if (result.ok) { setReceipt({ ref: result.data.ref, email: result.data.receipt_email }); setState("idle"); return; }
    if (result.status === 400 && result.fields) {
      setErrors(Object.fromEntries(Object.keys(result.fields).map(key => [key, text(key)])));
      setState("idle"); setTimeout(() => summary.current?.focus());
      return;
    }
    setState(result.status === 429 ? "limited" : "fallback");
    emailDraft();
  }

  if (receipt) return <section role="status" aria-live="polite" className="space-y-3 rounded-xl border border-primary p-5">
    <h2 className="text-xl font-semibold">{tr("Anmälan mottagen", "Notice received")}</h2>
    <p>{tr("Ärendenummer", "Case reference")}{": "}<strong className="break-all font-mono">{receipt.ref}</strong></p>
    <p>{receipt.email
      ? tr("Vi skickar en bekräftelse med en personlig länk till din e-post. Där kan du följa ärendet, läsa beslutet och begära omprövning.", "We will email you a confirmation with a personal link. There you can follow the case, read the decision and ask for review.")
      : tr("Du lämnade inga kontaktuppgifter, så vi kan inte skicka bekräftelse eller beslut. Spara ärendenumret om du vill kontakta oss om ärendet.", "You gave no contact details, so we cannot send a confirmation or the decision. Keep the reference if you want to contact us about the case.")}</p>
    <p>{tr("Mottaget", "Received")}{": "}{new Date().toISOString().slice(0, 16).replace("T", " ")}{" UTC"}</p>
  </section>;

  const describe = (key: string) => (errors[key] ? { "aria-invalid": true, "aria-describedby": `dsa-${key}-error` } : {});
  const problem = (key: string) => errors[key] && <p id={`dsa-${key}-error`} className="text-sm text-destructive">{errors[key]}</p>;
  return <form noValidate onSubmit={submit} className="grid gap-4 rounded-xl border p-5" aria-labelledby="dsa-notice-title">
    <h2 id="dsa-notice-title" className="text-xl font-semibold">{tr("Anmäl misstänkt olagligt innehåll", "Report suspected illegal content")}</h2>
    <p>{tr("Inget konto behövs. Vi tar inte emot bilder eller filer och hämtar inget från länken. Anmälan sparas som ett ärende som bara Noltos granskare ser. Den som berörs får aldrig veta vem som anmält.", "No account needed. We accept no images or files and fetch nothing from the link. The notice is stored as a case that only Nolto's reviewers see. The affected person is never told who reported.")}</p>
    {Object.keys(errors).length > 0 && <div ref={summary} tabIndex={-1} role="alert" className="rounded-lg border border-destructive p-3 text-sm">
      {tr("Anmälan skickades inte. Rätta de markerade fälten.", "The notice was not sent. Correct the marked fields.")}
    </div>}
    <div className="grid gap-1"><Label htmlFor="dsa-url">{tr("Exakt länk till innehållet", "Exact link to the content")}</Label>
      <Input id="dsa-url" type="url" inputMode="url" autoComplete="off" required maxLength={2000} value={form.url} onChange={set("url")} {...describe("url")} />{problem("url")}</div>
    <div className="grid gap-1"><Label id="dsa-category-label">{tr("Vad gäller det?", "What is it about?")}</Label>
      <Select value={category} onValueChange={setCategory} disabled={withheld}>
        <SelectTrigger aria-labelledby="dsa-category-label"><SelectValue /></SelectTrigger>
        <SelectContent>{Object.keys(CATEGORIES).map(key => <SelectItem key={key} value={key}>{label(tr, CATEGORIES, key)}</SelectItem>)}</SelectContent>
      </Select></div>
    <div className="grid gap-1"><Label htmlFor="dsa-explanation">{tr("Varför är innehållet olagligt? Ange gärna var på sidan det finns.", "Why is the content illegal? Say where on the page it is if you can.")}</Label>
      <Textarea id="dsa-explanation" required rows={5} maxLength={5000} value={form.explanation} onChange={set("explanation")} {...describe("explanation")} />{problem("explanation")}</div>
    <div className="grid gap-1"><Label htmlFor="dsa-country">{tr("Land vars lag du hänvisar till (valfritt)", "Country whose law you rely on (optional)")}</Label>
      <Input id="dsa-country" maxLength={60} autoComplete="country-name" value={form.country} onChange={set("country")} /></div>
    <div className="flex items-start gap-3"><Checkbox id="dsa-withheld" checked={withheld} onCheckedChange={value => setWithheld(value === true)} className="mt-1" />
      <Label htmlFor="dsa-withheld" className="font-normal leading-relaxed">{tr("Anmälan gäller misstänkt sexualbrott mot barn (artikel 16.2 c DSA). Då behöver du inte lämna namn eller e-post, och vi sparar dem inte.", "The notice concerns suspected child sexual offences (DSA Article 16(2)(c)). You then need not give a name or email, and we do not store them.")}</Label></div>
    {!withheld && <>
      <div className="grid gap-1"><Label htmlFor="dsa-name">{tr("Namn eller organisation", "Name or organisation")}</Label>
        <Input id="dsa-name" required maxLength={200} autoComplete="name" value={form.name} onChange={set("name")} {...describe("name")} />{problem("name")}</div>
      <div className="grid gap-1"><Label htmlFor="dsa-email">{tr("E-post för bekräftelse och beslut", "Email for confirmation and decision")}</Label>
        <Input id="dsa-email" type="email" required maxLength={254} autoComplete="email" value={form.email} onChange={set("email")} {...describe("email")} />{problem("email")}</div>
    </>}
    <div className="grid gap-1"><div className="flex items-start gap-3"><Checkbox id="dsa-good-faith" checked={goodFaith} onCheckedChange={value => setGoodFaith(value === true)} className="mt-1" {...describe("good_faith")} />
      <Label htmlFor="dsa-good-faith" className="font-normal leading-relaxed">{statement}</Label></div>{problem("good_faith")}</div>
    <div className="flex flex-wrap gap-3">
      <Button type="submit" disabled={state === "sending"}>{state === "sending" ? tr("Skickar…", "Sending…") : tr("Skicka anmälan", "Send notice")}</Button>
      <Button type="button" variant="outline" onClick={emailDraft}>{tr("Förbered mejl i stället", "Prepare an email instead")}</Button>
    </div>
    {(state === "fallback" || state === "limited") && <p role="alert" className="rounded-lg border border-destructive p-3 text-sm">{state === "limited"
      ? tr("För många anmälningar har kommit från samma håll i dag. Inget har skickats. Använd mejlet nedan.", "Too many notices came from the same source today. Nothing was sent. Use the email below.")
      : tr("Det gick inte att ta emot anmälan direkt just nu. Inget har skickats. Använd mejlet nedan.", "The notice could not be received directly right now. Nothing was sent. Use the email below.")}</p>}
    {draft && <div role="status" className="space-y-3"><strong>{tr("Kopiera texten och mejla den till", "Copy the text and email it to")}{" "}{contact}</strong>
      <Textarea rows={8} readOnly aria-label={tr("Mejltext", "Email text")} onFocus={event => event.target.select()} value={draft} />
      <p className="text-sm">{tr("När du mejlar ser vi din avsändaradress.", "Sending email shows us your sender address.")}</p>
      {encodeURIComponent(draft).length < 1800 && <a className="underline" href={`mailto:${contact}?subject=Nolto%20DSA&body=${encodeURIComponent(draft)}`}>{tr("Öppna mejlutkast", "Open email draft")}</a>}</div>}
  </form>;
}
