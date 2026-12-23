import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PartyCase from "@/components/dsa/PartyCase";
import { useTr } from "@/components/dsa/lang";
import { legalContact } from "@/components/legal/LegalDocument";
import { openCaseLink, requestLinkReview, type PartyView } from "@/services/dsa/dsaService";

/** Opens a case from the personal link in a DSA email. Works without an account, also for a suspended one. */
export default function DsaCaseLink() {
  const tr = useTr();
  // The key travels after "#", which browsers never send to a server; it is taken out of the address bar at once.
  const [token] = useState(() => window.location.hash.slice(1));
  const [view, setView] = useState<PartyView | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "failed">("loading");
  const load = async () => {
    const result = await openCaseLink(token);
    if (result.ok) { setView(result.data); setState("ready"); } else setState(result.status === 404 ? "missing" : "failed");
  };
  useEffect(() => {
    window.history.replaceState(null, "", window.location.pathname);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) { setState("missing"); return; }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <main className="container max-w-3xl space-y-6 px-5 py-12">
    <nav><Link className="underline" to="/dsa">{tr("← Moderering och DSA", "← Moderation and the DSA")}</Link></nav>
    <h1 className="text-3xl font-bold">{tr("Ditt ärende", "Your case")}</h1>
    {state === "loading" && <p role="status">{tr("Hämtar ärendet…", "Loading the case…")}</p>}
    {state === "missing" && <p role="alert">{tr("Länken gäller inte längre eller är ofullständig. Öppna den senaste länken från vårt mejl, eller kontakta oss på", "The link is no longer valid or is incomplete. Open the latest link from our email, or contact us at")}{" "}<a className="underline" href={`mailto:${legalContact}`}>{legalContact}</a></p>}
    {state === "failed" && <p role="alert">{tr("Ärendet kunde inte hämtas just nu. Ladda inte om sidan, öppna länken från mejlet igen om en stund.", "The case could not be loaded right now. Do not reload the page; open the link from the email again in a while.")}</p>}
    {view && <PartyCase view={view} tr={tr} onReview={async statement => {
      const result = await requestLinkReview(token, statement);
      if (!result.ok) return result.error === "already_requested" ? tr("Omprövning är redan begärd.", "A review was already requested.") : tr("Begäran kunde inte tas emot.", "The request could not be received.");
      await load();
      return result.data;
    }} />}
    <p className="text-sm text-muted-foreground">{tr("Länken är personlig. Sidan visar bara din del av ärendet.", "The link is personal. This page shows only your side of the case.")}</p>
  </main>;
}
