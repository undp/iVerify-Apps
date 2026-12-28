import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import type { StoryStatus } from '../../components/badge';
import { useToast } from '../../components/toast-context';
import { graphql } from '../../gql';
import type {
  StoryHistoryQuery,
  StoryQuery,
  StoryStatus as ApiStatus,
} from '../../gql/graphql';
import { execute } from '../../graphql/execute';

export type Story = StoryQuery['story'];
export type HistoryEntry = StoryHistoryQuery['storyHistory'][number];

/**
 * The statuses as the screens know them (lower case), from the API's (IN_PROGRESS). A story ends as published or
 * archived, so one that was taken off the website (UNPUBLISHED) is a story waiting for its final approval again.
 */
export const lower = (status: ApiStatus): StoryStatus =>
  status === 'UNPUBLISHED'
    ? 'final_approval'
    : (status.toLowerCase() as StoryStatus);

const StoryDocument = graphql(`
  query Story($id: ID!) {
    story(id: $id) {
      id
      storyId
      status
      title
      description
      claim
      subtitle
      methodology
      researchNotes
      imageAltText
      ratingJustification
      evidenceAndReferences
      evidence {
        id
        kind
        title
        observed
        link
        notes
        fileName
        fileMimeType
        fileSize
        fileUrl
      }
      verdictSetByName
      archivedReason
      tags
      flags
      categoryId
      verdictId
      proposedVerdictId
      version
      imageUrl
      createdAt
      updatedAt
      submittedAt
      researchSavedAt
      reviewStarted
      submitterNotice {
        state
        count
        failed
        at
      }
      archivedAt
      archivedByName
      assignee {
        id
        name
      }
      intakes {
        id
        intakeId
        channel
        receivedAt
        url
        attachmentUrls
        attachmentKinds
      }
      reviewChecklist {
        text
        checked
      }
      finalChecklist {
        text
        checked
      }
      lastRemark {
        at
        byName
        fromStatus
        toStatus
        remark
      }
      publication {
        action
        state
        attempts
        lastError
        nextAttemptAt
        publishedAt
        requestedAt
        requestedByName
        upToDate
        url
        remark
      }
    }
  }
`);

const StoryHistoryDocument = graphql(`
  query StoryHistory($id: ID!) {
    storyHistory(id: $id) {
      id
      at
      byName
      byRole
      kind
      fromStatus
      toStatus
      remark
    }
  }
`);

const PublishingStatusDocument = graphql(`
  query PublishingStatus {
    publishingStatus {
      configured
    }
  }
`);

const UpdateStoryDocument = graphql(`
  mutation UpdateStory($input: UpdateStoryInput!) {
    updateStory(input: $input) {
      id
      version
      updatedAt
      title
      claim
      subtitle
      methodology
      researchNotes
      imageAltText
      ratingJustification
      evidenceAndReferences
      evidence {
        id
        kind
        title
        observed
        link
        notes
        fileName
        fileMimeType
        fileSize
        fileUrl
      }
      categoryId
      proposedVerdictId
      tags
    }
  }
`);

const SubmitDocument = graphql(`
  mutation SubmitStoryForReview($id: ID!) {
    submitStoryForReview(id: $id) {
      id
      status
    }
  }
`);

const WithdrawDocument = graphql(`
  mutation WithdrawStoryFromReview($id: ID!) {
    withdrawStoryFromReview(id: $id) {
      id
      status
    }
  }
`);

const ReviewChecksDocument = graphql(`
  mutation SetStoryReviewChecks($id: ID!, $checks: [ChecklistTickInput!]!) {
    setStoryReviewChecks(id: $id, checks: $checks) {
      id
      reviewChecklist {
        text
        checked
      }
    }
  }
`);

const FinalChecksDocument = graphql(`
  mutation SetStoryFinalChecks($id: ID!, $checks: [ChecklistTickInput!]!) {
    setStoryFinalChecks(id: $id, checks: $checks) {
      id
      finalChecklist {
        text
        checked
      }
    }
  }
`);

const VerdictDocument = graphql(`
  mutation SetStoryVerdict($id: ID!, $verdictId: ID) {
    setStoryVerdict(id: $id, verdictId: $verdictId) {
      id
      verdictId
    }
  }
`);

const SensitiveDocument = graphql(`
  mutation SetStorySensitive($id: ID!, $sensitive: Boolean!) {
    setStorySensitive(id: $id, sensitive: $sensitive) {
      id
      flags
      assignee {
        id
        name
      }
    }
  }
`);

const ApproveDocument = graphql(`
  mutation ApproveStoryReview($id: ID!) {
    approveStoryReview(id: $id) {
      id
      status
    }
  }
`);

const MoveBackDocument = graphql(`
  mutation MoveStoryBack($id: ID!, $toStatus: StoryStatus!, $remark: String!) {
    moveStoryBack(id: $id, toStatus: $toStatus, remark: $remark) {
      id
      status
    }
  }
`);

const PublishDocument = graphql(`
  mutation PublishStory($id: ID!) {
    publishStory(id: $id) {
      id
      status
    }
  }
`);

const UnpublishDocument = graphql(`
  mutation UnpublishStory($id: ID!, $remark: String!) {
    unpublishStory(id: $id, remark: $remark) {
      id
      status
    }
  }
`);

const RetryDocument = graphql(`
  mutation RetryStoryPublication($id: ID!) {
    retryStoryPublication(id: $id) {
      id
      status
    }
  }
`);

const ResendEmailsDocument = graphql(`
  mutation ResendSubmitterEmails($id: ID!) {
    resendSubmitterEmails(id: $id) {
      id
      status
    }
  }
`);

const ArchiveDocument = graphql(`
  mutation ArchiveStory($id: ID!, $reason: String) {
    archiveStory(id: $id, reason: $reason) {
      id
      storyId
    }
  }
`);

/** A publication that is still on its way: the screen asks again every few seconds until it is done or has failed. */
const PUBLISHING = new Set(['QUEUED', 'WORKING']);

/**
 * The people who sent the claim are emailed just after the publication is done, so what came of it arrives a moment
 * later: the screen keeps asking for a short while until there is something newer than the publication.
 */
const NOTICE_WAIT_MS = 60_000;
/** A publication finished this short a while ago (by this computer's clock) may still be sending its email */
const JUST_PUBLISHED_MS = 2 * 60_000;

type Polled = {
  status: string;
  submitterNotice?: { at: string } | null;
  publication?: { state: string; publishedAt?: string | null } | null;
};
const lacksNotice = (story: Polled) =>
  story.status === 'PUBLISHED' &&
  story.publication?.state === 'DONE' &&
  !!story.publication.publishedAt &&
  (!story.submitterNotice ||
    Date.parse(story.submitterNotice.at) <
      Date.parse(story.publication.publishedAt));

export function useStory(id: string) {
  // Whether this screen saw the publication on its way, and since when it has been waiting for what came of the email.
  // The wait is timed here, so the server's clock and this computer's need not agree.
  const sent = useRef(false);
  const waiting = useRef<{ for: string; since: number } | null>(null);
  return useQuery({
    queryKey: ['story', id],
    queryFn: async () => (await execute(StoryDocument, { id })).story,
    refetchInterval: (query) => {
      const story = query.state.data;
      if (!story) return false;
      if (story.publication && PUBLISHING.has(story.publication.state)) {
        sent.current = true;
        return 3000;
      }
      if (!lacksNotice(story)) return false;
      const publishedAt = story.publication?.publishedAt ?? '';
      if (
        !sent.current &&
        Math.abs(Date.now() - Date.parse(publishedAt)) > JUST_PUBLISHED_MS
      ) {
        return false;
      }
      if (waiting.current?.for !== publishedAt) {
        waiting.current = { for: publishedAt, since: Date.now() };
      }
      return Date.now() - waiting.current.since < NOTICE_WAIT_MS ? 3000 : false;
    },
  });
}

export function useStoryHistory(id: string | undefined) {
  return useQuery({
    queryKey: ['story', 'history', id],
    queryFn: async () =>
      (await execute(StoryHistoryDocument, { id: id ?? '' })).storyHistory,
    enabled: !!id,
  });
}

export function usePublishingConfigured() {
  return useQuery({
    queryKey: ['publishing-status'],
    queryFn: async () =>
      (await execute(PublishingStatusDocument)).publishingStatus.configured,
    staleTime: 5 * 60_000,
  });
}

export interface StoryChanges {
  title?: string;
  claim?: string;
  subtitle?: string;
  methodology?: string;
  researchNotes?: string;
  imageAltText?: string;
  ratingJustification?: string;
  evidenceAndReferences?: string;
  evidence?: {
    id: string;
    kind: 'MEDIA' | 'DOCUMENT' | 'SOURCE';
    title: string;
    observed?: string;
    link?: string;
    notes?: string;
  }[];
  categoryId?: string | null;
  proposedVerdictId?: string | null;
  tags?: string[];
}

/**
 * What can be done to a story, each telling the person what happened (or the API's own reason why not) and refreshing
 * everything that shows the story: the workspace, the lists and the counters.
 */
export function useStoryActions(id: string) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      ['story', 'stories', 'story-counts'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const failed = (error: unknown) => toast.error(describeError(error, t));
  const done = (message: string) => async () => {
    toast.success(message);
    await refresh();
  };

  return {
    save: useMutation({
      mutationFn: (input: StoryChanges & { baseVersion: number }) =>
        execute(UpdateStoryDocument, { input: { id, ...input } }),
      onSuccess: () =>
        // The header shows when it was saved, and the lists show its title
        Promise.all(
          ['story', 'stories'].map((key) =>
            queryClient.invalidateQueries({ queryKey: [key] }),
          ),
        ),
      onError: failed,
    }),
    submit: useMutation({
      mutationFn: () => execute(SubmitDocument, { id }),
      onSuccess: done(t('story.writing.submitted')),
      onError: failed,
    }),
    withdraw: useMutation({
      mutationFn: () => execute(WithdrawDocument, { id }),
      onSuccess: done(t('story.withdraw.done')),
      // The editor may have started a moment ago: show the screen as it is now, without the button
      onError: (error) => {
        failed(error);
        return queryClient.invalidateQueries({ queryKey: ['story'] });
      },
    }),
    setChecks: useMutation({
      mutationFn: (checks: { criterionId: string; checked: boolean }[]) =>
        execute(ReviewChecksDocument, { id, checks }),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['story'] }),
      onError: failed,
    }),
    setFinalChecks: useMutation({
      mutationFn: (checks: { criterionId: string; checked: boolean }[]) =>
        execute(FinalChecksDocument, { id, checks }),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['story'] }),
      onError: failed,
    }),
    setVerdict: useMutation({
      mutationFn: (verdictId: string | null) =>
        execute(VerdictDocument, { id, verdictId }),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['story'] }),
      onError: failed,
    }),
    setSensitive: useMutation({
      mutationFn: (sensitive: boolean) =>
        execute(SensitiveDocument, { id, sensitive }),
      onSuccess: async (data) => {
        toast.success(
          t(
            data.setStorySensitive.flags.includes('SENSITIVE')
              ? 'story.sensitive.on'
              : 'story.sensitive.off',
          ),
        );
        await refresh();
      },
      onError: failed,
    }),
    approve: useMutation({
      mutationFn: () => execute(ApproveDocument, { id }),
      onSuccess: done(t('story.review.approved')),
      onError: failed,
    }),
    moveBack: useMutation({
      mutationFn: (input: { toStatus: ApiStatus; remark: string }) =>
        execute(MoveBackDocument, { id, ...input }),
      onSuccess: done(t('story.movedBack')),
      onError: failed,
    }),
    publish: useMutation({
      mutationFn: () => execute(PublishDocument, { id }),
      onSuccess: done(t('story.publish.queued')),
      onError: failed,
    }),
    unpublish: useMutation({
      mutationFn: (remark: string) =>
        execute(UnpublishDocument, { id, remark }),
      onSuccess: done(t('story.unpublish.queued')),
      onError: failed,
    }),
    // What is tried again is what failed: a publish, or an unpublish. The message names that one.
    retry: useMutation({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the request only picks the message
      mutationFn: (_request: 'PUBLISH' | 'UNPUBLISH') =>
        execute(RetryDocument, { id }),
      onSuccess: (_data, request) =>
        done(
          t(
            request === 'UNPUBLISH'
              ? 'story.unpublish.retried'
              : 'story.publish.retried',
          ),
        )(),
      onError: failed,
    }),
    // Emails the senders who have not been told that the story is published
    resendEmails: useMutation({
      mutationFn: () => execute(ResendEmailsDocument, { id }),
      onSuccess: done(t('story.published.email.resent')),
      onError: failed,
    }),
    archive: useMutation({
      mutationFn: (reason?: string) =>
        execute(ArchiveDocument, { id, reason: reason || undefined }),
      onSuccess: async (data) => {
        toast.success(
          t('story.archive.done', { id: data.archiveStory.storyId }),
        );
        await refresh();
      },
      onError: failed,
    }),
  };
}
