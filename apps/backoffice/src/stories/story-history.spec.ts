import { AuditEvent } from '../database/entities/audit-event.entity';
import { historyOf, lastRemarkOf, toHistoryEntry } from './story-history';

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
});
