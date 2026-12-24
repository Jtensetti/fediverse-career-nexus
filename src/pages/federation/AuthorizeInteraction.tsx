import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { FederationError, lookupAddress } from "@/services/federation/remoteAccounts";

/** Where another server sends a member who pressed Follow or Reply there. It only opens the account or post: nothing happens until the member acts here. */
export default function AuthorizeInteraction() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const uri = params.get("uri") ?? "";
  const { data, error } = useQuery({ queryKey: ["address-lookup", uri], queryFn: () => lookupAddress(uri), enabled: !!uri, retry: false });
  if (data) return <Navigate to={data.path} replace />;
  return <DashboardLayout title={t("remoteAccounts.opening")} showHeader={false}><div className="mx-auto max-w-xl px-4 py-16 text-center">
    {error || !uri ? <><p role="alert" className="mb-4">{t(`remoteAccounts.problems.${error instanceof FederationError ? error.problem : "not_found"}`)}</p>
      <Link className="text-primary underline" to="/search">{t("remoteAccounts.search")}</Link></>
      : <p role="status" className="flex items-center justify-center gap-2"><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />{t("remoteAccounts.opening")}</p>}
  </div></DashboardLayout>;
}
