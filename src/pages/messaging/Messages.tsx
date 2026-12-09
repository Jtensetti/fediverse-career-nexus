import { dateLocale } from "@/lib/locale";
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatDistanceToNow } from 'date-fns';


import { Conversation, getConversations, getOtherParticipant } from '@/services/messaging/messageService';
import { getReceivedMessageRequests, MessageRequest } from '@/services/messaging/messageRequestService';
import { getUserConnections } from '@/services/social/connectionsService';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import MessageRequestCard from '@/components/messaging/MessageRequestCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { ExternalLink, Loader2, Users, MessageSquare, Inbox } from 'lucide-react';
import { SEOHead } from '@/components/common/SEOHead';
import EncryptedInbox from '@/components/messaging/EncryptedInbox';
import { discoverMatrix, matrixChatLink } from '@/lib/matrixMessaging';

import { tx } from "@/i18n/tx";
export default function Messages() {
  const { t } = useTranslation();

  const { user, loading: authLoading } = useAuth();
  const currentUserId = user?.id || null;
  const [activeTab, setActiveTab] = useState('messages');
  const [matrixRecipient, setMatrixRecipient] = useState('');
  const { data: matrixClient } = useQuery({
    queryKey: ['matrix-discovery'],
    queryFn: ({ signal }) => discoverMatrix(window.location.hostname, signal),
    enabled: !!currentUserId,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const matrixAvailable = !!currentUserId && !!matrixClient;
  const selectedTab = activeTab === 'matrix' && !matrixAvailable ? 'messages' : activeTab;
  const matrixLink = matrixClient && matrixChatLink(matrixClient, matrixRecipient);

  // Fetch conversations
  const { data: conversations, isLoading, error, refetch: refetchConversations } = useQuery({
    queryKey: ['conversations'],
    queryFn: getConversations,
    enabled: !!currentUserId
  });

  // Fetch message requests
  const { data: messageRequests, isError: requestsError, refetch: refetchRequests } = useQuery<MessageRequest[]>({
    queryKey: ['messageRequests'],
    queryFn: getReceivedMessageRequests,
    enabled: !!currentUserId
  });

  // Fetch connections to check if user has any
  const { data: connections, isError: connectionsError, refetch: refetchConnections } = useQuery({
    queryKey: ['connections', currentUserId],
    queryFn: () => getUserConnections(),
    enabled: !!currentUserId
  });

  const hasConnections = (connections?.length ?? 0) > 0;
  const pendingRequests = messageRequests?.filter(r => r.status === 'pending') || [];

  if (authLoading) {
    return (
      <div className="min-h-dvh flex flex-col">
        <Navbar />
        <div className="flex-grow container max-w-4xl mx-auto px-4 py-10 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <SEOHead title={t("messagesPage.title")} description={t("messagesPage.title")} />
      <Navbar />
      <main className="flex-grow container max-w-4xl mx-auto px-4 py-10">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">{t("messages.title")}</h1>
          {selectedTab !== 'matrix' && <Button asChild>
            <Link to="/connections">{t("messages.newMessage")}</Link>
          </Button>}
        </div>

        <div hidden={selectedTab === 'matrix'}><EncryptedInbox /></div>
        <Tabs value={selectedTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 h-auto max-w-full flex-wrap">
            <TabsTrigger value="messages" className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4" />
              {t("messages.messages")}
            </TabsTrigger>
            <TabsTrigger value="requests" className="flex items-center gap-2">
              <Inbox className="h-4 w-4" />
              {t("messages.requests")}
              {pendingRequests.length > 0 && (
                <Badge variant="destructive" className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-xs">
                  {pendingRequests.length}
                </Badge>
              )}
            </TabsTrigger>
            {matrixAvailable && (
              <TabsTrigger value="matrix" translate="no">Matrix</TabsTrigger>
            )}
          </TabsList>

          {matrixAvailable && (
            <TabsContent value="matrix">
              <Card>
                <CardContent className="space-y-4 p-6">
                  <h2 className="text-xl font-semibold">{t('messages.matrixTitle')}</h2>
                  <p className="max-w-prose text-muted-foreground">{t('messages.matrixDescription')}</p>
                  <div className="max-w-sm space-y-2">
                    <label className="text-sm font-medium" htmlFor="matrix-recipient">{t('messages.matrixRecipient')}</label>
                    <Input id="matrix-recipient" value={matrixRecipient} onChange={event => setMatrixRecipient(event.target.value)}
                      autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={255} placeholder="@alex:example.org"
                      aria-invalid={!matrixLink} aria-describedby={matrixLink ? undefined : 'matrix-address-hint'} />
                    {!matrixLink && <p id="matrix-address-hint" className="text-sm text-destructive">{t('messages.matrixAddressHint')}</p>}
                  </div>
                  {matrixLink ? (
                    <Button asChild>
                      <a href={matrixLink} target="_blank" rel="noopener noreferrer">
                        {matrixRecipient.trim() ? t('messages.matrixChat') : t('messages.matrixOpen')}
                        <ExternalLink aria-hidden="true" className="ml-2 h-4 w-4" />
                      </a>
                    </Button>
                  ) : <Button disabled>{t('messages.matrixChat')}</Button>}
                </CardContent>
              </Card>
            </TabsContent>
          )}
          <TabsContent value="messages">
            {isLoading ? (
              <div className="space-y-4">
                {[...Array(3)].map((_, i) => (
                  <Card key={i}>
                    <CardContent className="p-4">
                      <div className="flex items-center space-x-4">
                        <Skeleton className="h-12 w-12 rounded-full" />
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-[200px]" />
                          <Skeleton className="h-4 w-[150px]" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : error ? (
              <div className="text-center py-8">
                <p className="text-red-500">{t("messages.errorLoading")}</p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => refetchConversations()}
                >
                  {t("messages.tryAgain")}
                </Button>
              </div>
            ) : connectionsError ? (
              <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-6 text-center">
                <p>{t("common.error")}</p>
                <Button variant="outline" className="mt-4" onClick={() => void refetchConnections()}>{t("common.retry")}</Button>
              </div>
            ) : currentUserId && conversations && conversations.length > 0 ? (
              <div className="space-y-4">
                {conversations.map((conversation) => (
                  <ConversationItem
                    key={conversation.id}
                    conversation={conversation}
                    currentUserId={currentUserId}
                  />
                ))}
              </div>
            ) : !hasConnections ? (
              <div className="text-center py-16 border rounded-lg bg-card">
                <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Users className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-xl font-medium mb-2">{t("messages.buildNetworkFirst")}</h3>
                <p className="text-muted-foreground mb-6 max-w-sm mx-auto">
                  {t("messages.buildNetworkDesc")}
                </p>
                <Button asChild>
                  <Link to="/connections">{t("messages.findConnections")}</Link>
                </Button>
              </div>
            ) : (
              <div className="text-center py-16 border rounded-lg bg-card">
                <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                  <MessageSquare className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-xl font-medium mb-2">{t("messages.noConversations")}</h3>
                <p className="text-muted-foreground mb-6 max-w-sm mx-auto">
                  {t("messages.noConversationsDesc")}
                </p>
                <Button asChild>
                  <Link to="/connections">{t("messages.messageConnection")}</Link>
                </Button>
              </div>
            )}
          </TabsContent>

          <TabsContent value="requests">
            {requestsError ? (
              <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-6 text-center">
                <p>{t("common.error")}</p>
                <Button variant="outline" className="mt-4" onClick={() => void refetchRequests()}>{t("common.retry")}</Button>
              </div>
            ) : pendingRequests.length > 0 ? (
              <div className="space-y-4">
                {pendingRequests.map((request) => (
                  <MessageRequestCard
                    key={request.id}
                    request={request}
                    onAction={() => refetchRequests()}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-16 border rounded-lg bg-card">
                <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Inbox className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-xl font-medium mb-2">{t("messages.noRequests")}</h3>
                <p className="text-muted-foreground max-w-sm mx-auto">
                  {t("messages.noRequestsDesc")}
                </p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
      <Footer />
    </div>
  );
}

type ConversationItemProps = {
  conversation: Conversation;
  currentUserId: string;
};

function ConversationItem({ conversation, currentUserId }: ConversationItemProps) {
  const [otherUser, setOtherUser] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const user = await getOtherParticipant(conversation);
        setOtherUser(user);
      } catch (error) {
        console.error('Error loading participant:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadUser();
  }, [conversation, currentUserId]);

  // Get the last message time
  const { t } = useTranslation();
  const lastMessageTime = conversation.last_message_at
    ? formatDistanceToNow(new Date(conversation.last_message_at), { addSuffix: true, locale: dateLocale() })
    : t("messages.noMessagesYet");

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center space-x-4">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-[200px]" />
              <Skeleton className="h-4 w-[150px]" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Link to={`/messages/${conversation.id}`}>
      <Card className="hover:bg-accent/50 transition-colors">
        <CardContent className="p-4">
          <div className="flex items-center space-x-4">
            <Avatar className="h-12 w-12">
              <AvatarImage src={otherUser?.avatar_url} />
              <AvatarFallback>
                {otherUser?.username?.substring(0, 2).toUpperCase() || tx("ui.messages.un")}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-center">
                <p className="font-medium truncate">
                  {otherUser?.fullname || otherUser?.username || t("messagesPage.unknownUser")}
                </p>
                <span className="text-xs text-muted-foreground">{lastMessageTime}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
