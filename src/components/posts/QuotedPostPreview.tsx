import { PublicImage } from "@/components/content/PublicImage";
import { Link } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Repeat2 } from "lucide-react";
import { stripHtml } from "@/lib/linkify";
import { getProxiedMediaUrl } from "@/lib/mediaProxy";

import { tx } from "@/i18n/tx";
interface ActorInfo {
  id?: string;
  preferredUsername?: string;
  name?: string;
  icon?: { url?: string };
}

interface QuotedPostContent {
  id?: string;
  content?: string;
  summary?: string;
  actor?: ActorInfo;
  attachment?: Array<{ url?: string; mediaType?: string }>;
  published?: string;
}

interface QuotedPostPreviewProps {
  quotedPost: QuotedPostContent;
  className?: string;
}

export function QuotedPostPreview({ quotedPost, className }: QuotedPostPreviewProps) {
  const { actor, id: postId } = quotedPost;
  const authorName = actor?.name || actor?.preferredUsername || tx("profilePage.unknownUser");
  const avatarUrl = getProxiedMediaUrl(actor?.icon?.url ?? '') || undefined;
  // A content warning stands in for the text, and for the picture, until the post is opened.
  const warning = quotedPost.summary;
  const text = warning || stripHtml(typeof quotedPost.content === 'string' ? quotedPost.content : '');
  const truncatedContent = text.length > 200 ? text.slice(0, 200) + '…' : text;

  const firstImage = warning ? undefined : (Array.isArray(quotedPost.attachment) ? quotedPost.attachment : []).find(a => typeof a.url === 'string' && a.mediaType?.startsWith('image/'))?.url;

  const content = (
    <Card className={`border border-border/50 bg-muted/30 hover:bg-muted/50 transition-colors ${className || ''}`}>
      <CardContent className="p-3">
        <div className="flex items-start gap-2">
          <Avatar className="h-8 w-8 flex-shrink-0">
            <AvatarImage src={avatarUrl} alt={authorName} />
            <AvatarFallback className="text-xs">
              {authorName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-sm">
              <span className="font-medium truncate">{authorName}</span>
              {actor?.preferredUsername && <span className="text-muted-foreground truncate">@{actor.preferredUsername}</span>}
            </div>
            
            {truncatedContent && (
              <div 
                className="text-sm text-foreground/90 mt-1 line-clamp-3"
              >{truncatedContent}</div>
            )}
            
            {firstImage && (
              <div className="mt-2 rounded-md overflow-hidden max-h-32">
                <PublicImage
                  src={getProxiedMediaUrl(firstImage)}
                  alt={tx("ui.quotedPostPreview.postAttachment")} 
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  if (postId) {
    return (
      <Link to={`/post/${postId}`} className="block">
        {content}
      </Link>
    );
  }

  return content;
}

// Helper component to show repost indicator
export function RepostIndicator({ reposterName }: { reposterName: string }) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2 px-1">
      <Repeat2 className="h-3.5 w-3.5" />
      <span>{reposterName}{' '}{tx("ui.quotedPostPreview.reposted")}</span>
    </div>
  );
}
