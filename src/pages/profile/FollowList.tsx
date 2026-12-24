import { hasRecordId } from "@/lib/records";
import { useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { profilePath } from "@/lib/federation";
import { getRemoteConnections } from "@/services/federation/remoteAccounts";

interface Person {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  headline: string | null;
  remote?: boolean;
}

const fetchPeople = async (userId: string, followers: boolean): Promise<Person[]> => {
  const members = supabase.from('author_follows');
  const [{ data: follows, error }, remote] = await Promise.all([
    followers ? members.select('id:follower_id').eq('author_id', userId) : members.select('id:author_id').eq('follower_id', userId),
    getRemoteConnections(userId, followers),
  ]);
  if (error) throw error;
  const ids = follows.map(follow => follow.id);
  const { data: profiles, error: profileError } = ids.length
    ? await supabase.from('public_profiles').select('id, username, fullname, avatar_url, headline').in('id', ids) : { data: [], error: null };
  if (profileError) throw profileError;
  return [...profiles.filter(hasRecordId).map(p => ({
    id: p.id!, username: p.username || p.id!, displayName: p.fullname || p.username || '', avatarUrl: p.avatar_url, headline: p.headline,
  })), ...remote.accounts.map(account => ({
    id: account.url, username: account.handle, displayName: account.name, avatarUrl: account.avatar, headline: null, remote: true,
  }))];
};

const fetchProfileName = async (userId: string): Promise<string> => {
  const { data } = await supabase
    .from('public_profiles')
    .select('fullname, username')
    .eq('id', userId)
    .single();
  
  return data?.fullname || data?.username || 'User';
};

/** Who follows a member, or whom the member follows: on Nolto and on other servers. */
const FollowList = ({ followers }: { followers: boolean }) => {
  const { userId } = useParams<{ userId: string }>();
  const { t } = useTranslation();
  const { user } = useAuth();

  const { data: people, isLoading, isError } = useQuery({
    queryKey: [followers ? 'followers' : 'following', userId],
    queryFn: () => fetchPeople(userId!, followers),
    enabled: !!userId,
  });

  const { data: profileName } = useQuery({
    queryKey: ['profileName', userId],
    queryFn: () => fetchProfileName(userId!),
    enabled: !!userId,
  });

  const isOwnProfile = user?.id === userId;

  return (
    <DashboardLayout>
      <div className="container max-w-2xl mx-auto py-6 px-4">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" size="icon" asChild>
            <Link to={`/profile/${userId}`}>
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">
              {followers ? t("profile.stats.followers", "Followers") : t("profile.stats.following", "Following")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {followers
                ? isOwnProfile ? t("followers.yourFollowers") : t("followers.userFollowers", { name: profileName })
                : isOwnProfile ? t("following.yourFollowing") : t("following.userFollowing", { name: profileName })}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-4 bg-card rounded-lg">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-32 mb-2" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <p role="alert" className="text-center py-12 text-destructive">{t("common.error")}</p>
        ) : people?.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">
              {followers
                ? isOwnProfile ? t("followers.noFollowersYet") : t("followers.noFollowers")
                : isOwnProfile ? t("following.noFollowingYet") : t("following.noFollowing")}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {people?.map((person) => (
              <div key={person.id} className="flex items-center gap-3 p-4 bg-card rounded-lg shadow-sm">
                <Avatar className="h-12 w-12">
                  <AvatarImage src={person.avatarUrl || undefined} alt={person.displayName} />
                  <AvatarFallback>{person.displayName.substring(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <Link 
                    to={profilePath(person.username)} 
                    className="font-semibold hover:underline block truncate"
                  >
                    {person.displayName}
                  </Link>
                  <p className="text-sm text-muted-foreground truncate">
                    {person.headline || `@${person.username}`}
                  </p>
                </div>
                {user && !person.remote && user.id !== person.id && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/messages/${person.id}`}>
                      <MessageSquare className="h-4 w-4" />
                    </Link>
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default FollowList;
