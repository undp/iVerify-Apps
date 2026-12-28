import { PERMISSIONS } from '../common/permissions';
import { STORY_STATUSES, StoryStatus } from '@iverify/backoffice-db';
import {
  canMoveBack,
  isBlankText,
  missingReportFields,
  missingResearchFields,
  MOVES_BACK_TO,
  PERMISSION_TO_MOVE_BACK_FROM,
  statusLabel,
} from './story-workflow';

describe('story workflow', () => {
  it("has the statuses in the order of a story's life, with final approval before publishing", () => {
    expect([...STORY_STATUSES]).toEqual([
      'pending',
      'in_progress',
      'ready_for_review',
      'final_approval',
      'published',
      'unpublished',
    ]);
  });

  describe('moving back', () => {
    it('lists only earlier statuses as targets', () => {
      for (const from of STORY_STATUSES) {
        for (const to of MOVES_BACK_TO[from]) {
          expect(STORY_STATUSES.indexOf(to)).toBeLessThan(
            STORY_STATUSES.indexOf(from),
          );
          // and never to Published or Unpublished: those come from publishing
          expect(['published', 'unpublished']).not.toContain(to);
        }
      }
    });

    it.each([
      ['in_progress', 'pending'],
      ['ready_for_review', 'in_progress'],
      ['final_approval', 'ready_for_review'],
      ['final_approval', 'in_progress'],
      ['unpublished', 'pending'],
      ['unpublished', 'in_progress'],
      ['unpublished', 'ready_for_review'],
      ['unpublished', 'final_approval'],
    ])('allows %s back to %s', (from, to) => {
      expect(canMoveBack(from as StoryStatus, to as StoryStatus)).toBe(true);
    });

    it.each([
      ['pending', 'pending'],
      ['ready_for_review', 'pending'],
      ['ready_for_review', 'final_approval'],
      ['in_progress', 'ready_for_review'],
      ['published', 'final_approval'],
      ['published', 'unpublished'],
      ['unpublished', 'published'],
    ])('does not allow %s to %s', (from, to) => {
      expect(canMoveBack(from as StoryStatus, to as StoryStatus)).toBe(false);
    });

    it('names a permission for every status a story can be moved back from, and only real permissions', () => {
      for (const from of STORY_STATUSES) {
        if (MOVES_BACK_TO[from].length) {
          expect(PERMISSIONS).toContain(PERMISSION_TO_MOVE_BACK_FROM[from]);
        }
      }
    });
  });

  describe('the research a report needs', () => {
    it('is empty when the methodology and the research notes are written', () => {
      expect(
        missingResearchFields({
          methodology: '<p>Checked three sources</p>',
          researchNotes: 'Notes',
        }),
      ).toEqual([]);
    });

    it('names each one that is missing, the methodology first', () => {
      expect(
        missingResearchFields({ methodology: '', researchNotes: '' }),
      ).toEqual(['methodology', 'research notes']);
      expect(
        missingResearchFields({ methodology: 'How', researchNotes: ' ' }),
      ).toEqual(['research notes']);
    });

    it('counts what the editor leaves behind as empty: an empty paragraph, line breaks and spaces', () => {
      for (const blank of [
        '',
        '   ',
        '<p></p>',
        '<p><br></p>',
        '<p>&nbsp;</p>',
        '<p> </p><p>\u00a0</p>',
        '<p>&#xA0;</p>',
        '<p>&ensp;&emsp;</p>',
        '<p>\u200b</p>',
        null,
        undefined,
      ]) {
        expect(isBlankText(blank)).toBe(true);
      }
      expect(isBlankText('<p>a</p>')).toBe(false);
      expect(isBlankText('0')).toBe(false);
    });
  });

  describe('missingReportFields', () => {
    const complete = {
      title: 'A title',
      claim: 'A claim',
      subtitle: 'A summary',
      ratingJustification: 'Because',
    };

    it('is empty for a complete story, with or without a category (it is optional)', () => {
      expect(missingReportFields(complete)).toEqual([]);
      expect(
        missingReportFields({ ...complete, categoryId: null } as never),
      ).toEqual([]);
    });

    it('names each missing field, title first', () => {
      expect(
        missingReportFields({
          title: ' ',
          claim: '',
          subtitle: ' ',
          ratingJustification: '  ',
        }),
      ).toEqual(['title', 'claim', 'summary', 'rating justification']);
      expect(missingReportFields({ ...complete, claim: '' })).toEqual([
        'claim',
      ]);
      expect(
        missingReportFields({
          ...complete,
          claim: '<p></p>',
          subtitle: '<p>&nbsp;</p>',
          ratingJustification: '<p><br></p>',
        }),
      ).toEqual(['claim', 'summary', 'rating justification']);
    });
  });

  it('writes a status for people', () => {
    expect(statusLabel('ready_for_review')).toBe('ready for review');
    expect(statusLabel('final_approval')).toBe('final approval');
  });
});
