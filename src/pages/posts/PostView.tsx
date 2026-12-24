import { useTranslation } from 'react-i18next';
import { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import DashboardLayout from "@/components/layout/DashboardLayout";
import FederatedPostCard from "@/components/federation/FederatedPostCard";
import PostReplyThread from "@/components/posts/PostReplyThread";
import InlineReplyComposer from "@/components/posts/InlineReplyComposer";
import PostEditDialog from "@/components/posts/PostEditDialog";
import { supabase } from "@/lib/supabase";
import { stripHtml } from "@/lib/linkify";
import { isRecordId } from "@/lib/records";
import { getPostReplies, type PostReply } from "@/services/posts/postReplyService";
import { toFederatedPosts, type FederatedPost } from "@/services/federation/federationService";

import { tx } from "@/i18n/tx";
export default function PostView() {
  const { postId } = useParams<{ postId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [moderationStatus, setModerationStatus] = useState('published');
  const queryClient = useQueryClient();
  const highlightReplyId = searchParams.get('highlight');
  
  const [post, setPost] = useState<FederatedPost | null>(null);
  const [replies, setReplies] = useState<PostReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<FederatedPost | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const handleEditPost = (postToEdit: FederatedPost) => {
    setEditingPost(postToEdit);
    setEditOpen(true);
  };

  const handleDeletePost = () => {
    navigate('/feed');
  };

  const handlePostUpdated = () => {
    loadPostWithReplies();
    queryClient.invalidateQueries({ queryKey: ['federatedFeed'] });
  };

  useEffect(() => {
    if (postId) {
      loadPostWithReplies();
    }
  }, [postId]);

  const loadPostWithReplies = async () => {
    // Validate postId before fetching
    if (!postId || postId === 'undefined' || postId === 'null' || postId.trim() === '') {
      setError('ui.postView.inlaggHittadesInte');
      setLoading(false);
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      // Fetch the main post
      const { data: postData, error: postError } = await supabase
        .from('ap_objects')
        .select(`
          id,
          type,
          content,
          created_at,
          published_at,
          attributed_to,
          company_id,
          moderation_status
        `)
        .eq('id', postId)
        .maybeSingle();

      if (postError) {
        console.error('Error fetching post:', postError);
        setError('runtimeErrors.postLoad');
        setLoading(false);
        return;
      }
      
      if (!postData) {
        setError('ui.postView.inlaggHittadesInte');
        setLoading(false);
        return;
      }

      setModerationStatus(postData.moderation_status);

      // A reply opens in its conversation. Replies from other servers name their parent by address, so the link is looked up.
      if (postData.moderation_status === 'published') {
        const content = postData.content as any;
        const { data: link } = await supabase.from('federation_reply_links').select('root_id').eq('reply_id', postId).maybeSingle();
        const root = [link?.root_id, content?.rootPost, content?.content?.rootPost, content?.inReplyTo, content?.content?.inReplyTo].find(isRecordId);
        if (root && root !== postId) {
          navigate(`/post/${root}?highlight=${highlightReplyId ?? postId}`, { replace: true });
          return;
        }
      }

      const [federatedPost] = await toFederatedPosts([postData]);
      setPost(federatedPost);

      // Fetch replies
      const repliesData = await getPostReplies(federatedPost.id);
      setReplies(repliesData);
    } catch (err) {
      setError('runtimeErrors.postLoad');
    } finally {
      setLoading(false);
      
      // Scroll to highlighted reply after loading
      if (highlightReplyId) {
        setTimeout(() => {
          const element = document.getElementById(`reply-${highlightReplyId}`);
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 300);
      }
    }
  };

  const handleReplyCreated = () => {
    // Reload replies after a new reply is created
    if (postId) {
      getPostReplies(post?.id ?? postId).then(setReplies);
    }
  };

  const handleReplyToReply = async () => {
    // Reload replies after nested reply
    if (postId) {
      const repliesData = await getPostReplies(post?.id ?? postId);
      setReplies(repliesData);
    }
  };

  // Build reply tree structure - pass allReplies to enable recursive child lookup
  const { topLevelReplies, allReplies } = useMemo(() => {
    // Find top-level replies (direct replies to the main post)
    const topLevel = replies.filter(r => !r.parent_reply_id);
    
    return {
      topLevelReplies: topLevel,
      allReplies: replies
    };
  }, [replies]);

  if (loading) {
    return (
      <DashboardLayout title={tx("ui.postView.laddarInlagg")} description={tx("ui.postView.laddarInlaggsdetaljer")}>
        <div className="min-h-[50vh] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !post) {
    return (
      <DashboardLayout title={tx("ui.postView.inlaggHittadesInte")} description={tx("ui.postView.inlaggetKundeInteHittas")}>
        <div className="max-w-2xl mx-auto px-4 py-8">
          <Link to="/feed">
            <Button variant="ghost" size="sm" className="mb-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              {tx("ui.postView.tillbakaTillFlodet")}
            </Button>
          </Link>
          <div className="text-center py-12">
            <p className="text-muted-foreground">{error ? tx(error) : tx("ui.postView.inlaggetHittadesInte")}</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // Extract post title/content for SEO
  const postContent = post.content_warning || (typeof post.content?.content === 'string' ? stripHtml(post.content.content) : '');
  const postTitle = postContent.length > 60 ? `${postContent.slice(0, 60)}…` : postContent;

  return (
    <DashboardLayout title={postTitle || tx("ui.postView.inlagg")} description={tx("ui.postView.visaInlaggOchSvar")}>
      <div className="max-w-2xl mx-auto px-4 py-6">
        <Link to="/feed">
          <Button variant="ghost" size="sm" className="mb-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            {tx("ui.postView.tillbakaTillFlodet")}
          </Button>
        </Link>

        {moderationStatus !== 'published' && <div role="status" className="mb-4 rounded-lg border p-4">
          <p className="font-medium">{t(`contentCare.${moderationStatus}`)}</p>
          <Link className="text-sm text-primary underline" to="/my-reviews">{t('contentCare.myReviews')}</Link>
        </div>}
        {/* Main Post - show full content and hide inline comments (shown below instead) */}
        <FederatedPostCard 
          post={post} 
          hideComments 
          showFullContent 
          onEdit={handleEditPost}
          onDelete={handleDeletePost}
        />

        {/* Reply Composer */}
        {moderationStatus === 'published' && <div className="mt-4 mb-6">
          <InlineReplyComposer 
            postId={post.id} 
            onReplyCreated={handleReplyCreated}
            placeholder={tx("ui.postView.skrivEttSvar")}
            companyContext={post.company}
          />
        </div>}

        {/* Replies Section */}
        {replies.length > 0 && (
          <>
            <Separator className="my-4" />
            <h3 className="text-sm font-medium text-muted-foreground mb-4">
              {t("ui.postView.replies", { count: replies.length })}
            </h3>
            <div className="space-y-4">
              {topLevelReplies.map((reply) => (
                <PostReplyThread 
                  key={reply.id} 
                  reply={reply} 
                  postId={post.id}
                  allReplies={allReplies}
                  onReplyCreated={handleReplyToReply}
                  highlightedReplyId={highlightReplyId}
                />
              ))}
            </div>
          </>
        )}

        {replies.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <p>{tx("ui.postView.ingaSvarAnnuBli")}</p>
          </div>
        )}
      </div>

      <PostEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        post={editingPost}
        onUpdated={handlePostUpdated}
      />
    </DashboardLayout>
  );
}
