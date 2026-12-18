import { useState } from 'react';
import { AtSign, Bell, Bug, CheckCheck, CheckSquare, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/hooks/useCollaboration';

function iconForNotificationType(type: string) {
  if (type === 'mention') return AtSign;
  if (type === 'bug_assigned') return Bug;
  if (type === 'member_joined') return Users;
  return CheckSquare;
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const { data, isLoading, isError, refetch } = useNotifications(tab === 'unread');
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  return (
    <div className="mx-auto w-full max-w-[960px] space-y-5 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#F4F5F7]">Notifications</h2>
          <p className="text-xs text-[#A1A7B5]">
            Live alerts for @mentions, task assignments, bug triage, and team joins.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={!data || data.unreadCount === 0 || markAllRead.isPending}
          onClick={() => markAllRead.mutate()}
        >
          <CheckCheck className="h-4 w-4" />
          <span>Mark All Read</span>
        </Button>
      </div>

      <div className="flex items-center gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'all'}
          onClick={() => setTab('all')}
          className={`min-h-[36px] cursor-pointer rounded-md border px-3 text-xs font-medium ${
            tab === 'all'
              ? 'border-[#6366F1]/40 bg-[#6366F1]/14 text-[#F4F5F7]'
              : 'border-[#262B38] bg-[#11141C] text-[#A1A7B5]'
          }`}
        >
          All
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'unread'}
          onClick={() => setTab('unread')}
          className={`min-h-[36px] cursor-pointer rounded-md border px-3 text-xs font-medium ${
            tab === 'unread'
              ? 'border-[#6366F1]/40 bg-[#6366F1]/14 text-[#F4F5F7]'
              : 'border-[#262B38] bg-[#11141C] text-[#A1A7B5]'
          }`}
        >
          Unread ({data?.unreadCount ?? 0})
        </button>
      </div>

      {isError ? (
        <ErrorState
          title="Unable to load notifications"
          message="There was a problem loading your inbox."
          onRetry={() => void refetch()}
        />
      ) : isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : !data || data.notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title={tab === 'unread' ? 'All caught up' : 'No notifications yet'}
          description="Mentions, assignments, and new team member activity will appear here in real time."
        />
      ) : (
        <div className="space-y-2">
          {data.notifications.map((item) => {
            const Icon = iconForNotificationType(item.type);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!item.isRead) {
                    markRead.mutate(item.id);
                  }
                  navigate(item.linkPath);
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg border p-4 text-left transition-colors ${
                  item.isRead
                    ? 'border-[#1B1F2B] bg-[#11141C] hover:border-[#262B38]'
                    : 'border-[#6366F1]/35 bg-[#6366F1]/8 hover:border-[#6366F1]/60'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#262B38] bg-[#181C26] text-[#818CF8]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium text-[#F4F5F7]">{item.title}</p>
                    <p className="text-xs text-[#8B92A5]">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
                {!item.isRead ? <Badge variant="primary">Unread</Badge> : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
