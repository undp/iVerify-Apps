import type { StoryStatus as ApiStatus } from '../../gql/graphql';

/** How far along the workflow a status is: a move to an earlier one is a move back. */
const ORDER: Record<string, number> = {
  PENDING: 0,
  IN_PROGRESS: 1,
  READY_FOR_REVIEW: 2,
  FINAL_APPROVAL: 3,
  UNPUBLISHED: 3,
  PUBLISHED: 4,
};

export interface MoveRemark {
  at: string;
  byName: string | null;
  fromStatus: ApiStatus | null;
  toStatus: ApiStatus;
  remark: string;
}

/** Whether the move that came with the remark took the story back, or took it off the website. */
export const isMoveBack = (move: MoveRemark): boolean =>
  move.toStatus === 'UNPUBLISHED' ||
  (move.fromStatus !== null &&
    (ORDER[move.toStatus] ?? 0) < (ORDER[move.fromStatus] ?? 0));
