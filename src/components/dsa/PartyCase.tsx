import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import type { PartyView } from "@/services/dsa/dsaService";
import { BASIS, IMPLEMENTATION, MEASURES, OUTCOME, PROOF, REVIEW, STATUS, date, durationText, label, type Tr } from "./lang";

/** One side's view of a case: the reporter's or the affected person's, never both. */
export default function PartyCase({ view, tr, onReview }: { view: PartyView; tr: Tr; onReview: (statement: string) => Promise<{ review_blocked: boolean } | string> }) {
  const [statement, setStatement] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const id = `review-${view.id}-${view.party}`;
  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (statement.trim().length < 10) { setMessage(tr("Beskriv med minst 10 tecken vad vi bör titta på igen.", "Describe in at least 10 characters what we should look at again.")); return; }
    setBusy(true);
    const result = await onReview(statement.trim());
    setBusy(false);
    setMessage(typeof result === "string" ? result : tr("Omprövning begärd.", "Review requested."));
  }
  return <article className="space-y-4 rounded-xl border p-5" aria-label={view.ref}>
    <header className="flex flex-wrap items-center gap-2">
      <h3 className="break-all font-mono text-sm font-semibold">{view.ref}</h3>
      <Badge variant="secondary">{view.party === "reporter" ? tr("Du anmälde", "You reported") : tr("Gäller ditt konto eller innehåll", "Concerns your account or content")}</Badge>
      <Badge variant="outline">{label(tr, STATUS, view.status)}</Badge>
      <span className="text-sm text-muted-foreground">{date(view.created_at)}</span>
    </header>
    {view.content_url && <p className="break-all text-sm">{tr("Innehåll", "Content")}{": "}{view.content_url}</p>}
    {view.party === "reporter" && view.explanation && <p className="whitespace-pre-wrap text-sm">{tr("Din anmälan", "Your notice")}{": "}{view.explanation}</p>}
    {view.decisions.length === 0 && <p>{tr("Inget beslut ännu. Vi bedömer ärendet utan onödigt dröjsmål.", "No decision yet. We assess the case without undue delay.")}</p>}
    {view.decisions.map(d => <section key={d.level} className="space-y-1 border-l-4 border-primary pl-4 text-sm">
      <h4 className="font-semibold">{d.level === 1 ? tr("Beslut", "Decision") : tr("Omprövning", "Review")}{" · "}{date(d.created_at)}</h4>
      {d.review_result && <p>{label(tr, REVIEW, d.review_result)}</p>}
      <p>{tr("Åtgärd", "Measure")}{": "}{label(tr, MEASURES, d.measure)}</p>
      {d.scope && <p>{tr("Omfattning", "Scope")}{": "}{d.scope}</p>}
      {durationText(tr, d) && <p>{tr("Varaktighet", "Duration")}{": "}{durationText(tr, d)}</p>}
      {d.facts && <p className="whitespace-pre-wrap">{tr("Fakta och omständigheter", "Facts and circumstances")}{": "}{d.facts}</p>}
      {d.source_kind && <p>{tr("Hur vi fick kännedom", "How we learned of it")}{": "}{d.source_kind === "notice" ? tr("en anmälan från någon annan (vi lämnar inte ut vem)", "a notice from someone else (we do not disclose who)") : d.source_kind === "authority_order" ? tr("ett myndighetsbeslut", "an order from an authority") : tr("vår egen granskning", "our own review")}</p>}
      {d.basis !== "none" && <p>{tr("Grund", "Basis")}{": "}{label(tr, BASIS, d.basis)}{d.basis_reference ? ` – ${d.basis_reference}` : ""}</p>}
      {d.explanation && <p className="whitespace-pre-wrap">{tr("Skäl", "Reasons")}{": "}{d.explanation}</p>}
      <p>{d.automated_detection ? tr("Automatiska verktyg användes för att upptäcka innehållet.", "Automated tools were used to detect the content.") : tr("Inga automatiska verktyg användes för att upptäcka innehållet.", "No automated tools were used to detect the content.")}{" "}{tr("Beslutet fattades av en människa.", "The decision was made by a person.")}</p>
      {d.implementation !== "not_required" && <p><Badge variant={d.implementation === "pending_manual" ? "destructive" : "secondary"}>{label(tr, IMPLEMENTATION, d.implementation)}</Badge>{d.implementation === "implemented" && d.implementation_outcome ? ` ${label(tr, OUTCOME, d.implementation_outcome)}` : ""}{d.implementation === "implemented" && d.implementation_proof ? ` (${label(tr, PROOF, d.implementation_proof)})` : ""}</p>}
    </section>)}
    {view.appeal_open && <p role="status" className="text-sm">{view.review_blocked
      ? tr("Omprövning är begärd men kan inte påbörjas: det finns just nu ingen annan granskare än den som redan beslutat. Ärendet ligger kvar tills en oberoende granskare finns.", "A review is requested but cannot start: right now there is no reviewer other than the one who already decided. The case waits until an independent reviewer is available.")
      : tr("Omprövning är begärd. En annan person än den som beslutade prövar ärendet.", "A review is requested. Someone other than the person who decided will look at it.")}</p>}
    {view.can_appeal && !view.own_appeal_open && <form onSubmit={send} className="grid gap-2">
      <Label htmlFor={id}>{tr("Begär kostnadsfri omprövning", "Ask for a free review")}{view.appeal_until ? ` (${tr("senast", "until")} ${date(view.appeal_until)})` : ""}</Label>
      <Textarea id={id} rows={3} maxLength={5000} value={statement} onChange={event => setStatement(event.target.value)} />
      <div><Button type="submit" variant="outline" disabled={busy}>{tr("Skicka begäran", "Send request")}</Button></div>
    </form>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </article>;
}
