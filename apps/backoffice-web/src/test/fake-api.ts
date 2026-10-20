/**
 * A small in-memory API for the tests of the screens: it answers the operations they send the way the real one does
 * (filters, pages, the changes a mutation makes) from a few records that are reset before each test. It replaces
 * `execute`, so a screen is tried with its real queries and mutations, not with a mock of its own components.
 */
import { GraphqlError } from '../graphql/transport';

interface Operation {
  toString(): string;
}

export interface FakeIntake {
  id: string;
  intakeId: string;
  channel: string;
  title: string | null;
  description: string;
  suggestedTitle: string;
  url: string | null;
  attachmentUrls: string[];
  senderEmail: string | null;
  receivedAt: string;
  state: 'NEW' | 'ADMITTED' | 'REJECTED';
  rejectionReason: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
}

export interface FakeStory {
  id: string;
  storyId: string;
  title: string;
  status: string;
  categoryId: string | null;
  verdictId: string | null;
  assignee: { id: string; name: string } | null;
  updatedAt: string;
  archivedAt: string | null;
  archivedByName: string | null;
  version: number;
  // What the workspace shows; a story that does not set them has the defaults of `detailOf`
  claim?: string;
  subtitle?: string;
  researchNotes?: string;
  ratingJustification?: string;
  evidenceAndReferences?: string;
  imageUrl?: string | null;
  publication?: Record<string, unknown> | null;
  researchSavedAt?: string | null;
}

const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

const intake = (n: number, over: Partial<FakeIntake> = {}): FakeIntake => ({
  id: `i${n}`,
  intakeId: `INTAKE-2026-000${n}`,
  channel: 'website',
  title: null,
  description: `Claim number ${n}`,
  suggestedTitle: `[TEMP] Claim number ${n}`,
  url: null,
  attachmentUrls: [],
  senderEmail: null,
  receivedAt: ago(n * 10),
  state: 'NEW',
  rejectionReason: null,
  decidedAt: null,
  decidedByName: null,
  ...over,
});

export const makeStory = (
  n: number,
  over: Partial<FakeStory> = {},
): FakeStory => ({
  id: `s${n}`,
  storyId: `STORY-2026-00${n}`,
  title: `Story number ${n}`,
  status: 'IN_PROGRESS',
  categoryId: 'c1',
  verdictId: null,
  assignee: { id: 'u2', name: 'Kwame Mensah' },
  updatedAt: ago(n),
  archivedAt: null,
  archivedByName: null,
  version: 1,
  ...over,
});

export const state = {
  intakes: [] as FakeIntake[],
  stories: [] as FakeStory[],
  calls: [] as { name: string; variables: unknown }[],
  /** Ticked review criteria by story ID, and what happened to each story, oldest first */
  ticks: {} as Record<string, string[]>,
  history: {} as Record<
    string,
    {
      at: string;
      byName: string | null;
      kind: string;
      fromStatus: string | null;
      toStatus: string;
      remark: string | null;
    }[]
  >,
  publishingConfigured: true,
  failNext: null as { name: string; error: GraphqlError } | null,
};

export function resetFakeApi() {
  state.calls = [];
  state.failNext = null;
  state.ticks = {};
  state.history = {};
  state.publishingConfigured = true;
  state.intakes = [
    intake(1, {
      channel: 'whatsapp',
      description: 'Is this video real?',
      attachmentUrls: ['https://example.org/clip.mp4'],
    }),
    intake(2, {
      description: 'A link asking for ID numbers',
      url: 'https://example.org/voucher',
    }),
    intake(3, { channel: 'telegram' }),
    intake(4, { channel: 'radio', title: 'Radio claim' }),
    intake(5),
    intake(6, {
      state: 'REJECTED',
      rejectionReason: 'Not a claim that can be checked',
      decidedByName: 'Lucas Martin',
      description: 'Old rumour',
    }),
  ];
  state.stories = [
    makeStory(1, { status: 'PENDING', assignee: null }),
    makeStory(2, {
      categoryId: 'c2',
      verdictId: 'v1',
      status: 'FINAL_APPROVAL',
    }),
    makeStory(3, { status: 'PUBLISHED', verdictId: 'v2' }),
    makeStory(4, {
      archivedAt: ago(60),
      archivedByName: 'Amina Diallo',
      status: 'READY_FOR_REVIEW',
      verdictId: 'v1',
    }),
  ];
}
resetFakeApi();

const CATEGORIES = [
  { id: 'c1', name: 'Politics', description: 'Elections', position: 1 },
  { id: 'c2', name: 'Economy', description: 'Prices', position: 2 },
];
const VERDICTS = [
  {
    id: 'v1',
    name: 'Misleading',
    description: 'Deceptive',
    colour: '#ea580c',
    iconUrl: null,
    position: 1,
  },
  {
    id: 'v2',
    name: 'Correct',
    description: 'Accurate',
    colour: '#059669',
    iconUrl: '/verdicts/v2/icon',
    position: 2,
  },
];
const PEOPLE = [
  { id: 'u1', name: 'Amina Diallo', roleName: 'Supervisor' },
  { id: 'u2', name: 'Kwame Mensah', roleName: 'Fact-checker' },
  { id: 'u3', name: 'Priya Nair', roleName: 'Fact-checker' },
];
const INTAKE_CRITERIA = [
  { id: 'k1', text: 'Is the claim of public interest?', position: 1 },
  { id: 'k2', text: 'Can it be verified?', position: 2 },
];

const REVIEW_CRITERIA = [
  { id: 'r1', text: 'The headline matches the verdict', position: 1 },
  {
    id: 'r2',
    text: 'Every finding is backed by a cited reference',
    position: 2,
  },
  { id: 'r3', text: 'The wording is clear and neutral', position: 3 },
];

const nameOf = (operation: Operation): string =>
  /(?:query|mutation)\s+(\w+)/.exec(operation.toString())?.[1] ?? '';

const page = <T>(rows: T[], paging?: { limit?: number; offset?: number }) => ({
  total: rows.length,
  items: rows.slice(
    paging?.offset ?? 0,
    (paging?.offset ?? 0) + (paging?.limit ?? 50),
  ),
});

const must = <T>(found: T | undefined, message: string): T => {
  if (!found) throw new GraphqlError(message, 'NOT_FOUND');
  return found;
};

const find = (id: string): FakeStory =>
  must(
    state.stories.find((s) => s.id === id || s.storyId === id),
    'Story not found',
  );

function advance(
  found: FakeStory,
  to: string,
  kind: string,
  remark: string | null,
) {
  (state.history[found.id] ??= []).push({
    at: new Date().toISOString(),
    byName: 'Lucas Martin',
    kind,
    fromStatus: found.status,
    toStatus: to,
    remark,
  });
  found.status = to;
  found.updatedAt = new Date().toISOString();
}

/** The story as the workspace asks for it: the summary fields and the texts, with defaults for what is not set. */
function detailOf(found: FakeStory) {
  const ticked = state.ticks[found.id] ?? [];
  return {
    ...found,
    description:
      'Clip shared in several groups claims to show streets under water.',
    claim: found.claim ?? '',
    subtitle: found.subtitle ?? '',
    researchNotes: found.researchNotes ?? '',
    ratingJustification: found.ratingJustification ?? '',
    evidenceAndReferences: found.evidenceAndReferences ?? '',
    tags: [],
    imageUrl: found.imageUrl ?? null,
    createdAt: ago(900),
    submittedAt: null,
    researchSavedAt: found.researchSavedAt ?? null,
    intakes: [
      {
        id: 'i1',
        intakeId: 'INTAKE-2026-0001',
        channel: 'whatsapp',
        receivedAt: ago(800),
        url: null,
      },
    ],
    reviewChecklist: REVIEW_CRITERIA.map((c) => ({
      text: c.text,
      checked: ticked.includes(c.id),
    })),
    lastRemark: null,
    publication: found.publication ?? null,
  };
}

type Variables = Record<string, any> | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function fakeExecute(
  operation: Operation,
  variables?: Variables,
): Promise<unknown> {
  const name = nameOf(operation);
  state.calls.push({ name, variables });
  if (state.failNext?.name === name) {
    const { error } = state.failNext;
    state.failNext = null;
    throw error;
  }
  const v = variables ?? {};
  switch (name) {
    case 'Intakes': {
      const f = v.filter ?? {};
      const search = String(f.search ?? '').toLowerCase();
      const rows = state.intakes.filter(
        (i) =>
          (!f.state || i.state === f.state) &&
          (!f.channel || i.channel === f.channel) &&
          (!search ||
            `${i.intakeId} ${i.title ?? ''} ${i.description}`
              .toLowerCase()
              .includes(search)) &&
          (!f.from || i.receivedAt >= f.from) &&
          (!f.to || i.receivedAt <= f.to),
      );
      return { intakes: page(rows, v.page) };
    }
    case 'IntakeCount':
    case 'NewIntakeCount':
      return {
        intakes: {
          total: state.intakes.filter((i) => i.state === 'NEW').length,
        },
      };
    case 'SimilarIntakes':
      return {
        similarIntakes:
          v.id === 'i1'
            ? state.intakes.filter((i) => i.id === 'i2' && i.state === 'NEW')
            : [],
      };
    case 'AdmitIntake': {
      const input = v.input;
      const found = must(
        state.intakes.find((i) => i.id === input.intakeId),
        'Intake not found',
      );
      for (const id of [found.id, ...(input.additionalIntakeIds ?? [])]) {
        const other = state.intakes.find((i) => i.id === id);
        if (other) other.state = 'ADMITTED';
      }
      const created = makeStory(state.stories.length + 1, {
        title: input.title,
        status: 'PENDING',
        assignee: null,
      });
      state.stories.unshift(created);
      return { admitIntake: { id: created.id, storyId: created.storyId } };
    }
    case 'RejectIntake': {
      const found = must(
        state.intakes.find((i) => i.id === v.id),
        'Intake not found',
      );
      found.state = 'REJECTED';
      found.rejectionReason = v.reason ?? null;
      return { rejectIntake: { id: found.id, intakeId: found.intakeId } };
    }
    case 'RestoreIntake': {
      const found = must(
        state.intakes.find((i) => i.id === v.id),
        'Intake not found',
      );
      found.state = 'NEW';
      found.rejectionReason = null;
      return { restoreIntake: { id: found.id, intakeId: found.intakeId } };
    }
    case 'Categories':
      return { categories: CATEGORIES };
    case 'Verdicts':
      return { verdicts: VERDICTS };
    case 'AssignableUsers':
      return { assignableUsers: PEOPLE };
    case 'Criteria':
      return {
        criteria: v.kind === 'INTAKE' ? INTAKE_CRITERIA : REVIEW_CRITERIA,
      };
    case 'Stories': {
      const f = v.filter ?? {};
      const search = String(f.search ?? '').toLowerCase();
      const rows = state.stories.filter(
        (s) =>
          !!s.archivedAt === !!f.archived &&
          (!f.categoryId || s.categoryId === f.categoryId) &&
          (!f.assigneeId || s.assignee?.id === f.assigneeId) &&
          (!f.status ||
            s.status === f.status ||
            (f.status === 'FINAL_APPROVAL' && s.status === 'UNPUBLISHED')) &&
          (!f.from || s.updatedAt >= f.from) &&
          (!f.to || s.updatedAt <= f.to) &&
          (!search || `${s.storyId} ${s.title}`.toLowerCase().includes(search)),
      );
      return { stories: page(rows, v.page) };
    }
    case 'StoryCounts': {
      const live = state.stories.filter((s) => !s.archivedAt);
      const count = (status: string) =>
        live.filter((s) => s.status === status).length;
      return {
        storyCounts: {
          pending: count('PENDING'),
          inProgress: count('IN_PROGRESS'),
          readyForReview: count('READY_FOR_REVIEW'),
          finalApproval: count('FINAL_APPROVAL'),
          published: count('PUBLISHED'),
          unpublished: count('UNPUBLISHED'),
          archived: state.stories.length - live.length,
        },
      };
    }
    case 'AssignStory': {
      const found = must(
        state.stories.find((s) => s.id === v.id),
        'Story not found',
      );
      found.assignee = must(
        PEOPLE.find((p) => p.id === v.userId),
        'User not found',
      );
      return {
        assignStory: {
          id: found.id,
          storyId: found.storyId,
          assignee: found.assignee,
        },
      };
    }
    case 'RestoreStory': {
      const found = must(
        state.stories.find((s) => s.id === v.id),
        'Story not found',
      );
      found.archivedAt = null;
      found.archivedByName = null;
      return { restoreStory: { id: found.id, storyId: found.storyId } };
    }
    case 'Story': {
      const found = find(v.id);
      return { story: detailOf(found) };
    }
    case 'StoryHistory': {
      const found = find(v.id);
      return {
        storyHistory: [
          {
            id: `${found.id}-0`,
            at: ago(500),
            byName: 'Amina Diallo',
            kind: 'admitted',
            fromStatus: null,
            toStatus: 'PENDING',
            remark: null,
          },
          ...(state.history[found.id] ?? []).map((entry, index) => ({
            id: `${found.id}-${index + 1}`,
            ...entry,
          })),
        ],
      };
    }
    case 'PublishingStatus':
      return { publishingStatus: { configured: state.publishingConfigured } };
    case 'UpdateStory': {
      const { id, baseVersion, ...changes } = v.input;
      const found = find(id);
      if (baseVersion !== found.version) {
        throw new GraphqlError(
          'The story was changed by someone else',
          'CONFLICT',
        );
      }
      Object.assign(found, changes);
      if ('claim' in changes || 'researchNotes' in changes) {
        found.researchSavedAt = new Date().toISOString();
      }
      found.version += 1;
      found.updatedAt = new Date().toISOString();
      return { updateStory: detailOf(found) };
    }
    case 'SubmitStoryForReview': {
      const found = find(v.id);
      if (found.status !== 'IN_PROGRESS') {
        throw new GraphqlError(
          'The story is not in progress, so it cannot be submitted',
          'CONFLICT',
        );
      }
      if (!found.claim?.trim() || !found.ratingJustification?.trim()) {
        throw new GraphqlError(
          'Fill in the following before submitting the report: claim, rating justification',
          'BAD_REQUEST',
        );
      }
      advance(found, 'READY_FOR_REVIEW', 'advanced', null);
      return { submitStoryForReview: { id: found.id, status: found.status } };
    }
    case 'SetStoryReviewChecks': {
      const found = find(v.id);
      state.ticks[found.id] = v.checks
        .filter((c: { checked: boolean }) => c.checked)
        .map((c: { criterionId: string }) => c.criterionId);
      return { setStoryReviewChecks: { id: found.id, reviewChecklist: [] } };
    }
    case 'SetStoryVerdict': {
      const found = find(v.id);
      found.verdictId = v.verdictId ?? null;
      return { setStoryVerdict: { id: found.id, verdictId: found.verdictId } };
    }
    case 'ApproveStoryReview': {
      const found = find(v.id);
      if (found.status !== 'READY_FOR_REVIEW') {
        throw new GraphqlError('The story is not ready for review', 'CONFLICT');
      }
      if ((state.ticks[found.id] ?? []).length < REVIEW_CRITERIA.length) {
        throw new GraphqlError(
          'Tick every item of the review checklist before approving',
          'BAD_REQUEST',
        );
      }
      advance(found, 'FINAL_APPROVAL', 'advanced', null);
      return { approveStoryReview: { id: found.id, status: found.status } };
    }
    case 'MoveStoryBack': {
      const found = find(v.id);
      if (!String(v.remark).trim())
        throw new GraphqlError('A remark is required', 'BAD_REQUEST');
      advance(found, v.toStatus, 'sent_back', v.remark);
      return { moveStoryBack: { id: found.id, status: found.status } };
    }
    case 'PublishStory': {
      const found = find(v.id);
      if (found.status !== 'FINAL_APPROVAL') {
        throw new GraphqlError(
          'The story is not in final approval, so it cannot be published',
          'CONFLICT',
        );
      }
      advance(found, 'PUBLISHED', 'advanced', null);
      found.publication = {
        action: 'PUBLISH',
        state: 'DONE',
        attempts: 1,
        lastError: null,
        nextAttemptAt: null,
        publishedAt: new Date().toISOString(),
        requestedAt: new Date().toISOString(),
        requestedByName: 'Lucas Martin',
        upToDate: true,
        url: 'https://site.example.org/fact-checks/story',
        remark: null,
      };
      return { publishStory: { id: found.id, status: found.status } };
    }
    case 'UnpublishStory': {
      const found = find(v.id);
      advance(found, 'UNPUBLISHED', 'advanced', v.remark);
      found.publication = {
        ...(found.publication ?? {}),
        action: 'UNPUBLISH',
        state: 'DONE',
        remark: v.remark,
        url: null,
      };
      return { unpublishStory: { id: found.id, status: found.status } };
    }
    case 'RetryStoryPublication': {
      const found = find(v.id);
      return { retryStoryPublication: { id: found.id, status: found.status } };
    }
    case 'ArchiveStory': {
      const found = find(v.id);
      found.archivedAt = new Date().toISOString();
      found.archivedByName = 'Lucas Martin';
      return { archiveStory: { id: found.id, storyId: found.storyId } };
    }
    default:
      throw new Error(`The fake API has no answer for ${name}`);
  }
}
