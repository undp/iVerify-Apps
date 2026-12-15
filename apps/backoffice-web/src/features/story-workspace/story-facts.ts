import type { HistoryEntry, Story } from './story-api';

/** Who did what and when, read from the story and its history, for the header and the approval trail. */
export interface StoryFacts {
  admittedBy: string | null;
  submittedBy: string | null;
  submittedAt: string | null;
  approvedBy: string | null;
  /** The role the approver has now */
  approvedByRole: string | null;
  approvedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  trail: {
    key: 'research' | 'submitted' | 'approved' | 'published';
    by: string | null;
    at: string;
    /** How many references the research found, or how many criteria the review ticked */
    detail?: { references: number } | { done: number; total: number };
  }[];
}

const last = (
  history: HistoryEntry[],
  match: (entry: HistoryEntry) => boolean,
) => [...history].reverse().find(match);

export function factsOf(story: Story, history: HistoryEntry[]): StoryFacts {
  const admitted = history.find((entry) => entry.kind === 'admitted');
  const submitted = last(
    history,
    (e) => e.toStatus === 'READY_FOR_REVIEW' && e.kind === 'advanced',
  );
  const approved = last(
    history,
    (e) => e.toStatus === 'FINAL_APPROVAL' && e.kind === 'advanced',
  );
  const published = last(history, (e) => e.toStatus === 'PUBLISHED');
  const publishedAt = story.publication?.publishedAt ?? published?.at ?? null;
  const publishedBy =
    published?.byName ?? story.publication?.requestedByName ?? null;

  const facts: StoryFacts = {
    admittedBy: admitted?.byName ?? null,
    submittedBy: submitted?.byName ?? story.assignee?.name ?? null,
    submittedAt: submitted?.at ?? story.submittedAt ?? null,
    approvedBy: approved?.byName ?? null,
    approvedByRole: approved?.byRole ?? null,
    approvedAt: approved?.at ?? null,
    publishedBy,
    publishedAt,
    trail: [],
  };
  if (story.researchSavedAt) {
    facts.trail.push({
      key: 'research',
      by: story.assignee?.name ?? null,
      at: story.researchSavedAt,
      ...(story.evidence.length
        ? { detail: { references: story.evidence.length } }
        : {}),
    });
  }
  if (facts.submittedAt) {
    facts.trail.push({
      key: 'submitted',
      by: facts.submittedBy,
      at: facts.submittedAt,
    });
  }
  if (facts.approvedAt) {
    facts.trail.push({
      key: 'approved',
      by: facts.approvedBy,
      at: facts.approvedAt,
      ...(story.reviewChecklist.length
        ? {
            detail: {
              done: story.reviewChecklist.filter((line) => line.checked).length,
              total: story.reviewChecklist.length,
            },
          }
        : {}),
    });
  }
  if (publishedAt && story.status === 'PUBLISHED') {
    facts.trail.push({ key: 'published', by: publishedBy, at: publishedAt });
  }
  return facts;
}

/**
 * Whether the fourth step shows what happens after publishing (the live article and the sharing) and not the final
 * approval: for a story that is on the website, and while a publication is on its way or has failed. A story that was
 * taken off the website is waiting for its final approval again.
 */
export function showsPublication(story: Story): boolean {
  if (story.status === 'PUBLISHED') return true;
  const publication = story.publication;
  return (
    (story.status === 'FINAL_APPROVAL' || story.status === 'UNPUBLISHED') &&
    publication?.action === 'PUBLISH' &&
    ['QUEUED', 'WORKING', 'FAILED'].includes(publication.state)
  );
}
