import { Globe } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BLUESKY_BRIDGE_HOST } from "@/services/federation/remoteAccounts";

/** Where an account lives. Bluesky accounts arrive through a bridge, so the server name alone would puzzle people. */
export default function NetworkName({ host }: { host: string }) {
  return <Badge variant="outline" className="gap-1 font-normal"><Globe className="h-3 w-3" aria-hidden="true" />
    {host === BLUESKY_BRIDGE_HOST ? "Bluesky" : host}</Badge>;
}
