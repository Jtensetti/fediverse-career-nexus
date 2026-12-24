import { supabase } from "@/lib/supabase";
import { BLUESKY_BRIDGE_ACTOR, getRemoteAccounts } from "@/services/federation/remoteAccounts";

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
  /** The member's id, or the address of an account on another server. */
  id: string;
  remote: boolean;
  name: string | null;
  username: string | null;
}

export async function getBlockedUsers(userId: string): Promise<BlockedUser[]> {
  const [{ data: blocks, error }, { data: remoteBlocks, error: remoteError }] = await Promise.all([
    supabase.from("user_blocks").select("blocked_user_id").eq("blocker_id", userId).order("created_at", { ascending: false }),
    // Turning off the Bluesky bridge is stored as a block of the bridge; it has its own switch.
    supabase.from("remote_blocks").select("actor_url").eq("user_id", userId).neq("actor_url", BLUESKY_BRIDGE_ACTOR).order("created_at", { ascending: false }),
  ]);
  if (error || remoteError) throw error || remoteError;
  const accounts = await getRemoteAccounts(remoteBlocks.map(block => block.actor_url));
  const remote = remoteBlocks.map(({ actor_url }) => ({ id: actor_url, remote: true, name: accounts.get(actor_url)?.name ?? null, username: accounts.get(actor_url)?.handle ?? null }));
  if (!blocks.length) return remote;
  const ids = blocks.map(block => block.blocked_user_id);
  const { data: profiles, error: profileError } = await supabase.from("public_profiles").select("id, username, fullname").in("id", ids);
  if (profileError) throw profileError;
  const known = new Map(profiles.map(profile => [profile.id, profile]));
  return [...ids.map(id => ({ id, remote: false, name: known.get(id)?.fullname || null, username: known.get(id)?.username || null })), ...remote];
}
