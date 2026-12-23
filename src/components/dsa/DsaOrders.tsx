import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createOrder, listOrders, orderAction, type Order } from "@/services/dsa/dsaService";
import { date, dateTime, useTr, type Tr } from "./lang";

const ORDER_STATUS: Record<string, [string, string]> = { received: ["Mottaget, ej kontrollerat", "Received, not checked"], verified: ["Kontrollerat", "Checked"], rejected: ["Avvisat", "Rejected"], responded: ["Besvarat", "Answered"], closed: ["Avslutat", "Closed"] };
const ACTIONS: Record<string, [string, string]> = {
  verify: ["Kontrollerat: äkta och behörigt", "Checked: genuine and competent"], reject: ["Avvisa: inte äkta eller inte behörigt", "Reject: not genuine or not competent"],
  confirm_receipt: ["Mottagandet bekräftat till myndigheten", "Receipt confirmed to the authority"], respond: ["Svar lämnat", "Answer given"],
  delay_disclosure: ["Myndigheten begär att personen inte informeras ännu", "The authority asks that the person is not informed yet"],
  inform_user: ["Personen informerad", "Person informed"], close: ["Avsluta", "Close"],
};

function OrderCard({ order, tr }: { order: Order; tr: Tr }) {
  const client = useQueryClient();
  const [action, setAction] = useState("verify");
  const [note, setNote] = useState("");
  const [effect, setEffect] = useState("full");
  const [until, setUntil] = useState("");
  const [error, setError] = useState("");
  const run = useMutation({
    mutationFn: () => orderAction(order.id, action, { note, ...(action === "respond" ? { effect_given: effect } : {}), ...(action === "delay_disclosure" && until ? { until: new Date(until).toISOString() } : {}) }),
    onSuccess: () => { setNote(""); setError(""); void client.invalidateQueries({ queryKey: ["dsa-orders"] }); },
    onError: (problem: Error) => setError(problem.message),
  });
  const open = !["closed", "rejected"].includes(order.status);
  return <article className="space-y-3 rounded-lg border p-4 text-sm" aria-label={order.public_ref}>
    <header className="flex flex-wrap items-center gap-2"><span className="break-all font-mono font-semibold">{order.public_ref}</span>
      <Badge>{tr("Artikel", "Article")}{" "}{order.article}</Badge><Badge variant="outline">{tr(ORDER_STATUS[order.status][0], ORDER_STATUS[order.status][1])}</Badge>
      {order.disclosure_blocked && <Badge variant="destructive">{tr("Får inte informera personen före", "Must not inform the person before")}{" "}{date(order.disclosure_delay_until)}</Badge>}</header>
    <p>{order.authority_name}{order.authority_country ? ` (${order.authority_country})` : ""}{order.order_reference ? ` · ${order.order_reference}` : ""}{order.authority_contact ? ` · ${order.authority_contact}` : ""}</p>
    <p>{tr("Mottaget", "Received")}{" "}{dateTime(order.received_at)}{order.received_via ? ` (${order.received_via})` : ""}{" · "}{tr("Frist", "Deadline")}{" "}{dateTime(order.deadline_at)}</p>
    <p className="whitespace-pre-wrap">{tr("Rättslig grund", "Legal basis")}{": "}{order.legal_basis}</p>
    <p className="whitespace-pre-wrap">{tr("Omfattning", "Scope")}{": "}{order.scope}{order.territory ? ` · ${order.territory}` : ""}</p>
    {(order.content_url || order.target_username) && <p className="break-all">{order.content_url}{order.target_username ? ` @${order.target_username}` : ""}</p>}
    {order.response_summary && <p className="whitespace-pre-wrap">{tr("Svar", "Answer")}{" ("}{order.effect_given}{"): "}{order.response_summary}</p>}
    <ol className="space-y-1 text-muted-foreground">{order.events.map((event, index) => <li key={index}>{dateTime(event.at)}{" · "}{event.kind}{event.actor ? ` · @${event.actor}` : ""}{typeof event.detail.note === "string" && event.detail.note ? ` · ${event.detail.note}` : ""}</li>)}</ol>
    {open && <form className="grid gap-2 rounded-lg bg-muted p-3" onSubmit={event => { event.preventDefault(); run.mutate(); }}>
      <Label id={`oa-${order.id}`}>{tr("Nästa steg", "Next step")}</Label>
      <Select value={action} onValueChange={setAction}><SelectTrigger aria-labelledby={`oa-${order.id}`}><SelectValue /></SelectTrigger>
        <SelectContent>{Object.keys(ACTIONS).map(key => <SelectItem key={key} value={key}>{tr(ACTIONS[key][0], ACTIONS[key][1])}</SelectItem>)}</SelectContent></Select>
      {action === "respond" && <><Label id={`oe-${order.id}`}>{tr("Verkan", "Effect given")}</Label>
        <Select value={effect} onValueChange={setEffect}><SelectTrigger aria-labelledby={`oe-${order.id}`}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="full">{tr("Fullt ut", "In full")}</SelectItem><SelectItem value="partial">{tr("Delvis", "In part")}</SelectItem><SelectItem value="none">{tr("Inte alls", "Not at all")}</SelectItem></SelectContent></Select></>}
      {action === "delay_disclosure" && <><Label htmlFor={`ou-${order.id}`}>{tr("Informera inte före", "Do not inform before")}</Label><Input id={`ou-${order.id}`} type="date" value={until} onChange={event => setUntil(event.target.value)} /></>}
      <Label htmlFor={`on-${order.id}`}>{tr("Anteckning: hur kontrollen gjordes, vad som svarades eller hur personen informerades", "Note: how it was checked, what was answered or how the person was informed")}</Label>
      <Textarea id={`on-${order.id}`} rows={2} value={note} onChange={event => setNote(event.target.value)} />
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div><Button type="submit" disabled={run.isPending}>{tr("Anteckna", "Record")}</Button></div>
    </form>}
  </article>;
}

/** Authority orders under DSA Articles 9 and 10. A register and checklist; nothing is released or sent from here. */
export default function DsaOrders() {
  const tr = useTr();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["dsa-orders"], queryFn: listOrders });
  const blank = { article: "9", authority_name: "", authority_country: "", authority_contact: "", order_reference: "", legal_basis: "", scope: "", territory: "", content_url: "", target_username: "", received_via: "", deadline_at: "" };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const field = (key: keyof typeof blank, text: string, rows?: number) => <div className={rows ? "grid gap-1 sm:col-span-2" : "grid gap-1"}><Label htmlFor={`order-${key}`}>{text}</Label>
    {rows ? <Textarea id={`order-${key}`} rows={rows} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />
      : <Input id={`order-${key}`} type={key === "deadline_at" ? "date" : "text"} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />}</div>;
  return <section className="space-y-5">
    <h2 className="text-xl font-semibold">{tr("Myndighetsbeslut (artikel 9 och 10)", "Authority orders (Articles 9 and 10)")}</h2>
    <p className="text-sm text-muted-foreground">{tr("Bara administratörer ser detta. Registret hjälper dig att kontrollera, besvara och dokumentera ett beslut. Inga uppgifter lämnas ut och inget skickas härifrån: svaret till myndigheten och beskedet till personen gör du själv och antecknar här.", "Only administrators see this. The register helps you check, answer and document an order. No data is released and nothing is sent from here: you answer the authority and inform the person yourself, then record it here.")}</p>
    <form className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" onSubmit={async event => {
      event.preventDefault();
      try {
        await createOrder({ ...form, target_username: form.target_username.replace(/^@/, ""), deadline_at: form.deadline_at ? new Date(form.deadline_at).toISOString() : "" });
        setForm(blank); setError(""); await client.invalidateQueries({ queryKey: ["dsa-orders"] });
      } catch (problem) { setError(problem instanceof Error ? problem.message : "–"); }
    }}>
      <h3 className="font-semibold sm:col-span-2">{tr("Registrera beslut", "Record an order")}</h3>
      <div className="grid gap-1"><Label id="order-article-label">{tr("Typ", "Type")}</Label>
        <Select value={form.article} onValueChange={value => setForm({ ...form, article: value })}><SelectTrigger aria-labelledby="order-article-label"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="9">{tr("Artikel 9: agera mot olagligt innehåll", "Article 9: act against illegal content")}</SelectItem><SelectItem value="10">{tr("Artikel 10: lämna information", "Article 10: provide information")}</SelectItem></SelectContent></Select></div>
      {field("authority_name", tr("Myndighet", "Authority"))}{field("authority_country", tr("Land", "Country"))}{field("authority_contact", tr("Myndighetens kontaktväg", "Authority contact"))}
      {field("order_reference", tr("Myndighetens diarienummer", "Authority's reference"))}{field("received_via", tr("Hur kom det in?", "How did it arrive?"))}{field("deadline_at", tr("Frist", "Deadline"))}
      {field("content_url", tr("Länk till innehållet", "Link to the content"))}{field("target_username", tr("Berört lokalt konto", "Local account concerned"))}{field("territory", tr("Geografisk räckvidd", "Territorial scope"))}
      {field("legal_basis", tr("Rättslig grund enligt beslutet", "Legal basis stated in the order"), 2)}{field("scope", tr("Vad beslutet kräver", "What the order requires"), 2)}
      {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
      <div><Button type="submit">{tr("Registrera", "Record")}</Button></div>
    </form>
    {query.isLoading && <p role="status">{tr("Hämtar…", "Loading…")}</p>}
    {query.isError && <p role="alert">{tr("Registret kunde inte hämtas.", "The register could not be loaded.")}</p>}
    {query.data?.length === 0 && <p>{tr("Inga beslut är registrerade.", "No orders are recorded.")}</p>}
    {query.data?.map(order => <OrderCard key={order.id} order={order} tr={tr} />)}
  </section>;
}
