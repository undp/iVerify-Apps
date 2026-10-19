import type { HistoryEntry, Story } from './story-api';

/** Who did what and when, read from the story and its history, for the header and the approval trail. */
export interface StoryFacts {
  admittedBy: string | null;
  submittedBy: string | null;
  submittedAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  trail: {
    key: 'submitted' | 'approved' | 'published';
    by: string | null;
    at: string;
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
    approvedAt: approved?.at ?? null,
    publishedBy,
    publishedAt,
    trail: [],
  };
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
    });
  }
  if (publishedAt && story.status === 'PUBLISHED') {
    facts.trail.push({ key: 'published', by: publishedBy, at: publishedAt });
  }
  return facts;
}
