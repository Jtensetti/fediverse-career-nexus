import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { staffApplyContent, staffCase, staffDecide, staffEndRestriction, staffImplement, staffOpen, staffQueue, staffTriage, type StaffCase } from "@/services/dsa/dsaService";
import { BASIS, IMPLEMENTATION, KIND, MEASURES, OUTCOME, PRIORITY, PROOF, REVIEW, SOURCE, STATUS, date, dateTime, durationText, label, useTr, type Tr } from "./lang";

const HIDES = ["content_removed"];
const BANS = ["account_suspended", "account_terminated"];
const CONTENT_KIND: Record<string, [string, string]> = { post: ["Inlägg", "Post"], article: ["Artikel", "Article"], comment: ["Kommentar", "Comment"] };

type Pairs = Record<string, [string, string]>;
function Pick({ id, text, value, onChange, options, tr }: { id: string; text: string; value: string; onChange: (value: string) => void; options: Pairs; tr: Tr }) {
  return <div className="grid gap-1"><Label id={`${id}-label`}>{text}</Label>
    <Select value={value} onValueChange={onChange}><SelectTrigger aria-labelledby={`${id}-label`}><SelectValue /></SelectTrigger>
      <SelectContent>{Object.keys(options).map(key => <SelectItem key={key} value={key}>{label(tr, options, key)}</SelectItem>)}</SelectContent></Select></div>;
}
function Field({ id, text, value, onChange, rows }: { id: string; text: string; value: string; onChange: (value: string) => void; rows?: number }) {
  return <div className="grid gap-1"><Label htmlFor={id}>{text}</Label>
    {rows ? <Textarea id={id} rows={rows} value={value} onChange={event => onChange(event.target.value)} /> : <Input id={id} value={value} onChange={event => onChange(event.target.value)} />}</div>;
}

function CaseDetail({ id, isAdmin, tr }: { id: string; isAdmin: boolean; tr: Tr }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["dsa-case", id], queryFn: () => staffCase(id) });
  const [triage, setTriage] = useState({ priority: "", assignee: "", affected_username: "", due_at: "", note: "", content_type: "post", content_id: "" });
  const empty = { measure: "none", review_result: "upheld", basis: "rules", basis_reference: "", facts: "", explanation: "", reporter_note: "", scope: "", duration_days: "", duration_indefinite: false, automated_detection: false };
  const [decision, setDecision] = useState(empty);
  const [done, setDone] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [seen, setSeen] = useState(false);
  const [error, setError] = useState("");
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ["dsa-case", id] }), client.invalidateQueries({ queryKey: ["dsa-queue"] })]);
  const run = useMutation({ mutationFn: (work: () => Promise<unknown>) => work(), onSuccess: () => { setError(""); setSeen(false); setUnverified(false); void refresh(); }, onError: (problem: Error) => setError(problem.message) });
  if (query.isLoading) return <p role="status">{tr("Hämtar ärendet…", "Loading the case…")}</p>;
  if (query.isError || !query.data) return <p role="alert">{tr("Ärendet kunde inte hämtas.", "The case could not be loaded.")}</p>;
  const data: StaffCase = query.data;
  const c = data.case;
  const review = data.next_level > 1;
  const openAppeal = data.appeals.some(appeal => appeal.status === "open");
  const decidedBefore = data.decisions.some(d => d.decided_by_me);
  const blocked = c.own_party ? tr("Du är part i ärendet och kan inte handlägga det.", "You are a party to this case and cannot handle it.")
    : c.erased ? tr("Ärendet är gallrat.", "This case has been erased.")
    : !review ? ""
    : !openAppeal ? tr("Ärendet är beslutat. Ingen omprövning är begärd.", "The case is decided. No review is requested.")
    : data.next_level > 3 ? tr("Sista interna steget är redan prövat.", "The last internal step is already done.")
    : decidedBefore ? tr("Du har redan beslutat i ärendet. Någon annan måste ompröva.", "You already decided in this case. Someone else must review it.")
    : data.next_level === 3 && !isAdmin ? tr("Den andra omprövningen görs av en administratör.", "The second review is done by an administrator.") : "";
  const set = (key: keyof typeof empty) => (value: string) => setDecision({ ...decision, [key]: value });
  const content = data.content;
  const latestLevel = data.next_level - 1;
  const banRelated = (measure: string) => BANS.includes(measure) || data.decisions.some(x => x.implementation === "implemented" && BANS.includes(x.measure));
  const restricts = (!review || decision.review_result !== "upheld") && !["none", "warning"].includes(decision.measure);
  const stateLine = content?.supported ? [
    content.deleted ? tr("borttaget av ägaren", "deleted by its owner") : content.status === "published" ? tr("synligt", "visible") : content.status === "pending" ? tr("väntar på vanlig granskning", "waiting for the ordinary check") : tr("dolt", "hidden"),
    content.hidden_by_this_case ? tr("dolt av det här ärendet", "hidden by this case") : "",
    content.hidden_by_other_case ? tr("dolt av ett annat ärende", "hidden by another case") : "",
    content.edited_since_hidden ? tr("ändrat av ägaren efter att det doldes", "edited by its owner after it was hidden") : "",
  ].filter(Boolean).join(" · ") : "";
  return <div className="space-y-6">
    <header className="space-y-2">
      <h3 className="break-all font-mono font-semibold">{c.ref}</h3>
      <div className="flex flex-wrap gap-2">
        <Badge>{label(tr, STATUS, c.status)}</Badge><Badge variant="outline">{label(tr, SOURCE, c.source)}</Badge><Badge variant="outline">{label(tr, KIND, c.kind)}</Badge>
        <Badge variant="secondary">{label(tr, PRIORITY, c.priority)}</Badge><Badge variant="outline">{c.category}</Badge>
      </div>
      <p className="text-sm text-muted-foreground">{tr("Mottaget", "Received")}{" "}{dateTime(c.created_at)}{" · "}{tr("Måldatum", "Target date")}{" "}{date(c.due_at)}{" · "}{tr("Handläggare", "Assignee")}{" "}{c.assignee || "–"}</p>
    </header>
    <section className="space-y-2 text-sm">
      <h4 className="font-semibold">{tr("Anmälan", "Notice")}</h4>
      {c.content_url && <p className="break-all">{tr("Länk (öppnas inte automatiskt)", "Link (never opened automatically)")}{": "}{c.content_url}</p>}
      {c.content_type && <p>{tr("Innehåll", "Content")}{": "}{c.content_type}{" "}{c.content_id}</p>}
      {c.country && <p>{tr("Land", "Country")}{": "}{c.country}</p>}
      <p className="whitespace-pre-wrap rounded-lg bg-muted p-3">{c.explanation || "–"}</p>
      <p>{tr("Anmälare", "Reporter")}{": "}{c.identity_withheld ? tr("uppgifter utelämnade enligt artikel 16.2 c", "details omitted under Article 16(2)(c)")
        : c.reporter ? [c.reporter.name, c.reporter.email, c.reporter.username && `@${c.reporter.username}`].filter(Boolean).join(" · ") || "–"
        : c.reporter_kind === "none" ? "–" : tr("dold för granskare; bara administratör ser vem", "hidden from reviewers; only an administrator sees who")}</p>
      <p>{tr("Berörd", "Affected")}{": "}{c.affected_username ? `@${c.affected_username}` : c.affected_remote || tr("inte angiven", "not set")}</p>
    </section>

    {!c.own_party && !c.erased && <form className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" onSubmit={event => {
      event.preventDefault();
      const changes: Record<string, unknown> = { note: triage.note };
      if (triage.priority) changes.priority = triage.priority;
      if (triage.assignee) changes.assignee = triage.assignee.replace(/^@/, "");
      if (triage.affected_username) changes.affected_username = triage.affected_username.replace(/^@/, "");
      if (triage.due_at) changes.due_at = new Date(triage.due_at).toISOString();
      if (triage.content_id.trim()) { changes.content_type = triage.content_type; changes.content_id = triage.content_id.trim(); }
      run.mutate(() => staffTriage(id, changes));
    }}>
      <h4 className="font-semibold sm:col-span-2">{tr("Bedömning och fördelning", "Triage and assignment")}</h4>
      <Pick id={`p-${id}`} text={tr("Prioritet", "Priority")} value={triage.priority || c.priority} onChange={value => setTriage({ ...triage, priority: value })} options={PRIORITY} tr={tr} />
      <div className="grid gap-1"><Label htmlFor={`d-${id}`}>{tr("Måldatum", "Target date")}</Label><Input id={`d-${id}`} type="date" value={triage.due_at} onChange={event => setTriage({ ...triage, due_at: event.target.value })} /></div>
      <Field id={`a-${id}`} text={tr("Handläggare (användarnamn)", "Assignee (username)")} value={triage.assignee} onChange={value => setTriage({ ...triage, assignee: value })} />
      {data.decisions.length === 0 && <Field id={`f-${id}`} text={tr("Berörd person (lokalt användarnamn)", "Affected person (local username)")} value={triage.affected_username} onChange={value => setTriage({ ...triage, affected_username: value })} />}
      {data.decisions.length === 0 && <>
        <Pick id={`ct-${id}`} text={tr("Lokalt innehåll som ärendet gäller", "Local item the case is about")} value={triage.content_type} onChange={value => setTriage({ ...triage, content_type: value })} options={CONTENT_KIND} tr={tr} />
        <Field id={`ci-${id}`} text={tr("Innehållets id (lämna tomt om det inte är lokalt)", "Item id (leave empty when it is not local)")} value={triage.content_id} onChange={value => setTriage({ ...triage, content_id: value })} />
      </>}
      <div className="sm:col-span-2"><Field id={`n-${id}`} text={tr("Intern anteckning", "Internal note")} value={triage.note} onChange={value => setTriage({ ...triage, note: value })} rows={2} /></div>
      <div><Button type="submit" variant="outline" disabled={run.isPending}>{tr("Spara", "Save")}</Button></div>
    </form>}

    {data.decisions.map(d => <section key={d.level} className="space-y-1 border-l-4 border-primary pl-4 text-sm">
      <h4 className="font-semibold">{d.level === 1 ? tr("Beslut", "Decision") : `${tr("Omprövning", "Review")} ${d.level - 1}`}{" · "}{dateTime(d.created_at)}{" · "}{d.decider ? `@${d.decider}` : "–"}</h4>
      {d.review_result && <p>{label(tr, REVIEW, d.review_result)}</p>}
      <p>{tr("Åtgärd", "Measure")}{": "}{label(tr, MEASURES, d.measure)}{" · "}{tr("Grund", "Basis")}{": "}{label(tr, BASIS, d.basis)}{d.basis_reference ? ` – ${d.basis_reference}` : ""}</p>
      {(d.scope || durationText(tr, d)) && <p>{d.scope}{durationText(tr, d) ? ` · ${durationText(tr, d)}` : ""}</p>}
      <p className="whitespace-pre-wrap">{tr("Fakta", "Facts")}{": "}{d.facts}</p>
      <p className="whitespace-pre-wrap">{tr("Skäl till berörd", "Reasons to the affected person")}{": "}{d.explanation}</p>
      {d.reporter_note && <p className="whitespace-pre-wrap">{tr("Besked till anmälaren", "Note to the reporter")}{": "}{d.reporter_note}</p>}
      <p><Badge variant={d.implementation === "pending_manual" ? "destructive" : "secondary"}>{label(tr, IMPLEMENTATION, d.implementation)}</Badge>{d.implementation === "implemented" && d.implementation_outcome ? ` ${label(tr, OUTCOME, d.implementation_outcome)}` : ""}{d.implementation === "implemented" && d.implementation_proof ? ` (${label(tr, PROOF, d.implementation_proof)})` : ""}{d.implementation_note ? ` · ${d.implementation_note}` : ""}</p>
      {d.implementation === "pending_manual" && !c.own_party && d.level === latestLevel && (content?.supported && (HIDES.includes(d.measure) || content.hidden_by_this_case) ? <form className="grid gap-2 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); run.mutate(() => staffApplyContent(d.id!, content.revision)); }}>
        <p className="font-medium">{HIDES.includes(d.measure) ? tr("Dölj innehållet", "Hide the content") : tr("Återställ innehållet", "Restore the content")}</p>
        <p>{tr("Nolto kontrollerar innehållet, ägaren, aktuell version och andra ärenden och genomför sedan åtgärden i samma steg. Läget just nu", "Nolto checks the item, its owner, its current version and other cases, then carries out the action in the same step. State right now")}{": "}{stateLine}</p>
        {content.hidden_by_other_case && !HIDES.includes(d.measure) && <p>{tr("Ett annat ärende döljer också innehållet. Det förblir dolt tills det ärendet också hävs.", "Another case also hides this item. It stays hidden until that case is lifted too.")}</p>}
        {content.deleted && <p>{tr("Innehållet är borttaget av ägaren. Inget kommer att döljas eller återställas; det antecknas som det är.", "The item was deleted by its owner. Nothing will be hidden or restored; that is recorded as it is.")}</p>}
        <div className="flex items-start gap-3"><Checkbox id={`ok-${id}-${d.level}`} checked={seen} onCheckedChange={value => setSeen(value === true)} className="mt-1" />
          <Label htmlFor={`ok-${id}-${d.level}`} className="font-normal">{tr("Jag har sett innehållet som det ser ut nu och bekräftar åtgärden.", "I have looked at the item as it is now and confirm the action.")}</Label></div>
        <div><Button type="submit" disabled={run.isPending || !seen}>{HIDES.includes(d.measure) ? tr("Dölj nu", "Hide now") : tr("Återställ nu", "Restore now")}</Button></div>
      </form> : <form className="grid gap-2 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); run.mutate(() => staffImplement(d.id!, done, unverified).then(() => setDone(""))); }}>
        <p>{banRelated(d.measure)
          ? tr("Stäng av kontot eller häv avstängningen med de vanliga verktygen och anteckna det sedan här. Nolto kontrollerar mot listan över avstängningar att kontot är avstängt och att längden stämmer med beslutet (antal dagar från att avstängningen sattes, eller tills vidare), och vägrar annars. Nolto skapar eller ändrar ingen avstängning.", "Suspend the account or lift the suspension with the usual tools, then record it here. Nolto checks against the ban list that the account is suspended and that the length matches the decision (days counted from when the suspension was set, or indefinite), and refuses otherwise. Nolto creates or changes no suspension.")
          : tr("Nolto kan inte kontrollera den här åtgärden. Genomför den själv och anteckna vad som gjordes. Den sparas som en uppgift från dig, inte som kontrollerad.", "Nolto cannot check this measure. Carry it out yourself and record what was done. It is stored as your statement, not as verified.")}</p>
        <Field id={`i-${id}-${d.level}`} text={tr("Vad gjordes?", "What was done?")} value={done} onChange={setDone} rows={2} />
        {!banRelated(d.measure) && <div className="flex items-start gap-3"><Checkbox id={`un-${id}-${d.level}`} checked={unverified} onCheckedChange={value => setUnverified(value === true)} className="mt-1" />
          <Label htmlFor={`un-${id}-${d.level}`} className="font-normal">{tr("Jag har själv genomfört detta och förstår att Nolto inte har kontrollerat det.", "I carried this out myself and understand that Nolto has not checked it.")}</Label></div>}
        <div><Button type="submit" disabled={run.isPending || (!banRelated(d.measure) && !unverified)}>{tr("Anteckna som genomfört", "Record as carried out")}</Button></div>
      </form>)}
    </section>)}

    {content && <section className="space-y-2 text-sm"><h4 className="font-semibold">{tr("Innehållets läge enligt Nolto", "State of the item according to Nolto")}</h4>
      <p>{content.supported ? stateLine : tr("Kan inte kontrolleras av Nolto: ärendet pekar inte på ett lokalt inlägg, en artikel eller en kommentar som tillhör den berörda. Åtgärder antecknas för hand.", "Cannot be checked by Nolto: the case does not point at a local post, article or comment owned by the affected person. Measures are recorded by hand.")}</p>
      {(data.restrictions ?? []).filter(x => x.period_ended).map(x => <form key={x.id} className="grid gap-2 rounded-lg border border-destructive p-3" onSubmit={event => { event.preventDefault(); run.mutate(() => staffEndRestriction(x.id, content.revision)); }}>
        <p>{tr("Tiden för begränsningen gick ut", "The period of the restriction ended")}{" "}{date(x.ends_at)}{". "}{tr("Nolto häver den automatiskt inom en timme. Står ärendet kvar här har den automatiska hävningen misslyckats; häv den då här.", "Nolto lifts it automatically within the hour. If the case is still shown here, the automatic lifting failed; lift it here instead.")}</p>
        <div className="flex items-start gap-3"><Checkbox id={`end-${x.id}`} checked={seen} onCheckedChange={value => setSeen(value === true)} className="mt-1" />
          <Label htmlFor={`end-${x.id}`} className="font-normal">{tr("Jag har sett innehållet som det ser ut nu och bekräftar att begränsningen hävs.", "I have looked at the item as it is now and confirm that the restriction is lifted.")}</Label></div>
        <div><Button type="submit" disabled={run.isPending || !seen}>{tr("Häv begränsningen", "Lift the restriction")}</Button></div>
      </form>)}
    </section>}

    {data.appeals.length > 0 && <section className="space-y-2 text-sm"><h4 className="font-semibold">{tr("Begärda omprövningar", "Review requests")}</h4>
      {data.appeals.map(appeal => <div key={appeal.id} className="rounded-lg bg-muted p-3">
        <p>{appeal.party === "reporter" ? tr("Anmälaren", "The reporter") : tr("Den berörda", "The affected person")}{" · "}{dateTime(appeal.created_at)}{" · "}{appeal.status === "open" ? tr("öppen", "open") : tr("avgjord", "decided")}</p>
        <p className="whitespace-pre-wrap">{appeal.statement}</p></div>)}
      {openAppeal && !data.reviewer_available && <p role="alert" className="rounded-lg border border-destructive p-3">{tr("Blockerad: det finns ingen granskare som varken har beslutat i ärendet eller är part. Omprövningen kan inte göras förrän en sådan person finns. Den här sidan ändrar inga roller.", "Blocked: there is no reviewer who has neither decided this case nor is a party to it. The review cannot be done until such a person exists. This page changes no roles.")}</p>}
    </section>}

    {blocked ? <p role="status" className="rounded-lg border p-3 text-sm">{blocked}</p> : <form className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" onSubmit={event => {
      event.preventDefault();
      const payload: Record<string, unknown> = { ...decision };
      if (!review) delete payload.review_result; else if (decision.review_result === "upheld") delete payload.measure;
      delete payload.duration_days; delete payload.duration_indefinite;
      if (restricts) { if (decision.duration_indefinite) payload.duration_indefinite = true; else if (decision.duration_days) payload.duration_days = Number(decision.duration_days); }
      run.mutate(() => staffDecide(id, payload).then(() => setDecision(empty)));
    }}>
      <h4 className="font-semibold sm:col-span-2">{review ? tr("Omprövning", "Review") : tr("Beslut med skäl", "Decision with reasons")}</h4>
      {review && <Pick id={`r-${id}`} text={tr("Resultat", "Result")} value={decision.review_result} onChange={set("review_result")} options={REVIEW} tr={tr} />}
      {(!review || decision.review_result !== "upheld") && <Pick id={`m-${id}`} text={tr("Åtgärd", "Measure")} value={decision.measure} onChange={set("measure")} options={content?.supported ? Object.fromEntries(Object.entries(MEASURES).filter(([key]) => key !== "visibility_restricted")) : MEASURES} tr={tr} />}
      {(!review || decision.review_result !== "upheld") && content?.supported && <p className="text-sm text-muted-foreground sm:col-span-2">{tr("Begränsad synlighet går inte att välja här: Nolto kan bara dölja ett lokalt inlägg, en artikel eller en kommentar helt.", "Reduced visibility cannot be chosen here: Nolto can only hide a local post, article or comment completely.")}</p>}
      <Pick id={`b-${id}`} text={tr("Grund", "Basis")} value={decision.basis} onChange={set("basis")} options={BASIS} tr={tr} />
      <Field id={`br-${id}`} text={tr("Lagrum eller regel", "Legal provision or rule")} value={decision.basis_reference} onChange={set("basis_reference")} />
      <Field id={`sc-${id}`} text={tr("Omfattning (vad, var)", "Scope (what, where)")} value={decision.scope} onChange={set("scope")} />
      {restricts && <div className="grid gap-2"><Label htmlFor={`du-${id}`}>{tr("Varaktighet i dagar (krävs, eller välj tills vidare)", "Duration in days (required, or choose indefinite)")}</Label>
        <Input id={`du-${id}`} type="number" min={1} max={3650} disabled={decision.duration_indefinite} value={decision.duration_days} onChange={event => setDecision({ ...decision, duration_days: event.target.value })} />
        <div className="flex items-center gap-3"><Checkbox id={`di-${id}`} checked={decision.duration_indefinite} onCheckedChange={value => setDecision({ ...decision, duration_indefinite: value === true, duration_days: "" })} />
          <Label htmlFor={`di-${id}`} className="font-normal">{tr("Tills vidare", "Indefinite")}</Label></div></div>}
      <div className="sm:col-span-2"><Field id={`fa-${id}`} text={tr("Fakta och omständigheter (nämn aldrig anmälaren)", "Facts and circumstances (never name the reporter)")} value={decision.facts} onChange={set("facts")} rows={3} /></div>
      <div className="sm:col-span-2"><Field id={`ex-${id}`} text={tr("Skäl: varför innehållet är olagligt eller bryter mot reglerna, eller varför ingen åtgärd vidtas", "Reasons: why the content is illegal or breaks the rules, or why no action is taken")} value={decision.explanation} onChange={set("explanation")} rows={3} /></div>
      <div className="sm:col-span-2"><Field id={`rn-${id}`} text={tr("Besked till anmälaren: vad vi kom fram till och varför, minst 20 tecken (skickas bara till anmälaren)", "Note to the reporter: what we concluded and why, at least 20 characters (sent to the reporter only)")} value={decision.reporter_note} onChange={set("reporter_note")} rows={2} /></div>
      <div className="flex items-start gap-3 sm:col-span-2"><Checkbox id={`au-${id}`} checked={decision.automated_detection} onCheckedChange={value => setDecision({ ...decision, automated_detection: value === true })} className="mt-1" />
        <Label htmlFor={`au-${id}`} className="font-normal">{tr("Innehållet upptäcktes med automatiska verktyg. Beslutet fattas alltid av en människa.", "The content was detected with automated tools. The decision is always made by a person.")}</Label></div>
      <p className="text-sm text-muted-foreground sm:col-span-2">{tr("Anmälaren och den berörda får var sitt besked. Den berörda får fakta, grund, omfattning och skäl men aldrig anmälan eller vem som anmält. Beslutet genomför ingenting: efteråt bekräftar du att innehållet döljs eller återställs, eller antecknar det som gjorts för hand. Vid omprövning kan åtgärd, omfattning eller varaktighet ändras.", "The reporter and the affected person each get their own notice. The affected person gets facts, basis, scope and reasons, never the notice or who reported. The decision carries out nothing: afterwards you confirm that the content is hidden or restored, or record what was done by hand. A review may change the measure, the scope or the duration.")}</p>
      <div><Button type="submit" disabled={run.isPending}>{review ? tr("Avgör omprövningen", "Decide the review") : tr("Fatta beslut", "Decide")}</Button></div>
    </form>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

    <section className="text-sm"><h4 className="font-semibold">{tr("Utskick", "Messages")}</h4>
      {data.mail.length === 0 ? <p>–</p> : <ul>{data.mail.map((mail, index) => <li key={index}>{mail.template}{" → "}{mail.party}{": "}{mail.state}{" ("}{mail.attempts}{")"}</li>)}</ul>}</section>
    <section className="text-sm"><h4 className="font-semibold">{tr("Händelser (kan inte ändras)", "Trail (cannot be edited)")}</h4>
      <ol className="space-y-1">{data.events.map((event, index) => <li key={index}>{dateTime(event.at)}{" · "}{event.kind}{event.actor ? ` · @${event.actor}` : ""}{typeof event.detail.note === "string" && event.detail.note ? ` · ${event.detail.note}` : ""}</li>)}</ol></section>
  </div>;
}

export default function DsaCases({ isAdmin }: { isAdmin: boolean }) {
  const tr = useTr();
  const client = useQueryClient();
  const [all, setAll] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [own, setOwn] = useState({ open: false, explanation: "", affected_username: "", content_url: "", kind: "rules", error: "" });
  const query = useQuery({ queryKey: ["dsa-queue", all], queryFn: () => staffQueue(all), refetchInterval: 60000 });
  return <section className="space-y-5">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-xl font-semibold">{tr("Ärenden", "Cases")}</h2>
      <Button variant="outline" size="sm" onClick={() => setAll(!all)}>{all ? tr("Visa bara öppna", "Show open only") : tr("Visa alla", "Show all")}</Button>
      <Button variant="outline" size="sm" onClick={() => setOwn({ ...own, open: !own.open })}>{tr("Öppna eget ärende", "Open own-initiative case")}</Button>
    </div>
    <p className="text-sm text-muted-foreground">{tr("Måldatum är interna mål, inte lagstadgade frister. Ärenden om misstänkt olagligt innehåll får tre dagar, övriga sju.", "Target dates are internal goals, not statutory deadlines. Suspected illegal content gets three days, other cases seven.")}</p>
    {own.open && <form className="grid gap-3 rounded-lg border p-4" onSubmit={async event => {
      event.preventDefault();
      try {
        const id = await staffOpen({ explanation: own.explanation, affected_username: own.affected_username.replace(/^@/, ""), content_url: own.content_url, kind: own.kind });
        setOwn({ open: false, explanation: "", affected_username: "", content_url: "", kind: "rules", error: "" });
        await client.invalidateQueries({ queryKey: ["dsa-queue"] }); setSelected(id);
      } catch (problem) { setOwn({ ...own, error: problem instanceof Error ? problem.message : "–" }); }
    }}>
      <Pick id="own-kind" text={tr("Typ", "Type")} value={own.kind} onChange={value => setOwn({ ...own, kind: value })} options={KIND} tr={tr} />
      <Field id="own-url" text={tr("Länk till innehållet", "Link to the content")} value={own.content_url} onChange={value => setOwn({ ...own, content_url: value })} />
      <Field id="own-affected" text={tr("Berörd person (lokalt användarnamn)", "Affected person (local username)")} value={own.affected_username} onChange={value => setOwn({ ...own, affected_username: value })} />
      <Field id="own-what" text={tr("Vad har du hittat?", "What did you find?")} value={own.explanation} onChange={value => setOwn({ ...own, explanation: value })} rows={3} />
      {own.error && <p role="alert" className="text-sm text-destructive">{own.error}</p>}
      <div><Button type="submit">{tr("Öppna ärende", "Open case")}</Button></div>
    </form>}
    {query.isLoading && <p role="status">{tr("Hämtar…", "Loading…")}</p>}
    {query.isError && <div role="alert" className="space-y-2"><p>{tr("Kön kunde inte hämtas.", "The queue could not be loaded.")}</p><Button variant="outline" onClick={() => void query.refetch()}>{tr("Försök igen", "Try again")}</Button></div>}
    {query.data?.length === 0 && <p>{tr("Inga ärenden väntar.", "No cases are waiting.")}</p>}
    <ul className="space-y-2">{query.data?.map(item => <li key={item.id} className="rounded-lg border">
      <button type="button" aria-expanded={selected === item.id} onClick={() => setSelected(selected === item.id ? null : item.id)} className="flex w-full flex-wrap items-center gap-2 p-3 text-left text-sm hover:bg-muted">
        <span className="break-all font-mono">{item.ref}</span>
        <Badge variant={item.priority === "urgent" ? "destructive" : "secondary"}>{label(tr, PRIORITY, item.priority)}</Badge>
        <Badge variant="outline">{label(tr, STATUS, item.status)}</Badge><Badge variant="outline">{label(tr, KIND, item.kind)}</Badge>
        {item.open_appeal && <Badge>{tr("Omprövning", "Review")}</Badge>}
        {item.review_blocked && <Badge variant="destructive">{tr("Blockerad", "Blocked")}</Badge>}
        {item.pending_implementation && <Badge variant="destructive">{tr("Ej genomfört", "Not carried out")}</Badge>}
        {item.restriction_ended && <Badge variant="destructive">{tr("Tid ute", "Period ended")}</Badge>}
        <span className="text-muted-foreground">{tr("mål", "target")}{" "}{date(item.due_at)}{item.assignee ? ` · @${item.assignee}` : ""}</span>
      </button>
      {selected === item.id && <div className="border-t p-4"><CaseDetail id={item.id} isAdmin={isAdmin} tr={tr} /></div>}
    </li>)}</ul>
  </section>;
}
