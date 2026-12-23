import { dateLocale } from "@/lib/locale";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";

import { Flag, AlertTriangle, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getFlaggedContent, FlaggedContent } from "@/services/moderation/moderationService";
import { UserBanDialog } from "./UserBanDialog";
import { RetainedReportReview } from './RetainedReportReview';

import { tx } from "@/i18n/tx";
const contentTypeLabels: Record<string, string> = {
  post: 'contentCare.kind_post', article: 'contentCare.kind_article', user: 'moderation.user', job: 'jobs.title', event: 'nav.events', company: 'nav.companies', comment: 'contentCare.kind_comment',
};

export function FlaggedContentList() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"pending" | "reviewed" | "resolved" | "dismissed" | "all">("pending");
  const [banDialogOpen, setBanDialogOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const { data: reports, isLoading } = useQuery({
    queryKey: ["flagged-content", statusFilter], queryFn: () => getFlaggedContent(statusFilter),
  });

  const getContentTypeColor = (type: string) => {
    switch (type) {
      case "post": return "bg-blue-500/10 text-blue-500";
      case "article": return "bg-green-500/10 text-green-500";
      case "user": return "bg-purple-500/10 text-purple-500";
      case "job": return "bg-orange-500/10 text-orange-500";
      case "event": return "bg-pink-500/10 text-pink-500";
      default: return "bg-muted text-muted-foreground";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending": return "bg-yellow-500/10 text-yellow-500";
      case "reviewed": return "bg-blue-500/10 text-blue-500";
      case "resolved": return "bg-green-500/10 text-green-500";
      case "dismissed": return "bg-muted text-muted-foreground";
      default: return "bg-muted text-muted-foreground";
    }
  };

  const statusLabels: Record<string, string> = {
    pending: tx('ui.flaggedContentList.vantande'), reviewed: tx('ui.flaggedContentList.granskade'), resolved: tx('ui.flaggedContentList.losta'), dismissed: tx('ui.flaggedContentList.avfardade'),
  };

  const handleBanUser = (report: FlaggedContent) => {
    if (report.content_type === "user") { setSelectedUserId(report.content_id); } else { setSelectedUserId(null); }
    setBanDialogOpen(true);
  };

  if (isLoading) {
    return (<div className="space-y-4">{[1, 2, 3].map((i) => (<Card key={i}><CardHeader><Skeleton className="h-5 w-1/3" /><Skeleton className="h-4 w-1/2" /></CardHeader><CardContent><Skeleton className="h-20 w-full" /></CardContent></Card>))}</div>);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold flex items-center gap-2"><Flag className="h-5 w-5" />{tx("ui.flaggedContentList.flaggatInnehall")}</h3>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">{tx("ui.flaggedContentList.vantande")}</SelectItem>
            <SelectItem value="reviewed">{tx("ui.flaggedContentList.granskade")}</SelectItem>
            <SelectItem value="resolved">{tx("ui.flaggedContentList.losta")}</SelectItem>
            <SelectItem value="dismissed">{tx("ui.flaggedContentList.avfardade")}</SelectItem>
            <SelectItem value="all">{tx("ui.flaggedContentList.allaRapporter")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {!reports || reports.length === 0 ? (
        <Card><CardContent className="py-8 text-center text-muted-foreground"><Flag className="h-12 w-12 mx-auto mb-4 opacity-50" /><p>{tx("reviewUI.noReports")}</p></CardContent></Card>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <Card key={report.id} className="overflow-hidden">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8"><AvatarImage src={report.reporter?.avatar_url || undefined} /><AvatarFallback>{report.reporter?.username?.charAt(0).toUpperCase() || "?"}</AvatarFallback></Avatar>
                    <div>
                      <CardTitle className="text-sm">{tx("ui.flaggedContentList.rapporteradAv")}{report.reporter?.username || tx("common.unknown")}</CardTitle>
                      <CardDescription className="text-xs">{formatDistanceToNow(new Date(report.created_at), { addSuffix: true, locale: dateLocale() })}</CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={getContentTypeColor(report.content_type)}>{tx(contentTypeLabels[report.content_type] || 'common.unknown')}</Badge>
                    <Badge className={getStatusColor(report.status)}>{statusLabels[report.status] || report.status}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-muted/50 rounded-lg p-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium">{report.reason}</p>
                      {report.details && <p className="text-sm text-muted-foreground mt-1">{report.details}</p>}
                    </div>
                  </div>
                </div>

                {report.content_preview && (
                  <div className="border rounded-lg p-3">
                    <p className="text-xs text-muted-foreground mb-1">{tx("ui.flaggedContentList.forhandsvisning")}</p>
                    <p className="text-sm">{report.content_preview}</p>
                  </div>
                )}

                {report.content_unavailable && ['pending', 'reviewed'].includes(report.status) && ['post', 'article'].includes(report.content_type) &&
                  <RetainedReportReview reportId={report.id} />}

                {report.status === "pending" && (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <p className="basis-full text-sm text-muted-foreground">{tx("reviewUI.handledAsCase")}</p>
                    <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => handleBanUser(report)}>
                      <Ban className="h-4 w-4 mr-1" />{tx("ui.flaggedContentList.blockeraAnvandare")}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <UserBanDialog open={banDialogOpen} onOpenChange={setBanDialogOpen} userId={selectedUserId}
        onSuccess={() => { queryClient.invalidateQueries({ queryKey: ["active-bans"] }); queryClient.invalidateQueries({ queryKey: ["moderation-stats"] }); }}
      />
    </div>
  );
}
