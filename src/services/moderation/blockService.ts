import { supabase } from "@/lib/supabase";

export async function blockUser(blockedUserId: string, reason?: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { error } = await supabase
    .from("user_blocks")
    .insert({
      blocker_id: user.id,
      blocked_user_id: blockedUserId,
      reason,
    });

  return !error;
}

export async function unblockUser(blockedUserId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { error } = await supabase
    .from("user_blocks")
    .delete()
    .eq("blocker_id", user.id)
    .eq("blocked_user_id", blockedUserId);

  return !error;
}

export interface BlockedUser {
  id: string;
  name: string | null;
  username: string | null;
}

export async function getBlockedUsers(userId: string): Promise<BlockedUser[]> {
  const { data: blocks, error } = await supabase.from("user_blocks").select("blocked_user_id")
    .eq("blocker_id", userId).order("created_at", { ascending: false });
  if (error) throw error;
  if (!blocks.length) return [];
  const ids = blocks.map(block => block.blocked_user_id);
  const { data: profiles, error: profileError } = await supabase.from("public_profiles").select("id, username, fullname").in("id", ids);
  if (profileError) throw profileError;
  const known = new Map(profiles.map(profile => [profile.id, profile]));
  return ids.map(id => ({ id, name: known.get(id)?.fullname || null, username: known.get(id)?.username || null }));
}
