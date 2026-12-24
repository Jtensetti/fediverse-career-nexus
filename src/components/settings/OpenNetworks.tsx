import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { formatFederatedHandle, getNoltoInstanceDomain } from "@/lib/federation";
import { supabase } from "@/lib/supabase";
import { createUserActor } from "@/services/federation/actorService";
import { BLUESKY_BRIDGE_ACTOR, getRemoteRelation, sendRemoteAction } from "@/services/federation/remoteAccounts";

/** The bridge's rule for the name a member gets on Bluesky. */
export const blueskyName = (username: string) => `${username.replace(/_/g, "-")}.${getNoltoInstanceDomain()}.ap.brid.gy`;

async function getStatus(userId: string) {
  const [profile, actor, bridge] = await Promise.all([
    supabase.from("public_profiles").select("username, avatar_url").eq("id", userId).maybeSingle(),
    supabase.from("public_actors").select("preferred_username, status, public_key").eq("user_id", userId).eq("is_remote", false).maybeSingle(),
    getRemoteRelation(BLUESKY_BRIDGE_ACTOR, userId),
  ]);
  if (profile.error || actor.error) throw profile.error || actor.error;
  return { username: actor.data?.preferred_username || profile.data?.username || "", hasPicture: !!profile.data?.avatar_url,
    open: actor.data?.status === "active" && !!actor.data.public_key, bridge: bridge.follow };
}

/** Lets a member open the account to other networks: ActivityPub directly, and Bluesky through an independent bridge. */
export default function OpenNetworks() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["open-networks", user?.id];
  const { data, isError } = useQuery({ queryKey, queryFn: () => getStatus(user!.id), enabled: !!user,
    refetchInterval: query => query.state.data?.bridge === "pending" ? 5000 : false });
  const change = useMutation({
    mutationFn: async (what: "open" | "bridge" | "unbridge") => {
      if (what === "open") { if (!await createUserActor(user!.id)) throw new Error("Federation could not be enabled"); }
      // Blocking the bridge is how it is told to stop and to remove the copy on Bluesky.
      else await sendRemoteAction(BLUESKY_BRIDGE_ACTOR, what === "bridge" ? "follow" : "block");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: () => { toast.error(t("openNetworks.failed")); },
  });
  const { hash } = useLocation(), linkedHere = !!data && hash === "#open-networks";
  useEffect(() => { if (linkedHere) document.getElementById("open-networks")?.scrollIntoView(); }, [linkedHere]);
  const nameFits = !!data && !/^_|_$/.test(data.username);
  return <Card id="open-networks" className="scroll-mt-20">
    <CardHeader><CardTitle>{t("openNetworks.title")}</CardTitle></CardHeader>
    <CardContent className="space-y-6 text-sm">
      {isError ? <p role="alert" className="text-destructive">{t("common.error")}</p> : !data ? <p role="status">{t("common.loading")}</p> : <>
        <section className="space-y-2">
          <h3 className="font-semibold">Mastodon</h3>
          <p className="text-muted-foreground">{t("openNetworks.activityPub")}</p>
          {data.open ? <p>{t("openNetworks.yourAddress")} <span className="break-all font-mono">{formatFederatedHandle(data.username)}</span></p>
            : <><p>{t("openNetworks.permanent")}</p>
              <Button disabled={change.isPending || !data.username} onClick={() => change.mutate("open")}>{t("openNetworks.turnOn")}</Button></>}
        </section>
        <section className="space-y-2">
          <h3 className="font-semibold">Bluesky</h3>
          <p className="text-muted-foreground">{t("openNetworks.bluesky")}</p>
          {!data.open ? <p>{t("openNetworks.needsOpen")}</p>
            : data.bridge === "none" ? <>
              {!data.hasPicture && <p>{t("openNetworks.needsPicture")}</p>}
              {!nameFits && <p>{t("openNetworks.nameDoesNotFit")}</p>}
              <Button disabled={change.isPending || !data.hasPicture || !nameFits} onClick={() => change.mutate("bridge")}>{t("openNetworks.turnOnBluesky")}</Button>
            </> : <>
              <p>{data.bridge === "pending" ? t("openNetworks.blueskyPending") : t("openNetworks.blueskyOn")}{" "}
                <a className="break-all text-primary underline" href={`https://bsky.app/profile/${blueskyName(data.username)}`} target="_blank" rel="noopener noreferrer">@{blueskyName(data.username)}</a></p>
              <Button variant="outline" disabled={change.isPending} onClick={() => change.mutate("unbridge")}>{t("openNetworks.turnOffBluesky")}</Button>
            </>}
          <p className="text-muted-foreground">{t("openNetworks.bridgeNotice")} <a className="underline" href="https://fed.brid.gy/docs" target="_blank" rel="noopener noreferrer">{t("openNetworks.aboutBridge")}</a></p>
        </section>
        <Link className="inline-block underline" to="/federation">{t("openNetworks.guide")}</Link>
      </>}
    </CardContent>
  </Card>;
}
