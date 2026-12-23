import { supabase } from "@/lib/supabase";

export type ContentType = "post" | "article" | "job" | "user" | "event";

export async function submitReport(
  contentType: ContentType,
  contentId: string,
  reason: string,
  details?: string
): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { error } = await supabase
    .from("content_reports")
    .insert({
      reporter_id: user.id,
      content_type: contentType,
      content_id: contentId,
      reason,
      details,
    });

  return !error;
}

export async function getPendingReportsCount(): Promise<number> {
  const { count, error } = await supabase
    .from("content_reports")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  if (error) return 0;
  return count || 0;
}
