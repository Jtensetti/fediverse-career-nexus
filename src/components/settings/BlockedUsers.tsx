import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { sendRemoteAction } from "@/services/federation/remoteAccounts";
import { getBlockedUsers, unblockUser, type BlockedUser } from "@/services/moderation/blockService";

export default function BlockedUsers() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: blocked, isError } = useQuery({
    queryKey: ["blockedUsers", user?.id], queryFn: () => getBlockedUsers(user!.id), enabled: !!user,
  });
  const unblock = useMutation({
    mutationFn: async ({ id, remote }: BlockedUser) => {
      if (remote) await sendRemoteAction(id, "unblock");
      else if (!await unblockUser(id)) throw new Error("Unblock failed");
    },
    // A block hides posts, messages and search results, so everything loaded may be out of date.
    onSuccess: () => { toast.success(t("ui.blockedUsers.unblocked")); return queryClient.invalidateQueries(); },
    onError: () => { toast.error(t("ui.blockedUsers.unblockFailed")); },
  });

  return (
    <Card>
      <CardHeader><CardTitle>{t("ui.blockedUsers.title")}</CardTitle></CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="text-sm text-destructive">{t("ui.blockedUsers.loadFailed")}</p>
          : !blocked ? <p className="text-sm text-muted-foreground">…</p>
          : !blocked.length ? <p className="text-sm text-muted-foreground">{t("ui.blockedUsers.empty")}</p>
          : <ul className="space-y-3">
            {blocked.map(entry => {
              const { id, name, username } = entry;
              const label = name || username || t("ui.blockedUsers.unknown");
              return (
                <li key={id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 break-words">{label}{name && username && <span className="text-sm text-muted-foreground"> @{username}</span>}</span>
                  <Button variant="outline" size="sm" disabled={unblock.isPending} onClick={() => unblock.mutate(entry)}
                    aria-label={t("ui.blockedUsers.unblockName", { name: label })}>{t("ui.blockedUsers.unblock")}</Button>
                </li>
              );
            })}
          </ul>}
      </CardContent>
    </Card>
  );
}
