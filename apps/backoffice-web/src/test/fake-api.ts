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
  /** What each of them is, as the API says: image, audio, video, document or file */
  attachmentKinds: string[];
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
  /** What the fact-checker proposed; empty on a story that was not given one */
  proposedVerdictId?: string | null;
  tags?: string[];
  flags?: string[];
  assignee: { id: string; name: string } | null;
  updatedAt: string;
  archivedAt: string | null;
  archivedByName: string | null;
  version: number;
  // What the workspace shows; a story that does not set them has the defaults of `detailOf`
  claim?: string;
  subtitle?: string;
  methodology?: string;
  researchNotes?: string;
  imageAltText?: string;
  ratingJustification?: string;
  evidenceAndReferences?: string;
  evidence?: {
    id: string;
    kind: string;
    title: string;
    observed?: string;
    link?: string;
    notes?: string;
    file?: { name: string; mimeType: string; size: number } | null;
  }[];
  /** The tiplines the story's intakes came through; website when not set */
  channels?: string[];
  verdictSetByName?: string | null;
  archivedReason?: string | null;
  attachmentUrls?: string[];
  imageUrl?: string | null;
  publication?: Record<string, unknown> | null;
  lastRemark?: Record<string, unknown> | null;
  researchSavedAt?: string | null;
  /** The editor has ticked a criterion or set the verdict since the report was submitted */
  reviewStarted?: boolean;
  /** What came of emailing the senders */
  submitterNotice?: Record<string, unknown> | null;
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
  attachmentKinds: [],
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

export interface FakeUser {
  id: string;
  email: string;
  name: string;
  roleId: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  passwordChangedAt: string | null;
  openStories: number;
  avatarUrl?: string | null;
  invitationExpiresAt?: string | null;
}

export interface FakeRole {
  id: string;
  key: string;
  name: string;
  description: string | null;
  permissions: string[];
  /** What is written in each language but English */
  translations?: Record<string, { name?: string; description?: string }>;
}

export interface FakeNotification {
  id: string;
  kind: string;
  storyNumber: string | null;
  storyTitle: string | null;
  byName: string | null;
  remark: string | null;
  toStatus: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface FakeLanguage {
  id: string;
  code: string;
  name: string;
  baseLanguageCode: string | null;
  isBuiltIn: boolean;
  isDefault: boolean;
}

/** A text in each language: what was written, or nothing for "inherited" */
export type FakeTexts = Record<
  string,
  { name?: string; description?: string; text?: string }
>;

export interface FakeConfigItem {
  id: string;
  colour?: string;
  iconUrl?: string | null;
  kind?: string;
  storyCount?: number;
  /** Intake criteria: whether the item has to be ticked, and the flag a ticked optional one gives the story */
  required?: boolean;
  flag?: string | null;
  texts: FakeTexts;
}

export interface FakeMenuItem {
  id: string;
  kind: 'SUBMIT_CLAIM' | 'REPLY';
  texts: Record<string, { label?: string; reply?: string }>;
}

export interface FakeBotMessage {
  id: string;
  key: string;
  texts: Record<string, { text?: string }>;
}

/** The delivered text of each bot message, as the API sends it (the Greetings one differs from what the test starts with) */
const MESSAGE_DEFAULTS: Record<
  string,
  { languageCode: string; text: string }[]
> = {
  welcome: [
    { languageCode: 'en', text: 'Welcome to the iVerify tipline.' },
    { languageCode: 'fr', text: 'Bienvenue sur la ligne d’alerte iVerify.' },
  ],
  menu_button: [{ languageCode: 'en', text: 'Options' }],
  inactive: [
    { languageCode: 'en', text: 'The tipline is not receiving claims.' },
  ],
};

export const state = {
  tiplineMenu: [] as FakeMenuItem[],
  tiplineMessages: [] as FakeBotMessage[],
  tiplineWhatsapp: {
    configured: true,
    online: true,
    displayPhoneNumber: '+232 30 968 702',
    verifiedName: 'iVerify',
    entryPoint: 'https://wa.me/23230968702',
    error: null as string | null,
    checkedAt: '2026-10-22T09:00:00.000Z' as string | null,
    webhookPath: '/triage/tipline/whatsapp/webhook',
  },
  tiplineMessenger: {
    configured: false,
    online: false,
    displayPhoneNumber: null as string | null,
    verifiedName: null as string | null,
    entryPoint: null as string | null,
    error: null as string | null,
    checkedAt: null as string | null,
    webhookPath: '/triage/tipline/messenger/webhook',
  },
  whatsappEnabled: true,
  messengerEnabled: false,
  languages: [] as FakeLanguage[],
  verdictItems: [] as FakeConfigItem[],
  categoryItems: [] as FakeConfigItem[],
  criterionItems: [] as FakeConfigItem[],
  /** The intake checklist the admit dialog is given (a test changes it to try optional items) */
  intakeCriteria: [] as FakeIntakeCriterion[],
  storySettings: {
    aspectWidth: 16,
    aspectHeight: 9,
    storageConfigured: true,
    thumbnailUrl: '/settings/stories/thumbnail',
  },
  users: [] as FakeUser[],
  roles: [] as FakeRole[],
  notifications: [] as FakeNotification[],
  /** Whether the back office can send email; without it the link of an invitation is given to the admin */
  mailConfigured: true,
  /** The saved filters (folders under Intake and Stories); `names` is by language, the English one is the main name */
  savedFilters: [] as {
    id: string;
    scope: 'INTAKE' | 'STORY';
    colour: string;
    names: Record<string, string>;
    filters: { key: string; value: string }[];
  }[],
  /** The links of invitations by their secret */
  invitations: {} as Record<
    string,
    {
      state: 'VALID' | 'EXPIRED' | 'USED' | 'UNKNOWN';
      name?: string;
      email?: string;
      purpose?: string;
    }
  >,
  intakes: [] as FakeIntake[],
  stories: [] as FakeStory[],
  calls: [] as { name: string; variables: unknown }[],
  /** Ticked review criteria by story ID, and what happened to each story, oldest first */
  ticks: {} as Record<string, string[]>,
  finalTicks: {} as Record<string, string[]>,
  history: {} as Record<
    string,
    {
      at: string;
      byName: string | null;
      byRole?: string | null;
      kind: string;
      fromStatus: string | null;
      toStatus: string;
      remark: string | null;
    }[]
  >,
  publishingConfigured: true,
  /** The migration wizard: what Meedan answers to the connection test, and the check that is started */
  migration: {
    probeError: null as GraphqlError | null,
    probe: {
      teamName: 'iVerify Honduras',
      itemsInWorkspace: 293,
      matching: 38,
    },
    /** The check as the API gives it; `reads` is how many times it is read as RUNNING before it is over */
    check: null as null | Record<string, unknown>,
    runningReads: 1,
    reads: 0,
    /** The import as the API gives it once it is over, and how many reads show it still running */
    importJob: null as null | Record<string, unknown>,
    importRunningReads: 1,
    importReads: 0,
  },
  failNext: null as { name: string; error: GraphqlError } | null,
};

export function resetFakeApi() {
  state.migration = {
    probeError: null,
    probe: {
      teamName: 'iVerify Honduras',
      itemsInWorkspace: 293,
      matching: 38,
    },
    check: null,
    runningReads: 1,
    reads: 0,
    importJob: null,
    importRunningReads: 1,
    importReads: 0,
  };
  state.whatsappEnabled = true;
  state.messengerEnabled = false;
  state.tiplineMessenger = {
    configured: false,
    online: false,
    displayPhoneNumber: null,
    verifiedName: null,
    entryPoint: null,
    error: null,
    checkedAt: null,
    webhookPath: '/triage/tipline/messenger/webhook',
  };
  state.tiplineWhatsapp = {
    configured: true,
    online: true,
    displayPhoneNumber: '+232 30 968 702',
    verifiedName: 'iVerify',
    entryPoint: 'https://wa.me/23230968702',
    error: null,
    checkedAt: '2026-10-22T09:00:00.000Z',
    webhookPath: '/triage/tipline/whatsapp/webhook',
  };
  state.tiplineMenu = [
    {
      id: 'tm1',
      kind: 'SUBMIT_CLAIM',
      texts: { en: { label: 'Submit a claim' } },
    },
    {
      id: 'tm2',
      kind: 'REPLY',
      texts: {
        en: { label: 'About', reply: 'This tipline is run by fact-checkers.' },
        fr: { label: 'À propos' },
      },
    },
  ];
  state.tiplineMessages = [
    {
      id: 'bm1',
      key: 'welcome',
      texts: { en: { text: 'Welcome to the tipline.' } },
    },
    { id: 'bm2', key: 'menu_button', texts: { en: { text: 'Options' } } },
    {
      id: 'bm3',
      key: 'inactive',
      texts: {
        en: { text: 'Not taking claims.' },
        fr: { text: 'Pas de demandes.' },
      },
    },
  ];
  state.languages = [
    {
      id: 'l1',
      code: 'en',
      name: 'English',
      baseLanguageCode: null,
      isBuiltIn: true,
      isDefault: true,
    },
    {
      id: 'l2',
      code: 'fr',
      name: 'Français',
      baseLanguageCode: 'en',
      isBuiltIn: true,
      isDefault: false,
    },
    {
      id: 'l3',
      code: 'es',
      name: 'Español',
      baseLanguageCode: 'en',
      isBuiltIn: true,
      isDefault: false,
    },
    {
      id: 'l4',
      code: 'pt-cv',
      name: 'Kabuverdianu',
      baseLanguageCode: 'fr',
      isBuiltIn: false,
      isDefault: false,
    },
  ];
  state.verdictItems = [
    {
      id: 'v1',
      colour: '#EF4444',
      iconUrl: '/verdicts/v1/icon',
      texts: {
        en: { name: 'False', description: 'The information is incorrect.' },
        fr: { name: 'Faux' },
      },
    },
    {
      id: 'v2',
      colour: '#10B981',
      iconUrl: '/verdicts/v2/icon',
      texts: {
        en: { name: 'Correct', description: 'The information is correct.' },
      },
    },
  ];
  state.categoryItems = [
    {
      id: 'c1',
      storyCount: 3,
      texts: {
        en: { name: 'Politics', description: 'Elections and government' },
        fr: { name: 'Politique' },
      },
    },
    {
      id: 'c2',
      storyCount: 0,
      texts: { en: { name: 'Economy', description: '' } },
    },
  ];
  state.intakeCriteria = intakeCriteria();
  state.criterionItems = [
    {
      id: 'k1',
      kind: 'INTAKE',
      texts: {
        en: { text: 'Is the claim of public interest?' },
        fr: { text: "L'affirmation est-elle d'intérêt public ?" },
      },
    },
    {
      id: 'k2',
      kind: 'INTAKE',
      texts: { en: { text: 'Can it be verified?' } },
    },
    {
      id: 'k3',
      kind: 'REVIEW',
      texts: { en: { text: 'Headline matches the verdict' } },
    },
  ];
  state.storySettings = {
    aspectWidth: 16,
    aspectHeight: 9,
    storageConfigured: true,
    thumbnailUrl: '/settings/stories/thumbnail',
  };
  state.roles = [
    {
      id: 'r1',
      key: 'ADMIN',
      name: 'Admin',
      description: 'Full control',
      permissions: [
        'story.view_all',
        'user.manage',
        'role.manage',
        'intake.view',
        'intake.manage',
        'intake.view_contact',
        'story.view',
        'story.edit',
        'story.review',
        'story.set_verdict',
        'story.handle_sensitive',
        'story.assign',
        'story.publish',
        'story.archive',
        'story.unpublish',
      ],
    },
    {
      id: 'r2',
      key: 'EDITOR',
      name: 'Editor',
      description: 'Reviews stories and sets the verdict',
      permissions: [
        'story.view',
        'story.view_all',
        'story.review',
        'story.set_verdict',
      ],
    },
    {
      id: 'r3',
      key: 'FACT_CHECKER',
      name: 'Fact-Checker',
      description: 'Researches claims and writes the report',
      permissions: ['story.view', 'story.edit'],
    },
  ];
  const person = (n: number, over: Partial<FakeUser> = {}): FakeUser => ({
    id: `p${n}`,
    email: `person${n}@example.org`,
    name: `Person ${n}`,
    roleId: 'r3',
    isActive: true,
    mustChangePassword: false,
    lastLoginAt: ago(60 * n),
    createdAt: '2026-03-12T09:00:00.000Z',
    passwordChangedAt: '2026-08-14T09:00:00.000Z',
    openStories: n,
    ...over,
  });
  state.users = [
    person(1, {
      name: 'Amina Diallo',
      email: 'amina@example.org',
      roleId: 'r1',
    }),
    person(2, {
      name: 'Kwame Mensah',
      email: 'kwame@example.org',
      openStories: 5,
    }),
    person(3, {
      name: 'Tomás Silva',
      email: 'tomas@example.org',
      mustChangePassword: true,
      lastLoginAt: null,
      passwordChangedAt: '2026-10-01T09:00:00.000Z',
      invitationExpiresAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      openStories: 0,
    }),
    person(4, {
      name: 'Marc Dubois',
      email: 'marc@example.org',
      isActive: false,
      openStories: 0,
    }),
  ];
  state.calls = [];
  state.notifications = [];
  state.mailConfigured = true;
  state.invitations = {};
  state.savedFilters = [];
  state.failNext = null;
  state.ticks = {};
  state.finalTicks = {};
  state.history = {};
  state.publishingConfigured = true;
  state.intakes = [
    intake(1, {
      channel: 'whatsapp',
      description: 'Is this video real?',
      attachmentUrls: ['https://example.org/clip.mp4'],
      attachmentKinds: ['video'],
    }),
    intake(2, {
      description: 'A link asking for ID numbers',
      url: 'https://example.org/voucher',
    }),
    intake(3, { channel: 'messenger' }),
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
      channels: ['whatsapp'],
    }),
    makeStory(3, { status: 'PUBLISHED', verdictId: 'v2' }),
    makeStory(4, {
      archivedAt: ago(60),
      archivedByName: 'Amina Diallo',
      archivedReason: 'Duplicate of another check',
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
  {
    id: 'u1',
    name: 'Amina Diallo',
    roleName: 'Supervisor',
    avatarUrl: null,
    sensitive: true,
  },
  { id: 'u2', name: 'Kwame Mensah', roleName: 'Fact-checker', avatarUrl: null },
  { id: 'u3', name: 'Priya Nair', roleName: 'Fact-checker', avatarUrl: null },
];
type FakeIntakeCriterion = {
  id: string;
  text: string;
  position: number;
  required: boolean;
  flag: string | null;
};
function intakeCriteria(): FakeIntakeCriterion[] {
  return [
    {
      id: 'k1',
      text: 'Is the claim of public interest?',
      position: 1,
      required: true,
      flag: null,
    },
    {
      id: 'k2',
      text: 'Can it be verified?',
      position: 2,
      required: true,
      flag: null,
    },
  ];
}

const REVIEW_CRITERIA = [
  { id: 'r1', text: 'The headline matches the verdict', position: 1 },
  {
    id: 'r2',
    text: 'Every finding is backed by a cited reference',
    position: 2,
  },
  { id: 'r3', text: 'The wording is clear and neutral', position: 3 },
];

const FRENCH_CRITERIA: Record<string, string> = {
  r1: 'Le titre correspond au verdict',
  r2: "Chaque constat s'appuie sur une référence citée",
};

const FINAL_CRITERIA = [
  { id: 'f1', text: 'Verdict is supported by the evidence', position: 1 },
  {
    id: 'f2',
    text: 'Headline, summary and verdict say the same thing',
    position: 2,
  },
  {
    id: 'f3',
    text: 'Images are cleared for use and have alt text',
    position: 3,
  },
  { id: 'f4', text: 'No spelling errors or broken links', position: 4 },
  { id: 'f5', text: 'Meta cards and share text look right', position: 5 },
];

/** What the API answers when a link is sent: emailed, or (with no email set up) given back. */
const sentLink = (user: FakeUser, purpose: string) => ({
  purpose,
  expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  emailSent: state.mailConfigured,
  link: state.mailConfigured
    ? null
    : 'http://localhost:5173/invite/secret-token',
  user: { id: user.id, name: user.name, email: user.email },
});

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
  // A report that is submitted has not been looked at yet
  if (to === 'READY_FOR_REVIEW') found.reviewStarted = false;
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
    methodology: found.methodology ?? '',
    researchNotes: found.researchNotes ?? '',
    imageAltText: found.imageAltText ?? '',
    ratingJustification: found.ratingJustification ?? '',
    evidenceAndReferences: found.evidenceAndReferences ?? '',
    evidence: (found.evidence ?? []).map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      observed: item.observed ?? '',
      link: item.link ?? '',
      notes: item.notes ?? '',
      fileName: item.file?.name ?? null,
      fileMimeType: item.file?.mimeType ?? null,
      fileSize: item.file?.size ?? null,
      fileUrl: item.file ? `/stories/${found.id}/evidence/${item.id}` : null,
    })),
    verdictSetByName: found.verdictSetByName ?? null,
    archivedReason: found.archivedReason ?? null,
    tags: found.tags ?? [],
    flags: found.flags ?? [],
    proposedVerdictId: found.proposedVerdictId ?? null,
    imageUrl: found.imageUrl ?? null,
    createdAt: ago(900),
    submittedAt: null,
    researchSavedAt: found.researchSavedAt ?? null,
    reviewStarted: found.reviewStarted ?? false,
    submitterNotice: found.submitterNotice ?? null,
    intakes: [
      {
        id: 'i1',
        intakeId: 'INTAKE-2026-0001',
        channel: 'whatsapp',
        receivedAt: ago(800),
        url: null,
        attachmentUrls: found.attachmentUrls ?? [],
        attachmentKinds: (found.attachmentUrls ?? []).map(() => 'video'),
      },
    ],
    reviewChecklist: REVIEW_CRITERIA.map((c) => ({
      text: c.text,
      checked: ticked.includes(c.id),
    })),
    finalChecklist: FINAL_CRITERIA.map((c) => ({
      text: c.text,
      checked: (state.finalTicks[found.id] ?? []).includes(c.id),
    })),
    lastRemark: found.lastRemark ?? null,
    publication: found.publication ?? null,
  };
}

/** The texts of an item in each language, written by the form: `null` and empty mean "inherit" */
function textsFrom(
  translations: {
    languageCode: string;
    name?: string | null;
    description?: string | null;
    text?: string | null;
  }[],
): FakeTexts {
  const texts: FakeTexts = {};
  for (const item of translations) {
    const entry: { name?: string; description?: string; text?: string } = {};
    if (item.name) entry.name = item.name;
    if (item.description) entry.description = item.description;
    if (item.text) entry.text = item.text;
    texts[item.languageCode] = entry;
  }
  return texts;
}

function translationsOf(item: FakeConfigItem) {
  return state.languages.map((l) => {
    const own = item.texts[l.code];
    return {
      languageCode: l.code,
      name: own?.name ?? item.texts['en']?.name ?? '',
      nameInherited: !own?.name,
      description: own?.description ?? item.texts['en']?.description ?? '',
      descriptionInherited: !own?.description,
    };
  });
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
            ? state.intakes
                .filter((i) => i.id === 'i2')
                .map((intake) => ({ intake, reasons: ['LINK', 'FILE'] }))
            : [],
      };
    case 'AdmitIntake': {
      const input = v.input;
      const found = must(
        state.intakes.find((i) => i.id === input.intakeId),
        'Intake not found',
      );
      // Like the API: every required item has to be ticked, and a ticked optional one flags the story
      const ticked = new Set(
        (input.checklist ?? [])
          .filter((tick: { checked: boolean }) => tick.checked)
          .map((tick: { criterionId: string }) => tick.criterionId),
      );
      if (
        state.intakeCriteria.some(
          (item) => item.required && !ticked.has(item.id),
        )
      ) {
        throw new GraphqlError(
          'Tick every required item of the intake checklist before admitting',
          'BAD_USER_INPUT',
        );
      }
      for (const id of [found.id, ...(input.additionalIntakeIds ?? [])]) {
        const other = state.intakes.find((i) => i.id === id);
        if (other) other.state = 'ADMITTED';
      }
      const created = makeStory(state.stories.length + 1, {
        title: input.title,
        status: 'PENDING',
        assignee: null,
        flags: state.intakeCriteria
          .filter((item) => !item.required && item.flag && ticked.has(item.id))
          .map((item) => item.flag as string),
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
    case 'SavedFilters': {
      const shown = state.savedFilters.filter(
        (item) => !v.scope || item.scope === v.scope,
      );
      return {
        savedFilters: shown.map((item, index) => ({
          id: item.id,
          scope: item.scope,
          colour: item.colour,
          name: item.names[v.languageCode] || item.names['en'],
          position: index + 1,
          filters: item.filters,
        })),
      };
    }
    case 'AdminSavedFilters':
      return {
        savedFilters: state.savedFilters.map((item, index) => ({
          id: item.id,
          scope: item.scope,
          colour: item.colour,
          name: item.names['en'],
          position: index + 1,
          filters: item.filters,
          translations: ['en', 'fr', 'es'].map((code) => ({
            languageCode: code,
            name: item.names[code] || item.names['en'],
            nameInherited: !item.names[code],
          })),
        })),
      };
    case 'CreateSavedFilter': {
      const texts = Object.fromEntries(
        (v.input.translations as { languageCode: string; name?: string }[])
          .filter((item) => item.name)
          .map((item) => [item.languageCode, item.name as string]),
      );
      if (!texts['en']) {
        throw new GraphqlError(
          'The English text is required',
          'BAD_USER_INPUT',
        );
      }
      const created = {
        id: `sf${state.savedFilters.length + 1}`,
        scope: v.input.scope,
        colour: v.input.colour,
        names: texts,
        filters: v.input.filters,
      };
      state.savedFilters.push(created);
      return { createSavedFilter: { id: created.id, name: texts['en'] } };
    }
    case 'UpdateSavedFilter': {
      const found = must(
        state.savedFilters.find((item) => item.id === v.input.id),
        'Not found',
      );
      if (v.input.colour) found.colour = v.input.colour;
      for (const item of (v.input.translations ?? []) as {
        languageCode: string;
        name?: string | null;
      }[]) {
        if (item.name) found.names[item.languageCode] = item.name;
        else if (item.languageCode !== 'en')
          delete found.names[item.languageCode];
      }
      return { updateSavedFilter: { id: found.id, name: found.names['en'] } };
    }
    case 'DeleteSavedFilter':
      state.savedFilters = state.savedFilters.filter(
        (item) => item.id !== v.id,
      );
      return { deleteSavedFilter: true };
    case 'Categories':
      return { categories: CATEGORIES };
    case 'Verdicts':
      return { verdicts: VERDICTS };
    case 'AssignableUsers':
      // For a sensitive story, only those who may handle sensitive stories
      return {
        assignableUsers: v.sensitive
          ? PEOPLE.filter((person) => person.sensitive)
          : PEOPLE,
      };
    case 'SetStorySensitive': {
      const found = find(v.id);
      const others = (found.flags ?? []).filter((flag) => flag !== 'SENSITIVE');
      found.flags = v.sensitive ? ['SENSITIVE', ...others] : others;
      found.version += 1;
      return {
        setStorySensitive: {
          id: found.id,
          flags: found.flags,
          assignee: found.assignee,
        },
      };
    }
    case 'Criteria': {
      const list =
        v.kind === 'INTAKE'
          ? state.intakeCriteria
          : v.kind === 'FINAL'
            ? FINAL_CRITERIA
            : REVIEW_CRITERIA;
      // Asked for in French, a checklist comes back with the French texts it has
      return {
        criteria:
          v.languageCode === 'fr'
            ? list.map((item) => ({
                ...item,
                text: FRENCH_CRITERIA[item.id] ?? item.text,
              }))
            : list,
      };
    }
    case 'Stories': {
      const f = v.filter ?? {};
      const search = String(f.search ?? '').toLowerCase();
      const rows = state.stories.filter(
        (s) =>
          !!s.archivedAt === !!f.archived &&
          (!f.categoryId || s.categoryId === f.categoryId) &&
          (!f.assigneeId || s.assignee?.id === f.assigneeId) &&
          (!f.verdictId || s.verdictId === f.verdictId) &&
          (!f.channel || (s.channels ?? ['website']).includes(f.channel)) &&
          (!f.tag || (s.tags ?? []).includes(f.tag)) &&
          (!f.flag || (s.flags ?? []).includes(f.flag)) &&
          (!f.status ||
            s.status === f.status ||
            (f.status === 'FINAL_APPROVAL' && s.status === 'UNPUBLISHED')) &&
          (!f.from || s.updatedAt >= f.from) &&
          (!f.to || s.updatedAt <= f.to) &&
          (!search || `${s.storyId} ${s.title}`.toLowerCase().includes(search)),
      );
      if (f.updatedFirst) {
        rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      }
      return {
        stories: page(
          rows.map((s) => ({ ...s, tags: s.tags ?? [], flags: s.flags ?? [] })),
          v.page,
        ),
      };
    }
    case 'StoryTags': {
      const counts = new Map<string, number>();
      for (const s of state.stories.filter((s) => !s.archivedAt)) {
        for (const tag of s.tags ?? []) {
          counts.set(tag, (counts.get(tag) ?? 0) + 1);
        }
      }
      return {
        storyTags: [...counts]
          .map(([tag, count]) => ({ tag, count }))
          .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
      };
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
          published: live.filter(
            (s) =>
              s.status === 'PUBLISHED' && (!v.from || s.updatedAt >= v.from),
          ).length,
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
      found.archivedReason = null;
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
            byRole: 'Supervisor',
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
      if (changes.evidence) {
        const files = new Map(
          (found.evidence ?? []).map((item) => [item.id, item.file ?? null]),
        );
        found.evidence = changes.evidence.map(
          (item: NonNullable<FakeStory['evidence']>[number]) => ({
            ...item,
            file: files.get(item.id) ?? null,
          }),
        );
        delete changes.evidence;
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
      if (!found.proposedVerdictId) {
        throw new GraphqlError(
          'Fill in the following before submitting the report: proposed verdict',
          'BAD_REQUEST',
        );
      }
      // Like the API: the editor starts from the proposed verdict, unless an editor has chosen one already
      if (!found.verdictId || !found.verdictSetByName) {
        found.verdictId = found.proposedVerdictId;
      }
      advance(found, 'READY_FOR_REVIEW', 'advanced', null);
      return { submitStoryForReview: { id: found.id, status: found.status } };
    }
    case 'WithdrawStoryFromReview': {
      const found = find(v.id);
      if (found.status !== 'READY_FOR_REVIEW') {
        throw new GraphqlError(
          'The story is not ready for review, so it cannot be withdrawn',
          'CONFLICT',
        );
      }
      if (found.reviewStarted) {
        throw new GraphqlError(
          'The editor has started the review, so only the editor can send the story back',
          'CONFLICT',
        );
      }
      advance(found, 'IN_PROGRESS', 'withdrawn', null);
      return {
        withdrawStoryFromReview: { id: found.id, status: found.status },
      };
    }
    case 'SetStoryReviewChecks': {
      const found = find(v.id);
      found.reviewStarted = true;
      state.ticks[found.id] = v.checks
        .filter((c: { checked: boolean }) => c.checked)
        .map((c: { criterionId: string }) => c.criterionId);
      return { setStoryReviewChecks: { id: found.id, reviewChecklist: [] } };
    }
    case 'SetStoryFinalChecks': {
      const found = find(v.id);
      state.finalTicks[found.id] = v.checks
        .filter((c: { checked: boolean }) => c.checked)
        .map((c: { criterionId: string }) => c.criterionId);
      return { setStoryFinalChecks: { id: found.id, finalChecklist: [] } };
    }
    case 'SetStoryVerdict': {
      const found = find(v.id);
      found.reviewStarted = true;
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
    case 'ResendSubmitterEmails': {
      const found = find(v.id);
      return {
        resendSubmitterEmails: { id: found.id, status: found.status },
      };
    }
    case 'RetryStoryPublication': {
      const found = find(v.id);
      return { retryStoryPublication: { id: found.id, status: found.status } };
    }
    case 'ArchiveStory': {
      const found = find(v.id);
      found.archivedAt = new Date().toISOString();
      found.archivedByName = 'Lucas Martin';
      found.archivedReason = v.reason ?? null;
      return { archiveStory: { id: found.id, storyId: found.storyId } };
    }
    case 'Users':
      return {
        users: state.users.map((user) => ({
          ...user,
          avatarUrl: user.avatarUrl ?? null,
          invitationExpiresAt: user.invitationExpiresAt ?? null,
          roleName:
            state.roles.find((role) => role.id === user.roleId)?.name ?? '',
        })),
      };
    case 'Roles': {
      const language = String(v.languageCode ?? 'en');
      return {
        roles: state.roles.map((role) => ({
          ...role,
          name: role.translations?.[language]?.name || role.name,
          description:
            role.translations?.[language]?.description ||
            role.description ||
            null,
          userCount: state.users.filter((user) => user.roleId === role.id)
            .length,
          translations: state.languages.map((item) => {
            const own =
              item.code === 'en' ? undefined : role.translations?.[item.code];
            return {
              languageCode: item.code,
              name: item.code === 'en' ? role.name : (own?.name ?? role.name),
              nameInherited: item.code !== 'en' && !own?.name,
              description:
                item.code === 'en'
                  ? (role.description ?? '')
                  : (own?.description ?? role.description ?? ''),
              descriptionInherited: item.code !== 'en' && !own?.description,
            };
          }),
        })),
      };
    }
    case 'Permissions':
      return { permissions: [] };
    case 'CreateUser': {
      const { name, email, roleId } = v.input;
      if (state.users.some((user) => user.email === email)) {
        throw new GraphqlError(
          'A user with this email already exists',
          'CONFLICT',
        );
      }
      const created: FakeUser = {
        id: `p${state.users.length + 1}`,
        name,
        email,
        roleId,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        passwordChangedAt: new Date().toISOString(),
        openStories: 0,
        invitationExpiresAt: new Date(
          Date.now() + 7 * 86_400_000,
        ).toISOString(),
      };
      state.users.push(created);
      return { createUser: sentLink(created, 'invite') };
    }
    case 'UpdateUser': {
      const found = must(
        state.users.find((user) => user.id === v.input.id),
        'User not found',
      );
      if (v.input.name) found.name = v.input.name;
      let invitation: ReturnType<typeof sentLink> | null = null;
      if (v.input.email && v.input.email !== found.email) {
        if (state.users.some((user) => user.email === v.input.email)) {
          throw new GraphqlError(
            'A user with this email already exists',
            'CONFLICT',
          );
        }
        found.email = v.input.email;
        // Someone still waiting for their link has it withdrawn and sent again, to the new address
        if (found.isActive && found.mustChangePassword && !found.lastLoginAt) {
          found.invitationExpiresAt = new Date(
            Date.now() + 7 * 86_400_000,
          ).toISOString();
          invitation = sentLink(found, 'invite');
        }
      }
      if (v.input.roleId) found.roleId = v.input.roleId;
      return {
        updateUser: { user: { id: found.id, name: found.name }, invitation },
      };
    }
    case 'SetUserActive': {
      const found = must(
        state.users.find((user) => user.id === v.id),
        'User not found',
      );
      if (
        !v.isActive &&
        state.roles
          .find((role) => role.id === found.roleId)
          ?.permissions.includes('user.manage') &&
        state.users.filter(
          (user) =>
            user.isActive &&
            state.roles
              .find((role) => role.id === user.roleId)
              ?.permissions.includes('user.manage'),
        ).length < 2
      ) {
        throw new GraphqlError(
          'There must always be at least one active user who can manage users',
          'CONFLICT',
        );
      }
      found.isActive = v.isActive;
      return {
        setUserActive: {
          id: found.id,
          name: found.name,
          isActive: found.isActive,
        },
      };
    }
    case 'ResetUserPassword': {
      const found = must(
        state.users.find((user) => user.id === v.id),
        'User not found',
      );
      if (!found.isActive) {
        throw new GraphqlError(`${found.name} is deactivated`, 'BAD_REQUEST');
      }
      found.mustChangePassword = true;
      found.invitationExpiresAt = new Date(
        Date.now() + 7 * 86_400_000,
      ).toISOString();
      return {
        resetUserPassword: sentLink(
          found,
          found.lastLoginAt ? 'reset' : 'invite',
        ),
      };
    }
    case 'CreateRole': {
      const { key, name, permissions, description, translations } = v.input;
      if (state.roles.some((role) => role.key === key)) {
        throw new GraphqlError(
          'A role with this key already exists',
          'CONFLICT',
        );
      }
      const created: FakeRole = {
        id: `r${state.roles.length + 1}`,
        key,
        name,
        description: description ?? null,
        permissions,
        translations: Object.fromEntries(
          (translations ?? []).map(
            (item: {
              languageCode: string;
              name?: string;
              description?: string;
            }) => [
              item.languageCode,
              {
                name: item.name ?? undefined,
                description: item.description ?? undefined,
              },
            ],
          ),
        ),
      };
      state.roles.push(created);
      return { createRole: { id: created.id, key, name } };
    }
    case 'UpdateRole': {
      const found = must(
        state.roles.find((role) => role.id === v.input.id),
        'Role not found',
      );
      if (v.input.permissions) found.permissions = v.input.permissions;
      if (v.input.name !== undefined) found.name = v.input.name;
      if (v.input.description !== undefined)
        found.description = v.input.description;
      for (const item of v.input.translations ?? []) {
        found.translations = {
          ...found.translations,
          [item.languageCode]: {
            name: item.name ?? undefined,
            description: item.description ?? undefined,
          },
        };
      }
      return {
        updateRole: {
          id: found.id,
          name: found.name,
          permissions: found.permissions,
        },
      };
    }
    case 'DeleteRole': {
      const held = state.users.some((user) => user.roleId === v.id);
      if (held) throw new GraphqlError('The role still has users', 'CONFLICT');
      state.roles = state.roles.filter((role) => role.id !== v.id);
      return { deleteRole: true };
    }
    case 'Invitation': {
      const found = state.invitations[v.token];
      return {
        invitation: {
          state: found?.state ?? 'UNKNOWN',
          purpose:
            found?.state === 'VALID' ? (found.purpose ?? 'invite') : null,
          name: found?.state === 'VALID' ? (found.name ?? null) : null,
          email: found?.state === 'VALID' ? (found.email ?? null) : null,
          expiresAt: null,
        },
      };
    }
    case 'MyNotifications':
      return {
        myNotifications: {
          unreadCount: state.notifications.filter((item) => !item.readAt)
            .length,
          items: state.notifications,
        },
      };
    case 'MarkNotificationRead': {
      const found = state.notifications.find((item) => item.id === v.id);
      if (found) found.readAt = new Date().toISOString();
      return { markNotificationRead: true };
    }
    case 'MarkAllNotificationsRead':
      for (const item of state.notifications) {
        item.readAt ??= new Date().toISOString();
      }
      return { markAllNotificationsRead: true };
    case 'Languages':
      return { languages: state.languages };
    case 'CreateLanguage': {
      const { name, code, baseLanguageId } = v.input;
      if (state.languages.some((l) => l.code === code)) {
        throw new GraphqlError(
          'A language with this code already exists',
          'CONFLICT',
        );
      }
      const base = must(
        state.languages.find((l) => l.id === baseLanguageId),
        'Base language not found',
      );
      const created = {
        id: `l${state.languages.length + 1}`,
        code,
        name,
        baseLanguageCode: base.code,
        isBuiltIn: false,
        isDefault: false,
      };
      state.languages.push(created);
      return { createLanguage: { id: created.id, name } };
    }
    case 'DeleteLanguage': {
      const found = must(
        state.languages.find((l) => l.id === v.id),
        'Language not found',
      );
      if (found.isDefault) {
        throw new GraphqlError(
          `${found.name} is the default language. Make another language the default first`,
          'CONFLICT',
        );
      }
      state.languages = state.languages.filter((l) => l.id !== v.id);
      return { deleteLanguage: true };
    }
    case 'SetDefaultLanguage': {
      const found = must(
        state.languages.find((l) => l.id === v.id),
        'Language not found',
      );
      state.languages.forEach((l) => (l.isDefault = l.id === v.id));
      return { setDefaultLanguage: { id: found.id, name: found.name } };
    }
    case 'AdminVerdicts':
      return {
        verdicts: state.verdictItems.map((item, index) => ({
          id: item.id,
          colour: item.colour,
          iconUrl: item.iconUrl ?? null,
          name: item.texts['en']?.name ?? '',
          description: item.texts['en']?.description ?? '',
          position: index + 1,
          translations: translationsOf(item),
        })),
      };
    case 'AdminCategories':
      return {
        categories: state.categoryItems.map((item, index) => ({
          id: item.id,
          name: item.texts['en']?.name ?? '',
          description: item.texts['en']?.description ?? '',
          position: index + 1,
          storyCount: item.storyCount ?? 0,
          translations: translationsOf(item),
        })),
      };
    case 'AdminCriteria':
      return {
        criteria: state.criterionItems
          .filter((item) => item.kind === v.kind)
          .map((item, index) => ({
            id: item.id,
            kind: item.kind,
            text: item.texts['en']?.text ?? '',
            position: index + 1,
            required: item.required ?? true,
            flag: item.flag ?? null,
            translations: state.languages.map((l) => {
              const own = item.texts[l.code]?.text;
              return {
                languageCode: l.code,
                text: own ?? item.texts['en']?.text ?? '',
                inherited: !own,
              };
            }),
          })),
      };
    case 'CreateVerdict':
    case 'CreateCategory':
    case 'CreateCriterion': {
      const input = v.input;
      const list =
        name === 'CreateVerdict'
          ? state.verdictItems
          : name === 'CreateCategory'
            ? state.categoryItems
            : state.criterionItems;
      const texts = textsFrom(input.translations);
      if (!(texts['en']?.name || texts['en']?.text)) {
        throw new GraphqlError(
          'The English text is required',
          'BAD_USER_INPUT',
        );
      }
      const field = name === 'CreateCriterion' ? 'text' : 'name';
      const english = (texts['en'] as Record<string, string | undefined>)[
        field
      ];
      // Like the API: the English text may not be another record's, in the same checklist for criteria
      if (
        list.some(
          (item) =>
            item.kind === input.kind &&
            (item.texts['en'] as Record<string, string | undefined>)[field]
              ?.trim()
              .toLowerCase() === english?.trim().toLowerCase(),
        )
      ) {
        throw new GraphqlError('That text is taken', 'CONFLICT');
      }
      const created: FakeConfigItem = {
        id: `n${list.length + 10}`,
        colour: input.colour,
        kind: input.kind,
        required: input.required ?? true,
        flag: input.flag ?? null,
        storyCount: 0,
        iconUrl: null,
        texts,
      };
      list.push(created);
      const key = name.replace('Create', '').toLowerCase();
      return {
        [`create${name.replace('Create', '')}`]: {
          id: created.id,
          [field]: texts['en'][field],
        },
        key,
      };
    }
    case 'UpdateVerdict':
    case 'UpdateCategory':
    case 'UpdateCriterion': {
      const input = v.input;
      const list =
        name === 'UpdateVerdict'
          ? state.verdictItems
          : name === 'UpdateCategory'
            ? state.categoryItems
            : state.criterionItems;
      const found = must(
        list.find((item) => item.id === input.id),
        'Not found',
      );
      const field = name === 'UpdateCriterion' ? 'text' : 'name';
      const next = textsFrom(input.translations);
      const english = (next['en'] as Record<string, string | undefined>)?.[
        field
      ];
      if (
        english &&
        list.some(
          (item) =>
            item.id !== found.id &&
            item.kind === found.kind &&
            (item.texts['en'] as Record<string, string | undefined>)[field]
              ?.trim()
              .toLowerCase() === english.trim().toLowerCase(),
        )
      ) {
        throw new GraphqlError('That text is taken', 'CONFLICT');
      }
      if (input.colour) found.colour = input.colour;
      if (input.required !== undefined) found.required = input.required;
      if (input.flag !== undefined) found.flag = input.flag;
      found.texts = { ...found.texts, ...next };
      return {
        [`update${name.replace('Update', '')}`]: {
          id: found.id,
          [field]: found.texts['en'][field],
        },
      };
    }
    case 'DeleteVerdict':
    case 'DeleteCategory':
    case 'DeleteCriterion': {
      const key =
        name === 'DeleteVerdict'
          ? 'verdictItems'
          : name === 'DeleteCategory'
            ? 'categoryItems'
            : 'criterionItems';
      const found = must(
        state[key].find((item) => item.id === v.id),
        'Not found',
      );
      if (found.storyCount) {
        throw new GraphqlError(
          'Stories are filed under this category. Give them another category first',
          'CONFLICT',
        );
      }
      state[key] = state[key].filter((item) => item.id !== v.id) as never;
      return { [name.replace('Delete', 'delete')]: true };
    }
    case 'ReorderCriteria': {
      const others = state.criterionItems.filter(
        (item) => item.kind !== v.kind,
      );
      const ordered = v.ids.map((id: string) =>
        must(
          state.criterionItems.find((item) => item.id === id),
          'Not found',
        ),
      );
      state.criterionItems = [...others, ...ordered];
      return {
        reorderCriteria: ordered.map((item: FakeConfigItem) => ({
          id: item.id,
        })),
      };
    }
    case 'ReorderVerdicts': {
      state.verdictItems = v.ids.map((id: string) =>
        must(
          state.verdictItems.find((item) => item.id === id),
          'Not found',
        ),
      );
      return { reorderVerdicts: v.ids.map((id: string) => ({ id })) };
    }
    case 'ReorderCategories': {
      state.categoryItems = v.ids.map((id: string) =>
        must(
          state.categoryItems.find((item) => item.id === id),
          'Not found',
        ),
      );
      return { reorderCategories: v.ids.map((id: string) => ({ id })) };
    }
    case 'StorySettings':
      return { storySettings: state.storySettings };
    case 'SetStoryAspectRatio': {
      state.storySettings = {
        ...state.storySettings,
        aspectWidth: v.input.width,
        aspectHeight: v.input.height,
      };
      return {
        setStoryAspectRatio: {
          aspectWidth: v.input.width,
          aspectHeight: v.input.height,
        },
      };
    }
    case 'MigrationSetup':
      return {
        migrationSetup: {
          labelLanguages: ['en', 'es', 'es-hn', 'fr'],
          serverLanguage: 'es',
          storageConfigured: true,
        },
      };
    case 'ProbeMeedan':
      if (state.migration.probeError) throw state.migration.probeError;
      return { probeMeedan: state.migration.probe };
    case 'StartMigrationCheck':
      state.migration.reads = 0;
      return { startMigrationCheck: { id: 'check-1', status: 'RUNNING' } };
    case 'MigrationCheck': {
      const done = state.migration.reads >= state.migration.runningReads;
      state.migration.reads += 1;
      const check = state.migration.check ?? {};
      return {
        migrationCheck: {
          id: 'check-1',
          status: done ? 'DONE' : 'RUNNING',
          workspace: 'iverify-honduras-cheki',
          startDate: '2025-01-01T00:00:00.000Z',
          endDate: null,
          read: done ? 38 : 10,
          total: 38,
          failure: null,
          failureMessage: null,
          report: null,
          ...(done ? check : {}),
        },
      };
    }
    case 'StartMigrationImport':
      state.migration.importReads = 0;
      return { startMigrationImport: { id: 'import-1', status: 'RUNNING' } };
    case 'MigrationImport': {
      const done =
        state.migration.importReads >= state.migration.importRunningReads;
      state.migration.importReads += 1;
      return {
        migrationImport: {
          id: 'import-1',
          status: done ? 'DONE' : 'RUNNING',
          workspace: 'iverify-honduras-cheki',
          importImages: false,
          read: done ? 38 : 10,
          total: 38,
          created: done ? 36 : 8,
          alreadyHere: 0,
          failed: 0,
          failure: null,
          failureMessage: null,
          failures: [],
          warnings: [],
          ...(done ? (state.migration.importJob ?? {}) : {}),
        },
      };
    }
    case 'CancelMigrationImport':
      state.migration.importJob = { status: 'CANCELLED', created: 8 };
      state.migration.importRunningReads = 0;
      return { cancelMigrationImport: { id: 'import-1', status: 'CANCELLED' } };
    case 'CancelMigrationCheck':
      state.migration.check = { status: 'CANCELLED' };
      state.migration.runningReads = 0;
      return { cancelMigrationCheck: { id: 'check-1', status: 'CANCELLED' } };
    case 'TiplineSettings':
      return {
        tiplineSettings: {
          whatsappEnabled: state.whatsappEnabled,
          messengerEnabled: state.messengerEnabled,
        },
      };
    case 'TiplineWhatsapp':
      return { tiplineWhatsapp: state.tiplineWhatsapp };
    case 'TiplineMessenger':
      return { tiplineMessenger: state.tiplineMessenger };
    case 'SetTiplineChannelEnabled':
      if (v.channel === 'WHATSAPP') state.whatsappEnabled = v.enabled;
      else state.messengerEnabled = v.enabled;
      return {
        setTiplineChannelEnabled: {
          whatsappEnabled: state.whatsappEnabled,
          messengerEnabled: state.messengerEnabled,
        },
      };
    case 'TiplineMenu':
      return {
        tiplineMenu: state.tiplineMenu.map((item, index) => ({
          id: item.id,
          position: index + 1,
          kind: item.kind,
          label: item.texts['en']?.label ?? '',
          reply: item.texts['en']?.reply ?? '',
          translations: state.languages.map((l) => {
            const own = item.texts[l.code];
            return {
              languageCode: l.code,
              label: own?.label ?? item.texts['en']?.label ?? '',
              labelInherited: !own?.label,
              reply: own?.reply ?? item.texts['en']?.reply ?? '',
              replyInherited: !own?.reply,
            };
          }),
        })),
      };
    case 'CreateTiplineMenuItem': {
      if (state.tiplineMenu.length >= 10) {
        throw new GraphqlError(
          'The menu can have at most 10 options',
          'BAD_USER_INPUT',
        );
      }
      const texts: FakeMenuItem['texts'] = {};
      for (const item of v.input.translations) {
        const entry: { label?: string; reply?: string } = {};
        if (item.label) entry.label = item.label;
        if (item.reply) entry.reply = item.reply;
        texts[item.languageCode] = entry;
      }
      const created: FakeMenuItem = {
        id: `tm${state.tiplineMenu.length + 10}`,
        kind: v.input.kind,
        texts,
      };
      state.tiplineMenu.push(created);
      return {
        createTiplineMenuItem: { id: created.id, label: texts['en']?.label },
      };
    }
    case 'UpdateTiplineMenuItem': {
      const found = must(
        state.tiplineMenu.find((i) => i.id === v.input.id),
        'Menu option not found',
      );
      for (const item of v.input.translations) {
        const entry: { label?: string; reply?: string } = {
          ...found.texts[item.languageCode],
        };
        if (item.label !== undefined) {
          if (item.label) entry.label = item.label;
          else delete entry.label;
        }
        if (item.reply !== undefined) {
          if (item.reply) entry.reply = item.reply;
          else delete entry.reply;
        }
        found.texts[item.languageCode] = entry;
      }
      return {
        updateTiplineMenuItem: {
          id: found.id,
          label: found.texts['en']?.label,
        },
      };
    }
    case 'DeleteTiplineMenuItem':
      state.tiplineMenu = state.tiplineMenu.filter((i) => i.id !== v.id);
      return { deleteTiplineMenuItem: true };
    case 'ReorderTiplineMenu':
      state.tiplineMenu = v.ids.map((id: string) =>
        must(
          state.tiplineMenu.find((i) => i.id === id),
          'Not found',
        ),
      );
      return { reorderTiplineMenu: v.ids.map((id: string) => ({ id })) };
    case 'TiplineMessages':
      return {
        tiplineMessages: state.tiplineMessages.map((message) => ({
          id: message.id,
          key: message.key,
          text: message.texts['en']?.text ?? '',
          defaults: MESSAGE_DEFAULTS[message.key] ?? [],
          translations: state.languages.map((l) => {
            const own = message.texts[l.code]?.text;
            return {
              languageCode: l.code,
              text: own ?? message.texts['en']?.text ?? '',
              inherited: !own,
            };
          }),
        })),
      };
    case 'UpdateTiplineMessage': {
      const found = must(
        state.tiplineMessages.find((m) => m.id === v.input.id),
        'Message not found',
      );
      for (const item of v.input.translations) {
        if (item.text) found.texts[item.languageCode] = { text: item.text };
        else if (item.text === null) delete found.texts[item.languageCode];
      }
      return { updateTiplineMessage: { id: found.id, key: found.key } };
    }
    default:
      throw new Error(`The fake API has no answer for ${name}`);
  }
}
