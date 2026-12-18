import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import type { StoryStatus } from '../../components/badge';
import { useToast } from '../../components/toast-context';
import { graphql } from '../../gql';
import type { StoriesQuery, StoriesQueryVariables } from '../../gql/graphql';
import { execute } from '../../graphql/execute';
import { endOfDay, startOfDay } from '../../lib/format';
import type { StoryFlagName } from '../../lib/story-flags';

type StoriesStatus = NonNullable<
  NonNullable<StoriesQueryVariables['filter']>['status']
>;

export type StoryItem = StoriesQuery['stories']['items'][number];

/** The API names a status in capitals (IN_PROGRESS); the screens know it in lower case (in_progress). */
export const statusOf = (story: Pick<StoryItem, 'status'>): StoryStatus =>
  // A story ends as published or archived: one taken off the website waits for its final approval again
  story.status === 'UNPUBLISHED'
    ? 'final_approval'
    : (story.status.toLowerCase() as StoryStatus);

const StoriesDocument = graphql(`
  query Stories($filter: StoryFilterInput, $page: PageInput) {
    stories(filter: $filter, page: $page) {
      total
      items {
        id
        storyId
        title
        status
        categoryId
        verdictId
        tags
        flags
        assignee {
          id
          name
        }
        updatedAt
        archivedAt
        archivedByName
        archivedReason
        version
      }
    }
  }
`);

const StoryTagsDocument = graphql(`
  query StoryTags {
    storyTags {
      tag
      count
    }
  }
`);

const StoryCountsDocument = graphql(`
  query StoryCounts($from: DateTime) {
    storyCounts(from: $from) {
      pending
      inProgress
      readyForReview
      finalApproval
      published
      unpublished
      archived
    }
  }
`);

const AssignStoryDocument = graphql(`
  mutation AssignStory($id: ID!, $userId: ID!) {
    assignStory(id: $id, userId: $userId) {
      id
      storyId
      assignee {
        id
        name
      }
    }
  }
`);

const RestoreStoryDocument = graphql(`
  mutation RestoreStory($id: ID!) {
    restoreStory(id: $id) {
      id
      storyId
    }
  }
`);

export interface StoryFilters {
  archived: boolean;
  search: string;
  /** A status as the screens know it (in_progress), or '' for every one */
  status: StoryStatus | '';
  categoryId: string;
  assigneeId: string;
  /** A verdict's ID, or '' for every one */
  verdictId?: string;
  /** A tag the story carries, or '' for any */
  tag?: string;
  /** A flag the story carries (sensitive, manipulation), or '' for any */
  flag?: string;
  /** The tipline the story came through (website, whatsapp, ...), or '' for every one */
  channel?: string;
  /** YYYY-MM-DD, or '' */
  from: string;
  to: string;
  /** The most recently changed first, instead of the newest */
  updatedFirst?: boolean;
  page: number;
  pageSize: number;
}

export function useStories(
  filters: StoryFilters,
  options: { enabled?: boolean; refetchInterval?: number } = {},
) {
  return useQuery({
    ...options,
    queryKey: ['stories', filters],
    queryFn: async () =>
      (
        await execute(StoriesDocument, {
          filter: {
            archived: filters.archived,
            search: filters.search || undefined,
            status: filters.status
              ? (filters.status.toUpperCase() as StoriesStatus)
              : undefined,
            from: startOfDay(filters.from),
            to: endOfDay(filters.to),
            updatedFirst: filters.updatedFirst || undefined,
            categoryId: filters.categoryId || undefined,
            assigneeId: filters.assigneeId || undefined,
            verdictId: filters.verdictId || undefined,
            channel: filters.channel || undefined,
            tag: filters.tag || undefined,
            flag: filters.flag
              ? (filters.flag.toUpperCase() as StoryFlagName)
              : undefined,
          },
          page: {
            limit: filters.pageSize,
            offset: (filters.page - 1) * filters.pageSize,
          },
        })
      ).stories,
    placeholderData: keepPreviousData,
  });
}

/** The tags in use on live stories, most used first: what the tag field and the tag filter offer. */
export function useStoryTags() {
  return useQuery({
    queryKey: ['story-tags'],
    queryFn: async () => (await execute(StoryTagsDocument)).storyTags,
    staleTime: 60_000,
  });
}

/** The counts per status; with `from`, the published ones are those that went on the website since then. */
export function useStoryCounts({
  enabled = true,
  from,
}: { enabled?: boolean; from?: string } = {}) {
  return useQuery({
    queryKey: ['story-counts', from ?? null],
    queryFn: async () =>
      (await execute(StoryCountsDocument, { from })).storyCounts,
    refetchInterval: 60_000,
    enabled,
  });
}

/** Give a story to someone, or put an archived one back; each tells the person what happened (or why not). */
export function useStoryActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      ['stories', 'story-counts', 'story'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const failed = (error: unknown) => toast.error(describeError(error, t));

  const assign = useMutation({
    mutationFn: (input: { id: string; userId: string }) =>
      execute(AssignStoryDocument, input),
    onSuccess: async (data) => {
      const story = data.assignStory;
      toast.success(
        t('stories.assigned', {
          id: story.storyId,
          name: story.assignee?.name,
        }),
      );
      await refresh();
    },
    onError: failed,
  });
  const restore = useMutation({
    mutationFn: (id: string) => execute(RestoreStoryDocument, { id }),
    onSuccess: async (data) => {
      toast.success(t('archived.restored', { id: data.restoreStory.storyId }));
      await refresh();
    },
    onError: failed,
  });
  return { assign, restore };
}
