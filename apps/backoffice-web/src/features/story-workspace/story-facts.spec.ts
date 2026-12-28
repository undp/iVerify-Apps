import { describe, expect, it } from 'vitest';
import { factsOf } from './story-facts';

const entry = (
  id: string,
  kind: string,
  toStatus: string,
  byName: string,
  at: string,
) =>
  ({
    id,
    kind,
    fromStatus: null,
    toStatus,
    remark: null,
    details: null,
    byName,
    at,
  }) as never;

describe('factsOf', () => {
  it('names the latest person who approved after a send-back', () => {
    const history = [
      entry(
        '1',
        'advanced',
        'READY_FOR_REVIEW',
        'Writer',
        '2026-11-01T10:00:00Z',
      ),
      entry(
        '2',
        'advanced',
        'FINAL_APPROVAL',
        'Editor One',
        '2026-11-01T11:00:00Z',
      ),
      entry('3', 'sent_back', 'IN_PROGRESS', 'Admin', '2026-11-02T10:00:00Z'),
      entry(
        '4',
        'advanced',
        'READY_FOR_REVIEW',
        'Writer',
        '2026-11-02T11:00:00Z',
      ),
      entry(
        '5',
        'advanced',
        'FINAL_APPROVAL',
        'Editor Two',
        '2026-11-02T12:00:00Z',
      ),
    ];
    const facts = factsOf(
      {
        evidence: [],
        reviewChecklist: [],
        status: 'FINAL_APPROVAL',
        assignee: null,
      } as never,
      history,
    );
    expect(facts.approvedBy).toBe('Editor Two');
  });

  it('gives the role of the person who approved', () => {
    const history = [
      {
        ...entry(
          '2',
          'advanced',
          'FINAL_APPROVAL',
          'Editor One',
          '2026-11-01T11:00:00Z',
        ),
        byRole: 'Editor',
      },
    ];
    const facts = factsOf(
      {
        evidence: [],
        reviewChecklist: [],
        status: 'FINAL_APPROVAL',
        assignee: null,
      } as never,
      history,
    );
    expect(facts.approvedByRole).toBe('Editor');
  });
});
