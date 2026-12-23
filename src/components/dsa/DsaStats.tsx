import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { publicStats, staffStats, statsCsv, statsRows, type Stats } from "@/services/dsa/dsaService";
import { useTr, type Tr } from "./lang";

const NAMES: Record<string, [string, string]> = {
  cases: ["Ärenden", "Cases"], undecided: ["Ännu inte beslutade", "Not yet decided"], by_source: ["Källa", "Source"], by_kind: ["Typ", "Type"], by_category: ["Kategori", "Category"],
  by_measure: ["Första beslut, åtgärd", "First decision, measure"], by_basis: ["Grund för åtgärd", "Basis for measure"], median_hours_to_decision: ["Mediantid till beslut (timmar)", "Median time to decision (hours)"],
  automated_detection: ["Upptäckt med automatik", "Detected with automation"], automated_decisions: ["Automatiska beslut", "Automated decisions"],
  reviews_requested: ["Begärda omprövningar", "Reviews requested"], reviews_open: ["Öppna omprövningar", "Reviews open"], review_results: ["Resultat av omprövning", "Review results"],
  orders: ["Myndighetsbeslut", "Authority orders"], orders_by_country: ["Myndighetsbeslut per land", "Authority orders by country"], orders_median_hours_to_answer: ["Mediantid till svar på myndighetsbeslut (timmar)", "Median time to answer an order (hours)"],
};
export function StatsTable({ stats, tr }: { stats: Stats; tr: Tr }) {
  return <table className="w-full text-sm"><caption className="sr-only">{tr("Statistik", "Statistics")}</caption>
    <thead><tr><th scope="col" className="py-1 text-left">{tr("Mått", "Measure")}</th><th scope="col" className="py-1 text-right">{tr("Antal", "Count")}</th></tr></thead>
    <tbody>{statsRows(stats).slice(2).map(([key, value]) => {
      const [group, inner] = key.split(".");
      const name = NAMES[group] ? tr(NAMES[group][0], NAMES[group][1]) : group;
      return <tr key={key} className="border-t"><th scope="row" className="py-1 text-left font-normal">{inner ? `${name}: ${inner}` : name}</th><td className="py-1 text-right">{value === "" ? "–" : value}</td></tr>;
    })}</tbody></table>;
}
function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Public: one calendar year, small counts shown as "<5". */
export function PublicStats({ tr }: { tr: Tr }) {
  const year = Math.max(new Date().getFullYear(), 2026);
  const query = useQuery({ queryKey: ["dsa-public-stats", year], queryFn: () => publicStats(year) });
  return <section className="space-y-2" aria-labelledby="dsa-stats-title">
    <h2 id="dsa-stats-title" className="text-xl font-semibold">{tr("Statistik", "Statistics")}{" "}{year}</h2>
    <p>{tr("Siffrorna uppdateras löpande och innehåller inga personuppgifter. Antal mellan 1 och 4 visas som <5.", "The figures update continuously and contain no personal data. Counts from 1 to 4 are shown as <5.")}</p>
    {query.isLoading && <p role="status">{tr("Hämtar…", "Loading…")}</p>}
    {query.isError && <p>{tr("Statistiken kan inte visas just nu.", "The statistics cannot be shown right now.")}</p>}
    {query.data && <><StatsTable stats={query.data} tr={tr} />
      <Button variant="outline" size="sm" onClick={() => download(`nolto-dsa-${year}.csv`, "text/csv", statsCsv(query.data))}>{tr("Ladda ner som CSV", "Download as CSV")}</Button></>}
  </section>;
}

/** Staff: any period, exact counts, still without personal data. */
export default function DsaStats() {
  const tr = useTr();
  const [from, setFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to;
  const end = () => { const day = new Date(`${to}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1); return day.toISOString(); };
  const query = useQuery({ queryKey: ["dsa-stats", from, to], queryFn: () => staffStats(`${from}T00:00:00Z`, end()), enabled: valid });
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">{tr("Transparensrapport", "Transparency report")}</h2>
    <p className="text-sm text-muted-foreground">{tr("Exakta antal för vald period, utan personuppgifter. Den offentliga sidan visar bara hela år och döljer små antal. Granska filen innan du publicerar den.", "Exact counts for the chosen period, without personal data. The public page shows whole years only and hides small counts. Review the file before you publish it.")}</p>
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1"><Label htmlFor="stats-from">{tr("Från", "From")}</Label><Input id="stats-from" type="date" value={from} onChange={event => setFrom(event.target.value)} /></div>
      <div className="grid gap-1"><Label htmlFor="stats-to">{tr("Till och med", "Through")}</Label><Input id="stats-to" type="date" value={to} onChange={event => setTo(event.target.value)} /></div>
      {query.data && <><Button variant="outline" onClick={() => download(`nolto-dsa-${from}-${to}.csv`, "text/csv", statsCsv(query.data))}>CSV</Button>
        <Button variant="outline" onClick={() => download(`nolto-dsa-${from}-${to}.json`, "application/json", JSON.stringify(query.data, null, 2))}>JSON</Button></>}
    </div>
    {query.isLoading && <p role="status">{tr("Hämtar…", "Loading…")}</p>}
    {query.isError && <p role="alert">{tr("Statistiken kunde inte hämtas.", "The statistics could not be loaded.")}</p>}
    {query.data && <StatsTable stats={query.data} tr={tr} />}
  </section>;
}
