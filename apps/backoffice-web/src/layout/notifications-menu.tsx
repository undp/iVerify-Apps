import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { cx } from '../components/cx';
import {
  useNotificationActions,
  useNotifications,
  type NotificationItem,
} from '../features/notifications/notifications-api';
import { formatRelative } from '../lib/format';

/** What happened, in words: the notification's kind and its facts. */
function useSentence() {
  const { t } = useTranslation();
  return (item: NotificationItem): string =>
    t(`notifications.kinds.${item.kind}`, {
      defaultValue: t('notifications.kinds.unknown'),
      story: item.storyNumber ?? '',
      title: item.storyTitle ?? '',
      by: item.byName ?? t('notifications.someone'),
      remark: item.remark ?? '',
      status: item.toStatus
        ? t(`stories.status.${item.toStatus}`, { defaultValue: item.toStatus })
        : '',
    });
}

/**
 * The bell in the top bar: how many notifications are unread, and a list of the latest (what happened to the stories
 * the person works on, and what waits for them). Opening one goes to its story and marks it read.
 */
export function NotificationsMenu() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const notifications = useNotifications();
  const { markRead, markAllRead } = useNotificationActions();
  const sentence = useSentence();
  const unread = notifications.data?.unreadCount ?? 0;
  const items = notifications.data?.items ?? [];
  const language = i18n.resolvedLanguage ?? 'en';

  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger
        aria-label={
          unread > 0
            ? t('notifications.openUnread', { count: unread })
            : t('notifications.open')
        }
        className="relative rounded-full p-2 text-ink-soft outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:bg-surface"
      >
        <Bell aria-hidden="true" className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-4 font-semibold text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 flex max-h-[28rem] w-[22rem] max-w-[min(22rem,var(--radix-dropdown-menu-content-available-width))] flex-col overflow-hidden rounded-lg border border-line bg-white shadow-menu"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold text-text">
              {t('notifications.title')}
            </h2>
            <button
              type="button"
              disabled={unread === 0 || markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
              className="text-xs text-primary hover:underline disabled:cursor-not-allowed disabled:text-text-subtle disabled:no-underline"
            >
              {t('notifications.markAll')}
            </button>
          </div>
          <div className="overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-text-muted">
                {notifications.isPending
                  ? t('common.loading')
                  : t('notifications.empty')}
              </p>
            ) : (
              items.map((item) => (
                <RadixMenu.Item
                  key={item.id}
                  onSelect={() => {
                    if (!item.readAt) markRead.mutate(item.id);
                    if (item.storyNumber) {
                      navigate(`/stories/${item.storyNumber}`);
                    }
                  }}
                  className={cx(
                    'flex cursor-pointer gap-3 border-b border-line px-4 py-3 outline-none last:border-b-0 data-[highlighted]:bg-surface',
                    !item.readAt && 'bg-azure-50',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      'mt-1.5 size-2 shrink-0 rounded-full',
                      item.readAt ? 'bg-transparent' : 'bg-primary',
                    )}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[13px] leading-5 text-text">
                      {sentence(item)}
                      {!item.readAt && (
                        <span className="sr-only">
                          {' '}
                          ({t('notifications.unread')})
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-text-muted">
                      {formatRelative(item.createdAt, language)}
                    </span>
                  </span>
                </RadixMenu.Item>
              ))
            )}
          </div>
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
