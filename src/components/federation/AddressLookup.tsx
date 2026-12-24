import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { networkAddress } from "@/lib/federation";
import { FederationError, lookupAddress } from "@/services/federation/remoteAccounts";
import NetworkName from "./NetworkName";

/** Finds an account or a post on another server by its address. */
export default function AddressLookup({ text }: { text: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const target = networkAddress(text);
  const lookup = useQuery({
    queryKey: ["address-lookup", target?.address],
    queryFn: () => lookupAddress(target!.address),
    enabled: !!user && !!target?.certain, retry: false, staleTime: 5 * 60_000,
  });
  if (!target) return null;
  const { data, error, isFetching } = lookup, account = data?.account;
  return <Card className="mb-4"><CardContent className="p-4">
    {!user ? <p className="text-sm">{t("remoteAccounts.signInToFind")} <Link className="text-primary underline" to="/auth" state={{ returnTo: `/search?q=${encodeURIComponent(text)}` }}>{t("remoteAccounts.signIn")}</Link></p>
      : isFetching ? <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t("remoteAccounts.looking", { address: target.address })}</p>
      : account ? <Link to={data.path} className="flex items-center gap-4">
        <Avatar className="h-12 w-12"><AvatarImage src={account.avatar ?? undefined} alt="" /><AvatarFallback>{account.name.charAt(0).toUpperCase()}</AvatarFallback></Avatar>
        <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{account.name}</span><span className="block truncate text-sm text-muted-foreground">@{account.handle}</span></span>
        <NetworkName host={account.host} />
      </Link>
      : data ? <Link to={data.path} className="font-medium text-primary underline">{t("remoteAccounts.openResult")}</Link>
      : error ? <p role="alert" className="text-sm">{t(`remoteAccounts.problems.${error instanceof FederationError ? error.problem : "unavailable"}`)}</p>
      : <Button variant="outline" onClick={() => void lookup.refetch()}>{t("remoteAccounts.findOnBluesky", { address: target.address })}</Button>}
  </CardContent></Card>;
}
