import { notifyPublication } from '@/services/moderation/publicationStatus';
import { requestContentDeletion } from "@/services/privacy/deletionService";
import { getOrCreateLocalActor } from "@/services/federation/actorService";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { tx } from "@/i18n/tx";
import { profilePath } from "@/lib/federation";
import { linkifyText, stripHtml } from "@/lib/linkify";
import { getRemoteAccounts } from "@/services/federation/remoteAccounts";

export interface PostReply {
  id: string;
  /** Plain text. */
  content: string;
  /** Safe markup with links; the same text otherwise. */
  html: string;
  content_warning?: string;
  is_remote?: boolean;
  author: {
    /** user@server for people on other servers. */
    username: string;
    avatar_url?: string;
    fullname?: string;
  };
  created_at: string;
  user_id: string;
  parent_reply_id?: string | null; // For threading support
  company?: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
  };
}

export const replyAuthorPath = ({ company, author, user_id }: PostReply): string =>
  company ? `/organisation/${company.slug}` : profilePath(author.username || user_id);

/**
 * Safely extract the text content from various ActivityPub content structures.
 * Handles:
 * - Direct strings
 * - { content: "text" }
 * - { content: { content: "text" } }
 * - Corrupted "char-map" objects where a string was spread ({ "0": "H", "1": "i", ..., "content": "actual text" })
 */
function extractReplyText(raw: unknown): string {
  // Direct string
  if (typeof raw === 'string') {
    return raw;
  }

  // Not an object at all
  if (raw === null || raw === undefined || typeof raw !== 'object') {
    return '';
  }

  const obj = raw as Record<string, unknown>;

  // Check if obj.content exists
  const innerContent = obj.content;

  // If innerContent is a string, return it
  if (typeof innerContent === 'string') {
    return innerContent;
  }

  // If innerContent is an object, dig deeper
  if (innerContent !== null && typeof innerContent === 'object') {
    const inner = innerContent as Record<string, unknown>;

    // Check for nested content field (normal structure or char-map with content field)
    if (typeof inner.content === 'string') {
      return inner.content;
    }

    // If inner.content is also an object, try one more level
    if (inner.content !== null && typeof inner.content === 'object') {
      const deepInner = inner.content as Record<string, unknown>;
      if (typeof deepInner.content === 'string') {
        return deepInner.content;
      }
    }

    // Fallback: check if this looks like a char-map (keys are "0", "1", "2"...)
    // but doesn't have a content field - we can't recover
    if ('0' in inner && '1' in inner) {
      console.warn('[extractReplyText] Detected char-map without recoverable content field');
      return '';
    }
  }

  // Fallback: return empty string
  console.warn('[extractReplyText] Unexpected content structure:', JSON.stringify(raw).slice(0, 200));
  return '';
}

// Get replies for a post (including nested replies via rootPost)
export const getPostReplies = async (postId: string): Promise<PostReply[]> => {
  try {
    // Use RPC function to properly filter by JSON fields
    // PostgREST .or() doesn't support JSON operators, so we use a database function
    const { data: replies, error } = await supabase
      .rpc('get_post_replies', {
        post_id: postId,
        max_replies: 50
      });

    if (error) {
      console.error('Error fetching replies:', error);
      return [];
    }

    // Get user IDs to fetch profiles for display names
    const userIds = (replies || [])
      .map((r: any) => r.actor_user_id)
      .filter(Boolean);

    let profilesMap: Record<string, { fullname?: string; username?: string; avatar_url?: string }> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('public_profiles')
        .select('id, fullname, username, avatar_url')
        .in('id', userIds);

      if (profiles) {
        profilesMap = Object.fromEntries(
          profiles.map(p => [p.id, {
            fullname: p.fullname || undefined,
            username: p.username || undefined,
            avatar_url: p.avatar_url || undefined
          }])
        );
      }
    }

    // People on other servers have no profile here: their name comes from their own server.
    const remoteActorIds = [...new Set((replies || []).filter(r => !r.actor_user_id).map(r => r.actor_id).filter(Boolean))];
    const { data: remoteActors } = remoteActorIds.length
      ? await supabase.from('public_actors').select('id, remote_actor_url').in('id', remoteActorIds).eq('is_remote', true)
      : { data: [] };
    const accounts = await getRemoteAccounts((remoteActors || []).map(actor => actor.remote_actor_url));
    const remoteAuthors = new Map((remoteActors || []).map(actor => [actor.id, accounts.get(actor.remote_actor_url || '')]));

    // Fetch company data for company replies
    const companyIds = [...new Set((replies || []).map((r: any) => r.company_id).filter(Boolean))];
    let companiesMap: Record<string, { id: string; name: string; slug: string; logo_url: string | null }> = {};
    if (companyIds.length > 0) {
      const { data: companies } = await supabase
        .from('companies')
        .select('id, name, slug, logo_url')
        .in('id', companyIds);

      if (companies) {
        companiesMap = Object.fromEntries(companies.map(c => [c.id, c]));
      }
    }

    const shown = new Set((replies || []).map(reply => reply.id));
    return (replies || []).map((reply: any) => {
      const content = reply.content as any;
      const profile = reply.actor_user_id ? profilesMap[reply.actor_user_id] : undefined;
      const company = reply.company_id ? companiesMap[reply.company_id] : undefined;

      // Determine parent_reply_id: if inReplyTo is NOT the main post, it's a parent reply
      const inReplyTo = content?.inReplyTo || content?.content?.inReplyTo;
      // An answer to a hidden or removed reply stays in the conversation, one level up.
      const parentReplyId = inReplyTo !== postId && shown.has(inReplyTo) ? inReplyTo : null;

      // Use safe extraction to always get a string. Other servers send HTML, members write plain text.
      const text = extractReplyText(content);
      const isRemote = remoteAuthors.has(reply.actor_id);
      const remoteAuthor = remoteAuthors.get(reply.actor_id);

      return {
        id: reply.id,
        content: isRemote ? stripHtml(text) : text,
        html: linkifyText(isRemote ? text : text.replace(/&/g, '&amp;').replace(/</g, '&lt;')),
        content_warning: isRemote && typeof content?.summary === 'string' ? content.summary : undefined,
        is_remote: isRemote,
        created_at: reply.created_at,
        user_id: reply.actor_user_id || '',
        parent_reply_id: parentReplyId,
        author: company
          ? {
              username: company.slug,
              avatar_url: company.logo_url || undefined,
              fullname: company.name,
            }
          : {
              username: remoteAuthor?.handle || profile?.username || reply.actor_username || '',
              avatar_url: remoteAuthor?.avatar || profile?.avatar_url,
              fullname: remoteAuthor?.name || profile?.fullname,
            },
        company: company || undefined,
      };
    });
  } catch (error) {
    console.error('Error in getPostReplies:', error);
    return [];
  }
};

// Helper to get comment owner
async function getCommentOwner(commentId: string): Promise<string | null> {
  const { data } = await supabase
    .from('ap_objects')
    .select('attributed_to')
    .eq('id', commentId)
    .single();

  if (!data?.attributed_to) return null;

  // Get the user_id from the actor via safe public view (actors table is RLS-restricted)
  const { data: actor } = await supabase
    .from('public_actors')
    .select('user_id')
    .eq('id', data.attributed_to)
    .maybeSingle();

  return actor?.user_id || null;
}

// Update a comment/reply
export async function updatePostReply(commentId: string, content: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('You must be logged in to edit a comment');

  const ownerId = await getCommentOwner(commentId);
  if (ownerId !== user.id) {
    throw new Error('You can only edit your own comments');
  }

  // Get current content to preserve structure
  const { data: currentData, error: fetchError } = await supabase
    .from('ap_objects')
    .select('content')
    .eq('id', commentId)
    .single();

  if (fetchError || !currentData) {
    throw new Error('Comment not found');
  }

  const currentContent = currentData.content as Record<string, unknown>;

  // Older edits put the reply one level down; its thread links are lifted back up.
  const nested = currentContent.content !== null && typeof currentContent.content === 'object' ? currentContent.content as Record<string, unknown> : {};
  const links = Object.fromEntries(['inReplyTo', 'rootPost', 'published'].filter(key => nested[key] !== undefined).map(key => [key, nested[key]]));
  const updatedContent = { ...links, ...currentContent, type: 'Note', content, updated: new Date().toISOString() };

  const { data: savedReply, error } = await supabase
    .from('ap_objects')
    .update({
      content: updatedContent as unknown as Record<string, never>,
      updated_at: new Date().toISOString()
    })
    .eq('id', commentId).select('moderation_status').single();

  if (error) throw new Error('Failed to update comment');
  notifyPublication(savedReply.moderation_status, 'Kommentaren uppdaterades');
}

// Delete a comment/reply
export async function deletePostReply(commentId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('You must be logged in to delete a comment');

  const ownerId = await getCommentOwner(commentId);
  if (ownerId !== user.id) {
    throw new Error('You can only delete your own comments');
  }

  await requestContentDeletion('post', commentId);
}

// Create a reply to a post (or to another reply), optionally as a company
export async function createPostReply(
  postId: string,
  content: string,
  parentReplyId?: string,
  companyId?: string
): Promise<boolean> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error(tx("ui.postReplyService.duMasteVaraInloggad"));
      return false;
    }
    await getOrCreateLocalActor(user.id);
    const { data: replyId, error } = await supabase.rpc('create_post_reply', {
      p_post_id: postId,
      p_content: content,
      p_parent_reply_id: parentReplyId,
      p_company_id: companyId,
    });
    if (error) throw error;
    const { data: savedReply, error: readError } = await supabase.from('ap_objects').select('moderation_status').eq('id', replyId).single();
    if (readError) { toast.info(tx("ui.postReplyService.svaretHarSparatsLadda")); return true; }
    notifyPublication(savedReply.moderation_status, 'Svar postat!');
    return true;
  } catch {
    toast.error(tx("ui.postReplyService.svaretKundeIntePubliceras"));
    return false;
  }
}
