import { AuditEvent } from '@iverify/backoffice-db';
import {
  historyOf,
  lastRemarkOf,
  reviewStartedOf,
  submitterNoticeOf,
  toHistoryEntry,
} from './story-history';

const event = (
  action: string,
  overrides: Partial<AuditEvent> = {},
): AuditEvent =>
  ({
    id: `id-${action}`,
    action,
    reason: null,
    actorName: 'Ed',
    occurredAt: new Date('2026-10-14T10:00:00Z'),
    changes: null,
    ...overrides,
  }) as AuditEvent;

describe('toHistoryEntry', () => {
  it('reads the admission, with the intakes and the checklist result', () => {
    expect(
      toHistoryEntry(
        event('story.admitted', {
          actorName: 'Sam',
          changes: {
            intake: 'INTAKE-2026-0001',
            attachedIntakes: ['INTAKE-2026-0002'],
            checklist: '5 of 5 ticked',
          },
        }),
      ),
    ).toEqual({
      id: 'id-story.admitted',
      kind: 'admitted',
      fromStatus: null,
      toStatus: 'pending',
      remark: null,
      details: {
        intakes: ['INTAKE-2026-0001', 'INTAKE-2026-0002'],
        checklist: '5 of 5 ticked',
      },
      byName: 'Sam',
      at: new Date('2026-10-14T10:00:00Z'),
    });
  });

  it('reads an admission without attached intakes', () => {
    expect(
      toHistoryEntry(
        event('story.admitted', { changes: { intake: 'INTAKE-2026-0001' } }),
      )?.details,
    ).toEqual({ intakes: ['INTAKE-2026-0001'], checklist: undefined });
  });

  it.each([
    ['story.assigned', ['pending', 'in_progress']],
    ['story.submitted', ['in_progress', 'ready_for_review']],
    ['story.review_approved', ['ready_for_review', 'final_approval']],
    ['story.published', ['final_approval', 'published']],
    ['story.unpublished', ['published', 'unpublished']],
  ])('reads %s as a move forwards', (action, status) => {
    const entry = toHistoryEntry(event(action, { changes: { status } }));
    expect(entry).toMatchObject({
      kind: 'advanced',
      fromStatus: status[0],
      toStatus: status[1],
    });
  });

  it('keeps the remark of an unpublishing, which is its reason', () => {
    expect(
      toHistoryEntry(
        event('story.unpublished', {
          reason: 'Source retracted',
          changes: { status: ['published', 'unpublished'] },
        }),
      )?.remark,
    ).toBe('Source retracted');
  });

  it('reads giving a story to someone else as a reassignment that leaves the status as it is', () => {
    expect(
      toHistoryEntry(
        event('story.assigned', {
          changes: { assignee: ['Old', 'Fiona'], status: 'ready_for_review' },
        }),
      ),
    ).toMatchObject({
      kind: 'reassigned',
      fromStatus: 'ready_for_review',
      toStatus: 'ready_for_review',
      details: { assignee: ['Old', 'Fiona'] },
    });
  });

  it('reads a move back with its remark, and the assignee taken off', () => {
    expect(
      toHistoryEntry(
        event('story.moved_back', {
          reason: 'Wrong person',
          changes: {
            status: ['in_progress', 'pending'],
            assignee: ['Fiona', null],
          },
        }),
      ),
    ).toMatchObject({
      kind: 'sent_back',
      fromStatus: 'in_progress',
      toStatus: 'pending',
      remark: 'Wrong person',
      details: { assignee: ['Fiona', null] },
    });
  });

  it.each([
    ['story.archived', 'archived'],
    ['story.restored', 'restored'],
  ])('reads %s as %s, with the status it left alone', (action, kind) => {
    expect(
      toHistoryEntry(event(action, { changes: { status: 'final_approval' } })),
    ).toMatchObject({
      kind,
      fromStatus: 'final_approval',
      toStatus: 'final_approval',
      remark: null,
    });
  });

  it.each([
    'story.updated',
    'story.review_checked',
    'story.verdict_set',
    'intake.admitted',
  ])('leaves out %s: it is not a step of the life of the story', (action) => {
    expect(toHistoryEntry(event(action, { changes: {} }))).toBeNull();
  });

  it('leaves out a move event that carries no status rather than guess', () => {
    expect(
      toHistoryEntry(event('story.submitted', { changes: {} })),
    ).toBeNull();
  });
});

describe('lastRemarkOf', () => {
  const entries = (...events: AuditEvent[]) => historyOf(events);
  const back = event('story.moved_back', {
    reason: 'Add a second source',
    changes: { status: ['ready_for_review', 'in_progress'] },
  });
  const submitted = event('story.submitted', {
    changes: { status: ['in_progress', 'ready_for_review'] },
  });
  const archived = event('story.archived', {
    changes: { status: 'in_progress' },
  });

  it('is the remark on the move into the current status', () => {
    expect(lastRemarkOf(entries(submitted, back))).toEqual({
      remark: 'Add a second source',
      byName: 'Ed',
      at: new Date('2026-10-14T10:00:00Z'),
      fromStatus: 'ready_for_review',
      toStatus: 'in_progress',
    });
  });

  it('is empty when the latest move had no remark', () => {
    expect(lastRemarkOf(entries(back, submitted))).toBeNull();
  });

  it('is not touched by archiving, which leaves the status as it was', () => {
    expect(lastRemarkOf(entries(back, archived))?.remark).toBe(
      'Add a second source',
    );
  });

  it('is empty for a story that has no history', () => {
    expect(lastRemarkOf([])).toBeNull();
  });

  it('is cleared by a withdrawal, which comes with no remark', () => {
    const withdrawn = event('story.withdrawn', {
      changes: { status: ['ready_for_review', 'in_progress'] },
    });
    expect(lastRemarkOf(entries(back, submitted, withdrawn))).toBeNull();
  });
});

describe('a withdrawal in the history', () => {
  it('shows who took the report back and when', () => {
    expect(
      toHistoryEntry(
        event('story.withdrawn', {
          actorName: 'Fiona',
          occurredAt: new Date('2026-10-14T11:30:00Z'),
          changes: { status: ['ready_for_review', 'in_progress'] },
        }),
      ),
    ).toEqual({
      id: 'id-story.withdrawn',
      kind: 'withdrawn',
      fromStatus: 'ready_for_review',
      toStatus: 'in_progress',
      remark: null,
      details: null,
      byName: 'Fiona',
      at: new Date('2026-10-14T11:30:00Z'),
    });
  });
});

describe('reviewStartedOf', () => {
  const submitted = event('story.submitted');
  const ticked = event('story.review_checked');
  const verdict = event('story.verdict_set');
  const back = event('story.moved_back');
  const withdrawn = event('story.withdrawn');

  it('is false until a criterion is ticked or the verdict is set', () => {
    expect(reviewStartedOf([])).toBe(false);
    expect(reviewStartedOf([event('story.updated'), submitted])).toBe(false);
  });

  it('is true after a tick, or after the verdict', () => {
    expect(reviewStartedOf([submitted, ticked])).toBe(true);
    expect(reviewStartedOf([submitted, verdict])).toBe(true);
  });

  it('does not count the final quality check, which is later', () => {
    expect(reviewStartedOf([submitted, event('story.final_checked')])).toBe(
      false,
    );
  });

  it('counts only what came after the latest submission', () => {
    expect(reviewStartedOf([submitted, ticked, verdict, back, submitted])).toBe(
      false,
    );
    expect(
      reviewStartedOf([
        submitted,
        ticked,
        back,
        submitted,
        withdrawn,
        submitted,
      ]),
    ).toBe(false);
    expect(reviewStartedOf([submitted, back, submitted, verdict])).toBe(true);
  });

  it('counts a tick of a story that came in already in review (no submission event)', () => {
    expect(reviewStartedOf([event('story.imported'), ticked])).toBe(true);
  });
});

describe('submitterNoticeOf', () => {
  const at = (hour: number) =>
    new Date(`2026-10-14T${String(hour).padStart(2, '0')}:00:00Z`);
  const told = (count: number, hour: number, failed?: number) =>
    event('story.submitters_notified', {
      occurredAt: at(hour),
      changes: { storyId: 'S', count, ...(failed ? { failed } : {}) },
    });
  const not = (changes: object, hour: number) =>
    event('story.submitters_not_notified', {
      occurredAt: at(hour),
      changes: { storyId: 'S', ...changes },
    });

  it('is null when nothing was recorded, as for a story published before it was kept', () => {
    expect(submitterNoticeOf([])).toBeNull();
    expect(submitterNoticeOf([event('story.published')])).toBeNull();
  });

  it('says how many were emailed and when', () => {
    expect(submitterNoticeOf([told(3, 12)])).toEqual({
      state: 'sent',
      count: 3,
      failed: 0,
      at: at(12),
    });
  });

  it('gives everyone told so far, dated when the email last went to someone', () => {
    const run = (hour: number, count: number, total: number) =>
      event('story.submitters_notified', {
        occurredAt: at(hour),
        changes: { storyId: 'S', count, total, failed: 3 - total },
      });
    expect(submitterNoticeOf([run(9, 2, 2), run(15, 1, 3)])).toEqual({
      state: 'sent',
      count: 3,
      failed: 0,
      at: at(15),
    });
    // a later attempt that only failed again keeps the date of the email
    expect(submitterNoticeOf([run(9, 2, 2), run(15, 0, 2)])).toEqual({
      state: 'sent',
      count: 2,
      failed: 1,
      at: at(9),
    });
  });

  it('says how many could not be reached when some could not', () => {
    expect(submitterNoticeOf([told(2, 12, 1)])).toMatchObject({
      state: 'sent',
      count: 2,
      failed: 1,
    });
  });

  it('reads each reason for nobody being emailed', () => {
    expect(
      submitterNoticeOf([not({ reason: 'not_configured' }, 9)]),
    ).toMatchObject({ state: 'not_configured', count: 0 });
    expect(submitterNoticeOf([not({ reason: 'no_address' }, 9)])).toMatchObject(
      { state: 'no_address', count: 0 },
    );
    expect(
      submitterNoticeOf([not({ reason: 'failed', failed: 2, error: 'x' }, 9)]),
    ).toEqual({ state: 'failed', count: 0, failed: 2, at: at(9) });
    expect(
      submitterNoticeOf([not({ reason: 'no_link', failed: 1 }, 9)]),
    ).toMatchObject({ state: 'failed', failed: 1 });
  });

  it('is the latest outcome: a failure that was retried and went through is shown as sent', () => {
    expect(
      submitterNoticeOf([not({ reason: 'failed', failed: 1 }, 9), told(1, 15)]),
    ).toMatchObject({ state: 'sent', count: 1 });
    expect(
      submitterNoticeOf([told(1, 9), not({ reason: 'failed', failed: 1 }, 15)]),
    ).toMatchObject({ state: 'failed' });
  });

  it('never carries anything but the state, the counts and the time', () => {
    const notice = submitterNoticeOf([
      not({ reason: 'failed', failed: 1, error: 'cannot reach [address]' }, 9),
    ]);
    expect(Object.keys(notice ?? {}).sort()).toEqual([
      'at',
      'count',
      'failed',
      'state',
    ]);
  });
});
