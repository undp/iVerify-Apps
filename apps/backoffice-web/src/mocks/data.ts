/**
 * Sample data for the screens while they are built without the API. Everything a screen shows comes from here, shaped
 * like what the API will give, so wiring a screen later means replacing one import with one query. Delete this folder
 * when the last screen is connected.
 */
import type { StoryStatus } from '../components/badge';
import type { VerdictKind } from '../components/verdict-badge';

export const TIPLINES = ['WhatsApp', 'Website form', 'Telegram', 'Messenger'];

export interface Intake {
  id: string;
  description: string;
  tipline: string;
  time: string;
  ago: string;
  rejectionReason?: string;
}

export const INTAKES: Intake[] = [
  {
    id: 'INT-2026-0412',
    description:
      "Clip shared in several groups claims to show streets under water after Monday's storm. The sender asks whether it is recent.",
    tipline: 'WhatsApp',
    time: '1 Oct 2026, 11:48',
    ago: '12 min ago',
  },
  {
    id: 'INT-2026-0411',
    description:
      'Screenshot of a message with a link asking people to register their ID number to receive a voucher.',
    tipline: 'Website form',
    time: '1 Oct 2026, 11:20',
    ago: '40 min ago',
  },
  {
    id: 'INT-2026-0410',
    description:
      'Two versions of the same photo are circulating; one shows a much larger crowd behind the stage.',
    tipline: 'Telegram',
    time: '1 Oct 2026, 10:55',
    ago: '1 hour ago',
  },
  {
    id: 'INT-2026-0409',
    description:
      'Voice note forwarded many times says a local clinic recorded memory loss after the second dose.',
    tipline: 'Messenger',
    time: '1 Oct 2026, 09:58',
    ago: '2 hours ago',
  },
  {
    id: 'INT-2026-0408',
    description:
      'Image of a letter on official-looking paper announcing that all exams move to the end of the month.',
    tipline: 'WhatsApp',
    time: '1 Oct 2026, 09:02',
    ago: '3 hours ago',
  },
  {
    id: 'INT-2026-0407',
    description:
      'Reader believes the photo is from an older event and is being shared as if it happened yesterday.',
    tipline: 'Website form',
    time: '1 Oct 2026, 07:14',
    ago: '5 hours ago',
  },
  {
    id: 'INT-2026-0406',
    description:
      'A graphic quotes the central bank saying the currency will be replaced next year. No source is given.',
    tipline: 'WhatsApp',
    time: '30 Sep 2026, 18:36',
    ago: 'Yesterday',
  },
  {
    id: 'INT-2026-0405',
    description:
      'Message lists times and districts for planned outages and asks people to forward it to family.',
    tipline: 'Telegram',
    time: '30 Sep 2026, 18:36',
    ago: 'Yesterday',
  },
];

export const REJECTED_INTAKES: Intake[] = INTAKES.map((intake) => ({
  ...intake,
  rejectionReason:
    'Request appear to be dubious, sensationalist, or emotionally manipulative',
}));

export const TRUST_SCORE = 'Standard User';

export interface StorySummary {
  id: string;
  title: string;
  category: string;
  status: StoryStatus;
  assignee: string | null;
  verdict: VerdictKind | null;
  updated: string;
  archivedBy?: string;
}

export const CATEGORY_NAMES = [
  'Politics',
  'Economy',
  'Security',
  'Gender and Society',
  'Environment and Health',
];

export const STORIES: StorySummary[] = [
  {
    id: 'STORY-2026-0418',
    title: 'Video shows flooding in the capital this week',
    category: 'Environment and Health',
    status: 'in_progress',
    assignee: 'Kwame Mensah',
    verdict: null,
    updated: '12 min ago',
  },
  {
    id: 'STORY-2026-0417',
    title: 'Ministry is giving out free fuel vouchers',
    category: 'Economy',
    status: 'ready_for_review',
    assignee: 'Sofia Ramírez',
    verdict: 'false',
    updated: '40 min ago',
  },
  {
    id: 'STORY-2026-0416',
    title: 'Rally photo has been edited to add a crowd',
    category: 'Politics',
    status: 'final_approval',
    assignee: 'Lucas Martin',
    verdict: 'misleading',
    updated: '1 hour ago',
  },
  {
    id: 'STORY-2026-0415',
    title: 'New vaccine causes memory loss',
    category: 'Environment and Health',
    status: 'pending',
    assignee: null,
    verdict: null,
    updated: 'Yesterday',
  },
  {
    id: 'STORY-2026-0414',
    title: 'National exams postponed by two weeks',
    category: 'Gender and Society',
    status: 'published',
    assignee: 'Priya Nair',
    verdict: 'partial',
    updated: '3 hours ago',
  },
  {
    id: 'STORY-2026-0413',
    title: 'Power cuts scheduled nationwide on Friday',
    category: 'Economy',
    status: 'published',
    assignee: 'Kwame Mensah',
    verdict: 'correct',
    updated: 'Yesterday',
  },
  {
    id: 'STORY-2026-0412',
    title: 'Quote attributed to the central bank about a new currency',
    category: 'Economy',
    status: 'in_progress',
    assignee: 'Sofia Ramírez',
    verdict: 'unverified',
    updated: '2 days ago',
  },
  {
    id: 'STORY-2026-0411',
    title: 'Armed group has taken control of a border town',
    category: 'Security',
    status: 'published',
    assignee: 'Amina Diallo',
    verdict: 'baseless',
    updated: '3 days ago',
  },
];

export const ARCHIVED_STORIES: StorySummary[] = STORIES.map((story) => ({
  ...story,
  archivedBy: 'Amina Diallo',
}));

export const ASSIGNEES = [
  'Amina Diallo',
  'Kwame Mensah',
  'Sofia Ramírez',
  'Lucas Martin',
  'Priya Nair',
];

export interface Person {
  id: string;
  name: string;
  email: string;
  role: string;
  state: 'active' | 'invited' | 'deactivated';
  openStories: number;
  lastLogin: string;
  lastLoginAgo: string;
}

export const PEOPLE: Person[] = [
  ['Amina Diallo', 'Supervisor', 'active', 6, '2 Oct 2026, 08:02', 'Today'],
  ['Daniel Okafor', 'Admin', 'active', 0, '2 Oct 2026, 07:45', 'Today'],
  ['Lucas Martin', 'Editor', 'active', 4, '2 Oct 2026, 09:15', 'Today'],
  ['Elena Petrova', 'Editor', 'active', 3, '1 Oct 2026, 08:30', 'Yesterday'],
  ['Kwame Mensah', 'Fact-checker', 'active', 5, '2 Oct 2026, 08:55', 'Today'],
  ['Sofia Ramírez', 'Fact-checker', 'active', 4, '2 Oct 2026, 10:04', 'Today'],
  [
    'Priya Nair',
    'Fact-checker',
    'active',
    2,
    '30 Sep 2026, 09:12',
    '2 days ago',
  ],
  [
    'Hana Yusuf',
    'Fact-checker',
    'active',
    1,
    '28 Sep 2026, 08:40',
    '4 days ago',
  ],
  ['Tomás Silva', 'Fact-checker', 'invited', 0, '', 'Invite sent 1 Oct 2026'],
  [
    'Marc Dubois',
    'Fact-checker',
    'deactivated',
    0,
    '12 Aug 2026, 08:50',
    '51 days ago',
  ],
].map(([name, role, state, open, login, ago], index) => ({
  id: String(index + 1),
  name: name as string,
  email: `${(name as string)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(' ', '.')}@iverify.example.org`,
  role: role as string,
  state: state as Person['state'],
  openStories: open as number,
  lastLogin: login as string,
  lastLoginAgo: ago as string,
}));

export interface Role {
  key: string;
  name: string;
  users: number;
  builtIn: boolean;
}

export const ROLES: Role[] = [
  { key: 'ADMIN', name: 'Admin', users: 1, builtIn: true },
  { key: 'SUPERVISOR', name: 'Supervisor', users: 1, builtIn: true },
  { key: 'EDITOR', name: 'Editor', users: 0, builtIn: true },
  { key: 'FACT_CHECKER', name: 'Fact-checker', users: 6, builtIn: true },
];

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  Admin: 'Everything, including users, roles and configuration',
  Supervisor: 'Admit intakes, assign stories and publish',
  Editor: 'Review reports and set the verdict',
  'Fact-checker': 'Research claims and write reports',
};

export interface PermissionColumn {
  key: string;
  title: string;
  hint: string;
}

export const PERMISSION_COLUMNS: PermissionColumn[] = [
  {
    key: 'unowned',
    title: 'Unowned Records Visibility',
    hint: 'Access to not-assigned stories',
  },
  {
    key: 'users',
    title: 'User management',
    hint: 'Users, Roles and Permissions',
  },
  {
    key: 'intake',
    title: 'Intake Management',
    hint: 'Admit or Reject Intake Forms',
  },
  { key: 'factcheck', title: 'Fact-check', hint: 'Research and Write Reports' },
  { key: 'review', title: 'Review reports', hint: 'Editorial Review' },
  {
    key: 'reports',
    title: 'Report Management',
    hint: 'Archive, Restore and Publish',
  },
  {
    key: 'unpublish',
    title: 'Unpublish reports',
    hint: 'Take a Report off the Website',
  },
];

/** Which permission columns each role holds. The Admin's "User management" cannot be taken away. */
export const PERMISSION_GRID: Record<string, string[]> = {
  ADMIN: ['unowned', 'users', 'intake', 'review', 'reports', 'unpublish'],
  SUPERVISOR: ['unowned', 'intake', 'reports'],
  EDITOR: ['unowned', 'factcheck', 'review'],
  FACT_CHECKER: ['factcheck'],
};

export interface VerdictConfig {
  id: string;
  kind: VerdictKind;
  name: string;
  description: string;
  translations: { fr: string | null; es: string | null };
}

export const VERDICTS: VerdictConfig[] = [
  {
    id: 'v1',
    kind: 'correct',
    name: 'Correct',
    description: 'The information is correct and accurate.',
    translations: { fr: 'Correct', es: 'Correcto' },
  },
  {
    id: 'v2',
    kind: 'partial',
    name: 'Partially true',
    description:
      'The information is partially true, but is incomplete or lacks context.',
    translations: { fr: 'Partiellement vrai', es: 'Parcialmente cierto' },
  },
  {
    id: 'v3',
    kind: 'unverified',
    name: 'Unverified',
    description:
      'The information cannot be verified at this time because there is no publicly available evidence to confirm or deny it.',
    translations: { fr: 'Non vérifié', es: 'No verificado' },
  },
  {
    id: 'v4',
    kind: 'misleading',
    name: 'Misleading',
    description:
      'The information is not factual; it is deceptive or distorts the facts.',
    translations: { fr: 'Trompeur', es: 'Engañoso' },
  },
  {
    id: 'v5',
    kind: 'false',
    name: 'False',
    description: 'The information is incorrect or fabricated.',
    translations: { fr: 'Faux', es: 'Falso' },
  },
  {
    id: 'v6',
    kind: 'baseless',
    name: 'Baseless',
    description:
      'A claim or statement that has no justification or evidence and is not based on facts.',
    translations: { fr: 'Sans fondement', es: null },
  },
];

export interface CategoryConfig {
  id: string;
  name: string;
  description: string;
  stories: number;
  translations: { fr: boolean; es: boolean };
}

export const CATEGORIES: CategoryConfig[] = [
  {
    id: 'c1',
    name: 'Politics',
    description:
      'Elections, government decisions and statements by public officials.',
    stories: 41,
    translations: { fr: true, es: true },
  },
  {
    id: 'c2',
    name: 'Economy',
    description: 'Prices, jobs, budgets and claims about the economy.',
    stories: 28,
    translations: { fr: true, es: true },
  },
  {
    id: 'c3',
    name: 'Security',
    description: 'Conflict, crime, policing and public safety.',
    stories: 17,
    translations: { fr: true, es: true },
  },
  {
    id: 'c4',
    name: 'Gender and Society',
    description: 'Gender equality, education, religion and social issues.',
    stories: 12,
    translations: { fr: true, es: false },
  },
  {
    id: 'c5',
    name: 'Environment and Health',
    description: 'Climate, disasters, public health and medicine.',
    stories: 26,
    translations: { fr: true, es: true },
  },
];

export interface CriterionConfig {
  id: string;
  text: string;
  translations: { fr: boolean; es: boolean };
}

export const INTAKE_CRITERIA: CriterionConfig[] = [
  {
    id: 'i1',
    text: 'Is a factual claim that can be checked',
    translations: { fr: true, es: true },
  },
  {
    id: 'i2',
    text: 'Is of public interest',
    translations: { fr: true, es: true },
  },
  {
    id: 'i3',
    text: 'Has spread widely or could cause harm',
    translations: { fr: true, es: false },
  },
  {
    id: 'i4',
    text: 'Is not already being checked',
    translations: { fr: true, es: true },
  },
  {
    id: 'i5',
    text: 'Has enough information to start research',
    translations: { fr: true, es: true },
  },
];

export const REVIEW_CRITERIA: CriterionConfig[] = [
  'Headline matches the verdict',
  'Claim is stated accurately and neutrally',
  'Every finding is backed by a cited reference',
  'Sources are reliable and independent',
  'Methodology can be repeated by someone else',
  'No personal data or harmful content is exposed',
  'Language is clear, neutral and free of opinion',
].map((text, index) => ({
  id: `r${index + 1}`,
  text,
  translations: { fr: true, es: index !== 2 },
}));

export interface LanguageConfig {
  code: string;
  name: string;
  basedOn: string | null;
  isDefault: boolean;
  builtIn: boolean;
}

export const LANGUAGES: LanguageConfig[] = [
  {
    code: 'en',
    name: 'English',
    basedOn: null,
    isDefault: true,
    builtIn: true,
  },
  {
    code: 'fr',
    name: 'French',
    basedOn: 'English',
    isDefault: false,
    builtIn: false,
  },
  {
    code: 'es',
    name: 'Spanish',
    basedOn: 'English',
    isDefault: false,
    builtIn: false,
  },
];

export interface Reference {
  id: string;
  type: 'Media' | 'Document' | 'Source';
  title: string;
  link?: string;
  detail?: string;
  notes: string;
  observed: string;
}

export interface StoryDetail {
  id: string;
  title: string;
  intakeId: string;
  tipline: string;
  received: string;
  admittedBy: string;
  requestText: string;
  media: { fileName: string; duration: string; kind: string; size: string };
  category: string;
  assignee: string;
  writtenBy: string;
  submitted: string;
  claim: string;
  methodology: string;
  notes: string;
  headline: string;
  summary: string;
  justification: string;
  altText: string;
  thumbnailName: string;
  references: Reference[];
  verdict: VerdictKind;
  approvedBy: string;
  approvedAt: string;
  publishedAt: string;
  publicUrl: string;
  postText: string;
  trail: { title: string; by: string; at: string }[];
}

export const STORY_DETAIL: StoryDetail = {
  id: 'STORY-2026-0418',
  title: 'Video shows flooding in the capital this week',
  intakeId: 'INT-2026-0412',
  tipline: 'WhatsApp',
  received: '1 Oct 2026, 11:48',
  admittedBy: 'Amina Diallo',
  requestText:
    "Clip shared in several groups to show streets under water after Monday's storm. The sender asks whether it is recent.",
  media: {
    fileName: 'flood-clip.mp4',
    duration: '0:42',
    kind: 'MP4',
    size: '4.2 MB',
  },
  category: 'Environment and Health',
  assignee: 'Kwame Mensah',
  writtenBy: 'Kwame Mensah',
  submitted: '2 Oct 2026, 09:40',
  claim:
    "A video shared this week shows streets in the capital under water after Monday's storm.",
  methodology:
    '<p>Reverse image search on three key frames to find earlier uploads.</p><p>Geolocation of the street using shop signs and landmarks.</p><p>Official records: checked the weather service report and called the city emergency office.</p>',
  notes:
    '<p>Earliest version found. Reverse image search on three key frames found the same clip uploaded on <em>14 Aug 2019</em>, with the same street signs and shop fronts.</p><ul><li>Weather service report for Monday shows heavy rain but no flooding in the area shown.</li><li>Called the city emergency office to confirm whether any streets flooded this week.</li></ul><p><em>Still to confirm:</em> the exact street, using the shop signs visible at 0:18.</p>',
  headline: 'No, this video does not show flooding in the capital this week',
  summary:
    '<p>A video said to show this week’s flooding in the capital was first posted in August 2019. Weather records and the city emergency office confirm there was no flooding in the area shown this week.</p>',
  justification:
    '<p>The clip spread in WhatsApp groups on 29 September with the claim that it showed streets under water after Monday’s storm.</p><p>A reverse image search on three key frames found the same video uploaded on 14 Aug 2019, with identical shop fronts and street signs [1].</p><p>The weather service recorded heavy rain on Monday but issued <em>no flood warnings</em> for the capital [2], and the city emergency office said no flooding was reported in the city centre this week [3].</p><p>Because real footage is being shared out of context, we rate this claim Misleading.</p>',
  altText: 'Still from the video showing a flooded street with parked cars',
  thumbnailName: 'flood-clip-frame.jpg',
  references: [
    {
      id: 'ref1',
      type: 'Media',
      title: 'Earliest upload of the same clip, 14 Aug 2019',
      link: 'https://video.example.org/watch/8f2k1',
      notes: 'Found with a reverse image search on three key frames.',
      observed: '14 Aug 2019',
    },
    {
      id: 'ref2',
      type: 'Document',
      title: 'Weather service rainfall report, 29 Sep 2026',
      link: 'https://weather.example.gov/reports/2026-09-29',
      notes: 'Heavy rain recorded; no flood warnings issued for the capital.',
      observed: '29 Sep 2026',
    },
    {
      id: 'ref3',
      type: 'Source',
      title: 'City emergency office, duty officer',
      detail: 'Phone call, 1 Oct 2026, 11:30',
      notes: 'No flooding reported in the city centre this week.',
      observed: '1 Oct 2026',
    },
  ],
  verdict: 'misleading',
  approvedBy: 'Lucas Martin',
  approvedAt: '2 Oct 2026, 14:05',
  publishedAt: '2 Oct 2026, 16:20',
  publicUrl: 'https://iverify.example.org/fact-checks/flooding-video',
  postText:
    'FACT-CHECK: No, this video does not show flooding in the capital this week. It was first posted in August 2019. Verdict: Misleading. Read how we checked it:',
  trail: [
    {
      title: 'Research',
      by: 'Kwame Mensah · 3 references',
      at: '1 Oct, 15:10',
    },
    { title: 'Report written', by: 'Kwame Mensah', at: '2 Oct, 09:40' },
    {
      title: 'Editorial review',
      by: 'Lucas Martin · 7 of 7 criteria',
      at: '2 Oct, 14:05',
    },
  ],
};

export const FINAL_CHECKS = [
  'Verdict is supported by the evidence',
  'Headline, summary and verdict say the same thing',
  'Images are cleared for use and have alt text',
  'No spelling errors or broken links',
  'Meta cards and share text look right',
];

export const SOCIAL_ACCOUNTS = [
  'Facebook',
  'X',
  'WhatsApp channel',
  'Telegram',
  'Instagram',
];
