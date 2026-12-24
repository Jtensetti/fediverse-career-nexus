import { toast } from "sonner";
import { notificationText } from "@/lib/notificationText";
import { dateLocale } from "@/lib/locale";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bell, Check, Trash2, UserPlus, ThumbsUp, MessageSquare, Briefcase, AtSign, Heart, Repeat, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { notificationService, Notification, NotificationType } from "@/services/misc/notificationService";
import { formatDistanceToNow } from "date-fns";

import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";

export function NotificationBell() {
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    const loadNotifications = async () => {
      const [notifs, count] = await Promise.all([
        notificationService.getNotifications(20),
        notificationService.getUnreadCount(),
      ]);
      setNotifications(notifs);
      setUnreadCount(count);
    };

    loadNotifications();

    // Subscribe to real-time notifications
    const unsubscribe = notificationService.subscribeToNotifications(user.id, (newNotification) => {
      setNotifications((prev) => [newNotification, ...prev].slice(0, 20));
      setUnreadCount((prev) => prev + 1);
    });

    return () => unsubscribe();
  }, [user]);

  const handleMarkAllRead = async () => {
    try { await notificationService.markAllAsRead(); }
    catch { toast.error(t('notifications.updateFailed')); return; }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.read) {
      // Opening the notification matters more than marking it.
      await notificationService.markAsRead(notification.id).catch(error => console.error('Could not mark the notification as read', error));
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    setIsOpen(false);

    // Navigate based on notification type - with null safety
    // Always prefer username over actor_id for profile links
    const actorUsername = notification.actor?.username;
    const profilePath = actorUsername ? `/profile/${actorUsername}` : `/profile/${notification.actor_id}`;
    
    if (notification.object_type) {
      switch (notification.object_type) {
        case 'profile':
          if (actorUsername || notification.actor_id) {
            navigate(profilePath);
          }
          break;
        case 'job':
          if (notification.object_id) {
            navigate(`/jobs/${notification.object_id}`);
          }
          break;
        case 'article':
          if (notification.object_id) {
            navigate(`/articles/${notification.object_id}`);
          }
          break;
        case 'event':
          if (notification.object_id) {
            navigate(`/events/${notification.object_id}`);
          }
          break;
        case 'message':
          // For message reactions, navigate to the conversation with the person who reacted
          // For regular messages, navigate to the conversation with the actor (sender)
          if (notification.actor_id) {
            navigate(`/messages/${notification.actor_id}`);
          }
          break;
        case 'skill':
          if (actorUsername || notification.actor_id) {
            navigate(profilePath);
          }
          break;
        case 'post':
          if (notification.object_id) {
            navigate(`/post/${notification.object_id}`);
          } else if (actorUsername || notification.actor_id) {
            navigate(profilePath);
          }
          break;
        case 'dsa_case':
          navigate('/dsa/cases');
          break;
        case 'reply':
          // For replies, navigate to the parent post with highlight parameter
          // The content field may contain parentId for direct navigation
          if (notification.object_id) {
            try {
              const contentData = notification.content ? JSON.parse(notification.content) : {};
              if (contentData.parentId) {
                navigate(`/post/${contentData.parentId}?highlight=${notification.object_id}`);
              } else {
                // Fallback: navigate to reply and let PostView handle redirect
                navigate(`/post/${notification.object_id}`);
              }
            } catch {
              navigate(`/post/${notification.object_id}`);
            }
          } else if (actorUsername || notification.actor_id) {
            navigate(profilePath);
          }
          break;
        default:
          if (actorUsername || notification.actor_id) {
            navigate(profilePath);
          }
      }
    } else if (actorUsername || notification.actor_id) {
      navigate(profilePath);
    }
  };

  const handleDelete = async (e: React.MouseEvent, notificationId: string) => {
    e.stopPropagation();
    try { await notificationService.deleteNotification(notificationId); }
    catch { toast.error(t('notifications.updateFailed')); return; }
    const wasUnread = notifications.find((n) => n.id === notificationId)?.read === false;
    setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
    if (wasUnread) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
  };

  const getIcon = (type: NotificationType) => {
    switch (type) {
      case 'connection_request':
      case 'connection_accepted':
      case 'follow':
        return <UserPlus className="h-4 w-4 text-primary" />;
      case 'endorsement':
        return <ThumbsUp className="h-4 w-4 text-success" />;
      case 'message':
        return <MessageSquare className="h-4 w-4 text-info" />;
      case 'message_reaction':
        return <Heart className="h-4 w-4 text-destructive" />;
      case 'job_application':
        return <Briefcase className="h-4 w-4 text-warning" />;
      case 'mention':
        return <AtSign className="h-4 w-4 text-primary" />;
      case 'like':
        return <Heart className="h-4 w-4 text-destructive" />;
      case 'boost':
        return <Repeat className="h-4 w-4 text-success" />;
      case 'reply':
        return <MessageSquare className="h-4 w-4 text-info" />;
      case 'recommendation_request':
      case 'recommendation_received':
        return <FileText className="h-4 w-4 text-warning" />;
      case 'article_published':
        return <FileText className="h-4 w-4 text-primary" />;
      default:
        return <Bell className="h-4 w-4" />;
    }
  };

  const getNotificationText = (notification: Notification) => notificationText(notification);

  if (!user) return null;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative"
          aria-label={unreadCount > 0 ? t("notifications.openUnread", { count: unreadCount }) : t("notifications.title")}>
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="flex items-center justify-between p-3 border-b">
          <h3 className="font-semibold">{t("notifications.title", "Notifications")}</h3>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" onClick={handleMarkAllRead}>
              <Check className="h-4 w-4 mr-1" />
              {t("notifications.markAllRead", "Mark all read")}
            </Button>
          )}
        </div>
        <ScrollArea className="h-[400px]">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Bell className="h-12 w-12 mb-4 opacity-20" />
              <p>{t("notifications.noNotifications", "No notifications yet")}</p>
            </div>
          ) : (
            <div>
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={cn(
                    "w-full flex items-start border-b last:border-0",
                    !notification.read && "bg-accent/50"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleNotificationClick(notification)}
                    className="flex flex-1 min-w-0 items-start gap-3 p-3 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                  <Avatar className="h-10 w-10 flex-shrink-0">
                    <AvatarImage src={notification.actor?.avatar_url || ''} />
                    <AvatarFallback>
                      {getIcon(notification.type)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm leading-snug">
                      {getNotificationText(notification)}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: dateLocale() })}
                    </p>
                  </div>
                  </button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 mt-2 mr-2 flex-shrink-0"
                    aria-label={t("notifications.deleteNotification")}
                    onClick={(e) => handleDelete(e, notification.id)}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
        <div className="p-2 border-t">
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              navigate('/notifications');
              setIsOpen(false);
            }}
          >
            {t("notifications.viewAll", "View all notifications")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
