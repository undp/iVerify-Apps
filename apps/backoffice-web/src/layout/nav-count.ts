import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/auth-context';
import { graphql } from '../gql';
import { execute } from '../graphql/execute';
import { useStoryCounts } from '../features/stories/stories-api';
import type { NavLinkItem } from './navigation';

const IntakeCountQuery = graphql(`
  query IntakeCount {
    intakes(filter: { state: NEW }, page: { limit: 1 }) {
      total
    }
  }
`);

/** The number beside Intake (the new ones) or Stories (the live ones), kept roughly current; none for the other links. */
export function useNavCount(item: NavLinkItem): number | undefined {
  const { can } = useAuth();
  const intakes = useQuery({
    queryKey: ['intake-count'],
    queryFn: () => execute(IntakeCountQuery),
    enabled: !!item.intakeCount && can('intake.view'),
    // A supervisor leaves the app open all day: keep the number roughly current
    refetchInterval: 60_000,
  });
  const stories = useStoryCounts({
    enabled: !!item.storyCount && can('story.view'),
  });
  if (item.intakeCount) return intakes.data?.intakes.total;
  if (item.storyCount && stories.data) {
    return (
      stories.data.pending +
      stories.data.inProgress +
      stories.data.readyForReview +
      stories.data.finalApproval +
      stories.data.published +
      stories.data.unpublished
    );
  }
  return undefined;
}
