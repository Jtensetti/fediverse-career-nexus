import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { supabase } from "@/lib/supabase";
import { getRemoteConnections } from "@/services/federation/remoteAccounts";
import { Skeleton } from "@/components/ui/skeleton";

interface ProfileStatsProps {
  userId: string;
}

interface StatsData {
  posts: number;
  following: number;
  followers: number;
}

const fetchProfileStats = async (userId: string): Promise<StatsData> => {
  const count = async (query: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: total, error } = await query;
    if (error) throw error;
    return total ?? 0;
  };
  const follows = (column: 'author_id' | 'follower_id') => count(supabase.from('author_follows').select('*', { count: 'exact', head: true }).eq(column, userId));
  const posts = async () => {
    const { data: actor } = await supabase.from('public_actors').select('id').eq('user_id', userId).eq('is_remote', false).maybeSingle();
    // The public feed holds posts and reposts, without replies.
    return actor?.id ? count(supabase.from('federated_feed').select('id', { count: 'exact', head: true }).eq('attributed_to', actor.id)) : 0;
  };
  const [own, following, followers, remoteFollowing, remoteFollowers] = await Promise.all([
    posts(), follows('follower_id'), follows('author_id'), getRemoteConnections(userId, false, 1), getRemoteConnections(userId, true, 1),
  ]);
  return { posts: own, following: following + remoteFollowing.total, followers: followers + remoteFollowers.total };
};

const StatItem = ({ 
  value, 
  label, 
  isLoading,
  to,
}: { 
  value: number; 
  label: string;
  isLoading: boolean;
  to?: string;
}) => {
  const content = (
    <div className="text-center">
      {isLoading ? (
        <Skeleton className="h-7 w-12 mx-auto" />
      ) : (
        <span className="text-2xl font-bold">{value.toLocaleString()}</span>
      )}
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );

  if (to) {
    return (
      <Link 
        to={to} 
        className="hover:bg-muted/50 rounded-lg px-3 py-2 -mx-3 -my-2 transition-colors"
      >
        {content}
      </Link>
    );
  }

  return content;
};

export const ProfileStats = ({ userId }: ProfileStatsProps) => {
  const { t } = useTranslation();
  const { data: stats, isLoading } = useQuery({
    queryKey: ['profileStats', userId],
    queryFn: () => fetchProfileStats(userId),
    enabled: !!userId,
    staleTime: 30000,
  });

  return (
    <div className="flex items-center gap-6">
      <StatItem
        value={stats?.posts || 0}
        label={t("profile.stats.posts", "posts")}
        isLoading={isLoading}
      />
      <StatItem
        value={stats?.following || 0}
        label={t("profile.stats.following", "following")}
        isLoading={isLoading}
        to={`/profile/${userId}/following`}
      />
      <StatItem
        value={stats?.followers || 0}
        label={t("profile.stats.followers", "followers")}
        isLoading={isLoading}
        to={`/profile/${userId}/followers`}
      />
    </div>
  );
};
