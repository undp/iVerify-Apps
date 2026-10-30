/** The statuses a story can still be given to someone in; the API refuses once it is published or taken off the site. */
export const REASSIGNABLE = [
  'pending',
  'in_progress',
  'ready_for_review',
  'final_approval',
];

/**
 * Whether who has a story can still be changed. It is the status the API reports that counts: a story taken off the
 * site is shown as waiting for its final approval, but the API treats it as unpublished, and an archived story has to be
 * restored first.
 */
export const isReassignable = (story: {
  status: string;
  archivedAt?: string | null;
}): boolean =>
  !story.archivedAt && REASSIGNABLE.includes(story.status.toLowerCase());
