import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import DashboardLayout from "@/components/layout/DashboardLayout";
import FederatedPostCard from "@/components/federation/FederatedPostCard";
import NetworkName from "@/components/federation/NetworkName";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import BlockUserDialog from "@/components/moderation/BlockUserDialog";
import { useAuth } from "@/contexts/AuthContext";
import { linkifyText } from "@/lib/linkify";
import { supabase } from "@/lib/supabase";
import { getBatchPostData } from "@/services/misc/batchDataService";
import { toFederatedPosts } from "@/services/federation/federationService";
import { FederationError, findRemoteAccount, getRemoteRelation, lookupAddress, sendRemoteAction, type RemoteAccount, type RemoteAction } from "@/services/federation/remoteAccounts";

async function getStoredPosts(url: string) {
  const { data: actor, error: actorError } = await supabase.from("public_actors").select("id").eq("remote_actor_url", url).eq("is_remote", true).maybeSingle();
  if (actorError) throw actorError;
  if (!actor?.id) return [];
  const { data, error } = await supabase.from("federated_feed").select("id, type, content, attributed_to, company_id, published_at")
    .eq("attributed_to", actor.id).order("published_at", { ascending: false }).limit(20);
  if (error) throw error;
  return toFederatedPosts(data);
}

/** An account on another server, seen from Nolto. */
export default function RemoteProfile({ handle }: { handle: string }) {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const account = useQuery({
    queryKey: ["remote-account", handle, !!user], enabled: !loading, retry: false, staleTime: 5 * 60_000,
    // Only a signed-in member makes Nolto ask another server.
    queryFn: async () => await findRemoteAccount(handle) ?? (user ? (await lookupAddress(handle)).account ?? null : null),
  });
  if (account.data) return <Account account={account.data} />;
  return <DashboardLayout title={`@${handle}`} showHeader={false}><div className="mx-auto max-w-xl px-4 py-16 text-center">
    {account.isPending ? <p role="status" className="flex items-center justify-center gap-2"><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />{t("remoteAccounts.looking", { address: handle })}</p>
      : account.isError || user ? <p role="alert">{t(`remoteAccounts.problems.${account.error instanceof FederationError ? account.error.problem : account.isError ? "unavailable" : "not_found"}`)}</p>
      : <p>{t("remoteAccounts.signInToFind")} <Link className="text-primary underline" to="/auth" state={{ returnTo: `/profile/${handle}` }}>{t("remoteAccounts.signIn")}</Link></p>}
  </div></DashboardLayout>;
}

function Account({ account }: { account: RemoteAccount }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [blocking, setBlocking] = useState(false);
  const relationKey = ["remote-relation", user?.id, account.url];
  const relation = useQuery({ queryKey: relationKey, queryFn: () => getRemoteRelation(account.url, user!.id), enabled: !!user,
    // The other server answers a follow request on its own time.
    refetchInterval: query => query.state.data?.follow === "pending" ? 5000 : false });
  const posts = useQuery({ queryKey: ["remote-posts", user?.id, account.url], queryFn: () => getStoredPosts(account.url) });
  const ids = posts.data?.map(post => post.id) ?? [];
  const details = useQuery({ queryKey: ["feedPostDetails", user?.id, ids], queryFn: () => getBatchPostData(ids, user?.id), enabled: ids.length > 0 });
  const act = useMutation({
    mutationFn: (action: RemoteAction) => sendRemoteAction(account.url, action),
    onSuccess: () => Promise.all([relationKey, ["remote-posts"], ["federatedFeed"]].map(queryKey => queryClient.invalidateQueries({ queryKey }))),
    onError: error => {
      const problem = error instanceof FederationError ? error.problem : "unavailable";
      toast.error(t(`remoteAccounts.problems.${problem}`), problem === "no_actor" ? { action: { label: t("remoteAccounts.openSettings"), onClick: () => navigate("/profile/edit?tab=privacy#open-networks") } } : undefined);
    },
  });
  const { follow, followsYou, blocked } = relation.data ?? {};
  return <DashboardLayout title={account.name} showHeader={false}>
    <div className="mx-auto max-w-2xl px-4 py-6">
      <section className="mb-6 overflow-hidden rounded-lg border bg-card">
        {account.header && <img src={account.header} alt="" className="h-36 w-full object-cover" />}
        <div className="space-y-4 p-5">
          <div className="flex items-start gap-4">
            <Avatar className="h-20 w-20"><AvatarImage src={account.avatar ?? undefined} alt="" /><AvatarFallback>{account.name.charAt(0).toUpperCase()}</AvatarFallback></Avatar>
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-bold">{account.name}</h1>
              <p className="break-all text-sm text-muted-foreground">@{account.handle}</p>
              <div className="mt-2 flex flex-wrap gap-2"><NetworkName host={account.host} />{followsYou && <Badge variant="secondary">{t("remoteAccounts.followsYou")}</Badge>}</div>
            </div>
          </div>
          {account.summary && <div className="prose prose-sm max-w-none break-words dark:prose-invert" dangerouslySetInnerHTML={{ __html: linkifyText(account.summary) }} />}
          <div className="flex flex-wrap gap-2">
            {!user ? <Button asChild><Link to="/auth" state={{ returnTo: `/profile/${account.handle}` }}>{t("remoteAccounts.signInToFollow")}</Link></Button>
              : relation.isError ? <p role="alert" className="text-sm text-destructive">{t("common.error")}</p>
              : relation.data && (blocked ? <Button variant="outline" disabled={act.isPending} onClick={() => act.mutate("unblock")}>{t("remoteAccounts.unblock")}</Button>
                : <><Button variant={follow === "none" ? "default" : "outline"} disabled={act.isPending} onClick={() => act.mutate(follow === "none" ? "follow" : "unfollow")}>
                  {t(follow === "none" ? "remoteAccounts.follow" : follow === "pending" ? "remoteAccounts.cancelRequest" : "remoteAccounts.unfollow")}</Button>
                <Button variant="ghost" onClick={() => setBlocking(true)}>{t("remoteAccounts.block")}</Button></>)}
            <Button asChild variant="ghost"><a href={account.profileUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />{t("remoteAccounts.openOriginal")}</a></Button>
          </div>
          {follow === "pending" && <p role="status" className="text-sm text-muted-foreground">{t("remoteAccounts.pending")}</p>}
        </div>
      </section>
      {blocked ? <p className="text-center text-muted-foreground">{t("remoteAccounts.blockedNote")}</p> : <>
        {posts.isError && <p role="alert" className="text-center text-destructive">{t("common.error")}</p>}
        {posts.data?.map(post => <FederatedPostCard key={post.id} post={post} initialData={details.data?.get(post.id)} onDelete={() => void posts.refetch()} />)}
        {posts.data && <p className="py-4 text-center text-sm text-muted-foreground">{t(posts.data.length ? "remoteAccounts.somePosts" : "remoteAccounts.noPosts")}</p>}
      </>}
    </div>
    <BlockUserDialog open={blocking} onOpenChange={setBlocking} remoteActorUrl={account.url} userName={account.name}
      onBlocked={() => void queryClient.invalidateQueries()} />
  </DashboardLayout>;
}
