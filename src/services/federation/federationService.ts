import { supabase } from "@/lib/supabase";
import type { Json } from "@/integrations/supabase/types";
import { isRecordId } from "@/lib/records";
import { getActorName, getActorUsername, getAvatarUrl, getProfileLink } from "@/components/federation/post-card/postCardUtils";
import { getRemoteAccounts } from "./remoteAccounts";

export interface FederatedPost {
  id: string;
  content: any;
  created_at: string;
  actor_name?: string;
  actor_avatar?: string;
  type?: string;
  source?: "local" | "remote";
  profile?: {
    username?: string;
    fullname?: string;
    avatar_url?: string;
    home_instance?: string;
    is_freelancer?: boolean;
  };
  actor?: {
    id?: string;
    name?: string;
    preferredUsername?: string;
    icon?: {
      url?: string;
    };
  };
  user_id?: string;
  published_at?: string;
  instance?: string;
  content_warning?: string;
  remote_url?: string;
  /** Set when the post is shown because somebody reposted it without a comment. */
  reposted_by?: { name: string; link: string };
  company?: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
  };
}

/** A stored post as the database returns it. */
export interface PostRow {
  id: string | null;
  type: string | null;
  content: Json;
  attributed_to: string | null;
  company_id?: string | null;
  published_at: string | null;
}
type Author = Pick<FederatedPost, "source" | "actor_name" | "actor_avatar" | "user_id" | "profile" | "company" | "actor" | "instance">;
const byId = <T extends { id: string | null }>(rows: T[] | null) => new Map((rows ?? []).map(row => [row.id, row]));
const present = (values: (string | null | undefined)[]) => [...new Set(values.filter((value): value is string => !!value))];
// The stored document is what its server sent: only objects are read further.
const documentOf = (content: Json): Record<string, any> => {
  const raw = content as Record<string, any> | null;
  return (raw?.type === "Create" ? raw.object : raw) ?? {};
};

async function getAuthors(rows: PostRow[]): Promise<(row: PostRow) => Author> {
  const actorIds = present(rows.map(row => row.attributed_to)), companyIds = present(rows.map(row => row.company_id));
  const { data, error } = actorIds.length
    ? await supabase.from("public_actors").select("id, user_id, preferred_username, is_remote, remote_actor_url").in("id", actorIds) : { data: null, error: null };
  if (error) throw error;
  const actors = data ?? [];
  const userIds = present(actors.map(actor => actor.user_id));
  const [profiles, companies, remotes] = await Promise.all([
    userIds.length ? supabase.from("public_profiles").select("id, username, fullname, avatar_url, home_instance, is_freelancer").in("id", userIds) : null,
    companyIds.length ? supabase.from("companies").select("id, name, slug, logo_url").in("id", companyIds) : null,
    getRemoteAccounts(actors.map(actor => actor.is_remote ? actor.remote_actor_url : null)),
  ]);
  if (profiles?.error) throw profiles.error;
  const actorMap = byId(actors), profileMap = byId(profiles?.data ?? []), companyMap = byId(companies?.data ?? []);
  return row => {
    const actor = actorMap.get(row.attributed_to), remote = remotes.get(actor?.remote_actor_url ?? "");
    if (actor?.is_remote) return {
      source: "remote", actor_name: remote?.name ?? actor.preferred_username ?? undefined, instance: remote?.host,
      actor: { id: actor.remote_actor_url ?? undefined, name: remote?.name, preferredUsername: remote?.handle ?? actor.preferred_username ?? undefined,
        icon: { url: remote?.avatar ?? undefined } },
    };
    const profile = profileMap.get(actor?.user_id ?? ""), company = companyMap.get(row.company_id ?? "");
    return {
      source: "local", user_id: actor?.user_id ?? undefined, company,
      actor_name: company?.name || profile?.fullname || profile?.username || actor?.preferred_username || undefined,
      actor_avatar: company?.logo_url || profile?.avatar_url || undefined,
      profile: profile && { username: profile.username ?? undefined, fullname: profile.fullname ?? undefined, avatar_url: profile.avatar_url ?? undefined,
        home_instance: profile.home_instance ?? undefined, is_freelancer: profile.is_freelancer ?? false },
    };
  };
}

function toPost(row: PostRow, author: Author): FederatedPost {
  const content = documentOf(row.content);
  return { ...author, id: row.id!, content, created_at: row.published_at ?? "", published_at: row.published_at ?? undefined,
    type: content.type || "Note", content_warning: content.summary || undefined,
    remote_url: author.source === "remote" ? [content.url, content.id].find(url => typeof url === "string" && url.startsWith("https://")) : undefined };
}

/** The post inside a repost. A repost keeps only a pointer, so edits and removals of the original always show. */
const toQuoted = (post: FederatedPost) => ({
  ...post.content, id: post.id, summary: post.content_warning,
  actor: { name: getActorName(post), preferredUsername: getActorUsername(post), icon: { url: getAvatarUrl(post) ?? undefined } },
});

/** Adds authors, on Nolto and on other servers, and the original of each repost. */
export async function toFederatedPosts(rows: PostRow[]): Promise<FederatedPost[]> {
  const targetId = (row: PostRow) => row.type === "Announce" ? documentOf(row.content).object?.id as string | undefined : undefined;
  const wanted = present(rows.map(targetId)).filter(isRecordId);
  const { data, error } = wanted.length
    ? await supabase.from("ap_objects").select("id, type, content, attributed_to, company_id, published_at").in("id", wanted).eq("moderation_status", "published")
    : { data: null, error: null };
  if (error) throw error;
  const targets = data ?? [];
  const authorOf = await getAuthors([...rows, ...targets]), targetMap = byId(targets);
  return rows.map(row => {
    const post = toPost(row, authorOf(row));
    if (row.type !== "Announce") return post;
    const target = targetMap.get(targetId(row) ?? ""), original = target && toPost(target, authorOf(target));
    // A repost without a comment is the original itself, so replies and reactions reach its author.
    if (original && !post.content.content) return { ...original, reposted_by: { name: getActorName(post), link: getProfileLink(post) } };
    return { ...post, content: { ...post.content, object: original ? toQuoted(original) : null } };
  });
}

export const getFederatedFeed = async (
  limit: number = 20,
  offset: number = 0,
  feedType: string = "following",
  userId?: string
): Promise<FederatedPost[]> => {
  if (!userId) return [];
  const { data, error } = await supabase.rpc("get_member_feed", { p_feed: feedType, p_limit: limit, p_offset: offset });
  if (error) throw error;
  return toFederatedPosts(data);
};

// Fix moderation functions to return proper response format
export const getActorModeration = async () => {
  const { data, error } = await supabase.from("blocked_actors").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
};

export const updateActorModeration = async (actorUrl: string, status: string, reason: string) => {
  try {
    const { data, error } = await supabase
      .from("blocked_actors")
      .upsert({
        actor_url: actorUrl,
        status,
        reason,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    console.error("Error updating actor moderation:", error);
    return { success: false, error };
  }
};

export const deleteActorModeration = async (actorUrl: string) => {
  try {
    const { error } = await supabase.from("blocked_actors").delete().eq("actor_url", actorUrl);

    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error("Error deleting actor moderation:", error);
    return { success: false, error };
  }
};

export const getDomainModeration = async () => {
  const { data, error } = await supabase.from("blocked_domains").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
};

export const updateDomainModeration = async (host: string, status: string, reason: string) => {
  try {
    const { data, error } = await supabase
      .from("blocked_domains")
      .upsert({
        host,
        status,
        reason,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    console.error("Error updating domain moderation:", error);
    return { success: false, error };
  }
};

export const deleteDomainModeration = async (host: string) => {
  try {
    const { error } = await supabase.from("blocked_domains").delete().eq("host", host);

    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error("Error deleting domain moderation:", error);
    return { success: false, error };
  }
};

export interface ServerActivity {
  host: string;
  requests: number;
  latest: string;
}

/** Servers that exchanged at least this many deliveries with Nolto in the last minutes. */
export const getBusyServers = async (windowMinutes = 24 * 60, atLeast = 1): Promise<ServerActivity[]> => {
  const { data, error } = await supabase.functions.invoke("federation-rate-limits", { body: { action: "getServers", windowMinutes, atLeast } });
  if (error) throw error;
  return data.servers;
};
