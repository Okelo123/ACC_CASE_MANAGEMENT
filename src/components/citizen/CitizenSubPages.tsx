import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { isStaffRole } from '../../lib/caseHelpers';
import {
  useNotificationActions,
  useNotificationsQuery,
} from '../../services/notifications.service';
import { Language, UserProfile } from '../../types/acc';

interface NotificationsViewProps {
  lang: Language;
  currentUser: UserProfile | null;
  onOpenNotificationCase: (caseId?: string, trackingCode?: string) => void;
}

export function NotificationsView({
  currentUser,
  onOpenNotificationCase,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread' | 'urgent'>('all');
  const isStaff = isStaffRole(currentUser?.role);

  const { data: notifications = [], isLoading } = useNotificationsQuery(Boolean(currentUser));
  const { markRead, markAllRead, remove } = useNotificationActions();

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'urgent') return n.type === 'urgent' || n.type === 'evidence_request';
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#C9A227]" />
            <span>
              {isStaff ? 'Commission Notifications & AI Alerts' : 'Notification Center'}
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            {isStaff
              ? 'Real-time high-risk triage alerts, advocate onboarding notices, and audit updates.'
              : 'Status transitions, missing evidence requests, and registry updates.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllRead.mutate()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-xl"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read ({unreadCount})</span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl border border-[#E2E8F0]">
            {(['all', 'unread', 'urgent'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  filter === tab ? 'bg-[#0B1F3A] text-white' : 'text-[#475569] hover:text-[#0B1F3A]'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'unread' ? 'Unread' : 'Priority'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="surface-card rounded-2xl divide-y divide-[#E2E8F0]">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            Loading live notifications...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No notifications match this filter.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                item.read ? 'bg-white' : 'bg-[#F0FDFA]/50'
              }`}
            >
              <div
                onClick={() => {
                  if (!item.read) markRead.mutate(item.id);
                  if (item.caseId || item.trackingCode) {
                    onOpenNotificationCase(item.caseId, item.trackingCode);
                  }
                }}
                className="space-y-1 min-w-0 flex-1 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-mono">
                  {item.type === 'urgent' || item.type === 'evidence_request' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
                  ) : (
                    <MessageSquare className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                  )}
                  <span className="font-semibold text-[#0B1F3A]">{item.title}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#64748B] tabular-nums">
                    {item.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">{item.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!item.read && (
                  <button
                    type="button"
                    onClick={() => markRead.mutate(item.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] surface-inset rounded-lg hover:bg-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Read</span>
                  </button>
                )}
                {(item.caseId || item.trackingCode) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read) markRead.mutate(item.id);
                      onOpenNotificationCase(item.caseId, item.trackingCode);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] surface-inset rounded-lg hover:bg-white"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  title="Delete notification"
                  onClick={() => remove.mutate(item.id)}
                  className="p-2 text-[#64748B] hover:text-[#DC2626] rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
