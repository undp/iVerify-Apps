import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphql } from '../../gql';
import type { MyNotificationsQuery } from '../../gql/graphql';
import { execute } from '../../graphql/execute';

export type NotificationItem =
  MyNotificationsQuery['myNotifications']['items'][number];

const MyNotificationsDocument = graphql(`
  query MyNotifications($limit: Int) {
    myNotifications(limit: $limit) {
      unreadCount
      items {
        id
        kind
        storyNumber
        storyTitle
        byName
        remark
        toStatus
        createdAt
        readAt
      }
    }
  }
`);

const MarkNotificationReadDocument = graphql(`
  mutation MarkNotificationRead($id: ID!) {
    markNotificationRead(id: $id)
  }
`);

const MarkAllNotificationsReadDocument = graphql(`
  mutation MarkAllNotificationsRead {
    markAllNotificationsRead
  }
`);

/** How often the bell looks for news, in milliseconds. */
export const NOTIFICATIONS_POLL_MS = 60_000;

/** The signed-in person's newest notifications and how many are unread; looked up again every minute. */
export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: async () =>
      (await execute(MyNotificationsDocument, { limit: 30 })).myNotifications,
    refetchInterval: NOTIFICATIONS_POLL_MS,
  });
}

export function useNotificationActions() {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  return {
    markRead: useMutation({
      mutationFn: (id: string) => execute(MarkNotificationReadDocument, { id }),
      onSuccess: refresh,
    }),
    markAllRead: useMutation({
      mutationFn: () => execute(MarkAllNotificationsReadDocument),
      onSuccess: refresh,
    }),
  };
}
