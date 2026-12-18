import { solidPng } from '../media/image-info';
import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import {
  Intake,
  IntakeChecklistResult,
  Story,
  StoryReviewCheck,
} from '@iverify/backoffice-db';
import { cleanTags, StoriesService } from './stories.service';
import { toHistoryEntry } from './story-history';

const STORY = '11111111-1111-4111-8111-111111111111';
const PROPOSED = '55555555-5555-4555-8555-555555555555';
const CATEGORY = '99999999-9999-4999-8999-999999999999';
const OTHER_CATEGORY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MAIN_INTAKE = '66666666-6666-4666-8666-666666666666';
const OTHER_INTAKE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const story = (overrides: Partial<Story> = {}): Story =>
  ({
    id: '11111111-1111-4111-8111-111111111111',
    storyId: 'STORY-2026-001',
    title: 'A claim',
    description: '',
    status: 'in_progress',
    assigneeId: null,
    researchNotes: '',
    claim: '',
    subtitle: '',
    ratingJustification: '',
    evidenceAndReferences: '',
    tags: [],
    flags: [],
    verdictId: null,
    proposedVerdictId: null,
    categoryId: CATEGORY,
    version: 3,
    submittedAt: null,
    archivedAt: null,
    archivedByName: null,
    ...overrides,
  }) as Story;

const by: Caller = {
  user: {
    id: 'sup-1',
    email: 'sup@example.org',
    name: 'Supervisor',
    roleId: 'r1',
    roleName: 'Supervisor',
    permissions: ['story.view_all'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

/** A caller holding the given permissions. */
const caller = (...permissions: string[]): Caller => ({
  ...by,
  user: { ...by.user, permissions: permissions as never },
});

const writer = (overrides: object = {}) => ({
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Fiona',
  isActive: true,
  role: { name: 'Fact-Checker', permissions: ['story.view', 'story.edit'] },
  ...overrides,
});

const criterion = (
  id: string,
  text: string,
  over: { required?: boolean; flag?: string | null } = {},
) => ({
  criterion: { id, required: true, flag: null, ...over },
  text,
});

describe('cleanTags', () => {
  it('lower-cases, trims and drops empty and repeated tags', () => {
    expect(cleanTags([' Health ', 'health', '', 'Vaccines', '  '])).toEqual([
      'health',
      'vaccines',
    ]);
  });
});

describe('StoriesService', () => {
  let stored: Story | null;
  let updateQuery: Record<string, jest.Mock>;
  let listQuery: Record<string, jest.Mock>;
  let manager: Record<string, jest.Mock>;
  let repo: Record<string, jest.Mock | object>;
  let intakes: Record<string, jest.Mock>;
  let criteria: { list: jest.Mock };
  let verdicts: { get: jest.Mock };
  let categories: { get: jest.Mock };
  let users: Record<string, jest.Mock>;
  let counters: { next: jest.Mock };
  let audit: { record: jest.Mock; forEntity: jest.Mock };
  let inbox: { notify: jest.Mock };
  let storage: {
    isConfigured: jest.Mock;
    put: jest.Mock;
    get: jest.Mock;
    delete: jest.Mock;
  };
  let service: StoriesService;

  const changeData = () => updateQuery.set.mock.calls[0][0];
  const action = (n = 0) => audit.record.mock.calls[n][0];
  /**
   * The timeline the audit events written by the call would give: this proves that they carry
   * everything a story's history needs, since the history is read from them.
   */
  const history = () =>
    audit.record.mock.calls
      .map(([input]) =>
        toHistoryEntry({
          id: 'event',
          occurredAt: new Date('2026-10-14T10:00:00Z'),
          actorName: 'Supervisor',
          reason: null,
          ...input,
        } as never),
      )
      .filter((entry) => entry !== null);

  beforeEach(() => {
    stored = story();
    updateQuery = {};
    for (const name of ['update', 'set', 'where', 'andWhere']) {
      updateQuery[name] = jest.fn(() => updateQuery);
    }
    updateQuery.execute = jest.fn().mockResolvedValue({ affected: 1 });

    manager = {
      create: jest.fn((_e: unknown, data: object) => data),
      save: jest.fn((data: object) =>
        Promise.resolve({
          id: '77777777-7777-4777-8777-777777777777',
          ...data,
        }),
      ),
      insert: jest.fn(),
      delete: jest.fn().mockResolvedValue(undefined),
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => ({
        ...updateQuery,
        insert: jest.fn().mockReturnThis(),
        into: jest.fn().mockReturnThis(),
        values: jest.fn().mockReturnThis(),
        orUpdate: jest.fn().mockReturnThis(),
        execute: updateQuery.execute,
        update: updateQuery.update,
      })),
    };
    listQuery = {};
    for (const name of [
      'where',
      'andWhere',
      'orderBy',
      'addOrderBy',
      'take',
      'skip',
    ]) {
      listQuery[name] = jest.fn(() => listQuery);
    }
    listQuery.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
    repo = {
      findOne: jest.fn(() => Promise.resolve(stored)),
      createQueryBuilder: jest.fn(() => listQuery),
      manager: {
        ...manager,
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    (repo.manager as Record<string, jest.Mock>).find = manager.find;
    intakes = {
      get: jest.fn((id: string) =>
        Promise.resolve(
          id === OTHER_INTAKE
            ? ({
                id: OTHER_INTAKE,
                intakeId: 'INTAKE-2026-0002',
                state: 'new',
                description: 'Same link, other sender',
              } as Intake)
            : ({
                id: MAIN_INTAKE,
                intakeId: 'INTAKE-2026-0001',
                state: 'new',
                description: 'Is this true?',
                normalisedUrl: 'example.com/a',
              } as Intake),
        ),
      ),
      admitInto: jest.fn().mockResolvedValue(undefined),
      forStory: jest.fn().mockResolvedValue([]),
    };
    criteria = {
      list: jest
        .fn()
        .mockResolvedValue([
          criterion('c1', 'Public interest?'),
          criterion('c2', 'Verifiable?'),
        ]),
    };
    verdicts = {
      get: jest.fn((id: string) =>
        Promise.resolve({
          verdict: { id },
          name:
            id === '44444444-4444-4444-8444-444444444444' ? 'True' : 'False',
        }),
      ),
    };
    categories = {
      get: jest.fn((id: string) => {
        if (id !== CATEGORY && id !== OTHER_CATEGORY) {
          return Promise.reject(new NotFoundException('Category not found'));
        }
        return Promise.resolve({
          category: { id },
          name: id === CATEGORY ? 'Health' : 'Elections',
        });
      }),
    };
    users = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue(writer()),
      findByIds: jest.fn().mockResolvedValue([]),
    };
    counters = { next: jest.fn().mockResolvedValue(31) };
    audit = { record: jest.fn(), forEntity: jest.fn().mockResolvedValue([]) };
    storage = {
      isConfigured: jest.fn().mockReturnValue(true),
      put: jest.fn(),
      get: jest.fn().mockResolvedValue(null),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    inbox = { notify: jest.fn().mockResolvedValue(undefined) };
    service = new StoriesService(
      repo as never,
      intakes as never,
      criteria as never,
      verdicts as never,
      categories as never,
      users as never,
      counters as never,
      audit as never,
      storage as never,
      inbox as never,
    );
  });

  describe('admit', () => {
    // Most of these tests are not about the checklist: with both items optional, they need not send it
    beforeEach(() => {
      criteria.list.mockResolvedValue([
        criterion('c1', 'Public interest?', { required: false }),
        criterion('c2', 'Verifiable?', { required: false }),
      ]);
    });

    it('creates a Pending story with the next Story ID, takes only the intake and records the checklist', async () => {
      await service.admit(
        'INTAKE-2026-0001',
        {
          title: '  Vaccine claim ',
          checklist: [{ criterionId: 'c2', checked: true }],
        },
        by,
      );

      const year = new Date().getUTCFullYear();
      expect(counters.next).toHaveBeenCalledWith(`story-${year}`, manager);
      expect(manager.create).toHaveBeenCalledWith(Story, {
        storyId: `STORY-${year}-031`,
        title: 'Vaccine claim',
        description: 'Is this true?',
        status: 'pending',
        flags: [],
      });
      const [taken, storyId, , usedManager] = intakes.admitInto.mock.calls[0];
      expect(taken.map((i: Intake) => i.id)).toEqual([MAIN_INTAKE]);
      expect(storyId).toBe('77777777-7777-4777-8777-777777777777');
      expect(usedManager).toBe(manager);
      expect(manager.insert).toHaveBeenCalledWith(IntakeChecklistResult, [
        {
          intakeId: MAIN_INTAKE,
          position: 0,
          criterionId: 'c1',
          text: 'Public interest?',
          checked: false,
        },
        {
          intakeId: MAIN_INTAKE,
          position: 1,
          criterionId: 'c2',
          text: 'Verifiable?',
          checked: true,
        },
      ]);
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'admitted',
          fromStatus: null,
          toStatus: 'pending',
          byName: 'Supervisor',
          details: {
            intakes: ['INTAKE-2026-0001'],
            checklist: '1 of 2 ticked',
          },
        }),
      ]);
      expect(action(0)).toMatchObject({
        action: 'story.admitted',
        changes: {
          intake: 'INTAKE-2026-0001',
          attachedIntakes: [],
          checklist: '1 of 2 ticked',
        },
      });
      expect(action(1)).toMatchObject({
        action: 'intake.admitted',
        entityId: MAIN_INTAKE,
      });
    });

    it('takes in the other intakes the supervisor picked, once each, and nothing else', async () => {
      await service.admit(
        'INTAKE-2026-0001',
        {
          title: 't',
          additionalIntakeIds: [OTHER_INTAKE, OTHER_INTAKE, MAIN_INTAKE],
        },
        by,
      );
      const taken = intakes.admitInto.mock.calls[0][0] as Intake[];
      expect(taken.map((i) => i.id)).toEqual([MAIN_INTAKE, OTHER_INTAKE]);
      expect(history()[0].details.intakes).toEqual([
        'INTAKE-2026-0001',
        'INTAKE-2026-0002',
      ]);
      expect(action(0).changes.attachedIntakes).toEqual(['INTAKE-2026-0002']);
      expect(action(1)).toMatchObject({ entityId: MAIN_INTAKE });
      expect(action(2)).toMatchObject({ entityId: OTHER_INTAKE });
    });

    it('refuses to attach an intake that has been decided, and creates nothing', async () => {
      intakes.get.mockImplementation((id: string) =>
        Promise.resolve(
          id === OTHER_INTAKE
            ? { id, intakeId: 'INTAKE-2026-0002', state: 'rejected' }
            : {
                id,
                intakeId: 'INTAKE-2026-0001',
                state: 'new',
                description: '',
              },
        ),
      );
      await expect(
        service.admit(
          'x',
          { title: 't', additionalIntakeIds: [OTHER_INTAKE] },
          by,
        ),
      ).rejects.toThrow(/INTAKE-2026-0002 has already been rejected/);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('does not insist that every checklist item is ticked: the frontend does', async () => {
      await service.admit('x', { title: 't' }, by);
      const rows = manager.insert.mock.calls.filter(
        (call) => call[0] === IntakeChecklistResult,
      )[0][1];
      expect(rows.map((r: { checked: boolean }) => r.checked)).toEqual([
        false,
        false,
      ]);
    });

    describe('required and optional items of the checklist', () => {
      const items = () => [
        criterion('c1', 'Public interest?'),
        criterion('c2', 'Fact, not opinion?'),
        criterion('c3', 'Could it cause a backlash?', {
          required: false,
          flag: 'sensitive',
        }),
        criterion('c4', 'Signs of manipulation?', {
          required: false,
          flag: 'manipulation',
        }),
      ];
      const tick = (...ids: string[]) =>
        ids.map((criterionId) => ({ criterionId, checked: true }));

      beforeEach(() => {
        criteria.list.mockResolvedValue(items());
      });

      it('admits once every required item is ticked, with the optional ones left unticked and no flag', async () => {
        await service.admit(
          'INTAKE-2026-0001',
          { title: 't', checklist: tick('c1', 'c2') },
          by,
        );
        expect(manager.create.mock.calls[0][1].flags).toEqual([]);
        expect(action(0).changes).not.toHaveProperty('flags');
        expect(
          manager.insert.mock.calls[0][1].map(
            (l: { checked: boolean }) => l.checked,
          ),
        ).toEqual([true, true, false, false]);
      });

      it('refuses, in the API too, while a required item is not ticked, and creates nothing', async () => {
        await expect(
          service.admit(
            'INTAKE-2026-0001',
            { title: 't', checklist: tick('c1', 'c3', 'c4') },
            by,
          ),
        ).rejects.toThrow(
          'Tick every required item of the intake checklist before admitting (1 left)',
        );
        await expect(
          service.admit('INTAKE-2026-0001', { title: 't' }, by),
        ).rejects.toThrow(/\(2 left\)/);
        // an item sent as not ticked is not ticked
        await expect(
          service.admit(
            'INTAKE-2026-0001',
            {
              title: 't',
              checklist: [
                { criterionId: 'c1', checked: true },
                { criterionId: 'c2', checked: false },
              ],
            },
            by,
          ),
        ).rejects.toThrow(/\(1 left\)/);
        expect(manager.create).not.toHaveBeenCalled();
        expect(intakes.admitInto).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
      });

      it('tells the reviewers who may handle sensitive stories when one is admitted, and nobody for another', async () => {
        const person = (id: string, permissions: string[]) => ({
          id,
          name: id,
          isActive: true,
          role: { name: 'Role', permissions },
        });
        users.findAll.mockResolvedValue([
          person('ed-plain', ['story.review']),
          person('ed-senior', ['story.review', 'story.handle_sensitive']),
        ]);
        // the story as it is read back after it was made
        stored = story({ flags: ['sensitive'] });
        await service.admit(
          'INTAKE-2026-0001',
          { title: 't', checklist: tick('c1', 'c2', 'c3') },
          by,
        );
        expect(inbox.notify).toHaveBeenCalledWith(
          ['ed-senior'],
          'story_sensitive',
          expect.objectContaining({ storyNumber: 'STORY-2026-001' }),
        );

        inbox.notify.mockClear();
        stored = story({ flags: [] });
        await service.admit(
          'INTAKE-2026-0001',
          { title: 't', checklist: tick('c1', 'c2') },
          by,
        );
        expect(inbox.notify).not.toHaveBeenCalled();
      });

      it('gives the story the flags of the optional items that were ticked, and says so in the history', async () => {
        await service.admit(
          'INTAKE-2026-0001',
          { title: 't', checklist: tick('c1', 'c2', 'c4', 'c3') },
          by,
        );
        // in the order the flags are defined, not the order they were ticked
        expect(manager.create.mock.calls[0][1].flags).toEqual([
          'sensitive',
          'manipulation',
        ]);
        expect(action(0).changes).toMatchObject({
          flags: ['sensitive', 'manipulation'],
        });
      });

      it('gives only the flag of the optional item that was ticked', async () => {
        await service.admit(
          'INTAKE-2026-0001',
          { title: 't', checklist: tick('c1', 'c2', 'c4') },
          by,
        );
        expect(manager.create.mock.calls[0][1].flags).toEqual(['manipulation']);
      });

      it('does not flag for a required item that carries a flag from before it was made required', async () => {
        criteria.list.mockResolvedValue([
          criterion('c1', 'Public interest?', {
            required: true,
            flag: 'sensitive',
          }),
        ]);
        await service.admit(
          'INTAKE-2026-0001',
          { title: 't', checklist: tick('c1') },
          by,
        );
        expect(manager.create.mock.calls[0][1].flags).toEqual([]);
      });

      it('still refuses a tick for an item that is not in the checklist', async () => {
        await expect(
          service.admit(
            'INTAKE-2026-0001',
            { title: 't', checklist: tick('c1', 'c2', 'zzz') },
            by,
          ),
        ).rejects.toThrow(/not in this checklist/);
      });
    });

    it('admits when no checklist is configured', async () => {
      criteria.list.mockResolvedValue([]);
      await expect(
        service.admit('x', { title: 't' }, by),
      ).resolves.toBeDefined();
    });

    it('refuses more than 50 attached intakes', async () => {
      const ids = Array.from({ length: 51 }, (_, i) => `id-${i}`);
      await expect(
        service.admit('x', { title: 't', additionalIntakeIds: ids }, by),
      ).rejects.toThrow(/At most 50 more intakes/);
    });

    it('uses the description sent instead of the intake text', async () => {
      await service.admit(
        'x',
        { title: 't', description: ' Edited claim ' },
        by,
      );
      expect(manager.create.mock.calls[0][1].description).toBe('Edited claim');
    });

    it('refuses an intake that has been decided, and a missing title', async () => {
      intakes.get.mockResolvedValue({
        intakeId: 'INTAKE-2026-0001',
        state: 'rejected',
      });
      await expect(service.admit('x', { title: 't' }, by)).rejects.toThrow(
        /already been rejected/,
      );
      intakes.get.mockResolvedValue({ state: 'new', description: '' });
      await expect(service.admit('x', { title: '   ' }, by)).rejects.toThrow(
        /title is required/,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses checklist items that are unknown or repeated', async () => {
      await expect(
        service.admit(
          'x',
          { title: 't', checklist: [{ criterionId: 'nope', checked: true }] },
          by,
        ),
      ).rejects.toThrow(/not in this checklist/);
      await expect(
        service.admit(
          'x',
          {
            title: 't',
            checklist: [
              { criterionId: 'c1', checked: true },
              { criterionId: 'c1', checked: false },
            ],
          },
          by,
        ),
      ).rejects.toThrow(/more than once/);
    });
  });

  describe('list', () => {
    it('shows live stories by default and archived ones when asked', async () => {
      await service.list({});
      expect(listQuery.where).toHaveBeenLastCalledWith(
        'story.archivedAt IS NULL',
      );
      await service.list({ archived: true });
      expect(listQuery.where).toHaveBeenLastCalledWith(
        'story.archivedAt IS NOT NULL',
      );
    });

    it('filters, and escapes search characters that mean something to LIKE', async () => {
      await service.list(
        { status: 'pending', tag: ' Health ', search: '50%' },
        { limit: 5, offset: 10 },
      );
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'story.status = :status',
        { status: 'pending' },
      );
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        ':tag = ANY(story.tags)',
        { tag: 'health' },
      );
      expect(listQuery.andWhere.mock.calls.at(-1)[1]).toEqual({
        search: '%50\\%%',
      });
      expect(listQuery.take).toHaveBeenCalledWith(5);
      expect(listQuery.skip).toHaveBeenCalledWith(10);
    });
  });

  describe('list by status', () => {
    it('lists a story taken off the website under final approval', async () => {
      await service.list({ status: 'final_approval' });
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'story.status IN (:...statuses)',
        { statuses: ['final_approval', 'unpublished'] },
      );
    });
  });

  describe('stories that are not yours', () => {
    const own = caller('story.view', 'story.edit');

    it('lists only the stories assigned to a person without story.view_all', async () => {
      await service.list({ status: 'pending' }, undefined, own.user);
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'story.assigneeId = :assigneeId',
        { assigneeId: own.user.id },
      );
    });

    it('lists all of them for someone with story.view_all', async () => {
      await service.list({}, undefined, caller('story.view_all').user);
      expect(listQuery.andWhere).not.toHaveBeenCalledWith(
        'story.assigneeId = :assigneeId',
        expect.anything(),
      );
    });

    it('says a story assigned to someone else is not found, to read it or to edit it', async () => {
      stored = story({ assigneeId: 'someone-else' });
      await expect(service.get(STORY, own.user)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(service.history(STORY, own.user)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(
        service.update(STORY, { title: 'Changed' }, own),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.submitForReview(STORY, own)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('shows a story assigned to the person', async () => {
      stored = story({ assigneeId: own.user.id });
      await expect(service.get(STORY, own.user)).resolves.toBeDefined();
    });
  });

  describe('list by period', () => {
    it('filters by when the story was created, both ends inclusive', async () => {
      const from = new Date('2026-06-01T00:00:00Z');
      const to = new Date('2026-06-30T23:59:59Z');
      await service.list({ from, to });
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'story.createdAt >= :from',
        { from },
      );
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'story.createdAt <= :to',
        { to },
      );
    });
  });

  describe('list by period among the published', () => {
    it('uses when the story went on the website, not when it was made', async () => {
      const from = new Date('2026-06-01T00:00:00Z');
      const to = new Date('2026-06-30T23:59:59Z');
      await service.list({ status: 'published', from, to });
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('pub."publishedAt" >= :from'),
        { from },
      );
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('pub."publishedAt" <= :to'),
        { to },
      );
      expect(listQuery.andWhere).not.toHaveBeenCalledWith(
        'story.createdAt >= :from',
        expect.anything(),
      );
    });
  });

  describe('list by category', () => {
    it('filters by category', async () => {
      await service.list({ categoryId: CATEGORY });
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        'story.categoryId = :categoryId',
        { categoryId: CATEGORY },
      );
    });
  });

  describe('list by flag', () => {
    it('filters by a flag the story carries', async () => {
      await service.list({ flag: 'sensitive' });
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        ':flag = ANY(story.flags)',
        { flag: 'sensitive' },
      );
    });
  });

  describe('list by tipline', () => {
    it('filters by the channel of the intakes the story was made from, in any case', async () => {
      await service.list({ channel: ' WhatsApp ' });
      expect(listQuery.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('FROM intakes i WHERE i."storyId" = story.id'),
        { channel: 'whatsapp' },
      );
    });

    it('does not filter when the channel is blank', async () => {
      listQuery.andWhere.mockClear();
      await service.list({ channel: '  ' });
      expect(listQuery.andWhere).not.toHaveBeenCalledWith(
        expect.stringContaining('intakes'),
        expect.anything(),
      );
    });
  });

  describe('get', () => {
    it('finds by database ID or by Story ID in any case', async () => {
      await service.get('0b0e2e6e-0000-4000-8000-000000000000');
      expect(repo.findOne).toHaveBeenLastCalledWith({
        where: { id: '0b0e2e6e-0000-4000-8000-000000000000' },
      });
      await service.get(' story-2026-031 ');
      expect(repo.findOne).toHaveBeenLastCalledWith({
        where: { storyId: 'STORY-2026-031' },
      });
    });

    it('says when there is none', async () => {
      stored = null;
      await expect(service.get('x')).rejects.toThrow(NotFoundException);
    });

    it('treats an ID that is neither a UUID nor a Story ID as not found, without asking the database', async () => {
      (repo.findOne as jest.Mock).mockClear();
      await expect(service.get('abc')).rejects.toThrow(NotFoundException);
      await expect(service.get('')).rejects.toThrow(NotFoundException);
      expect(repo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('assign', () => {
    it('moves a Pending story to In Progress and records who and the status change', async () => {
      stored = story({ status: 'pending' });
      await service.assign(
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
        by,
      );

      expect(changeData()).toMatchObject({
        assigneeId: '22222222-2222-4222-8222-222222222222',
        status: 'in_progress',
      });
      expect(action()).toMatchObject({
        action: 'story.assigned',
        changes: {
          assignee: [null, 'Fiona'],
          status: ['pending', 'in_progress'],
        },
      });
    });

    it('keeps the status when a story already in progress is given to someone else', async () => {
      stored = story({
        status: 'ready_for_review',
        assigneeId: '33333333-3333-4333-8333-333333333333',
      });
      users.findById.mockImplementation((id: string) =>
        Promise.resolve(
          id === '33333333-3333-4333-8333-333333333333'
            ? writer({
                id: '33333333-3333-4333-8333-333333333333',
                name: 'Old',
              })
            : writer(),
        ),
      );
      await service.assign(
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
        by,
      );
      expect(changeData().status).toBe('ready_for_review');
      expect(action().changes.assignee).toEqual(['Old', 'Fiona']);
      expect(action().changes.status).toBe('ready_for_review');
    });

    it('does nothing when the story already belongs to that user', async () => {
      stored = story({ assigneeId: '22222222-2222-4222-8222-222222222222' });
      await service.assign(
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
        by,
      );
      expect(updateQuery.execute).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says the user is not found for something that is not a user ID', async () => {
      await expect(service.assign(STORY, 'not-a-uuid', by)).rejects.toThrow(
        /User not found/,
      );
      expect(users.findById).not.toHaveBeenCalled();
    });

    it('refuses users who cannot work on stories, inactive users and unknown ones', async () => {
      users.findById.mockResolvedValue(
        writer({ role: { name: 'Auditor', permissions: ['story.view'] } }),
      );
      await expect(
        service.assign(
          '11111111-1111-4111-8111-111111111111',
          '22222222-2222-4222-8222-222222222222',
          by,
        ),
      ).rejects.toThrow(/cannot work on stories/);
      users.findById.mockResolvedValue(writer({ isActive: false }));
      await expect(
        service.assign(
          '11111111-1111-4111-8111-111111111111',
          '22222222-2222-4222-8222-222222222222',
          by,
        ),
      ).rejects.toThrow(/not an active user/);
      users.findById.mockResolvedValue(null);
      await expect(
        service.assign(
          '11111111-1111-4111-8111-111111111111',
          '22222222-2222-4222-8222-222222222222',
          by,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it.each([
      ['archived', { archivedAt: new Date() }, /archived/],
      ['published', { status: 'published' }, /published and cannot be changed/],
    ])('refuses a story that is %s', async (_name, overrides, message) => {
      stored = story(overrides);
      await expect(
        service.assign(
          '11111111-1111-4111-8111-111111111111',
          '22222222-2222-4222-8222-222222222222',
          by,
        ),
      ).rejects.toThrow(message);
    });
  });

  describe('assign history', () => {
    it('writes the assignment to the story history', async () => {
      stored = story({ status: 'pending' });
      await service.assign(STORY, '22222222-2222-4222-8222-222222222222', by);
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'advanced',
          fromStatus: 'pending',
          toStatus: 'in_progress',
          details: { assignee: [null, 'Fiona'] },
        }),
      ]);
    });

    it('records giving it to someone else as a reassignment, with no change of status', async () => {
      stored = story({
        status: 'ready_for_review',
        assigneeId: '33333333-3333-4333-8333-333333333333',
      });
      users.findById.mockImplementation((id: string) =>
        Promise.resolve(
          id === '33333333-3333-4333-8333-333333333333'
            ? writer({ id, name: 'Old' })
            : writer(),
        ),
      );
      await service.assign(STORY, '22222222-2222-4222-8222-222222222222', by);
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'reassigned',
          fromStatus: 'ready_for_review',
          toStatus: 'ready_for_review',
          details: { assignee: ['Old', 'Fiona'] },
        }),
      ]);
    });
  });

  describe('update', () => {
    it('saves only what differs and says which texts changed without copying them', async () => {
      stored = story({ title: 'Old title', claim: 'Same', tags: ['a'] });
      await service.update(
        '11111111-1111-4111-8111-111111111111',
        {
          title: ' New title ',
          claim: 'Same',
          ratingJustification: ' Because ',
          tags: ['A', 'B', 'b'],
          baseVersion: 3,
        },
        by,
      );

      expect(changeData()).toMatchObject({
        title: 'New title',
        ratingJustification: 'Because',
        tags: ['a', 'b'],
      });
      expect(changeData().claim).toBeUndefined();
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'version = :baseVersion',
        { baseVersion: 3 },
      );
      expect(action().changes).toEqual({
        storyId: 'STORY-2026-001',
        title: ['Old title', 'New title'],
        fields: ['ratingJustification'],
        tags: [['a'], ['a', 'b']],
      });
    });

    it('saves the proposed verdict and records its name before and after', async () => {
      stored = story({ proposedVerdictId: PROPOSED });
      await service.update(
        '11111111-1111-4111-8111-111111111111',
        {
          proposedVerdictId: '44444444-4444-4444-8444-444444444444',
          baseVersion: 3,
        },
        by,
      );
      expect(changeData().proposedVerdictId).toBe(
        '44444444-4444-4444-8444-444444444444',
      );
      expect(action().changes).toEqual({
        storyId: 'STORY-2026-001',
        proposedVerdict: ['False', 'True'],
      });
    });

    it('takes the proposed verdict off with null, and ignores the same one or an unknown one', async () => {
      stored = story({ proposedVerdictId: PROPOSED });
      await service.update(
        '11111111-1111-4111-8111-111111111111',
        { proposedVerdictId: null, baseVersion: 3 },
        by,
      );
      expect(changeData().proposedVerdictId).toBeNull();

      updateQuery.set.mockClear();
      await service.update(
        '11111111-1111-4111-8111-111111111111',
        { proposedVerdictId: PROPOSED, baseVersion: 3 },
        by,
      );
      expect(updateQuery.set).not.toHaveBeenCalled();

      verdicts.get.mockRejectedValue(
        new NotFoundException('Verdict not found'),
      );
      await expect(
        service.update(
          '11111111-1111-4111-8111-111111111111',
          { proposedVerdictId: '44444444-4444-4444-8444-444444444444' },
          by,
        ),
      ).rejects.toThrow(/Verdict not found/);
    });

    it('keeps the methodology and the alt text of the picture, and records them among the changed texts', async () => {
      await service.update(
        '11111111-1111-4111-8111-111111111111',
        {
          methodology: ' Reverse image search ',
          imageAltText: ' A flooded street ',
          baseVersion: 3,
        },
        by,
      );
      expect(changeData()).toMatchObject({
        methodology: 'Reverse image search',
        imageAltText: 'A flooded street',
      });
      expect(action().changes.fields).toEqual(['methodology', 'imageAltText']);
    });

    it('refuses to save over a newer version, even when nothing else would change', async () => {
      await expect(
        service.update(
          '11111111-1111-4111-8111-111111111111',
          { title: 'A claim', baseVersion: 2 },
          by,
        ),
      ).rejects.toThrow(/Someone else has changed this story/);
    });

    it('reports a clash that happens between reading and saving', async () => {
      updateQuery.execute.mockResolvedValue({ affected: 0 });
      await expect(
        service.update(
          '11111111-1111-4111-8111-111111111111',
          { title: 'Another', baseVersion: 3 },
          by,
        ),
      ).rejects.toThrow(/at the same time/);
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('does nothing when nothing differs', async () => {
      await service.update(
        '11111111-1111-4111-8111-111111111111',
        { title: 'A claim', tags: [] },
        by,
      );
      expect(updateQuery.execute).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('files the story under a category and records the names', async () => {
      stored = story({ categoryId: null });
      await service.update(STORY, { categoryId: CATEGORY }, by);
      expect(changeData().categoryId).toBe(CATEGORY);
      expect(action().changes.category).toEqual([null, 'Health']);
    });

    it('changes and clears the category', async () => {
      await service.update(STORY, { categoryId: OTHER_CATEGORY }, by);
      expect(action().changes.category).toEqual(['Health', 'Elections']);

      updateQuery.set.mockClear();
      audit.record.mockClear();
      await service.update(STORY, { categoryId: null }, by);
      expect(changeData().categoryId).toBeNull();
      expect(action().changes.category).toEqual(['Health', null]);
    });

    it('refuses a category that does not exist, and does nothing for the same one', async () => {
      await expect(
        service.update(
          STORY,
          { categoryId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' },
          by,
        ),
      ).rejects.toThrow(/Category not found/);

      updateQuery.execute.mockClear();
      await service.update(STORY, { categoryId: CATEGORY }, by);
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('refuses an empty title, long texts and too many tags', async () => {
      await expect(
        service.update(
          '11111111-1111-4111-8111-111111111111',
          { title: ' ' },
          by,
        ),
      ).rejects.toThrow(/title is required/);
      await expect(
        service.update(
          '11111111-1111-4111-8111-111111111111',
          { claim: 'x'.repeat(50001) },
          by,
        ),
      ).rejects.toThrow(/at most 50000/);
      await expect(
        service.update(
          '11111111-1111-4111-8111-111111111111',
          { tags: Array.from({ length: 21 }, (_, i) => `t${i}`) },
          by,
        ),
      ).rejects.toThrow(/At most 20 tags/);
      await expect(
        service.update(
          '11111111-1111-4111-8111-111111111111',
          { tags: ['x'.repeat(51)] },
          by,
        ),
      ).rejects.toThrow(/tag must be at most 50/);
    });
  });

  describe('notifications', () => {
    const FIONA = '22222222-2222-4222-8222-222222222222';
    const person = (id: string, permissions: string[], over: object = {}) => ({
      id,
      name: id,
      isActive: true,
      role: { name: 'Role', permissions },
      ...over,
    });

    it('tells the person a story is given to, and nobody when they gave it to themselves', async () => {
      stored = story({ status: 'pending' });
      await service.assign(STORY, FIONA, by);
      expect(inbox.notify).toHaveBeenCalledWith([FIONA], 'story_assigned', {
        storyNumber: 'STORY-2026-001',
        storyTitle: 'A claim',
        byName: 'Supervisor',
      });

      inbox.notify.mockClear();
      stored = story({ status: 'pending' });
      const herself = { ...by, user: { ...by.user, id: FIONA } };
      await service.assign(STORY, FIONA, herself);
      expect(inbox.notify).toHaveBeenCalledWith(
        [],
        'story_assigned',
        expect.anything(),
      );
    });

    it('tells the active reviewers, not the person who submitted, when a story is ready for review', async () => {
      users.findAll.mockResolvedValue([
        person('sup-1', ['story.review']),
        person('ed-1', ['story.review']),
        person('ed-off', ['story.review'], { isActive: false }),
        person('fc-1', ['story.edit']),
      ]);
      stored = story({
        methodology: '<p>How</p>',
        researchNotes: '<p>What</p>',
        claim: 'The claim',
        subtitle: 'The summary',
        ratingJustification: 'Because',
        proposedVerdictId: PROPOSED,
      });
      await service.submitForReview(STORY, by);
      expect(inbox.notify).toHaveBeenCalledWith(
        ['ed-1'],
        'story_ready_for_review',
        expect.objectContaining({ storyNumber: 'STORY-2026-001' }),
      );
    });

    it('tells the people who can publish when the review is passed', async () => {
      users.findAll.mockResolvedValue([
        person('sup-1', ['story.publish']),
        person('sup-2', ['story.publish']),
        person('ed-1', ['story.review']),
      ]);
      stored = story({
        status: 'ready_for_review',
        claim: 'The claim',
        subtitle: 'The summary',
        ratingJustification: 'Because',
        verdictId: 'v1',
      });
      manager.find.mockResolvedValue([
        { criterionId: 'c1', checked: true },
        { criterionId: 'c2', checked: true },
      ]);
      await service.approveReview(STORY, by);
      expect(inbox.notify).toHaveBeenCalledWith(
        ['sup-2'],
        'story_final_approval',
        expect.anything(),
      );
    });

    it('tells the assignee why a story came back, and not when they did it themselves', async () => {
      stored = story({ status: 'ready_for_review', assigneeId: FIONA });
      await service.moveBack(
        STORY,
        'in_progress',
        ' Needs sources ',
        caller('story.review'),
      );
      expect(inbox.notify).toHaveBeenCalledWith([FIONA], 'story_returned', {
        storyNumber: 'STORY-2026-001',
        storyTitle: 'A claim',
        byName: 'Supervisor',
        remark: 'Needs sources',
        toStatus: 'in_progress',
      });

      inbox.notify.mockClear();
      stored = story({ status: 'ready_for_review', assigneeId: 'sup-1' });
      await service.moveBack(
        STORY,
        'in_progress',
        'Mine',
        caller('story.review'),
      );
      expect(inbox.notify).not.toHaveBeenCalled();
    });

    it('tells the assignee when the story is published or taken off the site', async () => {
      stored = story({ status: 'final_approval', assigneeId: FIONA });
      await service.markPublished(STORY, null);
      expect(inbox.notify).toHaveBeenCalledWith(
        [FIONA],
        'story_published',
        expect.objectContaining({ byName: null }),
      );

      inbox.notify.mockClear();
      stored = story({ status: 'published', assigneeId: FIONA });
      await service.markUnpublished(STORY, 'Wrong verdict', caller());
      expect(inbox.notify).toHaveBeenCalledWith(
        [FIONA],
        'story_unpublished',
        expect.objectContaining({ remark: 'Wrong verdict' }),
      );
    });

    it('does not let a notification that cannot be made stop the work', async () => {
      inbox.notify.mockRejectedValue(new Error('the inbox is down'));
      stored = story({ status: 'pending' });
      await expect(service.assign(STORY, FIONA, by)).resolves.toBeDefined();
    });
  });

  describe('submitForReview', () => {
    const complete = {
      methodology: '<p>Checked three sources</p>',
      researchNotes: '<p>What was found</p>',
      claim: 'The claim',
      subtitle: 'The summary',
      ratingJustification: 'Because',
      proposedVerdictId: PROPOSED,
    };

    it('moves a complete story to Ready for Review, only if it is still In Progress', async () => {
      stored = story(complete);
      await service.submitForReview(STORY, by);

      expect(changeData()).toMatchObject({ status: 'ready_for_review' });
      expect(changeData().submittedAt).toBeInstanceOf(Date);
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'in_progress' },
      );
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'advanced',
          fromStatus: 'in_progress',
          toStatus: 'ready_for_review',
        }),
      ]);
      expect(action()).toMatchObject({
        action: 'story.submitted',
        changes: { status: ['in_progress', 'ready_for_review'] },
      });
    });

    describe('the proposed verdict', () => {
      const EDITOR_CHOICE = '44444444-4444-4444-8444-444444444444';
      const editorSet = {
        id: 'event-1',
        action: 'story.verdict_set',
        reason: null,
        actorName: 'Editor',
        occurredAt: new Date('2026-10-14T10:00:00Z'),
        changes: { verdict: ['False', 'True'] },
      };

      it('is needed to submit, and is listed with what else is missing', async () => {
        stored = story({ ...complete, proposedVerdictId: null });
        await expect(service.submitForReview(STORY, by)).rejects.toThrow(
          'Fill in the following before submitting the report: proposed verdict',
        );
        stored = story({
          ...complete,
          claim: '',
          proposedVerdictId: null,
        });
        await expect(service.submitForReview(STORY, by)).rejects.toThrow(
          'claim, proposed verdict',
        );
        expect(updateQuery.execute).not.toHaveBeenCalled();
      });

      it('becomes the verdict the editor starts from, and the log keeps both', async () => {
        stored = story({ ...complete });
        await service.submitForReview(STORY, by);
        expect(changeData().verdictId).toBe(PROPOSED);
        expect(action().changes).toMatchObject({
          proposedVerdict: 'False',
          verdict: [null, 'False'],
        });
        // The story keeps what was proposed, apart from the verdict
        expect(changeData().proposedVerdictId).toBeUndefined();
      });

      it('is submitted only if nobody has saved since it was read, so the proposal and the verdict stay together', async () => {
        stored = story({ ...complete });
        await service.submitForReview(STORY, by);
        expect(updateQuery.andWhere).toHaveBeenCalledWith(
          'version = :baseVersion',
          { baseVersion: 3 },
        );
      });

      it('is followed again when the report is submitted again after it was withdrawn', async () => {
        stored = story({ ...complete, verdictId: EDITOR_CHOICE });
        // Nobody has set the verdict: the earlier one was only the earlier proposal
        await service.submitForReview(STORY, by);
        expect(changeData().verdictId).toBe(PROPOSED);
      });

      it('does not replace a verdict an editor has chosen in an earlier round', async () => {
        stored = story({ ...complete, verdictId: EDITOR_CHOICE });
        audit.forEntity.mockResolvedValue([editorSet]);
        await service.submitForReview(STORY, by);
        expect(changeData().verdictId).toBe(EDITOR_CHOICE);
        expect(action().changes).toMatchObject({ proposedVerdict: 'False' });
        expect(action().changes.verdict).toBeUndefined();
      });

      it('is not asked of a story that is already in review when it is approved', async () => {
        stored = story({
          ...complete,
          status: 'ready_for_review',
          proposedVerdictId: null,
          verdictId: EDITOR_CHOICE,
        });
        await expect(service.submitForReview(STORY, by)).rejects.toThrow(
          /so it cannot be submitted/,
        );
      });
    });

    it('will not submit a report without the methodology or the research notes, also when the editor left an empty paragraph', async () => {
      for (const [methodology, researchNotes, said] of [
        ['', '<p>Found</p>', 'methodology'],
        ['<p>How</p>', '', 'research notes'],
        ['<p></p>', '<p><br></p>', 'methodology, research notes'],
        ['<p>&nbsp;</p>', '<p> </p>', 'methodology, research notes'],
      ]) {
        stored = story({ ...complete, methodology, researchNotes });
        await expect(service.submitForReview(STORY, by)).rejects.toThrow(
          `Fill in the following before submitting the report: ${said}`,
        );
      }
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('does not ask for the research again of a story that is past In Progress', async () => {
      stored = story({ ...complete, status: 'ready_for_review' });
      await expect(service.submitForReview(STORY, by)).rejects.toThrow(
        /so it cannot be submitted/,
      );
    });

    it('lists what is still missing: the research, title, claim, summary and rating justification (the category is optional)', async () => {
      await expect(service.submitForReview(STORY, by)).rejects.toThrow(
        'Fill in the following before submitting the report: methodology, research notes, claim, summary, rating justification',
      );
      stored = story({ ...complete, title: ' ' });
      await expect(service.submitForReview(STORY, by)).rejects.toThrow(
        'Fill in the following before submitting the report: title',
      );
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('needs an assignee and the right status', async () => {
      stored = story({ ...complete, status: 'pending' });
      await expect(service.submitForReview(STORY, by)).rejects.toThrow(
        /Assign the story/,
      );
      stored = story({ ...complete, status: 'ready_for_review' });
      await expect(service.submitForReview(STORY, by)).rejects.toThrow(
        /ready for review, so it cannot be submitted/,
      );
    });
  });

  describe('withdrawFromReview', () => {
    const logged = (action: string, at: string) => ({
      id: `event-${action}-${at}`,
      action,
      reason: null,
      actorName: 'Someone',
      occurredAt: new Date(at),
      changes: {},
    });
    const submitted = (at: string) => logged('story.submitted', at);
    const ticked = (at: string) => logged('story.review_checked', at);
    const verdictSet = (at: string) => logged('story.verdict_set', at);
    const movedBack = (at: string) => logged('story.moved_back', at);
    const person = (id: string, permissions: string[], over: object = {}) => ({
      id,
      name: id,
      isActive: true,
      role: { name: 'Role', permissions },
      ...over,
    });

    beforeEach(() => {
      stored = story({ status: 'ready_for_review' });
    });

    it('takes a submitted report back to In Progress, only if nothing has changed since it was read', async () => {
      audit.forEntity.mockResolvedValue([submitted('2026-10-14T09:00:00Z')]);
      await service.withdrawFromReview(STORY, by);

      expect(changeData()).toEqual({
        status: 'in_progress',
        version: expect.any(Function),
      });
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'ready_for_review' },
      );
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'version = :baseVersion',
        { baseVersion: 3 },
      );
      expect(action()).toMatchObject({
        action: 'story.withdrawn',
        changes: { status: ['ready_for_review', 'in_progress'] },
      });
      expect(action().reason).toBeUndefined();
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'withdrawn',
          fromStatus: 'ready_for_review',
          toStatus: 'in_progress',
          byName: 'Supervisor',
          remark: null,
        }),
      ]);
    });

    it('tells the active reviewers, not the person who withdrew it, that the report is back in progress', async () => {
      users.findAll.mockResolvedValue([
        person('sup-1', ['story.review']),
        person('ed-1', ['story.review']),
        person('ed-off', ['story.review'], { isActive: false }),
        person('fc-1', ['story.edit']),
      ]);
      audit.forEntity.mockResolvedValue([submitted('2026-10-14T09:00:00Z')]);
      await service.withdrawFromReview(STORY, by);
      expect(inbox.notify).toHaveBeenCalledWith(
        ['ed-1'],
        'story_withdrawn',
        expect.objectContaining({
          storyNumber: 'STORY-2026-001',
          byName: 'Supervisor',
        }),
      );
    });

    it('tells nobody when the withdrawal is refused', async () => {
      audit.forEntity.mockResolvedValue([
        submitted('2026-10-14T09:00:00Z'),
        ticked('2026-10-14T10:00:00Z'),
      ]);
      await expect(service.withdrawFromReview(STORY, by)).rejects.toThrow();
      expect(inbox.notify).not.toHaveBeenCalled();
    });

    it('keeps the assignee, and works for a report that was never submitted through the screen (no event at all)', async () => {
      stored = story({ status: 'ready_for_review', assigneeId: 'fiona' });
      audit.forEntity.mockResolvedValue([]);
      await service.withdrawFromReview(STORY, by);
      expect(changeData()).not.toHaveProperty('assigneeId');
      expect(action().action).toBe('story.withdrawn');
    });

    it('is refused once the editor has ticked a criterion', async () => {
      audit.forEntity.mockResolvedValue([
        submitted('2026-10-14T09:00:00Z'),
        ticked('2026-10-14T10:00:00Z'),
      ]);
      await expect(service.withdrawFromReview(STORY, by)).rejects.toThrow(
        'The editor has started the review, so only the editor can send the story back',
      );
      expect(updateQuery.set).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('is refused once the editor has set the verdict', async () => {
      audit.forEntity.mockResolvedValue([
        submitted('2026-10-14T09:00:00Z'),
        verdictSet('2026-10-14T10:00:00Z'),
      ]);
      await expect(
        service.withdrawFromReview(STORY, by),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('counts only the review of the report as it was last submitted', async () => {
      // The editor ticked and sent it back; it was submitted again and the editor has not started on it
      audit.forEntity.mockResolvedValue([
        submitted('2026-10-14T09:00:00Z'),
        ticked('2026-10-14T10:00:00Z'),
        verdictSet('2026-10-14T10:05:00Z'),
        movedBack('2026-10-14T10:10:00Z'),
        submitted('2026-10-15T09:00:00Z'),
      ]);
      await service.withdrawFromReview(STORY, by);
      expect(action().action).toBe('story.withdrawn');
    });

    it('can be done again after the story is sent back and submitted again', async () => {
      audit.forEntity.mockResolvedValue([
        submitted('2026-10-14T09:00:00Z'),
        logged('story.withdrawn', '2026-10-14T09:30:00Z'),
        submitted('2026-10-14T11:00:00Z'),
      ]);
      await service.withdrawFromReview(STORY, by);
      expect(action().action).toBe('story.withdrawn');
    });

    it('is only possible while the story is Ready for Review and not archived', async () => {
      for (const status of [
        'pending',
        'in_progress',
        'final_approval',
        'published',
        'unpublished',
      ] as const) {
        stored = story({ status });
        await expect(
          service.withdrawFromReview(STORY, by),
        ).rejects.toBeInstanceOf(ConflictException);
      }
      stored = story({
        status: 'ready_for_review',
        archivedAt: new Date('2026-10-01T00:00:00Z'),
      });
      await expect(service.withdrawFromReview(STORY, by)).rejects.toThrow(
        /archived/,
      );
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says a story assigned to someone else is not found, for a person who may not see them all', async () => {
      stored = story({
        status: 'ready_for_review',
        assigneeId: 'someone-else',
      });
      await expect(
        service.withdrawFromReview(STORY, caller('story.view', 'story.edit')),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lets only one of two people who act at the same moment succeed', async () => {
      // The editor ticked between the story being read and this change: the version no longer matches
      audit.forEntity.mockResolvedValue([submitted('2026-10-14T09:00:00Z')]);
      updateQuery.execute.mockResolvedValue({ affected: 0 });
      await expect(service.withdrawFromReview(STORY, by)).rejects.toThrow(
        'Someone else has changed this story at the same time',
      );
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('is shown to the screen as long as the review has not started', async () => {
      audit.forEntity.mockResolvedValue([submitted('2026-10-14T09:00:00Z')]);
      expect((await service.get(STORY)).reviewStarted).toBe(false);
      audit.forEntity.mockResolvedValue([
        submitted('2026-10-14T09:00:00Z'),
        ticked('2026-10-14T10:00:00Z'),
      ]);
      expect((await service.get(STORY)).reviewStarted).toBe(true);
    });
  });

  describe('what came of emailing the senders', () => {
    it('is shown with the story, with no address, and is null when nothing was recorded', async () => {
      audit.forEntity.mockResolvedValue([]);
      expect((await service.get(STORY)).submitterNotice).toBeNull();
      audit.forEntity.mockResolvedValue([
        {
          id: 'e1',
          action: 'story.submitters_notified',
          occurredAt: new Date('2026-10-14T12:00:00Z'),
          changes: { storyId: 'STORY-2026-001', count: 2 },
        },
      ]);
      expect((await service.get(STORY)).submitterNotice).toEqual({
        state: 'sent',
        count: 2,
        failed: 0,
        at: new Date('2026-10-14T12:00:00Z'),
      });
    });
  });

  describe('the editor and a withdrawal at the same moment', () => {
    it('reassigns a story only while it is still in the status it was read in', async () => {
      stored = story({ status: 'ready_for_review', assigneeId: 'fiona' });
      users.findById.mockResolvedValue(writer({ id: 'new-person' }));
      await service.assign(STORY, '22222222-2222-4222-8222-222222222222', by);
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'ready_for_review' },
      );
      // so a report withdrawn at this moment keeps its new status
      updateQuery.execute.mockResolvedValue({ affected: 0 });
      await expect(
        service.assign(STORY, '22222222-2222-4222-8222-222222222222', by),
      ).rejects.toThrow('at the same time');
    });

    it('only sets the verdict while the story is still in review', async () => {
      stored = story({ status: 'ready_for_review' });
      await service.setVerdict(
        '11111111-1111-4111-8111-111111111111',
        '44444444-4444-4444-8444-444444444444',
        by,
      );
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'ready_for_review' },
      );
    });

    it('is refused when the story was withdrawn between reading it and saving the verdict', async () => {
      stored = story({ status: 'ready_for_review' });
      updateQuery.execute.mockResolvedValue({ affected: 0 });
      await expect(
        service.setVerdict(
          '11111111-1111-4111-8111-111111111111',
          '44444444-4444-4444-8444-444444444444',
          by,
        ),
      ).rejects.toThrow('at the same time');
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('only ticks the review criteria while the story is still in review, and the final ones in final approval', async () => {
      stored = story({ status: 'ready_for_review' });
      await service.setReviewChecks(
        STORY,
        [{ criterionId: 'c1', checked: true }],
        by,
      );
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'ready_for_review' },
      );
      updateQuery.andWhere.mockClear();
      stored = story({ status: 'final_approval' });
      await service.setFinalChecks(
        STORY,
        [{ criterionId: 'c1', checked: true }],
        by,
      );
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'final_approval' },
      );
    });

    it('is refused when the story was withdrawn between reading it and ticking', async () => {
      stored = story({ status: 'ready_for_review' });
      updateQuery.execute.mockResolvedValue({ affected: 0 });
      await expect(
        service.setReviewChecks(
          STORY,
          [{ criterionId: 'c1', checked: true }],
          by,
        ),
      ).rejects.toThrow('at the same time');
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('approveReview', () => {
    const ready = () =>
      story({
        status: 'ready_for_review',
        claim: 'The claim',
        subtitle: 'The summary',
        ratingJustification: 'Because',
        verdictId: 'v1',
      });
    const ticks = (...checked: boolean[]) =>
      checked.map((value, i) => ({ criterionId: `c${i + 1}`, checked: value }));

    beforeEach(() => {
      stored = ready();
      manager.find.mockResolvedValue(ticks(true, true));
    });

    it('moves the story to Final Approval once every review item is ticked', async () => {
      await service.approveReview(STORY, by);

      expect(changeData()).toMatchObject({ status: 'final_approval' });
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'ready_for_review' },
      );
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'advanced',
          fromStatus: 'ready_for_review',
          toStatus: 'final_approval',
        }),
      ]);
      expect(action()).toMatchObject({
        action: 'story.review_approved',
        changes: { status: ['ready_for_review', 'final_approval'] },
      });
    });

    it('records the verdict that was approved and the one that was proposed', async () => {
      stored = {
        ...ready(),
        verdictId: '44444444-4444-4444-8444-444444444444',
        proposedVerdictId: PROPOSED,
      } as Story;
      await service.approveReview(STORY, by);
      expect(action().changes).toMatchObject({
        verdict: 'True',
        proposedVerdict: 'False',
      });
    });

    it('refuses a story that has no verdict, and changes nothing', async () => {
      stored = { ...ready(), verdictId: null } as Story;
      await expect(service.approveReview(STORY, by)).rejects.toThrow(
        'Set the verdict before approving',
      );
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('refuses while a review item is not ticked, and says how many are left', async () => {
      manager.find.mockResolvedValue(ticks(true, false));
      await expect(service.approveReview(STORY, by)).rejects.toThrow(
        'Tick every item of the review checklist before approving (1 left)',
      );
      manager.find.mockResolvedValue([]);
      await expect(service.approveReview(STORY, by)).rejects.toThrow(
        'Tick every item of the review checklist before approving (2 left)',
      );
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('counts a review item added since the ticks were made as not ticked', async () => {
      criteria.list.mockResolvedValue([
        criterion('c1', 'a'),
        criterion('c2', 'b'),
        criterion('c3', 'new item'),
      ]);
      await expect(service.approveReview(STORY, by)).rejects.toThrow(
        /\(1 left\)/,
      );
    });

    it('approves when no review checklist is configured', async () => {
      criteria.list.mockResolvedValue([]);
      manager.find.mockResolvedValue([]);
      await expect(service.approveReview(STORY, by)).resolves.toBeDefined();
    });

    it('refuses when a required field was emptied after submitting', async () => {
      stored = { ...ready(), claim: ' ' } as Story;
      await expect(service.approveReview(STORY, by)).rejects.toThrow(
        'Fill in the following before approving: claim',
      );
    });

    it('refuses a story that is not in review', async () => {
      stored = story({ status: 'in_progress' });
      await expect(service.approveReview(STORY, by)).rejects.toThrow(
        /in progress, so its review cannot be approved/,
      );
    });
  });

  describe('moveBack', () => {
    const editor = caller('story.review');
    const supervisor = caller('story.publish');
    const assigner = caller('story.assign');

    it('moves a story in review back to In Progress with the remark', async () => {
      stored = story({ status: 'ready_for_review' });
      await service.moveBack(STORY, 'in_progress', ' Needs sources ', editor);

      expect(changeData()).toEqual({
        status: 'in_progress',
        version: expect.any(Function),
      });
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'ready_for_review' },
      );
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'sent_back',
          fromStatus: 'ready_for_review',
          toStatus: 'in_progress',
          remark: 'Needs sources',
        }),
      ]);
      expect(action()).toMatchObject({
        action: 'story.moved_back',
        reason: 'Needs sources',
        changes: { status: ['ready_for_review', 'in_progress'] },
      });
    });

    it('needs a remark for every move back', async () => {
      stored = story({ status: 'ready_for_review' });
      await expect(
        service.moveBack(STORY, 'in_progress', '  ', editor),
      ).rejects.toThrow(/remark is required/);
      await expect(
        service.moveBack(STORY, 'in_progress', 'x'.repeat(1001), editor),
      ).rejects.toThrow(/at most 1000/);
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('lets the supervisor send a story in Final Approval back to review or to the writer', async () => {
      stored = story({ status: 'final_approval' });
      await service.moveBack(
        STORY,
        'ready_for_review',
        'Check the numbers',
        supervisor,
      );
      expect(changeData().status).toBe('ready_for_review');
      updateQuery.set.mockClear();
      await service.moveBack(
        STORY,
        'in_progress',
        'Needs a rewrite',
        supervisor,
      );
      expect(changeData().status).toBe('in_progress');
    });

    it('moves an In Progress story back to Pending and takes the assignee off', async () => {
      stored = story({
        status: 'in_progress',
        assigneeId: '22222222-2222-4222-8222-222222222222',
      });
      await service.moveBack(STORY, 'pending', 'Wrong person', assigner);
      expect(changeData()).toMatchObject({
        status: 'pending',
        assigneeId: null,
      });
      expect(history()[0].details).toEqual({ assignee: ['Fiona', null] });
    });

    it.each(['pending', 'in_progress', 'ready_for_review', 'final_approval'])(
      'lets an unpublished story shift left to %s with a reason',
      async (target) => {
        stored = story({ status: 'unpublished' });
        await service.moveBack(
          STORY,
          target as never,
          'Needs fixing',
          supervisor,
        );
        expect(changeData().status).toBe(target);
        expect(history()[0]).toMatchObject({
          kind: 'sent_back',
          fromStatus: 'unpublished',
          toStatus: target,
          remark: 'Needs fixing',
        });
      },
    );

    it('keeps the verdict when a story moves back', async () => {
      stored = story({ status: 'final_approval', verdictId: 'v' });
      await service.moveBack(STORY, 'in_progress', 'again', supervisor);
      expect(changeData().verdictId).toBeUndefined();
    });

    it.each([
      ['ready_for_review', 'in_progress', ['review', 'final']],
      ['final_approval', 'ready_for_review', ['final']],
      ['final_approval', 'in_progress', ['review', 'final']],
      ['in_progress', 'pending', ['review', 'final']],
      ['unpublished', 'final_approval', []],
      ['unpublished', 'ready_for_review', ['final']],
    ])(
      'clears the ticks of a story that goes from %s back to %s: %j',
      async (from, to, cleared) => {
        stored = story({ status: from as never });
        const by =
          from === 'ready_for_review'
            ? editor
            : from === 'in_progress'
              ? assigner
              : supervisor;
        await service.moveBack(STORY, to as never, 'again', by);
        if (cleared.length === 0) {
          expect(manager.delete).not.toHaveBeenCalled();
        } else {
          expect(manager.delete).toHaveBeenCalledTimes(1);
          const [, where] = manager.delete.mock.calls[0] as [
            unknown,
            { storyId: string; kind: { value: string[] } },
          ];
          expect(where.storyId).toBe(stored.id);
          expect(where.kind.value).toEqual(cleared);
        }
      },
    );

    it('refuses moves that are not shifts left', async () => {
      stored = story({ status: 'ready_for_review' });
      await expect(
        service.moveBack(STORY, 'pending', 'why', editor),
      ).rejects.toThrow(/ready for review cannot be moved back to pending/);
      await expect(
        service.moveBack(STORY, 'final_approval', 'why', editor),
      ).rejects.toThrow(ConflictException);
      stored = story({ status: 'pending' });
      await expect(
        service.moveBack(STORY, 'pending', 'why', assigner),
      ).rejects.toThrow(ConflictException);
    });

    it('wants a published story unpublished first', async () => {
      stored = story({ status: 'published' });
      await expect(
        service.moveBack(STORY, 'final_approval', 'why', supervisor),
      ).rejects.toThrow(/has to be unpublished before it can be moved back/);
    });

    it('is for the people responsible for the step the story leaves', async () => {
      stored = story({ status: 'ready_for_review' });
      await expect(
        service.moveBack(STORY, 'in_progress', 'why', assigner),
      ).rejects.toThrow(ForbiddenException);
      stored = story({ status: 'final_approval' });
      await expect(
        service.moveBack(STORY, 'in_progress', 'why', editor),
      ).rejects.toThrow(/permission to move a story back from final approval/);
      stored = story({ status: 'unpublished' });
      await expect(
        service.moveBack(STORY, 'pending', 'why', editor),
      ).rejects.toThrow(ForbiddenException);
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('refuses an archived story', async () => {
      stored = story({ status: 'ready_for_review', archivedAt: new Date() });
      await expect(
        service.moveBack(STORY, 'in_progress', 'why', editor),
      ).rejects.toThrow(/archived/);
    });
  });

  describe("markPublished and markUnpublished (the publishing worker's part)", () => {
    it('moves a story in Final Approval to Published and records it', async () => {
      stored = story({ status: 'final_approval' });
      await service.markPublished(STORY, caller());
      expect(changeData().status).toBe('published');
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status = :fromStatus',
        { fromStatus: 'final_approval' },
      );
      expect(history()[0]).toMatchObject({
        kind: 'advanced',
        fromStatus: 'final_approval',
        toStatus: 'published',
      });
      expect(action()).toMatchObject({ action: 'story.published' });
    });

    it('leaves a story that is already Published alone and only records that it was sent again', async () => {
      stored = story({ status: 'published' });
      await service.markPublished(STORY, caller());
      expect(updateQuery.execute).not.toHaveBeenCalled();
      expect(action()).toMatchObject({
        action: 'story.republished',
        changes: { status: 'published' },
      });
    });

    it('refuses a story that is in another status, or archived', async () => {
      stored = story({ status: 'ready_for_review' });
      await expect(service.markPublished(STORY, caller())).rejects.toThrow(
        /not final approval/,
      );
      stored = story({ status: 'final_approval', archivedAt: new Date() });
      await expect(service.markPublished(STORY, caller())).rejects.toThrow(
        /archived/,
      );
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('works without a person to credit', async () => {
      stored = story({ status: 'final_approval' });
      await service.markPublished(STORY, null);
      expect(action()).toMatchObject({ by: null, action: 'story.published' });
    });

    it('moves a Published story to Unpublished with the remark, which is required', async () => {
      stored = story({ status: 'published' });
      await expect(
        service.markUnpublished(STORY, '  ', caller()),
      ).rejects.toThrow(/remark is required/);
      await service.markUnpublished(STORY, 'Source retracted', caller());
      expect(changeData().status).toBe('unpublished');
      expect(history()[0]).toMatchObject({
        toStatus: 'unpublished',
        remark: 'Source retracted',
      });
      expect(action()).toMatchObject({
        action: 'story.unpublished',
        reason: 'Source retracted',
      });
    });

    it('refuses to unpublish a story that is not Published', async () => {
      stored = story({ status: 'final_approval' });
      await expect(
        service.markUnpublished(STORY, 'x', caller()),
      ).rejects.toThrow(/not published/);
    });
  });

  describe('editing a story that is on the site', () => {
    it('does not let a Published story be edited until it is unpublished', async () => {
      stored = story({ status: 'published', claim: 'Old' });
      await expect(service.update(STORY, { claim: 'New' }, by)).rejects.toThrow(
        /published\. Unpublish it/,
      );
    });

    it('does not let an Unpublished story be edited until it is moved back', async () => {
      stored = story({ status: 'unpublished' });
      await expect(service.update(STORY, { claim: 'New' }, by)).rejects.toThrow(
        /cannot be edited\. Move it back/,
      );
    });

    it('does not let a story be edited while it is in review or final approval', async () => {
      for (const status of ['ready_for_review', 'final_approval'] as const) {
        stored = story({ status });
        await expect(
          service.update(STORY, { claim: 'New' }, by),
        ).rejects.toThrow(/cannot be edited/);
      }
    });

    it('still refuses an archived story, whatever its status', async () => {
      stored = story({ status: 'published', archivedAt: new Date() });
      await expect(service.update(STORY, { claim: 'New' }, by)).rejects.toThrow(
        /archived/,
      );
    });

    it('does not let a Published story be assigned or submitted: only edited', async () => {
      stored = story({ status: 'published' });
      await expect(
        service.assign(STORY, '22222222-2222-4222-8222-222222222222', by),
      ).rejects.toThrow(/published and cannot be changed here/);
    });
  });

  describe('history and the last remark', () => {
    const event = (action: string, overrides: object = {}) => ({
      id: `event-${action}-${Math.random()}`,
      action,
      reason: null,
      actorName: 'Ed',
      occurredAt: new Date('2026-10-14T10:00:00Z'),
      changes: {},
      ...overrides,
    });
    const events = {
      admitted: event('story.admitted', {
        actorName: 'Sam',
        changes: {
          intake: 'INTAKE-2026-0001',
          attachedIntakes: ['INTAKE-2026-0002'],
          checklist: '2 of 5 ticked',
        },
      }),
      assigned: event('story.assigned', {
        changes: {
          assignee: [null, 'Fiona'],
          status: ['pending', 'in_progress'],
        },
      }),
      edited: event('story.updated', { changes: { fields: ['claim'] } }),
      submitted: event('story.submitted', {
        changes: { status: ['in_progress', 'ready_for_review'] },
      }),
      back: event('story.moved_back', {
        reason: 'Add a second source',
        changes: { status: ['ready_for_review', 'in_progress'] },
      }),
      archived: event('story.archived', { changes: { status: 'in_progress' } }),
    };
    const audited = (...list: object[]) =>
      audit.forEntity.mockResolvedValue(list);

    it("reads the timeline from the story's audit events, leaving out edits and ticks", async () => {
      audited(
        events.admitted,
        events.assigned,
        events.edited,
        events.submitted,
        events.back,
        events.archived,
      );
      const history = await service.history(STORY);

      expect(audit.forEntity).toHaveBeenCalledWith('story', STORY);
      expect(
        history.map((h) => [h.kind, h.fromStatus, h.toStatus, h.remark]),
      ).toEqual([
        ['admitted', null, 'pending', null],
        ['advanced', 'pending', 'in_progress', null],
        ['advanced', 'in_progress', 'ready_for_review', null],
        ['sent_back', 'ready_for_review', 'in_progress', 'Add a second source'],
        ['archived', 'in_progress', 'in_progress', null],
      ]);
      expect(history[0]).toMatchObject({
        byName: 'Sam',
        details: {
          intakes: ['INTAKE-2026-0001', 'INTAKE-2026-0002'],
          checklist: '2 of 5 ticked',
        },
      });
      expect(history[1].details).toEqual({ assignee: [null, 'Fiona'] });
    });

    it("gives each entry the role the person who did it has now, from the user's account", async () => {
      audited(
        { ...events.admitted, actorId: 'user-1' },
        { ...events.back, actorId: 'user-gone' },
      );
      users.findByIds.mockResolvedValue([
        { id: 'user-1', role: { name: 'Supervisor' } },
      ]);
      const history = await service.history(STORY);

      expect(users.findByIds).toHaveBeenCalledWith(['user-1', 'user-gone']);
      expect(history.map((h) => h.byRole)).toEqual(['Supervisor', null]);
    });

    it('shows the remark that came with the move into the current status', async () => {
      audited(events.admitted, events.back);
      const view = await service.get(STORY);
      expect(view.lastRemark).toEqual({
        remark: 'Add a second source',
        byName: 'Ed',
        at: new Date('2026-10-14T10:00:00Z'),
        fromStatus: 'ready_for_review',
        toStatus: 'in_progress',
      });
    });

    it('shows only the latest move, so a later move without a remark clears it', async () => {
      audited(events.admitted, events.back, events.submitted);
      expect((await service.get(STORY)).lastRemark).toBeNull();
    });

    it('is not changed by archiving or editing after the move', async () => {
      audited(events.back, events.edited, events.archived);
      expect((await service.get(STORY)).lastRemark?.remark).toBe(
        'Add a second source',
      );
    });

    it('gives the time the research was last saved from the edits that touched it', async () => {
      const early = event('story.updated', {
        changes: { fields: ['researchNotes'] },
        occurredAt: new Date('2026-10-13T09:00:00Z'),
      });
      const later = event('story.updated', {
        changes: { fields: ['claim', 'title'] },
        occurredAt: new Date('2026-10-14T09:00:00Z'),
      });
      const other = event('story.updated', {
        changes: { fields: ['title'] },
        occurredAt: new Date('2026-10-15T09:00:00Z'),
      });
      audited(early, later, other);
      expect((await service.get(STORY)).researchSavedAt).toEqual(
        new Date('2026-10-14T09:00:00Z'),
      );
      audited(other);
      expect((await service.get(STORY)).researchSavedAt).toBeNull();
    });

    it('leaves the remark out of lists, and does not read the audit log for them', async () => {
      listQuery.getManyAndCount.mockResolvedValue([[story()], 1]);
      const page = await service.list({});
      expect(page.items[0].lastRemark).toBeNull();
      expect(audit.forEntity).not.toHaveBeenCalled();
    });

    it('says when there is no such story', async () => {
      await expect(service.history('abc')).rejects.toThrow(NotFoundException);
    });
  });

  describe('setVerdict', () => {
    beforeEach(() => {
      stored = story({ status: 'ready_for_review' });
    });

    it('sets the verdict while in review and records old and new names', async () => {
      stored = story({
        status: 'ready_for_review',
        verdictId: '55555555-5555-4555-8555-555555555555',
      });
      await service.setVerdict(
        '11111111-1111-4111-8111-111111111111',
        '44444444-4444-4444-8444-444444444444',
        by,
      );
      expect(changeData().verdictId).toBe(
        '44444444-4444-4444-8444-444444444444',
      );
      expect(action().changes.verdict).toEqual(['False', 'True']);
    });

    it('records what the fact-checker proposed next to the verdict the editor gave', async () => {
      stored = story({
        status: 'ready_for_review',
        proposedVerdictId: PROPOSED,
        verdictId: PROPOSED,
      });
      await service.setVerdict(
        '11111111-1111-4111-8111-111111111111',
        '44444444-4444-4444-8444-444444444444',
        by,
      );
      expect(action().changes).toMatchObject({
        verdict: ['False', 'True'],
        proposedVerdict: 'False',
      });
    });

    it('clears it with null, and does nothing when it is the same', async () => {
      stored = story({
        status: 'ready_for_review',
        verdictId: '44444444-4444-4444-8444-444444444444',
      });
      await service.setVerdict(
        '11111111-1111-4111-8111-111111111111',
        null,
        by,
      );
      expect(changeData().verdictId).toBeNull();

      updateQuery.set.mockClear();
      audit.record.mockClear();
      await service.setVerdict(
        '11111111-1111-4111-8111-111111111111',
        '44444444-4444-4444-8444-444444444444',
        by,
      );
      expect(updateQuery.set).not.toHaveBeenCalled();
    });

    it('is only possible in review, and an unknown verdict is refused', async () => {
      stored = story({ status: 'in_progress' });
      await expect(
        service.setVerdict(
          '11111111-1111-4111-8111-111111111111',
          '44444444-4444-4444-8444-444444444444',
          by,
        ),
      ).rejects.toThrow(/while the story is in review/);
      stored = story({ status: 'ready_for_review' });
      verdicts.get.mockRejectedValue(
        new NotFoundException('Verdict not found'),
      );
      await expect(
        service.setVerdict('11111111-1111-4111-8111-111111111111', 'nope', by),
      ).rejects.toThrow(/Verdict not found/);
    });
  });

  describe('stories flagged as Sensitive', () => {
    const sensitiveStory = (over: Partial<Story> = {}) =>
      story({ flags: ['sensitive'], ...over });
    const cleared = caller('story.view_all', 'story.handle_sensitive');
    const person = (id: string, permissions: string[], over: object = {}) => ({
      id,
      name: id,
      isActive: true,
      role: { name: 'Role', permissions },
      ...over,
    });
    const ready = {
      methodology: '<p>How</p>',
      researchNotes: '<p>What</p>',
      claim: 'The claim',
      subtitle: 'The summary',
      ratingJustification: 'Because',
      proposedVerdictId: PROPOSED,
    };
    const refused = /flagged as Sensitive/;

    it('is written only by someone who may handle sensitive stories', async () => {
      stored = sensitiveStory();
      await expect(
        service.update(STORY, { claim: 'Changed' }, by),
      ).rejects.toThrow(refused);
      await expect(service.submitForReview(STORY, by)).rejects.toThrow(refused);
      await expect(
        service.removeEvidenceFile(STORY, 'ref-1', by),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(updateQuery.execute).not.toHaveBeenCalled();

      await service.update(STORY, { claim: 'Changed' }, cleared);
      expect(changeData()).toMatchObject({ claim: 'Changed' });
    });

    it('is reviewed only by someone who may handle sensitive stories', async () => {
      stored = sensitiveStory({
        status: 'ready_for_review',
        ...ready,
        verdictId: PROPOSED,
      });
      await expect(service.setVerdict(STORY, PROPOSED, by)).rejects.toThrow(
        refused,
      );
      await expect(service.setReviewChecks(STORY, [], by)).rejects.toThrow(
        refused,
      );
      await expect(service.approveReview(STORY, by)).rejects.toThrow(refused);
      await expect(
        service.moveBack(STORY, 'in_progress', 'Check again', by),
      ).rejects.toThrow(refused);
      await expect(service.withdrawFromReview(STORY, by)).rejects.toThrow(
        refused,
      );
      expect(updateQuery.execute).not.toHaveBeenCalled();
    });

    it('keeps a picture out of a sensitive story for someone who may not handle it', async () => {
      stored = sensitiveStory();
      await expect(
        service.addTextImage(STORY, solidPng(2, 2, [1, 2, 3]), 'image/png', by),
      ).rejects.toThrow(refused);
      await expect(service.forEditing(STORY, by.user)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        service.forEditing(STORY, cleared.user),
      ).resolves.toBeDefined();
    });

    it('is taken back from final approval, archived, restored and have its final checks ticked only by someone who may handle it', async () => {
      const publisher = caller('story.view_all', 'story.publish');
      stored = sensitiveStory({ status: 'final_approval', ...ready });
      await expect(
        service.moveBack(STORY, 'ready_for_review', 'Check again', publisher),
      ).rejects.toThrow(refused);
      await expect(
        service.setFinalChecks(STORY, [], publisher),
      ).rejects.toThrow(refused);
      await expect(service.archive(STORY, publisher)).rejects.toThrow(refused);
      stored = sensitiveStory({ archivedAt: new Date() });
      await expect(service.restore(STORY, publisher)).rejects.toThrow(refused);
      expect(updateQuery.execute).not.toHaveBeenCalled();

      stored = sensitiveStory({ status: 'final_approval', ...ready });
      await service.moveBack(
        STORY,
        'ready_for_review',
        'Check again',
        caller('story.view_all', 'story.publish', 'story.handle_sensitive'),
      );
      expect(changeData()).toMatchObject({ status: 'ready_for_review' });
    });

    it('tells the publishers who may handle it, and only them, when it passes the review', async () => {
      users.findAll.mockResolvedValue([
        person('pub-plain', ['story.publish']),
        person('pub-senior', ['story.publish', 'story.handle_sensitive']),
      ]);
      stored = sensitiveStory({
        status: 'ready_for_review',
        verdictId: PROPOSED,
        ...ready,
      });
      manager.find.mockResolvedValue([
        { criterionId: 'c1', checked: true },
        { criterionId: 'c2', checked: true },
      ]);
      await service.approveReview(STORY, cleared);
      expect(inbox.notify).toHaveBeenCalledWith(
        ['pub-senior'],
        'story_final_approval',
        expect.anything(),
      );
    });

    it('is left alone by the rule when it is not sensitive (a different flag does not count)', async () => {
      stored = story({ flags: ['manipulation'] });
      await service.update(STORY, { claim: 'Changed' }, by);
      expect(changeData()).toMatchObject({ claim: 'Changed' });
    });

    it('is given only to someone who may handle sensitive stories', async () => {
      stored = sensitiveStory({ status: 'pending' });
      await expect(
        service.assign(STORY, '22222222-2222-4222-8222-222222222222', by),
      ).rejects.toThrow(/cannot handle sensitive stories/);
      expect(updateQuery.execute).not.toHaveBeenCalled();

      users.findById.mockResolvedValue(
        writer({
          role: {
            name: 'Senior Fact-Checker',
            permissions: ['story.edit', 'story.handle_sensitive'],
          },
        }),
      );
      await service.assign(STORY, '22222222-2222-4222-8222-222222222222', by);
      expect(changeData()).toMatchObject({ status: 'in_progress' });
    });

    it('lists only those who may handle them as people it can be given to', async () => {
      users.findAll.mockResolvedValue([
        person('a', ['story.edit']),
        person('b', ['story.edit', 'story.handle_sensitive']),
        person('c', ['story.handle_sensitive']),
        person('d', ['story.edit', 'story.handle_sensitive'], {
          isActive: false,
        }),
      ]);
      expect((await service.assignableUsers()).map((u) => u.id)).toEqual([
        'a',
        'b',
      ]);
      expect((await service.assignableUsers(true)).map((u) => u.id)).toEqual([
        'b',
      ]);
    });

    it('tells the reviewers who may handle it, and only them, when it is submitted', async () => {
      users.findAll.mockResolvedValue([
        person('ed-plain', ['story.review']),
        person('ed-senior', ['story.review', 'story.handle_sensitive']),
        person('sensitive-only', ['story.handle_sensitive']),
      ]);
      stored = sensitiveStory({ ...ready });
      await service.submitForReview(STORY, cleared);
      expect(inbox.notify).toHaveBeenCalledWith(
        ['ed-senior'],
        'story_ready_for_review',
        expect.anything(),
      );

      inbox.notify.mockClear();
      stored = story({ ...ready });
      await service.submitForReview(STORY, by);
      expect(inbox.notify).toHaveBeenCalledWith(
        ['ed-plain', 'ed-senior'],
        'story_ready_for_review',
        expect.anything(),
      );
    });

    describe('the flag', () => {
      it('is put on by someone who may, recorded, and the reviewers who may handle it are told', async () => {
        users.findAll.mockResolvedValue([
          person('ed-plain', ['story.review']),
          person('ed-senior', ['story.review', 'story.handle_sensitive']),
        ]);
        stored = story({ flags: ['manipulation'] });
        await service.setSensitive(STORY, true, cleared);
        expect(changeData().flags).toEqual(['sensitive', 'manipulation']);
        expect(action()).toMatchObject({
          action: 'story.flags_changed',
          changes: {
            flags: [['manipulation'], ['sensitive', 'manipulation']],
          },
        });
        expect(inbox.notify).toHaveBeenCalledWith(
          ['ed-senior'],
          'story_sensitive',
          expect.objectContaining({ storyNumber: 'STORY-2026-001' }),
        );
      });

      it('tells the publishers who may handle it, not the reviewers, when the story is already in final approval', async () => {
        users.findAll.mockResolvedValue([
          person('ed-senior', ['story.review', 'story.handle_sensitive']),
          person('pub-plain', ['story.publish']),
          person('pub-senior', ['story.publish', 'story.handle_sensitive']),
        ]);
        stored = story({ status: 'final_approval' });
        await service.setSensitive(STORY, true, cleared);
        expect(inbox.notify).toHaveBeenCalledWith(
          ['pub-senior'],
          'story_sensitive',
          expect.anything(),
        );
      });

      it('is taken off, keeping the other flags, without telling anyone', async () => {
        stored = story({ flags: ['sensitive', 'manipulation'] });
        await service.setSensitive(STORY, false, cleared);
        expect(changeData().flags).toEqual(['manipulation']);
        expect(inbox.notify).not.toHaveBeenCalled();
      });

      it('changes nothing when it is already so, and not on a story that is no longer worked on', async () => {
        stored = sensitiveStory();
        await service.setSensitive(STORY, true, cleared);
        expect(updateQuery.set).not.toHaveBeenCalled();
        stored = sensitiveStory({ status: 'published' });
        await expect(
          service.setSensitive(STORY, false, cleared),
        ).rejects.toThrow(/cannot be changed here/);
        stored = sensitiveStory({ archivedAt: new Date() });
        await expect(
          service.setSensitive(STORY, false, cleared),
        ).rejects.toThrow(/archived/);
      });
    });
  });

  describe('setReviewChecks', () => {
    beforeEach(() => {
      stored = story({ status: 'ready_for_review' });
    });

    it('records every item, ticked or not, and what changed', async () => {
      manager.find.mockResolvedValue([
        { criterionId: 'c1', checked: true },
      ] as StoryReviewCheck[]);
      await service.setReviewChecks(
        '11111111-1111-4111-8111-111111111111',
        [{ criterionId: 'c2', checked: true }],
        by,
      );

      expect(action()).toMatchObject({
        action: 'story.review_checked',
        changes: { ticked: '2 of 2', changed: { 'Verifiable?': true } },
      });
    });

    it('records nothing when no tick changes', async () => {
      manager.find.mockResolvedValue([
        { criterionId: 'c1', checked: false },
        { criterionId: 'c2', checked: false },
      ] as StoryReviewCheck[]);
      await service.setReviewChecks(
        '11111111-1111-4111-8111-111111111111',
        [{ criterionId: 'c1', checked: false }],
        by,
      );
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('refuses unknown items and a story that is not in review', async () => {
      await expect(
        service.setReviewChecks(
          '11111111-1111-4111-8111-111111111111',
          [{ criterionId: 'nope', checked: true }],
          by,
        ),
      ).rejects.toThrow(/not in this checklist/);
      stored = story({ status: 'in_progress' });
      await expect(
        service.setReviewChecks('11111111-1111-4111-8111-111111111111', [], by),
      ).rejects.toThrow(/while the story is in review/);
    });
  });

  describe('the final quality check', () => {
    const ID = '11111111-1111-4111-8111-111111111111';
    beforeEach(() => {
      stored = story({ status: 'final_approval' });
    });

    it('records the ticks of the final list and audits them', async () => {
      await service.setFinalChecks(
        ID,
        [{ criterionId: 'c1', checked: true }],
        by,
      );
      expect(criteria.list).toHaveBeenCalledWith('final');
      expect(action()).toMatchObject({
        action: 'story.final_checked',
        changes: { ticked: '1 of 2', changed: { 'Public interest?': true } },
      });
    });

    it('is only filled in during final approval', async () => {
      stored = story({ status: 'ready_for_review' });
      await expect(service.setFinalChecks(ID, [], by)).rejects.toThrow(
        /while the story is in final approval/,
      );
    });

    it('stops publishing until every item is ticked', async () => {
      manager.find.mockResolvedValue([
        { criterionId: 'c1', checked: true },
      ] as StoryReviewCheck[]);
      await expect(service.assertFinalCheckDone(ID)).rejects.toThrow(
        /final quality check before publishing \(1 left\)/,
      );
      manager.find.mockResolvedValue([
        { criterionId: 'c1', checked: true },
        { criterionId: 'c2', checked: true },
      ] as StoryReviewCheck[]);
      await expect(service.assertFinalCheckDone(ID)).resolves.toBeUndefined();
    });

    it('asks for nothing when the admins left the list empty', async () => {
      criteria.list.mockResolvedValue([]);
      await expect(service.assertFinalCheckDone(ID)).resolves.toBeUndefined();
    });
  });

  describe('references', () => {
    const ID = '11111111-1111-4111-8111-111111111111';
    const reference = {
      id: 'r1',
      kind: 'media' as const,
      title: 'Earliest upload',
      link: 'https://video.example.org/1',
      observed: '2019-08-14',
    };

    it('keeps them one by one and writes the evidence text from them', async () => {
      await service.update(ID, { evidence: [reference], baseVersion: 3 }, by);
      expect(changeData().evidenceItems).toEqual([
        expect.objectContaining({
          id: 'r1',
          title: 'Earliest upload',
          file: null,
        }),
      ]);
      expect(changeData().evidenceAndReferences).toBe(
        '<p><strong>[1]</strong> Earliest upload (Media, 14 Aug 2019) — <a href="https://video.example.org/1">https://video.example.org/1</a></p>',
      );
      expect(action().changes.fields).toEqual(['evidenceAndReferences']);
    });

    it('ignores the evidence text when the references are sent', async () => {
      await service.update(
        ID,
        {
          evidence: [reference],
          evidenceAndReferences: 'free text',
          baseVersion: 3,
        },
        by,
      );
      expect(changeData().evidenceAndReferences).not.toContain('free text');
    });

    it('refuses a reference without a title, and changes nothing', async () => {
      await expect(
        service.update(ID, { evidence: [{ ...reference, title: ' ' }] }, by),
      ).rejects.toThrow(/needs a title/);
      expect(updateQuery.set).not.toHaveBeenCalled();
    });

    it('takes the file away with a reference that is removed', async () => {
      stored = story({
        evidenceItems: [
          {
            ...reference,
            notes: '',
            file: { name: 'a.jpg', mimeType: 'image/jpeg', size: 5 },
          },
        ] as never,
      });
      await service.update(ID, { evidence: [], baseVersion: 3 }, by);
      expect(storage.delete).toHaveBeenCalledWith(
        'stories/story-2026-001/evidence/r1',
      );
    });

    it('does not save the same references again', async () => {
      stored = story({
        evidenceItems: [{ ...reference, notes: '', file: null }] as never,
      });
      await service.update(ID, { evidence: [reference], baseVersion: 3 }, by);
      expect(updateQuery.set).not.toHaveBeenCalled();
    });

    describe('the files of the claim', () => {
      const viewer = (...permissions: string[]) =>
        ({ id: 'checker-1', permissions }) as never;
      beforeEach(() => {
        listQuery.getCount = jest.fn().mockResolvedValue(1);
      });

      it('are for someone who sees only their own stories when the file came with one of those', async () => {
        await expect(
          service.seesClaimFile('wamid.a=', viewer('story.view')),
        ).resolves.toBe(true);
        expect(listQuery.where).toHaveBeenCalledWith(
          expect.stringContaining('unnest(i."attachmentUrls")'),
          { address: '/tipline/media/wamid.a%3D' },
        );
        expect(listQuery.andWhere).toHaveBeenCalledWith(
          'story.assigneeId = :assigneeId',
          { assigneeId: 'checker-1' },
        );
        listQuery.getCount.mockResolvedValueOnce(0);
        await expect(
          service.seesClaimFile('wamid.other', viewer('story.view')),
        ).resolves.toBe(false);
      });

      it('are looked for in every story by someone who sees them all', async () => {
        await service.seesClaimFile(
          'wamid.a',
          viewer('story.view', 'story.view_all'),
        );
        expect(listQuery.andWhere).not.toHaveBeenCalled();
      });

      it('are not for someone who may not see stories', async () => {
        await expect(
          service.seesClaimFile('wamid.a', viewer('config.manage')),
        ).resolves.toBe(false);
        expect(listQuery.getCount).not.toHaveBeenCalled();
      });
    });

    describe('the pictures in the text', () => {
      const png = solidPng(2, 2, [10, 20, 30]);
      const name = createHash('sha256').update(png).digest('hex').slice(0, 32);

      it('keeps a picture under a name made from it and answers the address for the text', async () => {
        stored = story();
        await expect(
          service.addTextImage(ID, png, 'image/png', by),
        ).resolves.toBe(`/stories/${stored.id}/text-images/${name}`);
        expect(storage.put).toHaveBeenCalledWith(
          `stories/story-2026-001/text/${name}`,
          png,
          'image/png',
        );
        expect(action()).toMatchObject({ action: 'story.text_image_added' });
      });

      it('refuses a file that is not the picture it says, one that is too big, and a story that cannot be changed', async () => {
        stored = story();
        for (const [data, type] of [
          [Buffer.from('<svg/>'), 'image/svg+xml'],
          [Buffer.from('<html>'), 'image/png'],
          [png, 'image/jpeg'],
        ] as const) {
          await expect(
            service.addTextImage(ID, data, type, by),
          ).rejects.toThrow(/PNG, JPEG or WebP/);
        }
        await expect(
          service.addTextImage(
            ID,
            Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024)]),
            'image/png',
            by,
          ),
        ).rejects.toThrow(/at most 5 MB/);
        stored = story({ status: 'published' });
        await expect(
          service.addTextImage(ID, png, 'image/png', by),
        ).rejects.toThrow(/published/);
        expect(storage.put).not.toHaveBeenCalled();
      });

      it('is read by someone who may see the story, and nothing but a picture name reaches storage', async () => {
        stored = story();
        storage.get.mockResolvedValueOnce({ data: png, mimeType: 'image/png' });
        await expect(
          service.textImage(ID, name, by.user),
        ).resolves.toMatchObject({ mimeType: 'image/png' });
        storage.get.mockClear();
        await expect(
          service.textImage(ID, '../evidence/r1', by.user),
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(storage.get).not.toHaveBeenCalled();
      });
    });

    describe('their files', () => {
      const saved = () =>
        story({
          evidenceItems: [{ ...reference, notes: '', file: null }] as never,
        });
      const photo = {
        data: Buffer.from('jpeg'),
        mimeType: 'image/jpeg',
        name: 'flood.jpg',
      };

      it('keeps a photo and says so on the reference', async () => {
        stored = saved();
        await service.attachEvidenceFile(ID, 'r1', photo, by);
        expect(storage.put).toHaveBeenCalledWith(
          'stories/story-2026-001/evidence/r1',
          photo.data,
          'image/jpeg',
        );
        expect(changeData().evidenceItems[0].file).toEqual({
          name: 'flood.jpg',
          mimeType: 'image/jpeg',
          size: 4,
          // What tells a replaced file from the same one when the story is published again
          hash: createHash('sha256').update('jpeg').digest('hex'),
        });
        expect(action()).toMatchObject({ action: 'story.evidence_file_added' });
      });

      it('keeps a recording and a PDF, a recording under one name for its type', async () => {
        stored = saved();
        await service.attachEvidenceFile(
          ID,
          'r1',
          { ...photo, name: 'note.m4a', mimeType: 'audio/x-m4a' },
          by,
        );
        expect(storage.put).toHaveBeenLastCalledWith(
          'stories/story-2026-001/evidence/r1',
          photo.data,
          'audio/mp4',
        );
        expect(changeData().evidenceItems[0].file.mimeType).toBe('audio/mp4');
        stored = saved();
        const pdf = Buffer.from('%PDF-1.7 body');
        await service.attachEvidenceFile(
          ID,
          'r1',
          { data: pdf, name: 'report.pdf', mimeType: 'application/pdf' },
          by,
        );
        expect(storage.put).toHaveBeenLastCalledWith(
          'stories/story-2026-001/evidence/r1',
          pdf,
          'application/pdf',
        );
      });

      it('refuses a file called a PDF that does not start as one, and keeps nothing', async () => {
        stored = saved();
        await expect(
          service.attachEvidenceFile(
            ID,
            'r1',
            {
              data: Buffer.from('<html><script>alert(1)</script></html>'),
              name: 'report.pdf',
              mimeType: 'application/pdf',
            },
            by,
          ),
        ).rejects.toThrow('The file is not a PDF');
        expect(storage.put).not.toHaveBeenCalled();
        expect(updateQuery.execute).not.toHaveBeenCalled();
      });

      it('writes the file on the references as they are when it is saved, so what others saved meanwhile is kept', async () => {
        stored = saved();
        const other = {
          ...reference,
          id: 'r2',
          title: 'Added by someone',
          notes: '',
          file: null,
        };
        storage.put.mockImplementationOnce(async () => {
          // While the file uploads, someone else adds a reference and saves
          stored = story({
            version: 4,
            evidenceItems: [
              { ...reference, notes: '', file: null },
              other,
            ] as never,
          });
        });
        await service.attachEvidenceFile(ID, 'r1', photo, by);
        expect(changeData().evidenceItems).toHaveLength(2);
        expect(changeData().evidenceItems[0].file).toMatchObject({
          name: 'flood.jpg',
        });
        expect(changeData().evidenceItems[1]).toEqual(other);
        // and only if nobody has saved since that was read
        expect(updateQuery.andWhere).toHaveBeenCalledWith(
          'version = :baseVersion',
          {
            baseVersion: 4,
          },
        );
      });

      it('works it out again when someone saves at the very moment it writes, and gives up after three tries', async () => {
        stored = saved();
        updateQuery.execute
          .mockResolvedValueOnce({ affected: 0 })
          .mockResolvedValueOnce({ affected: 1 });
        await service.attachEvidenceFile(ID, 'r1', photo, by);
        expect(updateQuery.execute).toHaveBeenCalledTimes(2);
        expect(audit.record).toHaveBeenCalledTimes(1);

        updateQuery.execute.mockReset().mockResolvedValue({ affected: 0 });
        audit.record.mockClear();
        await expect(
          service.attachEvidenceFile(ID, 'r1', photo, by),
        ).rejects.toThrow(/changed this story at the same time/);
        expect(updateQuery.execute).toHaveBeenCalledTimes(3);
        expect(audit.record).not.toHaveBeenCalled();
      });

      it('takes the file away again when the reference was removed while it uploaded', async () => {
        stored = saved();
        storage.put.mockImplementationOnce(async () => {
          stored = story({ version: 4, evidenceItems: [] as never });
        });
        await expect(
          service.attachEvidenceFile(ID, 'r1', photo, by),
        ).rejects.toThrow(/removed while the file was being added/);
        expect(storage.delete).toHaveBeenCalledWith(
          'stories/story-2026-001/evidence/r1',
        );
        expect(updateQuery.execute).not.toHaveBeenCalled();
      });

      it('keeps the file when the story, not the reference, is what could not be found after the upload', async () => {
        stored = saved();
        storage.put.mockImplementationOnce(async () => {
          stored = null;
        });
        await expect(
          service.attachEvidenceFile(ID, 'r1', photo, by),
        ).rejects.toThrow('Story not found');
        expect(storage.delete).not.toHaveBeenCalled();
      });

      it('is refused when the story was published while the file uploaded', async () => {
        stored = saved();
        storage.put.mockImplementationOnce(async () => {
          stored = story({
            status: 'published',
            evidenceItems: [{ ...reference, notes: '', file: null }] as never,
          });
        });
        await expect(
          service.attachEvidenceFile(ID, 'r1', photo, by),
        ).rejects.toThrow(/is published/);
        expect(updateQuery.execute).not.toHaveBeenCalled();
      });

      it('wants the reference saved first, a file of an accepted type, and not too big', async () => {
        stored = story();
        await expect(
          service.attachEvidenceFile(ID, 'r1', photo, by),
        ).rejects.toThrow(/Save the reference/);
        stored = saved();
        await expect(
          service.attachEvidenceFile(
            ID,
            'r1',
            { ...photo, mimeType: 'application/msword' },
            by,
          ),
        ).rejects.toThrow(/photo.*or a PDF/);
        await expect(
          service.attachEvidenceFile(
            ID,
            'r1',
            {
              ...photo,
              mimeType: 'application/pdf',
              data: Buffer.alloc(25 * 1024 * 1024 + 1),
            },
            by,
          ),
        ).rejects.toThrow(/at most 25 MB/);
        await expect(
          service.attachEvidenceFile(
            ID,
            'r1',
            { ...photo, data: Buffer.alloc(10 * 1024 * 1024 + 1) },
            by,
          ),
        ).rejects.toThrow(/at most 10 MB/);
        expect(storage.put).not.toHaveBeenCalled();
      });

      it('says so when there is no storage', async () => {
        stored = saved();
        storage.isConfigured.mockReturnValue(false);
        await expect(
          service.attachEvidenceFile(ID, 'r1', photo, by),
        ).rejects.toThrow(/no place to keep files/);
      });

      it('is read by someone who may see the story, and is not found when there is none', async () => {
        stored = story({
          evidenceItems: [
            {
              ...reference,
              notes: '',
              file: { name: 'a.jpg', mimeType: 'image/jpeg', size: 4 },
            },
          ] as never,
        });
        storage.get.mockResolvedValueOnce({
          data: Buffer.from('jpeg'),
          mimeType: 'image/jpeg',
        });
        await expect(
          service.evidenceFile(ID, 'r1', by.user),
        ).resolves.toMatchObject({ name: 'a.jpg', mimeType: 'image/jpeg' });
        await expect(
          service.evidenceFile(ID, 'nope', by.user),
        ).rejects.toBeInstanceOf(NotFoundException);
      });

      it('removes a file and its record', async () => {
        stored = story({
          evidenceItems: [
            {
              ...reference,
              notes: '',
              file: { name: 'a.jpg', mimeType: 'image/jpeg', size: 4 },
            },
          ] as never,
        });
        await service.removeEvidenceFile(ID, 'r1', by);
        expect(changeData().evidenceItems[0].file).toBeNull();
        expect(storage.delete).toHaveBeenCalledWith(
          'stories/story-2026-001/evidence/r1',
        );
        // only if nobody has saved since it was read
        expect(updateQuery.andWhere).toHaveBeenCalledWith(
          'version = :baseVersion',
          {
            baseVersion: 3,
          },
        );
      });
    });
  });

  describe('archive and restore', () => {
    it('keeps the reason for archiving when one is given', async () => {
      await service.archive(
        '11111111-1111-4111-8111-111111111111',
        by,
        '  duplicate investigation ',
      );
      expect(changeData().archivedReason).toBe('duplicate investigation');
      expect(action().changes.reason).toBe('duplicate investigation');
    });

    it('refuses a reason that is too long', async () => {
      await expect(
        service.archive(
          '11111111-1111-4111-8111-111111111111',
          by,
          'x'.repeat(1001),
        ),
      ).rejects.toThrow(/at most 1000/);
    });

    it('archives a story that is not published and says who did it', async () => {
      await service.archive('11111111-1111-4111-8111-111111111111', by);
      expect(changeData()).toMatchObject({ archivedByName: 'Supervisor' });
      expect(changeData().archivedAt).toBeInstanceOf(Date);
      expect(history()).toEqual([
        expect.objectContaining({
          kind: 'archived',
          fromStatus: 'in_progress',
          toStatus: 'in_progress',
        }),
      ]);
      expect(action()).toMatchObject({
        action: 'story.archived',
        changes: { status: 'in_progress' },
      });
    });

    it('refuses a published story and one already archived', async () => {
      stored = story({ status: 'published' });
      await expect(
        service.archive('11111111-1111-4111-8111-111111111111', by),
      ).rejects.toThrow(/Unpublish it first/);
      stored = story({ archivedAt: new Date() });
      await expect(
        service.archive('11111111-1111-4111-8111-111111111111', by),
      ).rejects.toThrow(/already archived/);
    });

    it('restores an archived story, and refuses one that is not archived', async () => {
      stored = story({ archivedAt: new Date(), archivedByName: 'Supervisor' });
      await service.restore('11111111-1111-4111-8111-111111111111', by);
      expect(changeData()).toMatchObject({
        archivedAt: null,
        archivedByName: null,
      });
      expect(action()).toMatchObject({
        action: 'story.restored',
        changes: { archivedBy: 'Supervisor' },
      });

      stored = story();
      await expect(
        service.restore('11111111-1111-4111-8111-111111111111', by),
      ).rejects.toThrow(/is not archived/);
    });
  });

  describe('counts', () => {
    it('counts live stories per status and the archived ones separately', async () => {
      const raw = jest.fn().mockResolvedValue([
        { status: 'pending', archived: false, count: '4' },
        { status: 'in_progress', archived: false, count: '2' },
        { status: 'pending', archived: true, count: '3' },
      ]);
      const query: Record<string, jest.Mock> = { getRawMany: raw };
      for (const name of ['select', 'addSelect', 'groupBy', 'addGroupBy']) {
        query[name] = jest.fn(() => query);
      }
      (repo.createQueryBuilder as jest.Mock).mockReturnValue(query);

      await expect(service.counts()).resolves.toEqual({
        byStatus: {
          pending: 4,
          in_progress: 2,
          ready_for_review: 0,
          final_approval: 0,
          published: 0,
          unpublished: 0,
        },
        archived: 3,
      });
    });
  });

  describe('tag counts', () => {
    const user = (...permissions: string[]) => caller(...permissions).user;

    it('lists the tags in use with how many stories carry each', async () => {
      const query = jest.fn().mockResolvedValue([
        { tag: 'urgent', count: '3' },
        { tag: 'health', count: '1' },
      ]);
      (repo as unknown as { query: jest.Mock }).query = query;

      await expect(service.tagCounts(user('story.view_all'))).resolves.toEqual([
        { tag: 'urgent', count: 3 },
        { tag: 'health', count: 1 },
      ]);
      expect(query.mock.calls[0][0]).not.toContain('assigneeId');
      expect(query.mock.calls[0][1]).toEqual([]);
    });

    it('counts only the stories assigned to someone who may not see them all', async () => {
      const query = jest.fn().mockResolvedValue([]);
      (repo as unknown as { query: jest.Mock }).query = query;

      await service.tagCounts(user('story.view'));

      expect(query.mock.calls[0][0]).toContain('assigneeId" = $1');
      expect(query.mock.calls[0][1]).toEqual([user('story.view').id]);
    });
  });

  describe('counts over a period', () => {
    it('counts the published ones by when they went on the website, and the rest as they stand', async () => {
      const raw = jest.fn().mockResolvedValue([
        { status: 'published', archived: false, count: '9' },
        { status: 'in_progress', archived: false, count: '2' },
      ]);
      const query: Record<string, jest.Mock> = { getRawMany: raw };
      for (const name of ['select', 'addSelect', 'groupBy', 'addGroupBy']) {
        query[name] = jest.fn(() => query);
      }
      const published: Record<string, jest.Mock> = {
        getCount: jest.fn().mockResolvedValue(4),
      };
      for (const name of ['innerJoin', 'where', 'andWhere']) {
        published[name] = jest.fn(() => published);
      }
      (repo.createQueryBuilder as jest.Mock)
        .mockReturnValueOnce(query)
        .mockReturnValueOnce(published);

      const from = new Date('2026-10-12T00:00:00Z');
      const to = new Date('2026-10-18T23:59:59Z');
      const counts = await service.counts(undefined, { from, to });
      expect(counts.byStatus.published).toBe(4);
      expect(counts.byStatus.in_progress).toBe(2);
      expect(published.andWhere).toHaveBeenCalledWith(
        'publication.publishedAt >= :from',
        { from },
      );
      expect(published.andWhere).toHaveBeenCalledWith(
        'publication.publishedAt <= :to',
        { to },
      );
    });
  });

  describe('list order', () => {
    it('can list the most recently changed first', async () => {
      await service.list({ updatedFirst: true });
      expect(listQuery.orderBy).toHaveBeenCalledWith('story.updatedAt', 'DESC');
      await service.list({});
      expect(listQuery.orderBy).toHaveBeenLastCalledWith(
        'story.createdAt',
        'DESC',
      );
    });
  });

  describe('assignableUsers', () => {
    it('lists active users whose role can work on stories', async () => {
      users.findAll.mockResolvedValue([
        writer({ id: 'a' }),
        writer({ id: 'b', isActive: false }),
        writer({
          id: 'c',
          role: { name: 'Auditor', permissions: ['story.view'] },
        }),
      ]);
      expect((await service.assignableUsers()).map((u) => u.id)).toEqual(['a']);
    });
  });

  describe('entity and forEditing reachability & atomic SQL guards', () => {
    const factChecker = {
      ...by.user,
      id: 'fc-1',
      permissions: ['story.view' as const, 'story.edit' as const],
    };

    it('blocks a fact-checker from reading or editing another user story via entity/forEditing', async () => {
      stored = story({ assigneeId: 'other-user', status: 'in_progress' });
      const storyId = stored.id;
      await expect(service.entity(storyId, factChecker)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(
        service.forEditing(storyId, factChecker),
      ).rejects.toBeInstanceOf(NotFoundException);
      // Own story and supervisor with story.view_all are allowed
      stored = story({ assigneeId: 'fc-1', status: 'in_progress' });
      await expect(service.entity(storyId, factChecker)).resolves.toMatchObject(
        {
          id: storyId,
        },
      );
      await expect(
        service.forEditing(storyId, factChecker),
      ).resolves.toMatchObject({
        id: storyId,
      });
      await expect(service.entity(storyId, by.user)).resolves.toMatchObject({
        id: storyId,
      });
    });

    it('enforces atomic status and archive guards in update, archive and restore', async () => {
      stored = story({ status: 'in_progress', archivedAt: null });
      const storyId = stored.id;
      await service.update(storyId, { title: 'Updated' }, by);
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status IN (:...statuses)',
        { statuses: ['pending', 'in_progress'] },
      );
      expect(updateQuery.andWhere).toHaveBeenCalledWith('"archivedAt" IS NULL');

      updateQuery.andWhere.mockClear();
      await service.archive(storyId, by, 'dup');
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        'status <> :notStatus',
        {
          notStatus: 'published',
        },
      );
      expect(updateQuery.andWhere).toHaveBeenCalledWith('"archivedAt" IS NULL');

      updateQuery.andWhere.mockClear();
      stored = story({ status: 'in_progress', archivedAt: new Date() });
      await service.restore(storyId, by);
      expect(updateQuery.andWhere).toHaveBeenCalledWith(
        '"archivedAt" IS NOT NULL',
      );
    });
  });
});

describe('story ID checks', () => {
  it('uses ConflictException and BadRequestException from Nest', () => {
    expect(new ConflictException().getStatus()).toBe(409);
    expect(new BadRequestException().getStatus()).toBe(400);
  });
});
