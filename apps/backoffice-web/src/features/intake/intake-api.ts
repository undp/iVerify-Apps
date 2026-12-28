import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { useToast } from '../../components/toast-context';
import { graphql } from '../../gql';
import type { IntakesQuery } from '../../gql/graphql';
import { execute } from '../../graphql/execute';
import { endOfDay, startOfDay } from '../../lib/format';

export type IntakeItem = IntakesQuery['intakes']['items'][number];

/** The channels an intake comes in by. The API takes any plain name, so this is the list the filter offers. */
export const CHANNELS = ['website', 'whatsapp', 'messenger', 'radio'];

const IntakesDocument = graphql(`
  query Intakes($filter: IntakeFilterInput, $page: PageInput) {
    intakes(filter: $filter, page: $page) {
      total
      items {
        id
        intakeId
        channel
        title
        description
        suggestedTitle
        url
        attachmentUrls
        attachmentKinds
        senderEmail
        receivedAt
        state
        rejectionReason
        decidedAt
        decidedByName
      }
    }
  }
`);

const SimilarIntakesDocument = graphql(`
  query SimilarIntakes($id: ID!) {
    similarIntakes(id: $id) {
      reasons
      intake {
        id
        intakeId
        channel
        description
        receivedAt
        state
      }
    }
  }
`);

const AdmitIntakeDocument = graphql(`
  mutation AdmitIntake($input: AdmitIntakeInput!) {
    admitIntake(input: $input) {
      id
      storyId
    }
  }
`);

const RejectIntakeDocument = graphql(`
  mutation RejectIntake($id: ID!, $reason: String) {
    rejectIntake(id: $id, reason: $reason) {
      id
      intakeId
    }
  }
`);

const RestoreIntakeDocument = graphql(`
  mutation RestoreIntake($id: ID!) {
    restoreIntake(id: $id) {
      id
      intakeId
    }
  }
`);

export interface IntakeFilters {
  state: 'NEW' | 'REJECTED';
  search: string;
  channel: string;
  from: string;
  to: string;
  page: number;
  pageSize: number;
}

export function useIntakes(
  filters: IntakeFilters,
  options: { enabled?: boolean; refetchInterval?: number } = {},
) {
  return useQuery({
    ...options,
    queryKey: ['intakes', filters],
    queryFn: async () =>
      (
        await execute(IntakesDocument, {
          filter: {
            state: filters.state,
            search: filters.search || undefined,
            channel: filters.channel || undefined,
            from: startOfDay(filters.from),
            to: endOfDay(filters.to),
          },
          page: {
            limit: filters.pageSize,
            offset: (filters.page - 1) * filters.pageSize,
          },
        })
      ).intakes,
    placeholderData: keepPreviousData,
  });
}

export function useSimilarIntakes(id: string | undefined) {
  return useQuery({
    queryKey: ['similar-intakes', id],
    queryFn: async () =>
      (await execute(SimilarIntakesDocument, { id: id ?? '' })).similarIntakes,
    enabled: !!id,
  });
}

/**
 * Admit, reject and restore. Each tells the person what happened (or why not), and refreshes everything that shows
 * intakes or stories: the lists, the count beside Intake in the navigation and the counters of the dashboard.
 */
export function useIntakeActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      [
        'intakes',
        'similar-intakes',
        'intake-count',
        'stories',
        'story-counts',
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
  const failed = (error: unknown) => toast.error(describeError(error, t));

  const admit = useMutation({
    mutationFn: (input: {
      intakeId: string;
      title: string;
      checklist: { criterionId: string; checked: boolean }[];
      additionalIntakeIds: string[];
    }) => execute(AdmitIntakeDocument, { input }),
    onSuccess: async (data) => {
      toast.success(t('intake.admit.done', { id: data.admitIntake.storyId }));
      await refresh();
    },
    onError: failed,
  });
  const reject = useMutation({
    mutationFn: (input: { id: string; reason?: string }) =>
      execute(RejectIntakeDocument, input),
    onSuccess: async (data) => {
      toast.success(
        t('intake.reject.done', { id: data.rejectIntake.intakeId }),
      );
      await refresh();
    },
    onError: failed,
  });
  const restore = useMutation({
    mutationFn: (id: string) => execute(RestoreIntakeDocument, { id }),
    onSuccess: async (data) => {
      toast.success(
        t('intake.restore.done', { id: data.restoreIntake.intakeId }),
      );
      await refresh();
    },
    onError: failed,
  });
  return { admit, reject, restore };
}
