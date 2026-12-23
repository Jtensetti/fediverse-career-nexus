import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import PartyCase from "@/components/dsa/PartyCase";
import { useTr } from "@/components/dsa/lang";
import { useAuth } from "@/contexts/AuthContext";
import { myCases, requestMyReview } from "@/services/dsa/dsaService";

export default function MyDsaCases() {
  const tr = useTr();
  const { user } = useAuth();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["dsa-my-cases", user?.id], queryFn: myCases, enabled: !!user });
  return <div className="flex min-h-screen flex-col bg-background">
    <Navbar />
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-5 py-10">
      <h1 className="text-2xl font-bold">{tr("Mina anmälningar och beslut", "My reports and decisions")}</h1>
      <p className="text-muted-foreground">{tr("Här ser du det du har anmält och beslut som gäller ditt konto eller innehåll. Du ser aldrig vem som anmält dig, och den du anmält ser inte dig.", "Here you see what you reported and decisions about your account or content. You never see who reported you, and the person you reported does not see you.")}{" "}<Link className="underline" to="/dsa">{tr("Så fungerar det", "How it works")}</Link></p>
      {query.isLoading && <p role="status">{tr("Hämtar…", "Loading…")}</p>}
      {query.isError && <div role="alert" className="space-y-2"><p>{tr("Ärendena kunde inte hämtas.", "The cases could not be loaded.")}</p><Button variant="outline" onClick={() => void query.refetch()}>{tr("Försök igen", "Try again")}</Button></div>}
      {query.data?.length === 0 && <p>{tr("Du har inga ärenden.", "You have no cases.")}</p>}
      {query.data?.map(view => <PartyCase key={`${view.id}:${view.party}`} view={view} tr={tr} onReview={async statement => {
        try {
          const result = await requestMyReview(view.id, view.party, statement);
          await client.invalidateQueries({ queryKey: ["dsa-my-cases"] });
          return result;
        } catch (error) { return error instanceof Error ? error.message : tr("Begäran kunde inte tas emot.", "The request could not be received."); }
      }} />)}
    </main>
    <Footer />
  </div>;
}
