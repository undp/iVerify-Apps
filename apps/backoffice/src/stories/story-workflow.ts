import { Permission } from '../common/permissions';
import { Story, StoryStatus } from '@iverify/backoffice-db';

/**
 * The life of a story, forwards: Pending → In Progress (someone is assigned) → Ready for Review (the
 * report is submitted) → Final Approval (editorial review passed) → Published → Unpublished.
 * Archived is not a status: it is a flag on the story, so the status and all progress stay as they were
 * and restoring returns the story to where it was.
 *
 * Going backwards ("shifting left") is always done with a remark, and only to the states listed here.
 * A published story cannot move back until it has been unpublished.
 */
export const MOVES_BACK_TO: Record<StoryStatus, StoryStatus[]> = {
  pending: [],
  in_progress: ['pending'],
  ready_for_review: ['in_progress'],
  final_approval: ['ready_for_review', 'in_progress'],
  published: [],
  unpublished: ['pending', 'in_progress', 'ready_for_review', 'final_approval'],
};

/** Who may move a story back from each status: the people responsible for that step. */
export const PERMISSION_TO_MOVE_BACK_FROM: Partial<
  Record<StoryStatus, Permission>
> = {
  in_progress: 'story.assign',
  ready_for_review: 'story.review',
  final_approval: 'story.publish',
  unpublished: 'story.publish',
};

export const canMoveBack = (from: StoryStatus, to: StoryStatus): boolean =>
  MOVES_BACK_TO[from].includes(to);

/**
 * The checklists a story starts again when it moves back to `to`: the editorial review checklist judges the report,
 * so it is cleared when the story goes back to be written; the final quality check judges the approved story, so it
 * is cleared when the story goes back to before final approval. The verdict stays.
 */
export const checklistsClearedBy = (
  to: StoryStatus,
): ('review' | 'final')[] => {
  if (to === 'pending' || to === 'in_progress') return ['review', 'final'];
  if (to === 'ready_for_review') return ['final'];
  return [];
};

/** What a user sees for a status, in messages. */
export const statusLabel = (status: string): string =>
  status.replace(/_/g, ' ');

/**
 * Fields that must be filled in before a story leaves the writing step and again when the review is
 * approved. The title is required as well (see missingReportFields). The category is optional: some
 * countries do not use categories at all.
 */
export const REQUIRED_REPORT_FIELDS: {
  field: 'claim' | 'subtitle' | 'ratingJustification';
  label: string;
}[] = [
  { field: 'claim', label: 'claim' },
  { field: 'subtitle', label: 'summary' },
  { field: 'ratingJustification', label: 'rating justification' },
];

/**
 * The research a report is built on: how the claim was checked and what was found. It has to be written before the report
 * is submitted; it is not part of `missingReportFields`, which approving and publishing use as well.
 */
export const REQUIRED_RESEARCH_FIELDS: {
  field: 'methodology' | 'researchNotes';
  label: string;
}[] = [
  { field: 'methodology', label: 'methodology' },
  { field: 'researchNotes', label: 'research notes' },
];

/** Whether a text written in the editor has nothing in it: no words, only tags (an empty paragraph) or spaces. */
export const isBlankText = (text: string | null | undefined): boolean =>
  !(text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(
      /&nbsp;|&ensp;|&emsp;|&#160;|&#xa0;|[\u00a0\u2002\u2003\u200b]/gi,
      ' ',
    )
    .trim();

/** The labels of the research fields that are still empty: methodology and research notes. */
export const missingResearchFields = (
  story: Pick<Story, 'methodology' | 'researchNotes'>,
): string[] =>
  REQUIRED_RESEARCH_FIELDS.filter(({ field }) => isBlankText(story[field])).map(
    ({ label }) => label,
  );

/** The labels of the required fields that are still empty: title, claim, summary and rating justification. */
export const missingReportFields = (
  story: Pick<Story, 'title' | 'claim' | 'subtitle' | 'ratingJustification'>,
): string[] => {
  const missing = REQUIRED_REPORT_FIELDS.filter(({ field }) =>
    isBlankText(story[field]),
  ).map(({ label }) => label);
  if (!story.title?.trim()) missing.unshift('title');
  return missing;
};
