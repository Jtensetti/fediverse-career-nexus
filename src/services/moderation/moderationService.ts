import { hasRecordId } from "@/lib/records";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

import { tx } from "@/i18n/tx";
export interface FlaggedContent {
  id: string;
  reporter_id: string;
  content_type: "post" | "article" | "job" | "user" | "event";
  content_id: string;
  reason: string;
  details: string | null;
  status: "pending" | "reviewed" | "resolved" | "dismissed";
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  reporter?: {
    username: string;
    fullname: string | null;
    avatar_url: string | null;
  };
  content_preview?: string;
  content_unavailable?: boolean;
}

export interface UserBan {
  id: string;
  user_id: string;
  banned_by: string;
  reason: string;
  expires_at: string | null;
  created_at: string;
  revoked_at: string | null;
  revoked_by: string | null;
  user?: {
    username: string;
    fullname: string | null;
    avatar_url: string | null;
  };
  banned_by_user?: {
    username: string;
    fullname: string | null;
  };
}

export interface ModerationStats {
  pendingReports: number;
  activeBans: number;
  totalActionsToday: number;
  totalModerators: number;
}

// Get flagged content with details
export async function getFlaggedContent(
  status: "pending" | "reviewed" | "resolved" | "dismissed" | "all" = "pending"
): Promise<FlaggedContent[]> {
  try {
    let query = supabase
      .from("content_reports")
      .select("*")
      .order("created_at", { ascending: false });

    if (status !== "all") {
      query = query.eq("status", status);
    }

    const { data, error } = await query;

    if (error) throw error;

    // Fetch reporter details and content previews
    const reportsWithDetails = await Promise.all(
      (data || []).map(async (report) => {
        let content_preview = "";
        let content_unavailable = false;
        let reporter = null;
        
        // Get reporter info
        try {
          const { data: reporterData } = await supabase
            .from("public_profiles")
            .select("username, fullname, avatar_url")
            .eq("id", report.reporter_id)
            .single();
          reporter = reporterData;
        } catch (e) {
          // Ignore
        }
        
        try {
          if (report.content_type === "post") {
            const { data: post } = await supabase
              .from("ap_objects")
              .select("content")
              .eq("id", report.content_id)
              .single();
            const postContent = post?.content as Record<string, any> | null;
            const object = postContent?.type === 'Create' ? postContent.object : postContent;
            content_unavailable = !post || object?.type === 'Tombstone';
            content_preview = typeof object?.content === 'string' ? object.content.slice(0, 200) : tx('postCard.noContent');
          } else if (report.content_type === "article") {
            const { data: article } = await supabase
              .from("articles")
              .select("title, content")
              .eq("id", report.content_id)
              .single();
            content_preview = article?.title || "Article not found";
            content_unavailable = !article;
          } else if (report.content_type === "user") {
            const { data: profile } = await supabase
              .from("public_profiles")
              .select("username, fullname")
              .eq("id", report.content_id)
              .single();
            content_preview = profile ? `@${profile.username} (${profile.fullname || "No name"})` : "User not found";
          } else if (report.content_type === "job") {
            const { data: job } = await supabase
              .from("job_posts")
              .select("title, company")
              .eq("id", report.content_id)
              .single();
            content_preview = job ? `${job.title} at ${job.company}` : "Job not found";
          } else if (report.content_type === "event") {
            const { data: event } = await supabase
              .from("events")
              .select("title")
              .eq("id", report.content_id)
              .single();
            content_preview = event?.title || "Event not found";
          }
        } catch (e) {
          content_preview = "Content not available";
        }

        return {
          ...report,
          reporter,
          content_preview,
          content_unavailable,
        } as FlaggedContent;
      })
    );

    return reportsWithDetails;
  } catch (error) {
    console.error("Error fetching flagged content:", error);
    return [];
  }
}

// Ban a user
export async function banUser(
  userId: string,
  reason: string,
  durationDays?: number
): Promise<boolean> {
  try {
    const { data: session } = await supabase.auth.getSession();
    if (!session.session?.user) {
      toast.error(tx("ui.moderationService.duMasteVaraInloggad"));
      return false;
    }

    const expiresAt = durationDays
      ? new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const { error } = await supabase.from("user_bans").insert({
      user_id: userId,
      banned_by: session.session.user.id,
      reason,
      expires_at: expiresAt,
    });

    if (error) throw error;

    // Log the moderation action
    await supabase.from("moderation_actions").insert({
      type: "block",
      target_user_id: userId,
      moderator_id: session.session.user.id,
      reason,
      is_public: true,
      expires_at: expiresAt,
    });

    toast.success(tx('reviewUI.suspended'));
    return true;
  } catch (error) {
    console.error("Error banning user:", error);
    toast.error(tx("ui.moderationService.kundeInteStangaAv"));
    return false;
  }
}

// Revoke a ban
export async function revokeBan(banId: string): Promise<boolean> {
  try {
    const { data: session } = await supabase.auth.getSession();
    if (!session.session?.user) {
      toast.error(tx("ui.moderationService.duMasteVaraInloggad"));
      return false;
    }

    const { error } = await supabase
      .from("user_bans")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_by: session.session.user.id,
      })
      .eq("id", banId);

    if (error) throw error;

    toast.success(tx("ui.moderationService.avstangningUpphavd"));
    return true;
  } catch (error) {
    console.error("Error revoking ban:", error);
    toast.error(tx("ui.moderationService.kundeInteUpphavaAvstangning"));
    return false;
  }
}

export async function getActiveBans(): Promise<UserBan[]> {
  try {
    const { data, error } = await supabase
      .from("user_bans")
      .select("*")
      .is("revoked_at", null)
      .or("expires_at.is.null,expires_at.gt.now()")
      .order("created_at", { ascending: false });

    if (error) throw error;
    if (!data || data.length === 0) return [];

    // Fetch user profiles from public_profiles view
    const userIds = [...new Set(data.map(b => b.user_id))];
    const { data: profiles } = await supabase
      .from("public_profiles")
      .select("id, username, fullname, avatar_url")
      .in("id", userIds);

    const profileMap = new Map((profiles || []).map(p => [p.id, p]));

    return data.map(ban => ({
      ...ban,
      user: profileMap.get(ban.user_id) || null
    })) as unknown as UserBan[];
  } catch (error) {
    console.error("Error fetching active bans:", error);
    return [];
  }
}

export async function getAllBans(): Promise<UserBan[]> {
  try {
    const { data, error } = await supabase
      .from("user_bans")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    if (!data || data.length === 0) return [];

    // Fetch user profiles from public_profiles view
    const userIds = [...new Set(data.map(b => b.user_id))];
    const { data: profiles } = await supabase
      .from("public_profiles")
      .select("id, username, fullname, avatar_url")
      .in("id", userIds);

    const profileMap = new Map((profiles || []).map(p => [p.id, p]));

    return data.map(ban => ({
      ...ban,
      user: profileMap.get(ban.user_id) || null
    })) as unknown as UserBan[];
  } catch (error) {
    console.error("Error fetching all bans:", error);
    return [];
  }
}

// Get moderation statistics
export async function getModerationStats(): Promise<ModerationStats> {
  try {
    // Get pending reports count
    const { count: pendingReports } = await supabase
      .from("content_reports")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");

    // Get active bans count
    const { count: activeBans } = await supabase
      .from("user_bans")
      .select("id", { count: "exact", head: true })
      .is("revoked_at", null)
      .or("expires_at.is.null,expires_at.gt.now()");

    // Get today's actions count
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    
    const { count: totalActionsToday } = await supabase
      .from("moderation_actions")
      .select("id", { count: "exact", head: true })
      .gte("created_at", todayStart.toISOString());

    // Get moderators count
    const { count: totalModerators } = await supabase
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .in("role", ["admin", "moderator"]);

    return {
      pendingReports: pendingReports || 0,
      activeBans: activeBans || 0,
      totalActionsToday: totalActionsToday || 0,
      totalModerators: totalModerators || 0,
    };
  } catch (error) {
    console.error("Error fetching moderation stats:", error);
    return {
      pendingReports: 0,
      activeBans: 0,
      totalActionsToday: 0,
      totalModerators: 0,
    };
  }
}

// Search users for moderation actions
export async function searchUsers(query: string): Promise<{
  id: string;
  username: string;
  fullname: string | null;
  avatar_url: string | null;
  is_banned: boolean;
}[]> {
  try {
    if (!query || query.length < 2) return [];

    const { data, error } = await supabase
      .from("public_profiles")
      .select("id, username, fullname, avatar_url")
      .or(`username.ilike.%${query}%,fullname.ilike.%${query}%`)
      .limit(10);

    if (error) throw error;

    // Check ban status for each user
    const usersWithBanStatus = await Promise.all(
      (data || []).filter(hasRecordId).map(async (user) => {
        const { data: banData } = await supabase
          .rpc("is_user_banned", { check_user_id: user.id });
        
        return {
          ...user,
          username: user.username || user.id,
          is_banned: banData || false,
        };
      })
    );

    return usersWithBanStatus;
  } catch (error) {
    console.error("Error searching users:", error);
    return [];
  }
}
