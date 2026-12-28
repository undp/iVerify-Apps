import { AuditEvent } from '@iverify/backoffice-db';

/** The kinds of entry in a story's timeline. */
export type HistoryKind =
  | 'admitted'
  | 'imported'
  | 'advanced'
  | 'sent_back'
  | 'withdrawn'
  | 'reassigned'
  | 'archived'
  | 'restored';

/** One step in the life of a story, as the story's pages show it. */
export interface StoryHistoryEntry {
  id: string;
  kind: HistoryKind;
  /** Empty for the admission that created the story */
  fromStatus: string | null;
  /** The same as fromStatus for reassigning, archiving and restoring, which do not change it */
  toStatus: string;
  /** Why, when the person said (always given when a story is moved back) */
  remark: string | null;
  /** Extra facts such as the assignee before and after, or the intakes a story was admitted from */
  details: Record<string, unknown> | null;
  byName: string | null;
  /** The role the person has now, filled in when the whole history is read */
  byRole?: string | null;
  at: Date;
}

/** The remark that came with the move into the story's current status. */
export interface StoryRemark {
  remark: string;
  byName: string | null;
  at: Date;
  fromStatus: string | null;
  toStatus: string;
}

type Changes = Record<string, unknown>;

/**
 * The status in an audit event's changes: `[from, to]` for a move, or the current status as plain text
 * for something that leaves it where it was.
 */
const statusIn = (changes: Changes): [string | null, string] | null => {
  const status = changes['status'];
  if (Array.isArray(status) && status.length === 2) {
    return [status[0] as string, status[1] as string];
  }
  return typeof status === 'string' ? [status, status] : null;
};

const detailsOf = (changes: Changes, keys: string[]) => {
  const picked = Object.fromEntries(
    keys
      .filter((key) => changes[key] !== undefined)
      .map((k) => [k, changes[k]]),
  );
  return Object.keys(picked).length ? picked : null;
};

/**
 * Reads one audit event of a story as a step of its life, or null for an event that is not one
 * (edits, ticks, the verdict). The audit log is the single record of what happened; the story's
 * timeline is only a way of reading it, so there is no second table to keep in step.
 */
export function toHistoryEntry(event: AuditEvent): StoryHistoryEntry | null {
  const changes = (event.changes ?? {}) as Changes;
  const entry = (
    kind: HistoryKind,
    from: string | null,
    to: string,
    extra: Pick<StoryHistoryEntry, 'remark' | 'details'>,
  ): StoryHistoryEntry => ({
    id: event.id,
    kind,
    fromStatus: from,
    toStatus: to,
    ...extra,
    byName: event.actorName,
    at: event.occurredAt,
  });
  const status = statusIn(changes);

  switch (event.action) {
    case 'story.admitted':
      return entry('admitted', null, 'pending', {
        remark: null,
        details: {
          intakes: [
            changes['intake'],
            ...((changes['attachedIntakes'] as unknown[]) ?? []),
          ],
          checklist: changes['checklist'],
        },
      });
    case 'story.imported':
      // The story came in from another system already at this status
      return entry('imported', null, (status ?? [null, 'pending'])[1], {
        remark: null,
        details: detailsOf(changes, ['checkId', 'sourceStatus']),
      });
    case 'story.assigned':
      return (
        status &&
        entry(
          status[0] !== status[1] ? 'advanced' : 'reassigned',
          status[0],
          status[1],
          { remark: null, details: detailsOf(changes, ['assignee']) },
        )
      );
    case 'story.submitted':
    case 'story.review_approved':
    case 'story.published':
    case 'story.unpublished':
      return (
        status &&
        entry('advanced', status[0], status[1], {
          remark: event.reason,
          details: null,
        })
      );
    case 'story.moved_back':
      return (
        status &&
        entry('sent_back', status[0], status[1], {
          remark: event.reason,
          details: detailsOf(changes, ['assignee']),
        })
      );
    case 'story.withdrawn':
      // The person who submitted the report took it back before the review started
      return (
        status &&
        entry('withdrawn', status[0], status[1], {
          remark: null,
          details: null,
        })
      );
    case 'story.archived':
      return (
        status &&
        entry('archived', status[0], status[1], { remark: null, details: null })
      );
    case 'story.restored':
      return (
        status &&
        entry('restored', status[0], status[1], { remark: null, details: null })
      );
    default:
      return null;
  }
}

/** A story's timeline, oldest first, from its audit events (given oldest first). */
export const historyOf = (events: AuditEvent[]): StoryHistoryEntry[] =>
  events.map(toHistoryEntry).filter((e): e is StoryHistoryEntry => e !== null);

/**
 * Only the remark of the latest move is shown with a story; a later move without one clears it.
 * Archiving, restoring and reassigning do not change the status, so they leave it alone.
 */
export function lastRemarkOf(history: StoryHistoryEntry[]): StoryRemark | null {
  const move = [...history]
    .reverse()
    .find((e) =>
      ['admitted', 'advanced', 'sent_back', 'withdrawn'].includes(e.kind),
    );
  return move?.remark
    ? {
        remark: move.remark,
        byName: move.byName,
        at: move.at,
        fromStatus: move.fromStatus,
        toStatus: move.toStatus,
      }
    : null;
}

/** What is written on the Research step of a story; saving any of it counts as saving the research. */
const RESEARCH_FIELDS = [
  'claim',
  'methodology',
  'researchNotes',
  'evidenceAndReferences',
];

/**
 * When the Research step was last saved: the latest edit of the claim, the research notes, the evidence or the
 * category. The log records which fields each edit changed, so this is read from it and nothing else keeps the time.
 */
export function researchSavedAtOf(events: AuditEvent[]): Date | null {
  let latest: Date | null = null;
  for (const event of events) {
    if (event.action !== 'story.updated') continue;
    const changes = (event.changes ?? {}) as Changes;
    const fields = Array.isArray(changes['fields'])
      ? (changes['fields'] as string[])
      : [];
    const touched =
      changes['category'] !== undefined ||
      fields.some((field) => RESEARCH_FIELDS.includes(field));
    if (touched && (!latest || event.occurredAt > latest))
      latest = event.occurredAt;
  }
  return latest;
}

/**
 * Whether the editor has started the review of the report as it was last submitted: ticked a criterion or set the
 * verdict since the latest submission (events oldest first). Unticking and clearing the verdict count too, since the
 * editor has been at work. From then on only the editor can send the story back; the earlier rounds do not count.
 */
export function reviewStartedOf(events: AuditEvent[]): boolean {
  let from = 0;
  events.forEach((event, index) => {
    if (event.action === 'story.submitted') from = index + 1;
  });
  return events
    .slice(from)
    .some((event) =>
      ['story.review_checked', 'story.verdict_set'].includes(event.action),
    );
}

/** What came of emailing the people who sent the claim in, as the story shows it. Never holds an address. */
export interface SubmitterNotice {
  state: 'sent' | 'failed' | 'no_address' | 'not_configured';
  /** How many people have been emailed, in all */
  count: number;
  /** How many could not be reached */
  failed: number;
  at: Date;
}

/**
 * The latest outcome of emailing the senders, from the audit log (events oldest first): null when none was recorded,
 * as for a story published before it was. The notifier records `story.submitters_notified` when some were told and
 * `story.submitters_not_notified`, with a reason, when nobody was and there is something to say.
 */
export function submitterNoticeOf(
  events: AuditEvent[],
): SubmitterNotice | null {
  const last = [...events]
    .reverse()
    .find((event) =>
      ['story.submitters_notified', 'story.submitters_not_notified'].includes(
        event.action,
      ),
    );
  if (!last) return null;
  const changes = (last.changes ?? {}) as Changes;
  const number = (value: unknown) => (typeof value === 'number' ? value : 0);
  if (last.action === 'story.submitters_notified') {
    // When the email last went to someone: a later run that only failed again does not move the date
    const sentAt = [...events]
      .reverse()
      .find(
        (event) =>
          event.action === 'story.submitters_notified' &&
          number(((event.changes ?? {}) as Changes)['count']) > 0,
      )?.occurredAt;
    return {
      state: 'sent',
      // To how many in all; an older record has only the number of its own run
      count: number(changes['total']) || number(changes['count']),
      failed: number(changes['failed']),
      at: sentAt ?? last.occurredAt,
    };
  }
  const state =
    changes['reason'] === 'not_configured'
      ? 'not_configured'
      : changes['reason'] === 'no_address'
        ? 'no_address'
        : 'failed';
  return {
    state,
    count: 0,
    failed: number(changes['failed']),
    at: last.occurredAt,
  };
}

/** Who set the verdict the story has now: the person of the last event that set one (not one that cleared it). */
export function verdictSetByOf(events: AuditEvent[]): string | null {
  let latest: AuditEvent | null = null;
  for (const event of events) {
    if (event.action !== 'story.verdict_set') continue;
    const verdict = ((event.changes ?? {}) as Changes)['verdict'];
    const now = Array.isArray(verdict) ? verdict[1] : null;
    if (now && (!latest || event.occurredAt > latest.occurredAt))
      latest = event;
  }
  return latest?.actorName ?? null;
}
