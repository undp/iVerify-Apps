import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import i18n from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphqlError } from './graphql/transport';
import {
  makeStory,
  resetFakeApi,
  state,
  type FakeStory,
} from './test/fake-api';
import { ALL, openApp as open } from './test/render-app';

// A canvas is not drawn in jsdom: what the card is asked to draw is what the tests look at
vi.mock('./features/story-workspace/share-card', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('./features/story-workspace/share-card')
  >()),
  drawShareCard: vi.fn(),
}));

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);

const ID = 'STORY-2026-009';
const called = (name: string) =>
  state.calls.filter((call) => call.name === name);

const given = (over: Partial<FakeStory> = {}) => {
  const story = makeStory(9, {
    title: 'Water safety',
    claim: 'The claim as it circulated',
    // The research a report needs before it is submitted; a test about it gives these empty
    methodology: '<p>How the claim was checked.</p>',
    researchNotes: '<p>What was found.</p>',
    subtitle: '<p>What the evidence shows.</p>',
    ratingJustification: '<p>Because the weather office said so.</p>',
    // The verdict the fact-checker proposes; a report cannot be submitted without one
    proposedVerdictId: 'v1',
    evidence: [
      {
        id: 'r1',
        kind: 'DOCUMENT',
        title: 'Weather report',
        observed: '29 Sep 2026',
        link: 'https://weather.example.gov/report',
        notes: 'Heavy rain, no flood warnings',
      },
    ],
    ...over,
  });
  state.stories.push(story);
  return story;
};

const published = {
  action: 'PUBLISH',
  state: 'DONE',
  attempts: 1,
  lastError: null,
  nextAttemptAt: null,
  publishedAt: '2026-10-02T16:20:00.000Z',
  requestedAt: '2026-10-02T16:19:00.000Z',
  requestedByName: 'Amina Diallo',
  upToDate: true,
  url: 'https://site.example.org/fact-checks/water',
  remark: null,
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('opening a story', () => {
  it.each([
    ['IN_PROGRESS', 'research'],
    ['PENDING', 'research'],
    ['READY_FOR_REVIEW', 'review'],
    ['FINAL_APPROVAL', 'approval'],
  ])('a story that is %s opens at %s', async (status, step) => {
    given({ status });
    const router = open(`/stories/${ID}`);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/${step}`),
    );
  });

  it('a published story opens at the step 4 that follows publishing', async () => {
    given({ status: 'PUBLISHED', publication: published });
    const router = open(`/stories/${ID}`);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/approval`),
    );
  });

  it('says when there is no such story', async () => {
    open('/stories/STORY-2099-999/research');
    expect(await screen.findByText('Story not found')).toBeInTheDocument();
  });

  it('shows the title, status, category and who has it', async () => {
    given({ categoryId: 'c2' });
    open(`/stories/${ID}/research`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Water safety' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('In progress').length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Economy'))[0]).toBeInTheDocument();
    // someone who may assign stories sees it as a drop-down, naming who has it
    expect(
      screen.getByRole('combobox', { name: `Assign ${ID} to` }),
    ).toHaveTextContent('Kwame Mensah');
    expect(screen.getByRole('link', { name: '1. Research' })).toHaveAttribute(
      'aria-current',
      'step',
    );
  });

  it('shows the risk flags the story was given, in the header of every step, and nothing without', async () => {
    given({ flags: ['SENSITIVE', 'MANIPULATION'] });
    open(`/stories/${ID}/research`);
    const flags = await screen.findByRole('list', { name: 'Flags' });
    const header = flags.closest('header') as HTMLElement;
    expect(header).toBeTruthy();
    expect(within(flags).getByText('Sensitive')).toBeInTheDocument();
    expect(
      within(flags).getByText('Manipulation suspected'),
    ).toBeInTheDocument();
  });

  it('shows no flags for a story that has none', async () => {
    given({ flags: [] });
    open(`/stories/${ID}/research`);
    await screen.findByRole('heading', { level: 1, name: 'Water safety' });
    expect(screen.queryByRole('list', { name: 'Flags' })).toBeNull();
  });
});

describe('The assignee in the header of a story', () => {
  // ready once the people it can be given to have loaded
  const assignee = async () => {
    const box = await screen.findByRole('combobox', {
      name: `Assign ${ID} to`,
    });
    await waitFor(() => expect(box).toBeEnabled());
    return box;
  };
  const choose = async (combobox: HTMLElement, option: string) => {
    fireEvent.keyDown(combobox, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: option }));
  };
  // what someone who writes stories but may not give them to anyone holds
  const WRITER = ['story.view', 'story.edit'];

  it('lets someone who may assign stories give it to another person, and says who has it after', async () => {
    given();
    open(`/stories/${ID}/research`);
    await choose(await assignee(), 'Priya Nair, Fact-checker');
    await waitFor(() => expect(called('AssignStory')).toHaveLength(1));
    expect(called('AssignStory')[0].variables).toEqual({
      id: 's9',
      userId: 'u3',
    });
    expect(
      await screen.findByText(`${ID} was given to Priya Nair`),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: `Assign ${ID} to` }),
      ).toHaveTextContent('Priya Nair'),
    );
    // Once chosen the box shows the name alone, without the role the list had beside it
    expect(
      screen.getByRole('combobox', { name: `Assign ${ID} to` }),
    ).not.toHaveTextContent('Fact-checker');
  });

  it('shows the role of each person beside the name in the list', async () => {
    given();
    open(`/stories/${ID}/research`);
    fireEvent.keyDown(await assignee(), { key: 'Enter' });
    const amina = await screen.findByRole('option', {
      name: 'Amina Diallo, Supervisor',
    });
    expect(within(amina).getByText('Supervisor')).toBeInTheDocument();
    // A profile card: the initials stand in for a picture the person has not set
    expect(within(amina).getByText('AD')).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('option', { name: 'Priya Nair, Fact-checker' }),
      ).getByText('Fact-checker'),
    ).toBeInTheDocument();
  });

  it('offers the people a story can be given to, and not the person who has it twice', async () => {
    given();
    open(`/stories/${ID}/research`);
    fireEvent.keyDown(await assignee(), { key: 'Enter' });
    const names = (await screen.findAllByRole('option')).map((option) =>
      option.getAttribute('aria-label'),
    );
    // Each name with the role beside it, which a screen reader reads too
    expect(names.sort()).toEqual([
      'Amina Diallo, Supervisor',
      'Kwame Mensah, Fact-checker',
      'Priya Nair, Fact-checker',
    ]);
  });

  it('does nothing when the person who has it is picked again', async () => {
    given();
    open(`/stories/${ID}/research`);
    await choose(await assignee(), 'Kwame Mensah, Fact-checker');
    expect(called('AssignStory')).toHaveLength(0);
  });

  it('shows who has it, but cannot change it, for someone who may not assign stories', async () => {
    given();
    open(`/stories/${ID}/research`, WRITER);
    expect(
      await screen.findByText(/Assignee : Kwame Mensah/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: `Assign ${ID} to` }),
    ).not.toBeInTheDocument();
  });

  it.each(['PENDING', 'IN_PROGRESS', 'READY_FOR_REVIEW', 'FINAL_APPROVAL'])(
    'can be changed while the story is %s',
    async (status) => {
      given({ status });
      open(`/stories/${ID}/research`);
      expect(await assignee()).toBeInTheDocument();
    },
  );

  it.each([
    ['published', { status: 'PUBLISHED', publication: published }],
    ['unpublished', { status: 'UNPUBLISHED' }],
    [
      'archived',
      {
        status: 'FINAL_APPROVAL',
        archivedAt: '2026-10-05T10:00:00.000Z',
        archivedByName: 'Amina Diallo',
        archivedReason: 'Duplicate',
      },
    ],
  ])('cannot be changed once the story is %s', async (_name, over) => {
    given(over as Partial<FakeStory>);
    open(`/stories/${ID}/research`);
    await screen.findByRole('heading', { level: 1, name: 'Water safety' });
    expect(
      screen.queryByRole('combobox', { name: `Assign ${ID} to` }),
    ).not.toBeInTheDocument();
    // and it says why, with a lock beside who has it, instead of leaving a gap
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      _name === 'archived'
        ? 'Restore the story to change who has it.'
        : 'Who has a story cannot be changed once it is published or taken off the site.',
    );
    expect(screen.getByText('Kwame Mensah')).toBeInTheDocument();
  });

  it('says nothing about it to someone who may not assign stories, who never had the drop-down', async () => {
    given({ status: 'PUBLISHED', publication: published });
    open(`/stories/${ID}/research`, WRITER);
    await screen.findByRole('heading', { level: 1, name: 'Water safety' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows the person who has it even when they could not be given a story now', async () => {
    given({
      assignee: { id: 'u9', name: 'Old Hand', roleName: 'Fact-checker' },
    });
    open(`/stories/${ID}/research`);
    expect(await assignee()).toHaveTextContent('Old Hand');
  });

  it('says so when nobody has it yet, and can give it to someone', async () => {
    given({ status: 'PENDING', assignee: null });
    open(`/stories/${ID}/research`);
    const box = await assignee();
    expect(box).toHaveTextContent('Unassigned');
    await choose(box, 'Amina Diallo, Supervisor');
    await waitFor(() => expect(called('AssignStory')).toHaveLength(1));
    expect(called('AssignStory')[0].variables).toMatchObject({ userId: 'u1' });
  });
});

describe('Research', () => {
  it('shows the methodology, the research notes and the request as it came in', async () => {
    given({
      methodology: '<p>Reverse image search on three key frames</p>',
      researchNotes: '<p>The same clip was uploaded in 2019</p>',
    });
    open(`/stories/${ID}/research`);
    expect(
      await screen.findByRole('textbox', { name: 'Methodology' }),
    ).toHaveTextContent('Reverse image search on three key frames');
    expect(
      screen.getByRole('textbox', { name: 'Research notes' }),
    ).toHaveTextContent('The same clip was uploaded in 2019');
    expect(screen.getByText('Fact check request')).toBeInTheDocument();
    expect(screen.getByText(/streets under water/)).toBeInTheDocument();
    expect(screen.getByText('INTAKE-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('WhatsApp')).toBeInTheDocument();
    expect(await screen.findByText('Amina Diallo')).toBeInTheDocument();
  });

  it('saves only what changed, with the version it was looking at', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const claim = await screen.findByLabelText(/^Claim/);
    const save = button('Save draft');
    expect(save).toBeDisabled();
    fireEvent.change(claim, { target: { value: 'A sharper claim' } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText('Draft saved')).toBeInTheDocument();
    expect(called('UpdateStory')[0].variables).toEqual({
      input: { id: 's9', claim: 'A sharper claim', baseVersion: 1 },
    });
    await waitFor(() => expect(button('Save draft')).toBeDisabled());
    // what was typed stays: it is not put back to the old text while the story is read again
    expect(screen.getByLabelText(/^Claim/)).toHaveValue('A sharper claim');
  });

  it('files the story under a category, or takes it off', async () => {
    given({ categoryId: 'c1' });
    open(`/stories/${ID}/writing`);
    const select = await screen.findByRole('combobox', { name: 'Category' });
    fireEvent.keyDown(select, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'No category' }));
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    expect(called('UpdateStory')[0].variables).toMatchObject({
      input: { categoryId: null },
    });
  });

  it('adds and removes tags, and saves them with the draft', async () => {
    given({ tags: ['health'] });
    state.stories.push(makeStory(10, { tags: ['election', 'health'] }));
    open(`/stories/${ID}/writing`);
    const box = await screen.findByRole('textbox', { name: 'Tags' });
    // the tags in use elsewhere are offered, not the ones this story already has
    fireEvent.click(await screen.findByRole('button', { name: '+ election' }));
    fireEvent.change(box, { target: { value: ' Urgent ' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove the tag health' }),
    );
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    expect(called('UpdateStory')[0].variables).toMatchObject({
      input: { tags: ['election', 'urgent'] },
    });
  });

  it('shows the tags but does not let them change once the story is with the editor', async () => {
    given({ status: 'READY_FOR_REVIEW', tags: ['health'] });
    open(`/stories/${ID}/writing`);
    const tags = await screen.findByRole('list', {
      name: 'Tags on this story',
    });
    expect(within(tags).getByText('health')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove the tag health' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Tags' }),
    ).not.toBeInTheDocument();
  });

  it('lists the references numbered, with their type, link and notes', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const list = await screen.findByRole('list', {
      name: 'Evidence and references',
    });
    const first = within(list).getAllByRole('listitem')[0];
    expect(first).toHaveTextContent('[1]');
    expect(first).toHaveTextContent('Weather report');
    expect(first).toHaveTextContent('Document');
    expect(first).toHaveTextContent('29 Sep 2026');
    expect(within(first).getByRole('link')).toHaveAttribute(
      'href',
      'https://weather.example.gov/report',
    );
    expect(first).toHaveTextContent('Heavy rain, no flood warnings');
  });

  describe('the date of a reference', () => {
    const openDialog = async () => {
      await screen.findByLabelText(/^Claim/);
      fireEvent.click(
        screen.getAllByRole('button', { name: /Add reference/ })[0],
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Add Reference/Evidence',
      });
      fireEvent.change(
        within(dialog).getByLabelText(/^Title \/ Description( \*|$)/),
        { target: { value: 'City report' } },
      );
      return dialog;
    };
    const dateBox = (dialog: HTMLElement) =>
      within(dialog).getByLabelText(
        'Date observed / published',
      ) as HTMLInputElement;
    const add = (dialog: HTMLElement) =>
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Add reference' }),
      );
    const rows = () =>
      within(
        // behind an open dialog the list is hidden from the reader, and is still there
        screen.getByRole('list', {
          name: 'Evidence and references',
          hidden: true,
        }),
      ).getAllByRole('listitem', { hidden: true });

    it('is chosen with a date picker that stops at today', async () => {
      given();
      open(`/stories/${ID}/writing`);
      const box = dateBox(await openDialog());
      expect(box.type).toBe('date');
      const now = new Date();
      const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part) => String(part).padStart(2, '0'))
        .join('-');
      expect(box.max).toBe(today);
    });

    it('is kept as a day and shown as 14 Aug 2019, leaving older text as written', async () => {
      given();
      open(`/stories/${ID}/writing`);
      const dialog = await openDialog();
      fireEvent.change(dateBox(dialog), { target: { value: '2019-08-14' } });
      add(dialog);
      await waitFor(() => expect(rows()).toHaveLength(2));
      expect(rows()[1]).toHaveTextContent('14 Aug 2019');
      expect(rows()[1]).not.toHaveTextContent('2019-08-14');
      // the reference that was there has a date typed as text
      expect(rows()[0]).toHaveTextContent('29 Sep 2026');
      fireEvent.click(button('Save draft'));
      await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
      const sent = (
        called('UpdateStory')[0].variables as {
          input: { evidence: { observed: string }[] };
        }
      ).input.evidence;
      expect(sent.map((item) => item.observed)).toEqual([
        '29 Sep 2026',
        '2019-08-14',
      ]);
    });

    it('may be left empty', async () => {
      given();
      open(`/stories/${ID}/writing`);
      add(await openDialog());
      await waitFor(() => expect(rows()).toHaveLength(2));
    });

    it('is refused when it is in the future, until it is put right', async () => {
      given();
      open(`/stories/${ID}/writing`);
      const dialog = await openDialog();
      fireEvent.change(dateBox(dialog), { target: { value: '2999-01-01' } });
      add(dialog);
      expect(
        within(dialog).getByText('The date cannot be in the future.'),
      ).toBeInTheDocument();
      expect(rows()).toHaveLength(1);
      fireEvent.change(dateBox(dialog), { target: { value: '2019-01-01' } });
      expect(
        within(dialog).queryByText('The date cannot be in the future.'),
      ).not.toBeInTheDocument();
      add(dialog);
      await waitFor(() => expect(rows()).toHaveLength(2));
    });

    it('refuses a year typed short, which the API would not take either', async () => {
      given();
      open(`/stories/${ID}/writing`);
      const dialog = await openDialog();
      expect(dateBox(dialog).min).toBe('1000-01-01');
      fireEvent.change(dateBox(dialog), { target: { value: '0201-08-14' } });
      add(dialog);
      expect(
        within(dialog).getByText('Enter a real date.'),
      ).toBeInTheDocument();
      expect(rows()).toHaveLength(1);
    });

    it('is refused when what was typed is no real day', async () => {
      given();
      open(`/stories/${ID}/writing`);
      const dialog = await openDialog();
      // A browser gives an empty value and says the input is bad for 31 February; jsdom cannot, so it is told to
      Object.defineProperty(dateBox(dialog), 'validity', {
        value: { badInput: true },
      });
      add(dialog);
      expect(
        within(dialog).getByText('Enter a real date.'),
      ).toBeInTheDocument();
      expect(rows()).toHaveLength(1);
    });

    it('is written the French way in French', async () => {
      given({
        evidence: [
          {
            id: 'r1',
            kind: 'DOCUMENT',
            title: 'Weather report',
            observed: '2019-08-14',
            link: '',
            notes: '',
          },
        ],
      });
      await i18n.changeLanguage('fr');
      try {
        open(`/stories/${ID}/writing`);
        expect(await screen.findByText('14 août 2019')).toBeInTheDocument();
      } finally {
        await i18n.changeLanguage('en');
      }
    });
  });

  it('adds a reference as the next number, and saves the list', async () => {
    given();
    open(`/stories/${ID}/writing`);
    await screen.findByLabelText(/^Claim/);
    fireEvent.click(
      screen.getAllByRole('button', { name: /Add reference/ })[0],
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Add Reference/Evidence',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add reference' }),
    );
    expect(
      within(dialog).getByText('Give the reference a title.'),
    ).toBeInTheDocument();
    fireEvent.change(
      within(dialog).getByLabelText(/^Title \/ Description( \*|$)/),
      {
        target: { value: 'City report' },
      },
    );
    fireEvent.change(within(dialog).getByLabelText('URL or Source link'), {
      target: { value: 'https://city.example.org/report' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add reference' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const list = screen.getByRole('list', { name: 'Evidence and references' });
    await waitFor(() =>
      expect(within(list).getAllByRole('listitem')).toHaveLength(2),
    );
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent(
      '[2]City report',
    );
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    const sent = (
      called('UpdateStory')[0].variables as {
        input: { evidence: { id: string; title: string; kind: string }[] };
      }
    ).input;
    expect(sent.evidence.map((item) => item.title)).toEqual([
      'Weather report',
      'City report',
    ]);
    expect(sent.evidence[0].id).toBe('r1');
    expect(sent.evidence[1].kind).toBe('MEDIA');
    expect(called('UpdateStory')[0].variables).not.toHaveProperty(
      'input.evidenceAndReferences',
    );
  });

  it('takes a reference off the list, and the numbers close up', async () => {
    given({
      evidence: [
        { id: 'r1', kind: 'DOCUMENT', title: 'One' },
        { id: 'r2', kind: 'SOURCE', title: 'Two' },
      ],
    });
    open(`/stories/${ID}/writing`);
    const list = await screen.findByRole('list', {
      name: 'Evidence and references',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Remove One' }));
    await waitFor(() =>
      expect(within(list).getAllByRole('listitem')).toHaveLength(1),
    );
    expect(within(list).getByRole('listitem')).toHaveTextContent('[1]Two');
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    expect(
      (
        called('UpdateStory')[0].variables as {
          input: { evidence: { id: string }[] };
        }
      ).input.evidence.map((item) => item.id),
    ).toEqual(['r2']);
  });

  it('saves a new reference at once when it comes with a file, then sends the file', async () => {
    given();
    const original = globalThis.fetch;
    const sent: { url: string; type: string | undefined; method?: string }[] =
      [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      sent.push({
        url,
        type: (init?.headers as Record<string, string> | undefined)?.[
          'Content-Type'
        ],
        method: init?.method,
      });
      return new Response(JSON.stringify({ fileUrl: 'x' }), { status: 200 });
    }) as never;
    try {
      open(`/stories/${ID}/writing`);
      await screen.findByLabelText(/^Claim/);
      fireEvent.click(
        screen.getAllByRole('button', { name: /Add reference/ })[0],
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Add Reference/Evidence',
      });
      fireEvent.change(
        within(dialog).getByLabelText(/^Title \/ Description( \*|$)/),
        {
          target: { value: 'Flood photo' },
        },
      );
      fireEvent.change(within(dialog).getByLabelText('Choose a file'), {
        target: {
          files: [new File(['jpeg'], 'flood.jpg', { type: 'image/jpeg' })],
        },
      });
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Add reference' }),
      );
      await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
      await waitFor(() => expect(sent).toHaveLength(1));
      expect(sent[0].method).toBe('PUT');
      expect(sent[0].type).toBe('image/jpeg');
      expect(sent[0].url).toMatch(
        /\/stories\/s9\/evidence\/[^/?]+\?name=flood\.jpg$/,
      );
    } finally {
      globalThis.fetch = original;
    }
  });

  it('takes a recording and a PDF, and sends a recording under one name for its type', async () => {
    given();
    const original = globalThis.fetch;
    const sent: (string | undefined)[] = [];
    globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      sent.push(
        (init?.headers as Record<string, string> | undefined)?.['Content-Type'],
      );
      return new Response(JSON.stringify({ fileUrl: 'x' }), { status: 200 });
    }) as never;
    try {
      open(`/stories/${ID}/writing`);
      await screen.findByLabelText(/^Claim/);
      fireEvent.click(
        screen.getAllByRole('button', { name: /Add reference/ })[0],
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Add Reference/Evidence',
      });
      const chooser = within(dialog).getByLabelText('Choose a file');
      expect(chooser.getAttribute('accept')).toContain('application/pdf');
      expect(chooser.getAttribute('accept')).toContain('.ogg');
      fireEvent.change(chooser, {
        target: {
          files: [new File(['x'], 'report.pdf', { type: 'application/pdf' })],
        },
      });
      expect(within(dialog).getByText(/report\.pdf/)).toBeInTheDocument();
      // A system that calls an OGG recording a video is answered by the ending of its name
      fireEvent.change(chooser, {
        target: {
          files: [new File(['x'], 'note.ogg', { type: 'video/ogg' })],
        },
      });
      expect(within(dialog).getByText(/note\.ogg/)).toBeInTheDocument();
      fireEvent.change(chooser, {
        target: {
          files: [new File(['x'], 'voice.m4a', { type: 'audio/x-m4a' })],
        },
      });
      expect(within(dialog).getByText(/voice\.m4a/)).toBeInTheDocument();
      fireEvent.change(
        within(dialog).getByLabelText(/^Title \/ Description( \*|$)/),
        { target: { value: 'Voice note' } },
      );
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Add reference' }),
      );
      await waitFor(() => expect(sent).toEqual(['audio/mp4']));
    } finally {
      globalThis.fetch = original;
    }
  });

  it('refuses a file of another type, or one that is too big', async () => {
    given();
    open(`/stories/${ID}/writing`);
    await screen.findByLabelText(/^Claim/);
    fireEvent.click(
      screen.getAllByRole('button', { name: /Add reference/ })[0],
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Add Reference/Evidence',
    });
    fireEvent.change(within(dialog).getByLabelText('Choose a file'), {
      target: {
        files: [new File(['x'], 'notes.doc', { type: 'application/msword' })],
      },
    });
    expect(
      within(dialog).getByText(/Use a photo \(JPG, PNG, WebP\), a video/),
    ).toBeInTheDocument();
    const scan = new File(['x'], 'scan.pdf', { type: 'application/pdf' });
    Object.defineProperty(scan, 'size', { value: 26 * 1024 * 1024 });
    fireEvent.change(within(dialog).getByLabelText('Choose a file'), {
      target: { files: [scan] },
    });
    expect(
      within(dialog).getByText('That file is too big: the limit is 25.0 MB.'),
    ).toBeInTheDocument();
    const big = new File(['x'], 'big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 });
    fireEvent.change(within(dialog).getByLabelText('Choose a file'), {
      target: { files: [big] },
    });
    expect(
      within(dialog).getByText('That file is too big: the limit is 10.0 MB.'),
    ).toBeInTheDocument();
  });

  it('goes on to the writing without anything saved when nothing was changed', async () => {
    given({ evidenceAndReferences: '' });
    const router = open(`/stories/${ID}/research`);
    await screen.findByRole('textbox', { name: 'Methodology' });
    fireEvent.click(button('Continue to writing'));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`),
    );
    expect(called('UpdateStory')).toHaveLength(0);
  });

  it('will not go on to the writing without the methodology and the research notes, says so under each, and goes on once they are written', async () => {
    given({ methodology: '', researchNotes: '' });
    const router = open(`/stories/${ID}/research`);
    await screen.findByRole('textbox', { name: 'Methodology' });
    fireEvent.click(button('Continue to writing'));
    expect(
      await screen.findAllByText(
        'This is needed before you can go on to writing the report.',
      ),
    ).toHaveLength(2);
    expect(router.state.location.pathname).toBe(`/stories/${ID}/research`);
    expect(called('UpdateStory')).toHaveLength(0);
    // Typing in one clears its message only
    const [methodology] = screen.getAllByRole('textbox');
    fireEvent.input(methodology, {
      target: { textContent: 'How it was checked' },
    });
    await waitFor(() =>
      expect(
        screen.getAllByText(
          'This is needed before you can go on to writing the report.',
        ),
      ).toHaveLength(1),
    );
  });

  it('counts an empty paragraph left by the editor as empty', async () => {
    given({ methodology: '<p></p>', researchNotes: '<p><br></p>' });
    const router = open(`/stories/${ID}/research`);
    await screen.findByRole('textbox', { name: 'Methodology' });
    fireEvent.click(button('Continue to writing'));
    await screen.findAllByText(
      'This is needed before you can go on to writing the report.',
    );
    expect(router.state.location.pathname).toBe(`/stories/${ID}/research`);
  });

  it('still saves a draft with both empty', async () => {
    given({ methodology: '', researchNotes: '' });
    open(`/stories/${ID}/research`);
    await screen.findByRole('textbox', { name: 'Methodology' });
    expect(button('Save draft')).toBeDisabled();
    expect(
      screen.queryByText(/This is needed before you can go on/),
    ).toBeNull();
  });

  it('lets someone who may only look at the story move on without the research', async () => {
    given({ methodology: '', researchNotes: '', status: 'READY_FOR_REVIEW' });
    const router = open(`/stories/${ID}/research`, ['story.view']);
    await screen.findByRole('textbox', { name: 'Methodology' });
    fireEvent.click(button('Continue to writing'));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`),
    );
  });

  it('says someone else saved first, and keeps what was typed', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const claim = await screen.findByLabelText(/^Claim/);
    fireEvent.change(claim, { target: { value: 'My version' } });
    state.failNext = {
      name: 'UpdateStory',
      error: new GraphqlError(
        'The story was changed by someone else',
        'CONFLICT',
      ),
    };
    fireEvent.click(button('Save draft'));
    expect(
      await screen.findByText(/Someone else saved this story/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Claim/)).toHaveValue('My version');
    expect(button('Save draft')).toBeEnabled();
  });

  it('asks before leaving with what was typed unsaved', async () => {
    given();
    const router = open(`/stories/${ID}/writing`);
    fireEvent.change(await screen.findByLabelText(/^Claim/), {
      target: { value: 'Not saved' },
    });
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Leave without saving?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`);
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Leave without saving?' }),
      ).getByRole('button', {
        name: 'Leave',
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('does not ask when moving between the steps', async () => {
    given();
    const router = open(`/stories/${ID}/writing`);
    fireEvent.change(await screen.findByLabelText(/^Claim/), {
      target: { value: 'Unsaved but staying' },
    });
    fireEvent.click(screen.getByRole('link', { name: '1. Research' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/research`),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['READY_FOR_REVIEW', 'This story is with the editor'],
    ['FINAL_APPROVAL', 'This story is in final approval'],
    ['PUBLISHED', 'This story is published. Unpublish it'],
    ['UNPUBLISHED', 'This story was taken off the website'],
  ])(
    'cannot be changed in the research or the writing while the story is %s',
    async (status, notice) => {
      given({ status });
      open(`/stories/${ID}/research`);
      const notes = await screen.findByRole('textbox', {
        name: 'Research notes',
      });
      expect(notes).toHaveAttribute('contenteditable', 'false');
      expect(await screen.findByText(new RegExp(notice))).toBeInTheDocument();
      expect(button('Save draft')).toBeDisabled();
      cleanup();
      open(`/stories/${ID}/writing`);
      expect(await screen.findByText(new RegExp(notice))).toBeInTheDocument();
      expect(await screen.findByLabelText(/^Claim/)).toBeDisabled();
      expect(button('Save draft')).toBeDisabled();
    },
  );

  it('can be changed while it is in progress, with no notice', async () => {
    given({ status: 'IN_PROGRESS' });
    open(`/stories/${ID}/writing`);
    expect(await screen.findByLabelText(/^Claim/)).toBeEnabled();
    expect(
      screen.queryByText(/Unpublish it|Send it back|Return it for corrections/),
    ).not.toBeInTheDocument();
  });

  it('is read only for someone who may not edit', async () => {
    given();
    open(`/stories/${ID}/research`, ['story.view']);
    const notes = await screen.findByRole('textbox', {
      name: 'Research notes',
    });
    expect(notes).toHaveAttribute('contenteditable', 'false');
    expect(button('Save draft')).toBeDisabled();
  });
});

describe('Writing the report', () => {
  it('shows the headline against its guide, and asks for what the API requires', async () => {
    given({ ratingJustification: '' });
    open(`/stories/${ID}/writing`);
    expect(await screen.findByText('12 / 90')).toBeInTheDocument();
    fireEvent.click(button('Submit for review'));
    expect(
      await screen.findByText(
        'This is needed before the report can be submitted.',
      ),
    ).toBeInTheDocument();
    expect(called('SubmitStoryForReview')).toHaveLength(0);
  });

  it('asks for the summary too before the report is submitted', async () => {
    given({ subtitle: '' });
    open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    fireEvent.click(button('Submit for review'));
    expect(
      await screen.findByText(
        'This is needed before the report can be submitted.',
      ),
    ).toBeInTheDocument();
    expect(called('SubmitStoryForReview')).toHaveLength(0);
  });

  it('keeps the alt text of the picture with the draft', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const alt = await screen.findByLabelText('Alt text');
    fireEvent.change(alt, { target: { value: 'A flooded street' } });
    fireEvent.click(button('Save draft'));
    await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
    expect(called('UpdateStory')[0].variables).toEqual({
      input: { id: 's9', imageAltText: 'A flooded street', baseVersion: 1 },
    });
  });

  it('plays a recording and a video kept with a reference, and opens a PDF in a new tab', async () => {
    const reference = (id: string, name: string, mimeType: string) => ({
      id,
      kind: 'MEDIA' as const,
      title: name,
      file: { name, mimeType, size: 2048 },
    });
    given({
      evidence: [
        reference('a', 'voice.ogg', 'audio/ogg'),
        reference('v', 'clip.mp4', 'video/mp4'),
        reference('d', 'report.pdf', 'application/pdf'),
      ],
    });
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response('x')) as never;
    URL.createObjectURL = vi.fn(() => 'blob:kept');
    URL.revokeObjectURL = vi.fn();
    try {
      open(`/stories/${ID}/writing`);
      const list = await screen.findByRole('list', {
        name: 'Evidence and references',
      });
      await waitFor(() =>
        expect(
          within(list).getAllByRole('link', { name: 'Preview' }),
        ).toHaveLength(3),
      );
      const [audio, video, pdf] = within(list).getAllByRole('listitem');
      expect(audio.querySelector('audio')).toHaveAttribute('src', 'blob:kept');
      expect(audio.querySelector('audio')).toHaveAttribute('controls');
      expect(video.querySelector('video')).toHaveAttribute('controls');
      expect(pdf.querySelector('audio, video')).toBeNull();
      expect(
        within(pdf).getByRole('link', { name: 'Preview' }),
      ).toHaveAttribute('target', '_blank');
    } finally {
      globalThis.fetch = original;
    }
  });

  it('places a picture in the justification with its alt text, which is required, and saves it', async () => {
    given({ ratingJustification: '<p>Because.</p>' });
    const address = `/stories/s9/text-images/${'a'.repeat(32)}`;
    const original = globalThis.fetch;
    const sent: { url: string; method?: string }[] = [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      sent.push({ url, method: init?.method });
      return init?.method === 'POST'
        ? new Response(JSON.stringify({ url: address }))
        : new Response('x');
    }) as never;
    URL.createObjectURL = vi.fn(() => 'blob:map');
    URL.revokeObjectURL = vi.fn();
    try {
      open(`/stories/${ID}/writing`);
      await screen.findByLabelText(/^Claim/);
      // Only the justification takes pictures
      expect(screen.getAllByRole('button', { name: 'Add image' })).toHaveLength(
        1,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Add image' }));
      const dialog = await screen.findByRole('dialog', { name: 'Add image' });
      const chooser = within(dialog).getByLabelText('Image file');
      const add = within(dialog).getByRole('button', { name: 'Add image' });
      fireEvent.change(chooser, {
        target: {
          files: [new File(['x'], 'a.gif', { type: 'image/gif' })],
        },
      });
      expect(
        within(dialog).getByText('Use a JPG, PNG or WebP image.'),
      ).toBeInTheDocument();
      fireEvent.change(chooser, {
        target: {
          files: [new File(['png'], 'map.png', { type: 'image/png' })],
        },
      });
      fireEvent.click(add);
      expect(
        within(dialog).getByText('Say what the image shows.'),
      ).toBeInTheDocument();
      expect(sent).toHaveLength(0);
      fireEvent.change(within(dialog).getByLabelText(/^Alt text( \*|$)/), {
        target: { value: 'Map of the dam' },
      });
      fireEvent.click(add);
      const picture = await screen.findByRole('img', {
        name: 'Map of the dam',
      });
      await waitFor(() => expect(picture).toHaveAttribute('src', 'blob:map'));
      expect(sent[0]).toEqual({
        url: expect.stringMatching(/\/stories\/s9\/text-images$/),
        method: 'POST',
      });
      fireEvent.click(button('Save draft'));
      await waitFor(() => expect(called('UpdateStory')).toHaveLength(1));
      const { input } = called('UpdateStory')[0].variables as {
        input: { ratingJustification: string };
      };
      expect(input.ratingJustification).toContain(
        `<img src="${address}" alt="Map of the dam">`,
      );
    } finally {
      globalThis.fetch = original;
    }
  });

  it('keeps the pictures of this story when it is opened again, and drops any other', async () => {
    const own = `/stories/s9/text-images/${'a'.repeat(32)}`;
    given({
      ratingJustification: `<p>See.</p><img src="${own}" alt="Our map"><img src="https://example.org/x.png" alt="Their map"><img src="/stories/s1/text-images/${'b'.repeat(32)}" alt="Another story">`,
    });
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response('x')) as never;
    URL.createObjectURL = vi.fn(() => 'blob:map');
    URL.revokeObjectURL = vi.fn();
    try {
      open(`/stories/${ID}/writing`);
      expect(
        await screen.findByRole('img', { name: 'Our map' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('img', { name: 'Their map' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('img', { name: 'Another story' }),
      ).not.toBeInTheDocument();
      // It can be taken out again
      fireEvent.click(
        screen.getByRole('button', { name: 'Remove the image: Our map' }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('img', { name: 'Our map' }),
        ).not.toBeInTheDocument(),
      );
    } finally {
      globalThis.fetch = original;
    }
  });

  it('shows the files of the claim on the research step, with the search for an image', async () => {
    given({
      attachmentUrls: ['https://files.example.org/flood.jpg'],
    });
    open(`/stories/${ID}/research`);
    expect(
      await screen.findByRole('link', { name: 'Google Lens' }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining('lens.google.com/uploadbyurl'),
    );
    expect(screen.getByRole('link', { name: 'Preview' })).toHaveAttribute(
      'href',
      'https://files.example.org/flood.jpg',
    );
  });

  it('takes the picture of the story from a photo the claim came with', async () => {
    given({ attachmentUrls: ['/tipline/media/wamid.1'] });
    const original = globalThis.fetch;
    const calls: { url: string; method?: string; type?: string }[] = [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        method: init?.method,
        type: (init?.headers as Record<string, string> | undefined)?.[
          'Content-Type'
        ],
      });
      return init?.method === 'PUT'
        ? new Response(JSON.stringify({ imageUrl: '/stories/s9/image' }))
        : new Response(new Blob(['jpeg'], { type: 'image/jpeg' }), {
            headers: { 'content-type': 'image/jpeg' },
          });
    }) as never;
    URL.createObjectURL = vi.fn(() => 'blob:claim');
    URL.revokeObjectURL = vi.fn();
    try {
      open(`/stories/${ID}/writing`);
      fireEvent.click(
        await screen.findByRole('button', { name: 'Use frame from claim' }),
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Use the claim as the picture',
      });
      fireEvent.click(
        await within(dialog).findByRole('button', { name: 'Use this image' }),
      );
      await waitFor(() =>
        expect(calls.some((call) => call.method === 'PUT')).toBe(true),
      );
      const put = calls.find((call) => call.method === 'PUT');
      expect(put?.url).toMatch(/\/stories\/s9\/image$/);
      expect(put?.type).toBe('image/jpeg');
    } finally {
      globalThis.fetch = original;
    }
  });

  describe('the picture is cropped to the configured shape', () => {
    // jsdom draws nothing: a picture is a file whose text starts with its size ("2000x2000;"), which the fake decoder
    // reads, and the fake canvas writes the size of the cut the same way
    const sizeOf = (blob: Blob) =>
      new Promise<string>((resolve) => {
        const reader = new FileReader();
        // A photo that came through a fetch Response is a Blob of Node's, which a jsdom File keeps as the text
        // "[object Blob]": the claim photo of the test below is 1000x1000
        reader.onload = () =>
          resolve(
            String(reader.result) === '[object Blob]'
              ? '1000x1000'
              : (/^(\d+x\d+);/.exec(String(reader.result))?.[1] ?? ''),
          );
        reader.readAsText(blob);
      });
    let cutBytes = 1000;
    let puts: { body: Blob; type?: string }[] = [];
    const original = globalThis.fetch;

    beforeEach(() => {
      cutBytes = 1000;
      puts = [];
      vi.stubGlobal('createImageBitmap', async (blob: Blob) => {
        const [width, height] = (await sizeOf(blob)).split('x').map(Number);
        return { width, height, close: vi.fn() };
      });
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        (() => ({ drawImage: vi.fn() })) as never,
      );
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
        function (
          this: HTMLCanvasElement,
          callback: BlobCallback,
          type?: string,
        ) {
          const head = `${this.width}x${this.height};`;
          callback(new Blob([head.padEnd(cutBytes, ' ')], { type }));
        } as never,
      );
      globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          puts.push({
            body: init.body as Blob,
            type: (init.headers as Record<string, string>)['Content-Type'],
          });
          return new Response(
            JSON.stringify({ imageUrl: '/stories/s9/image' }),
          );
        }
        return new Response(new Blob(['x'], { type: 'image/jpeg' }));
      }) as never;
      URL.createObjectURL = vi.fn(() => 'blob:picture');
      URL.revokeObjectURL = vi.fn();
    });

    afterEach(() => {
      globalThis.fetch = original;
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    const choose = async (file: File) => {
      fireEvent.change(await screen.findByLabelText('Choose a picture'), {
        target: { files: [file] },
      });
    };

    it('says that the picture will be cropped, not that it must be cropped already', async () => {
      given();
      open(`/stories/${ID}/writing`);
      expect(
        await screen.findByText(
          'JPG, PNG or WebP, up to 5 MB. Any shape is accepted: it is cropped from the middle to 16:9, the shape set in Configurations.',
        ),
      ).toBeInTheDocument();
    });

    it('accepts a square picture and sends it cut to 16:9', async () => {
      given();
      open(`/stories/${ID}/writing`);
      await choose(
        new File(['2000x2000;'], 'square.png', { type: 'image/png' }),
      );
      await waitFor(() => expect(puts).toHaveLength(1));
      expect(await sizeOf(puts[0].body)).toBe('2000x1125');
      expect(puts[0].type).toBe('image/png');
    });

    it('accepts a tall picture and sends it cut to 16:9', async () => {
      given();
      open(`/stories/${ID}/writing`);
      await choose(new File(['900x2700;'], 'tall.jpg', { type: 'image/jpeg' }));
      await waitFor(() => expect(puts).toHaveLength(1));
      expect(await sizeOf(puts[0].body)).toBe('900x506');
    });

    it('follows the shape set in Configurations', async () => {
      state.storySettings = {
        ...state.storySettings,
        aspectWidth: 1,
        aspectHeight: 1,
      };
      given();
      open(`/stories/${ID}/writing`);
      expect(
        await screen.findByText(/cropped from the middle to 1:1/),
      ).toBeInTheDocument();
      await choose(new File(['1600x900;'], 'wide.png', { type: 'image/png' }));
      await waitFor(() => expect(puts).toHaveLength(1));
      expect(await sizeOf(puts[0].body)).toBe('900x900');
    });

    it('sends a picture that has the shape as it is', async () => {
      given();
      open(`/stories/${ID}/writing`);
      const file = new File(['1920x1080;'], 'ready.png', { type: 'image/png' });
      await choose(file);
      await waitFor(() => expect(puts).toHaveLength(1));
      expect(puts[0].body).toBe(file);
    });

    it('still turns away a file that is not a picture or is over 5 MB', async () => {
      given();
      open(`/stories/${ID}/writing`);
      await choose(new File(['x'], 'clip.gif', { type: 'image/gif' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The picture must be a JPG, PNG or WebP image.',
      );
      await choose(
        new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', {
          type: 'image/png',
        }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'That picture is too big: the limit is 5.0 MB.',
      );
      expect(puts).toHaveLength(0);
    });

    it('says so when the cut cannot be made small enough, and sends nothing', async () => {
      cutBytes = 9 * 1024 * 1024;
      given();
      open(`/stories/${ID}/writing`);
      await choose(new File(['4000x4000;'], 'huge.png', { type: 'image/png' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'That picture could not be cropped here. Try a smaller picture, or crop it first.',
      );
      expect(puts).toHaveLength(0);
    });

    it('turns away a photo of the claim that is over 5 MB, saying why', async () => {
      given({ attachmentUrls: ['/tipline/media/wamid.1'] });
      globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          puts.push({ body: init.body as Blob });
          return new Response(
            JSON.stringify({ imageUrl: '/stories/s9/image' }),
          );
        }
        // Bytes, not a Blob: a jsdom Blob handed to Node's Response loses its content
        return new Response(new Uint8Array(5 * 1024 * 1024 + 1), {
          headers: { 'content-type': 'image/jpeg' },
        });
      }) as never;
      open(`/stories/${ID}/writing`);
      fireEvent.click(
        await screen.findByRole('button', { name: 'Use frame from claim' }),
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Use the claim as the picture',
      });
      fireEvent.click(
        await within(dialog).findByRole('button', { name: 'Use this image' }),
      );
      expect(
        await screen.findByText(
          'That picture is too big: the limit is 5.0 MB.',
        ),
      ).toBeInTheDocument();
      expect(puts).toHaveLength(0);
      // The dialog stays open so another file can be chosen
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('crops a photo taken from the claim too', async () => {
      given({ attachmentUrls: ['/tipline/media/wamid.1'] });
      globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          puts.push({
            body: init.body as Blob,
            type: (init.headers as Record<string, string>)['Content-Type'],
          });
          return new Response(
            JSON.stringify({ imageUrl: '/stories/s9/image' }),
          );
        }
        return new Response(new Blob(['1000x1000;'], { type: 'image/jpeg' }), {
          headers: { 'content-type': 'image/jpeg' },
        });
      }) as never;
      open(`/stories/${ID}/writing`);
      fireEvent.click(
        await screen.findByRole('button', { name: 'Use frame from claim' }),
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Use the claim as the picture',
      });
      fireEvent.click(
        await within(dialog).findByRole('button', { name: 'Use this image' }),
      );
      await waitFor(() => expect(puts).toHaveLength(1));
      expect(await sizeOf(puts[0].body)).toBe('1000x563');
    });
  });

  it('offers no frame from the claim when it came with no file of ours', async () => {
    given({ attachmentUrls: ['https://example.org/clip.mp4'] });
    open(`/stories/${ID}/writing`);
    await screen.findByLabelText(/^Claim/);
    expect(
      screen.queryByRole('button', { name: 'Use frame from claim' }),
    ).not.toBeInTheDocument();
  });

  it('submits for review and goes on to it', async () => {
    given();
    const router = open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    fireEvent.click(button('Submit for review'));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/review`),
    );
    expect(called('SubmitStoryForReview')).toHaveLength(1);
    expect(state.stories.find((s) => s.id === 's9')?.status).toBe(
      'READY_FOR_REVIEW',
    );
  });

  it('asks for a proposed verdict, saves the one chosen and then submits', async () => {
    given({ proposedVerdictId: null });
    const router = open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    fireEvent.click(button('Submit for review'));
    expect(
      await screen.findByText(
        'This is needed before the report can be submitted.',
      ),
    ).toBeInTheDocument();
    expect(called('SubmitStoryForReview')).toHaveLength(0);

    // The choice is one of the configured verdicts, with the name and what it means
    const group = screen.getByRole('radiogroup', { name: 'Proposed verdict' });
    expect(await within(group).findAllByRole('radio')).toHaveLength(2);
    fireEvent.click(within(group).getByRole('radio', { name: /Correct/ }));
    expect(
      screen.queryByText('This is needed before the report can be submitted.'),
    ).not.toBeInTheDocument();
    fireEvent.click(button('Submit for review'));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/review`),
    );
    expect(called('UpdateStory')[0].variables).toEqual({
      input: { id: 's9', proposedVerdictId: 'v2', baseVersion: 1 },
    });
    expect(called('SubmitStoryForReview')).toHaveLength(1);
  });

  it('shows the proposed verdict chosen before', async () => {
    given({ proposedVerdictId: 'v1' });
    open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    const group = screen.getByRole('radiogroup', { name: 'Proposed verdict' });
    expect(
      await within(group).findByRole('radio', { name: /Misleading/ }),
    ).toBeChecked();
  });

  it('will not submit a report without the research, even when the person came straight to the writing, and points to the Research step', async () => {
    given({ methodology: '', researchNotes: '<p></p>' });
    const router = open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    fireEvent.click(button('Submit for review'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'The Methodology and the Research notes are needed before the report can be submitted.',
    );
    expect(called('SubmitStoryForReview')).toHaveLength(0);
    expect(called('UpdateStory')).toHaveLength(0);
    fireEvent.click(
      within(alert).getByRole('link', { name: 'Go to Research' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/research`),
    );
  });

  it('says the claim comes as it circulated, and not that it is carried over from the research', async () => {
    given();
    open(`/stories/${ID}/writing`);
    await screen.findByLabelText(/^Claim/);
    expect(
      screen.getByText('State the claim exactly as it circulated.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Carried over/)).toBeNull();
  });

  it('saves what changed before it submits', async () => {
    given();
    open(`/stories/${ID}/writing`);
    fireEvent.change(await screen.findByLabelText(/^Headline/), {
      target: { value: 'No, the clip is old' },
    });
    fireEvent.click(button('Submit for review'));
    await waitFor(() => expect(called('SubmitStoryForReview')).toHaveLength(1));
    expect(called('UpdateStory')[0].variables).toMatchObject({
      input: { title: 'No, the clip is old', baseVersion: 1 },
    });
  });

  it('cannot be submitted before someone has the story', async () => {
    given({ status: 'PENDING', assignee: null });
    open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    expect(button('Submit for review')).toBeDisabled();
    expect(
      screen.getByText('Give the story to someone before it is submitted'),
    ).toBeInTheDocument();
  });

  it('tells a person who cannot assign stories that it waits for someone to, instead of telling them to give it away', async () => {
    given({ status: 'PENDING', assignee: null });
    open(`/stories/${ID}/writing`, [
      'story.view',
      'story.view_all',
      'story.edit',
    ]);
    await screen.findByText('12 / 90');
    expect(button('Submit for review')).toBeDisabled();
    expect(
      screen.getByText(
        'Waiting for someone to assign this story before it can be submitted',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Give the story to someone before it is submitted'),
    ).toBeNull();
    expect(
      screen.getByText('Not assigned yet. Waiting for someone to assign it'),
    ).toBeInTheDocument();
  });

  it('points a person who can assign stories to the box, while the story has nobody', async () => {
    given({ status: 'PENDING', assignee: null });
    open(`/stories/${ID}/writing`);
    expect(await screen.findByText('Needs an assignee')).toBeInTheDocument();
  });

  it("shows the API's own reason when it refuses", async () => {
    given();
    open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    state.failNext = {
      name: 'SubmitStoryForReview',
      error: new GraphqlError('The story is changing', 'CONFLICT'),
    };
    fireEvent.click(button('Submit for review'));
    expect(
      await screen.findByText('The story is changing'),
    ).toBeInTheDocument();
  });

  it('lists the editorial criteria for reference', async () => {
    given();
    open(`/stories/${ID}/writing`);
    expect(
      await screen.findByText('The headline matches the verdict'),
    ).toBeInTheDocument();
  });
});

describe('Withdrawing a submitted report', () => {
  const withdraw = () =>
    screen.findByRole('button', { name: 'Withdraw report' });

  it('takes the report back to In progress, after asking, and opens it for editing', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    const router = open(`/stories/${ID}/review`);
    fireEvent.click(await withdraw());
    const dialog = await screen.findByRole('dialog', {
      name: 'Withdraw this report?',
    });
    // nothing is sent until it is confirmed
    expect(called('WithdrawStoryFromReview')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));
    await waitFor(() =>
      expect(called('WithdrawStoryFromReview')).toHaveLength(1),
    );
    expect(called('WithdrawStoryFromReview')[0].variables).toEqual({
      id: 's9',
    });
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`),
    );
    expect(state.stories.find((s) => s.id === 's9')?.status).toBe(
      'IN_PROGRESS',
    );
    // the report can be edited again, and submitted again
    expect(
      await screen.findByText(
        'The report was withdrawn. You can edit it again.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText(/^Claim/)).toBeEnabled();
    expect(button('Submit for review')).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'Withdraw report' }),
    ).not.toBeInTheDocument();
    // the withdrawal is in the story's history
    expect(state.history.s9.at(-1)).toMatchObject({
      kind: 'withdrawn',
      fromStatus: 'READY_FOR_REVIEW',
      toStatus: 'IN_PROGRESS',
    });
  });

  it('is not done when the question is cancelled', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`);
    fireEvent.click(await withdraw());
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(called('WithdrawStoryFromReview')).toHaveLength(0);
    expect(state.stories.find((s) => s.id === 's9')?.status).toBe(
      'READY_FOR_REVIEW',
    );
  });

  it('is offered on the writing step as well', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/writing`);
    expect(await withdraw()).toBeInTheDocument();
  });

  it('is replaced by a line saying only the editor can send it back, once the editor has started, for the person who wrote it', async () => {
    given({ status: 'READY_FOR_REVIEW', reviewStarted: true });
    open(`/stories/${ID}/review`, ['story.view', 'story.edit']);
    expect(
      await screen.findByText(
        'The editor has started the review, so only the editor can send the report back.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Withdraw report' }),
    ).not.toBeInTheDocument();
  });

  it('does not tell the editor, who knows, that the editor has started', async () => {
    given({ status: 'READY_FOR_REVIEW', reviewStarted: true });
    open(`/stories/${ID}/review`);
    await screen.findByRole('button', { name: 'Send back to fact-checker' });
    expect(
      screen.queryByText(/The editor has started the review/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Withdraw report' }),
    ).not.toBeInTheDocument();
  });

  it('loses its button when the editor ticks a criterion, without reloading the page', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`);
    await withdraw();
    fireEvent.click(
      await screen.findByRole('checkbox', {
        name: 'The headline matches the verdict',
      }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Withdraw report' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('says why when the editor started at the same moment, and leaves the report where it is', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`);
    fireEvent.click(await withdraw());
    // the editor ticks between the screen being drawn and the answer
    const target = state.stories.find((s) => s.id === 's9');
    if (target) target.reviewStarted = true;
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Withdraw',
      }),
    );
    expect(
      await screen.findByText(
        'The editor has started the review, so only the editor can send the story back',
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(state.stories.find((s) => s.id === 's9')?.status).toBe(
      'READY_FOR_REVIEW',
    );
    // the screen is read again after the refusal, so the button is gone
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Withdraw report' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('is not offered to a person who may not edit stories, nor on a story that is not in review', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`, ['story.view', 'story.review']);
    await screen.findByText('Editorial review');
    expect(
      screen.queryByRole('button', { name: 'Withdraw report' }),
    ).not.toBeInTheDocument();
    cleanup();
    resetFakeApi();
    given({ status: 'IN_PROGRESS' });
    open(`/stories/${ID}/writing`);
    await screen.findByText('12 / 90');
    expect(
      screen.queryByRole('button', { name: 'Withdraw report' }),
    ).not.toBeInTheDocument();
    cleanup();
    resetFakeApi();
    given({ status: 'FINAL_APPROVAL' });
    open(`/stories/${ID}/review`);
    await screen.findByText('Editorial review');
    expect(
      screen.queryByRole('button', { name: 'Withdraw report' }),
    ).not.toBeInTheDocument();
  });

  it('shows the dialog in French', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    await i18n.changeLanguage('fr');
    try {
      open(`/stories/${ID}/review`);
      fireEvent.click(
        await screen.findByRole('button', { name: 'Retirer le rapport' }),
      );
      expect(
        await screen.findByRole('dialog', { name: 'Retirer ce rapport ?' }),
      ).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});

describe('a story flagged as Sensitive', () => {
  const FACT_CHECKER = ['story.view', 'story.edit'];
  const EDITOR = [
    'story.view',
    'story.view_all',
    'story.review',
    'story.set_verdict',
  ];

  it('is only read by someone who may not handle sensitive stories, with the reason', async () => {
    given({ flags: ['SENSITIVE'] });
    open(`/stories/${ID}/writing`, FACT_CHECKER);
    expect(
      await screen.findByText(/only people who may handle sensitive stories/),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText(/^Claim/)).toBeDisabled();
    expect(button('Submit for review')).toBeDisabled();
  });

  it('is written by someone who holds the permission as well', async () => {
    given({ flags: ['SENSITIVE'] });
    open(`/stories/${ID}/writing`, [...FACT_CHECKER, 'story.handle_sensitive']);
    expect(await screen.findByLabelText(/^Claim/)).toBeEnabled();
    expect(
      screen.queryByText(/only people who may handle sensitive stories/),
    ).not.toBeInTheDocument();
  });

  it('is not changed by the rule when it is not flagged', async () => {
    given({ flags: ['MANIPULATION'] });
    open(`/stories/${ID}/writing`, FACT_CHECKER);
    expect(await screen.findByLabelText(/^Claim/)).toBeEnabled();
  });

  it('is reviewed only by someone who holds both permissions: the verdict cannot be chosen and Approve is not offered', async () => {
    given({
      status: 'READY_FOR_REVIEW',
      flags: ['SENSITIVE'],
      verdictId: 'v1',
    });
    open(`/stories/${ID}/review`, EDITOR);
    await screen.findByText(/only people who may handle sensitive stories/);
    expect(
      screen.queryByRole('button', { name: 'Approve' }),
    ).not.toBeInTheDocument();
    const [misleading] = await screen.findAllByRole('radio', {
      name: /Misleading/,
    });
    fireEvent.click(await screen.findByRole('radio', { name: /Correct/ }));
    expect(called('SetStoryVerdict')).toHaveLength(0);
    expect(misleading).toBeChecked();
  });

  it('offers no Withdraw report to someone who may not handle it', async () => {
    given({ status: 'READY_FOR_REVIEW', flags: ['SENSITIVE'] });
    open(`/stories/${ID}/writing`, FACT_CHECKER);
    await screen.findByText(/only people who may handle sensitive stories/);
    expect(
      screen.queryByRole('button', { name: 'Withdraw report' }),
    ).not.toBeInTheDocument();
  });

  it('offers Withdraw report to someone who may', async () => {
    given({ status: 'READY_FOR_REVIEW', flags: ['SENSITIVE'] });
    open(`/stories/${ID}/writing`, [...FACT_CHECKER, 'story.handle_sensitive']);
    expect(
      await screen.findByRole('button', { name: 'Withdraw report' }),
    ).toBeInTheDocument();
  });

  it('is not given final approval or published by a publisher who may not handle it', async () => {
    given({
      status: 'FINAL_APPROVAL',
      flags: ['SENSITIVE'],
      verdictId: 'v1',
      categoryId: 'c1',
    });
    const PUBLISHER = ['story.view', 'story.view_all', 'story.publish'];
    open(`/stories/${ID}/approval`, PUBLISHER);
    await screen.findByText(/only people who may handle sensitive stories/);
    expect(
      screen.queryByRole('button', { name: 'Publish to website' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Return for corrections' }),
    ).not.toBeInTheDocument();
  });

  it('is published by a publisher who holds the permission as well', async () => {
    given({
      status: 'FINAL_APPROVAL',
      flags: ['SENSITIVE'],
      verdictId: 'v1',
      categoryId: 'c1',
    });
    open(`/stories/${ID}/approval`, [
      'story.view',
      'story.view_all',
      'story.publish',
      'story.handle_sensitive',
    ]);
    expect(
      await screen.findByRole('button', { name: 'Return for corrections' }),
    ).toBeInTheDocument();
  });

  it('is flagged by someone who may assign and handle them, after they confirm, and the flag can be taken off', async () => {
    given();
    open(`/stories/${ID}/research`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mark as sensitive' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Flag this story as Sensitive?',
    });
    expect(called('SetStorySensitive')).toHaveLength(0);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Flag as Sensitive' }),
    );
    await waitFor(() => expect(called('SetStorySensitive')).toHaveLength(1));
    expect(called('SetStorySensitive')[0].variables).toEqual({
      id: 's9',
      sensitive: true,
    });
    // the header now shows it, and the button offers to take it off
    expect(
      await screen.findByRole('button', { name: 'Remove the sensitive flag' }),
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByRole('list', { name: 'Flags' })).length,
    ).toBeGreaterThan(0);
  });

  it('cannot be flagged by someone who may not assign stories or handle sensitive ones', async () => {
    given();
    open(`/stories/${ID}/research`, [
      'story.view',
      'story.edit',
      'story.assign',
    ]);
    await screen.findByText('Water safety');
    expect(
      screen.queryByRole('button', { name: 'Mark as sensitive' }),
    ).not.toBeInTheDocument();
  });

  it('offers only the people who may handle it as new assignees', async () => {
    given({ flags: ['SENSITIVE'] });
    open(`/stories/${ID}/research`);
    await screen.findByText('Water safety');
    await waitFor(() =>
      expect(
        called('AssignableUsers').some((c) => c.variables?.sensitive === true),
      ).toBe(true),
    );
  });
});

describe('Editorial review', () => {
  it('lists the flags in the details of the review, as well as in the header', async () => {
    given({ status: 'READY_FOR_REVIEW', flags: ['SENSITIVE'] });
    open(`/stories/${ID}/review`);
    await screen.findByRole('button', { name: 'Approve' });
    const lists = await screen.findAllByRole('list', { name: 'Flags' });
    // the header and the details card
    expect(lists).toHaveLength(2);
    for (const list of lists) {
      expect(within(list).getByText('Sensitive')).toBeInTheDocument();
    }
  });

  it('shows what the fact-checker proposed, which is the verdict until the editor chooses another', async () => {
    given({
      status: 'READY_FOR_REVIEW',
      proposedVerdictId: 'v1',
      verdictId: 'v1',
    });
    open(`/stories/${ID}/review`);
    const proposed = await screen.findByRole('radio', {
      name: /Misleading.*Proposed/,
    });
    expect(proposed).toBeChecked();
    expect(
      screen.getByText(
        'The fact-checker proposed Misleading. It stays the verdict unless you choose another.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Correct/ }));
    expect(
      await screen.findByText(
        'A verdict other than the proposal is selected. The fact-checker proposed Misleading.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('radio', { name: /Misleading.*Proposed/ }),
    ).not.toBeChecked();
  });

  it('does not say a verdict was chosen when none is, and keeps the options from being changed outside the review', async () => {
    given({ status: 'IN_PROGRESS', proposedVerdictId: 'v1', verdictId: null });
    open(`/stories/${ID}/review`);
    const option = await screen.findByRole('radio', { name: /Correct/ });
    expect(
      screen.queryByText(/A verdict other than the proposal is selected/),
    ).toBeNull();
    expect(option).toBeDisabled();
  });

  it('does not offer the Sensitive flag on a story that was taken off the website', async () => {
    given({ status: 'UNPUBLISHED' });
    open(`/stories/${ID}/research`);
    await screen.findByText('Water safety');
    expect(
      screen.queryByRole('button', { name: 'Mark as sensitive' }),
    ).not.toBeInTheDocument();
  });

  it('says nothing about a proposal on a story that has none', async () => {
    given({ status: 'READY_FOR_REVIEW', proposedVerdictId: null });
    open(`/stories/${ID}/review`);
    await screen.findByRole('radio', { name: /Correct/ });
    expect(screen.queryByText(/The fact-checker proposed/)).toBeNull();
    expect(screen.queryByText('Proposed')).toBeNull();
  });

  it('sets the verdict when one is chosen', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`);
    fireEvent.click(await screen.findByRole('radio', { name: /Correct/ }));
    await waitFor(() => expect(called('SetStoryVerdict')).toHaveLength(1));
    expect(called('SetStoryVerdict')[0].variables).toEqual({
      id: 's9',
      verdictId: 'v2',
    });
    // the story is read again, and the choice is the one shown
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: /Correct/ })).toBeChecked(),
    );
  });

  it('shows the checklist in the language of the interface', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    await i18n.changeLanguage('fr');
    try {
      open(`/stories/${ID}/review`);
      expect(
        await screen.findByText('Le titre correspond au verdict'),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Chaque constat s'appuie sur une référence citée"),
      ).toBeInTheDocument();
      // a text with no French version stays as it is
      expect(
        screen.getByText('The wording is clear and neutral'),
      ).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it('will not approve a story without a verdict, says what is missing, and approves once one is chosen', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`);
    const approve = await screen.findByRole('button', { name: 'Approve' });
    expect(
      screen.getByText('Choose a verdict and check all criteria to approve'),
    ).toBeInTheDocument();
    for (const box of await screen.findAllByRole('checkbox'))
      fireEvent.click(box);
    // every criterion ticked, and still the verdict is missing
    expect(
      await screen.findByText('Choose a verdict to approve'),
    ).toBeInTheDocument();
    expect(approve).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /Correct/ }));
    await waitFor(() => expect(approve).toBeEnabled());
    expect(screen.queryByText('Choose a verdict to approve')).toBeNull();
  });

  it('tells a reviewer whose role cannot set the verdict to ask someone who can, and does not set one for them', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(
      `/stories/${ID}/review`,
      ALL.filter((permission) => permission !== 'story.set_verdict'),
    );
    expect(
      await screen.findByText(
        'Check all criteria to approve. A verdict is also needed, and your role cannot set it',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Your role cannot set the verdict. Ask an editor who can.',
      ),
    ).toBeInTheDocument();
    for (const box of await screen.findAllByRole('checkbox'))
      fireEvent.click(box);
    expect(
      await screen.findByText(
        'A verdict is needed to approve, and your role cannot set it: ask someone who can',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Correct/ }));
    expect(called('SetStoryVerdict')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
  });

  it('does not tell a writer, who is not the reviewer, or anyone once a verdict is set, that the role cannot set it', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(
      `/stories/${ID}/review`,
      ALL.filter(
        (permission) =>
          permission !== 'story.set_verdict' && permission !== 'story.review',
      ),
    );
    await screen.findByText('Editorial review');
    expect(screen.queryByText(/your role cannot set/i)).toBeNull();
  });

  it('stops saying so once the story has a verdict', async () => {
    given({ status: 'READY_FOR_REVIEW', verdictId: 'v2' });
    open(
      `/stories/${ID}/review`,
      ALL.filter((permission) => permission !== 'story.set_verdict'),
    );
    await screen.findByRole('button', { name: 'Approve' });
    expect(screen.queryByText(/your role cannot set/i)).toBeNull();
  });

  it('shows nothing of the kind to a reviewer who can set the verdict', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`);
    await screen.findByRole('button', { name: 'Approve' });
    expect(screen.queryByText(/your role cannot set/i)).toBeNull();
  });

  it('approves only when every criterion is ticked, saving the ticks one after the other', async () => {
    given({ status: 'READY_FOR_REVIEW', verdictId: 'v2' });
    const router = open(`/stories/${ID}/review`);
    const approve = await screen.findByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    expect(await screen.findByText('0 of 3 checked')).toBeInTheDocument();
    for (const name of [
      'The headline matches the verdict',
      'Every finding is backed by a cited reference',
      'The wording is clear and neutral',
    ]) {
      fireEvent.click(screen.getByRole('checkbox', { name }));
    }
    await waitFor(() => expect(approve).toBeEnabled());
    const last = called('SetStoryReviewChecks').at(-1)?.variables as {
      checks: { criterionId: string; checked: boolean }[];
    };
    expect(last.checks).toEqual([
      { criterionId: 'r1', checked: true },
      { criterionId: 'r2', checked: true },
      { criterionId: 'r3', checked: true },
    ]);
    fireEvent.click(approve);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/approval`),
    );
    expect(called('ApproveStoryReview')).toHaveLength(1);
  });

  it('shows the ticks the story already has', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    state.ticks.s9 = ['r1', 'r3'];
    open(`/stories/${ID}/review`);
    await waitFor(() =>
      expect(screen.getByText('2 of 3 checked')).toBeInTheDocument(),
    );
    expect(
      screen.getByRole('checkbox', {
        name: 'Every finding is backed by a cited reference',
      }),
    ).not.toBeChecked();
  });

  it('sends the story back only with notes, and the notes travel as the remark', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    const router = open(`/stories/${ID}/review`);
    fireEvent.click(
      await screen.findByRole('button', { name: /Send back to fact-checker/ }),
    );
    expect(
      screen.getByText(
        'Write what should change before sending the story back.',
      ),
    ).toBeInTheDocument();
    expect(called('MoveStoryBack')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Review notes'), {
      target: { value: 'Add the date' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Send back to fact-checker/ }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/writing`),
    );
    expect(called('MoveStoryBack')[0].variables).toEqual({
      id: 's9',
      toStatus: 'IN_PROGRESS',
      remark: 'Add the date',
    });
  });

  it('offers no review to someone who may not review', async () => {
    given({ status: 'READY_FOR_REVIEW' });
    open(`/stories/${ID}/review`, ['story.view']);
    expect(
      await screen.findByText('You cannot review this story'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Approve' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('checkbox', {
        name: 'The headline matches the verdict',
      }),
    ).toBeDisabled();
  });

  it('says so when the story is not waiting for review', async () => {
    given({ status: 'IN_PROGRESS' });
    open(`/stories/${ID}/review`);
    expect(
      await screen.findByText('This story is not waiting for review'),
    ).toBeInTheDocument();
  });
});

describe('Final approval and publishing', () => {
  const ready = () =>
    given({ status: 'FINAL_APPROVAL', verdictId: 'v1', categoryId: 'c1' });

  it('shows the verdict and the previews of the saved story', async () => {
    ready();
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Misleading', { selector: 'b' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Story preview')).toBeInTheDocument();
    expect(screen.getByText('Website card preview')).toBeInTheDocument();
    expect(screen.getByText('Meta card previews')).toBeInTheDocument();
    expect((await screen.findAllByText(/Default/))[0]).toBeInTheDocument();
  });

  it('says who gave the verdict and who confirmed it, and counts references and criteria in the trail', async () => {
    const story = ready();
    story.verdictSetByName = 'Kwame Mensah';
    story.researchSavedAt = '2026-10-12T08:05:00Z';
    state.history[story.id] = [
      {
        at: '2026-10-14T10:00:00Z',
        byName: 'Lucas Martin',
        byRole: 'Editor',
        kind: 'advanced',
        fromStatus: 'READY_FOR_REVIEW',
        toStatus: 'FINAL_APPROVAL',
        remark: null,
      },
    ];
    state.ticks[story.id] = ['r1', 'r2'];
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Given by Kwame Mensah'),
    ).toBeInTheDocument();
    expect(screen.getByText('Confirmed by Lucas Martin')).toBeInTheDocument();
    // The green label names the role; the name is in the line below it
    expect(screen.getByText('• Confirmed by Editor')).toBeInTheDocument();
    expect(screen.getByText('Kwame Mensah · 1 reference')).toBeInTheDocument();
    expect(
      screen.getByText('Lucas Martin · 2 of 3 criteria'),
    ).toBeInTheDocument();
  });

  it('publishes only after the quality check, with a confirmation, and shows the progress', async () => {
    ready();
    open(`/stories/${ID}/approval`);
    const publish = await screen.findByRole('button', {
      name: 'Publish to website',
    });
    expect(publish).toBeDisabled();
    for (const box of await screen.findAllByRole('checkbox'))
      fireEvent.click(box);
    expect(screen.getByText('5 of 5 checked')).toBeInTheDocument();
    await waitFor(() => expect(publish).toBeEnabled());
    fireEvent.click(publish);
    const dialog = await screen.findByRole('dialog', {
      name: 'Publish fact-check',
    });
    expect(
      within(dialog).getByText('5 of 5 final quality checks passed'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Confirm and publish' }),
    );
    // step 4 now shows what follows publishing, in the same place
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Final quality check')).not.toBeInTheDocument();
    expect(called('PublishStory')[0].variables).toEqual({ id: 's9' });
  });

  it('will not publish a story that has no verdict, and says to return it to the editorial review', async () => {
    given({ status: 'FINAL_APPROVAL', categoryId: 'c1' });
    open(`/stories/${ID}/approval`);
    const publish = await screen.findByRole('button', {
      name: 'Publish to website',
    });
    for (const box of await screen.findAllByRole('checkbox'))
      fireEvent.click(box);
    expect(screen.getByText('5 of 5 checked')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This story has no verdict: return it to the editorial review to set one',
      ),
    ).toBeInTheDocument();
    expect(publish).toBeDisabled();
  });

  it('shows the verdict in the publish confirmation', async () => {
    const story = ready();
    state.finalTicks[story.id] = ['f1', 'f2', 'f3', 'f4', 'f5'];
    open(`/stories/${ID}/approval`);
    const publish = await screen.findByRole('button', {
      name: 'Publish to website',
    });
    await waitFor(() => expect(publish).toBeEnabled());
    fireEvent.click(publish);
    const dialog = await screen.findByRole('dialog', {
      name: 'Publish fact-check',
    });
    expect(within(dialog).getByText('Misleading')).toBeInTheDocument();
  });

  it('keeps the ticks of the final check on the story', async () => {
    ready();
    open(`/stories/${ID}/approval`);
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes).toHaveLength(5);
    fireEvent.click(boxes[1]);
    await waitFor(() => expect(called('SetStoryFinalChecks')).toHaveLength(1));
    const sent = (
      called('SetStoryFinalChecks')[0].variables as {
        checks: { criterionId: string; checked: boolean }[];
      }
    ).checks;
    expect(
      sent.filter((tick) => tick.checked).map((t) => t.criterionId),
    ).toEqual(['f2']);
    expect(await screen.findByText('1 of 5 checked')).toBeInTheDocument();
  });

  it('does not offer to edit the content from the final approval', async () => {
    ready();
    open(`/stories/${ID}/approval`);
    await screen.findByText('Story preview');
    expect(
      screen.queryByRole('button', { name: 'Edit content' }),
    ).not.toBeInTheDocument();
  });

  it('cannot publish when no website is set up', async () => {
    ready();
    state.publishingConfigured = false;
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('No website is set up to publish to'),
    ).toBeInTheDocument();
    for (const box of await screen.findAllByRole('checkbox'))
      fireEvent.click(box);
    expect(button('Publish to website')).toBeDisabled();
  });

  it('returns the story for corrections with a remark', async () => {
    ready();
    const router = open(`/stories/${ID}/approval`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Return for corrections' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Return for corrections',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Return for corrections' }),
    );
    expect(within(dialog).getByText(/Write a remark/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Remark/), {
      target: { value: 'Fix the headline' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Return for corrections' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/review`),
    );
    expect(called('MoveStoryBack')[0].variables).toEqual({
      id: 's9',
      toStatus: 'READY_FOR_REVIEW',
      remark: 'Fix the headline',
    });
  });

  it('archives the story from here', async () => {
    ready();
    const router = open(`/stories/${ID}/approval`);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive' }));
    const dialog = await screen.findByRole('dialog', { name: 'Archive Story' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Archive story' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/trash/stories'),
    );
    expect(called('ArchiveStory')[0].variables).toEqual({
      id: 's9',
      reason: undefined,
    });
  });

  it('archives with the reason that was written', async () => {
    ready();
    open(`/stories/${ID}/approval`);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive' }));
    const dialog = await screen.findByRole('dialog', { name: 'Archive Story' });
    fireEvent.change(within(dialog).getByLabelText(/Reason for archiving/), {
      target: { value: ' duplicate investigation ' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Archive story' }),
    );
    await waitFor(() => expect(called('ArchiveStory')).toHaveLength(1));
    expect(called('ArchiveStory')[0].variables).toEqual({
      id: 's9',
      reason: 'duplicate investigation',
    });
  });

  it('is only to look at for someone who cannot publish', async () => {
    ready();
    open(`/stories/${ID}/approval`, ['story.view']);
    expect(
      await screen.findByText('Only a supervisor can publish'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Publish to website' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Archive' }),
    ).not.toBeInTheDocument();
  });
});

describe('the email to the people who sent the claim', () => {
  const at = '2026-10-02T16:21:00.000Z';
  const showWith = (
    notice: Record<string, unknown> | null,
    over: Partial<FakeStory> = {},
  ) => {
    given({
      status: 'PUBLISHED',
      verdictId: 'v1',
      publication: published,
      submitterNotice: notice,
      ...over,
    });
    open(`/stories/${ID}/approval`);
    return screen.findByText('Published on the iVerify website');
  };
  const heading = 'Email to the people who sent the claim';

  it('says to how many people it was sent and when', async () => {
    await showWith({ state: 'SENT', count: 2, failed: 0, at });
    expect(await screen.findByText(heading)).toBeInTheDocument();
    expect(screen.getByText(/^Sent to 2 people on .*2026/)).toBeInTheDocument();
    expect(screen.queryByText(/could not be reached/)).not.toBeInTheDocument();
    // no address anywhere in the card
    expect(screen.getByText(heading).closest('div')?.textContent).not.toContain(
      '@',
    );
  });

  it('counts the one person, and says when others could not be reached', async () => {
    await showWith({ state: 'SENT', count: 1, failed: 2, at });
    expect(
      await screen.findByText(/^Sent to 1 person on /),
    ).toBeInTheDocument();
    expect(
      screen.getByText('2 other people could not be reached.'),
    ).toBeInTheDocument();
  });

  it.each([
    [
      'FAILED',
      /^The email could not be sent \(.*2026.*\)\. The story is published all the same\.$/,
    ],
    [
      'NO_EMAIL_ADDRESS',
      'The claim came with no email address, so nobody was emailed.',
    ],
    [
      'NOT_CONFIGURED',
      'Email is not set up on this system, so nobody was emailed.',
    ],
  ])('says so when it is %s', async (state, text) => {
    await showWith({ state, count: 0, failed: 1, at });
    expect(await screen.findByText(text)).toBeInTheDocument();
    // the story is published all the same
    expect(
      screen.getByText('Published on the iVerify website'),
    ).toBeInTheDocument();
  });

  it.each([
    ['FAILED', { count: 0, failed: 1 }],
    ['NOT_CONFIGURED', { count: 0, failed: 0 }],
    ['SENT', { count: 1, failed: 2 }],
  ])(
    'offers to send again when it is %s, and asks the API to',
    async (state, counts) => {
      await showWith({ state, at, ...counts });
      fireEvent.click(
        await screen.findByRole('button', { name: 'Send again' }),
      );
      await waitFor(() =>
        expect(called('ResendSubmitterEmails')).toHaveLength(1),
      );
      expect(called('ResendSubmitterEmails')[0].variables).toEqual({
        id: 's9',
      });
      expect(
        await screen.findByText(
          'The email was tried again for the people who had not been reached.',
        ),
      ).toBeInTheDocument();
    },
  );

  it.each([
    ['everyone was told', { state: 'SENT', count: 2, failed: 0 }],
    [
      'the claim had no address',
      { state: 'NO_EMAIL_ADDRESS', count: 0, failed: 0 },
    ],
  ])('has nothing to send again when %s', async (_why, notice) => {
    await showWith({ ...notice, at });
    await screen.findByText(heading);
    expect(
      screen.queryByRole('button', { name: 'Send again' }),
    ).not.toBeInTheDocument();
  });

  it('does not offer it to a role that cannot publish', async () => {
    given({
      status: 'PUBLISHED',
      verdictId: 'v1',
      publication: published,
      submitterNotice: { state: 'FAILED', count: 0, failed: 1, at },
    });
    open(
      `/stories/${ID}/approval`,
      ALL.filter((permission) => permission !== 'story.publish'),
    );
    await screen.findByText(heading);
    expect(
      screen.queryByRole('button', { name: 'Send again' }),
    ).not.toBeInTheDocument();
  });

  it('shows nothing when nothing was recorded', async () => {
    await showWith(null);
    expect(screen.queryByText(heading)).not.toBeInTheDocument();
  });

  it('asks again for a moment after publishing until what came of the email is there', async () => {
    await showWith(null, {
      publication: { ...published, publishedAt: new Date().toISOString() },
    });
    const story = state.stories.find((s) => s.id === 's9');
    if (story)
      story.submitterNotice = { state: 'SENT', count: 1, failed: 0, at };
    expect(
      await screen.findByText(/^Sent to 1 person on /, {}, { timeout: 6000 }),
    ).toBeInTheDocument();
  }, 10000);

  it('keeps asking after a second publication while the notice is the one from the first', async () => {
    await showWith(
      { state: 'FAILED', count: 0, failed: 1, at },
      { publication: { ...published, publishedAt: new Date().toISOString() } },
    );
    expect(
      await screen.findByText(/^The email could not be sent/),
    ).toBeInTheDocument();
    const story = state.stories.find((s) => s.id === 's9');
    if (story) {
      story.submitterNotice = {
        state: 'SENT',
        count: 1,
        failed: 0,
        at: new Date(Date.now() + 1000).toISOString(),
      };
    }
    expect(
      await screen.findByText(/^Sent to 1 person on /, {}, { timeout: 6000 }),
    ).toBeInTheDocument();
  }, 10000);

  it('is shown in French', async () => {
    await i18n.changeLanguage('fr');
    try {
      given({
        status: 'PUBLISHED',
        verdictId: 'v1',
        publication: published,
        submitterNotice: { state: 'SENT', count: 3, failed: 0, at },
      });
      open(`/stories/${ID}/approval`);
      expect(
        await screen.findByText(/^Envoyé à 3 personnes le /),
      ).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});

describe('the story header on a phone', () => {
  it('lets the status, the approver, the assignee and Archive wrap, so none goes past the edge of the screen', async () => {
    given({ status: 'FINAL_APPROVAL', verdictId: 'v1' });
    open(`/stories/${ID}/approval`);
    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Water safety',
    });
    // the row under the title, and the group at its right (jsdom has no layout, so the classes are what is checked)
    const row = title.nextElementSibling as HTMLElement;
    expect(row).toHaveClass('flex-wrap');
    expect(row.lastElementChild).toHaveClass('flex-wrap');
    expect(title).toHaveClass('break-words');
  });
});

describe('after publishing', () => {
  it('shows the address, a post text to share, and copies the link', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    const written = vi.fn();
    Object.assign(navigator, { clipboard: { writeText: written } });
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Link')).toHaveValue(
      'https://site.example.org/fact-checks/water',
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Post text')).toHaveValue(
        'FACT-CHECK: Water safety. Verdict: Misleading. Read how we checked it:',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(written).toHaveBeenCalledWith(
      'https://site.example.org/fact-checks/water',
    );
  });

  it('offers a button per platform that opens its share window with the published link', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    open(`/stories/${ID}/approval`);
    const facebook = await screen.findByRole('link', { name: 'Facebook' });
    expect(facebook).toHaveAttribute(
      'href',
      expect.stringContaining(
        encodeURIComponent('https://site.example.org/fact-checks/water'),
      ),
    );
    expect(facebook).toHaveAttribute('target', '_blank');
    for (const name of ['X', 'WhatsApp', 'Telegram', 'Email']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('copies the post text when Facebook is chosen, since Facebook takes no text with a link', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    const written = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: written } });
    open(`/stories/${ID}/approval`);
    const facebook = await screen.findByRole('link', { name: 'Facebook' });
    // jsdom does not follow the link
    facebook.addEventListener('click', (event) => event.preventDefault());
    await waitFor(() =>
      expect(screen.getByLabelText('Post text')).toHaveValue(
        'FACT-CHECK: Water safety. Verdict: Misleading. Read how we checked it:',
      ),
    );
    fireEvent.click(facebook);
    expect(written).toHaveBeenCalledWith(
      'FACT-CHECK: Water safety. Verdict: Misleading. Read how we checked it:',
    );
    expect(await screen.findByText(/Post text copied/)).toBeInTheDocument();
    written.mockClear();
    fireEvent.click(screen.getByRole('link', { name: 'X' }));
    expect(written).not.toHaveBeenCalled();
  });

  describe('the share card', () => {
    const drawn = async () =>
      (await import('./features/story-workspace/share-card'))
        .drawShareCard as unknown as ReturnType<typeof vi.fn>;
    const originalImage = globalThis.Image;
    const originalBlob = HTMLCanvasElement.prototype.toBlob;

    beforeEach(() => {
      // Pictures "load" at once
      class FakeImage {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        width = 100;
        height = 100;
        set src(_: string) {
          queueMicrotask(() => this.onload?.());
        }
      }
      globalThis.Image = FakeImage as never;
      HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
        callback(new Blob(['png'], { type: 'image/png' }));
      };
      URL.createObjectURL = vi.fn(() => 'blob:card');
      URL.revokeObjectURL = vi.fn();
    });
    afterEach(() => {
      delete (document as { fonts?: unknown }).fonts;
      globalThis.Image = originalImage;
      HTMLCanvasElement.prototype.toBlob = originalBlob;
      vi.clearAllMocks();
    });

    it('is offered for a story that is live, and not before', async () => {
      given({
        status: 'FINAL_APPROVAL',
        publication: { ...published, state: 'WORKING', url: null },
      });
      open(`/stories/${ID}/approval`);
      await screen.findByText('Publishing to the website');
      expect(
        screen.queryByRole('button', { name: 'Download share card' }),
      ).not.toBeInTheDocument();
    });

    it('shows the card with the summary as what was found, in the size chosen, and downloads it as a picture', async () => {
      given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
      const draw = await drawn();
      // The font comes in pieces by alphabet: the card says which letters it needs, and is drawn once they are there
      const loaded = vi.fn().mockResolvedValue([]);
      Object.defineProperty(document, 'fonts', {
        value: { load: loaded },
        configurable: true,
      });
      const saved: string[] = [];
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function (this: HTMLAnchorElement) {
          saved.push(this.download);
        });
      open(`/stories/${ID}/approval`);
      fireEvent.click(
        await screen.findByRole('button', { name: 'Download share card' }),
      );

      const dialog = await screen.findByRole('dialog', { name: 'Share card' });
      // what is on the card: the story's own words and the verdict, from the summary and the claim
      await waitFor(() => expect(draw).toHaveBeenCalled());
      expect(draw.mock.calls.at(-1)?.[1]).toMatchObject({
        size: 'square',
        headline: 'Water safety',
        claim: 'The claim as it circulated',
        finding: 'What the evidence shows.',
        verdict: { name: 'Misleading' },
        site: 'site.example.org',
        labels: { claim: 'The claim', finding: 'What we found' },
      });
      expect(within(dialog).getByLabelText('What we found')).toHaveValue(
        'What the evidence shows.',
      );
      expect(loaded).toHaveBeenCalledWith(
        expect.stringContaining('"Inter Variable"'),
        expect.stringContaining('What the evidence shows.'),
      );

      // shortening the finding and choosing the tall size draw the card again
      fireEvent.change(within(dialog).getByLabelText('What we found'), {
        target: { value: 'Shorter.' },
      });
      fireEvent.click(within(dialog).getByRole('radio', { name: /Tall/ }));
      await waitFor(() =>
        expect(draw.mock.calls.at(-1)?.[1]).toMatchObject({
          size: 'tall',
          finding: 'Shorter.',
        }),
      );

      fireEvent.click(within(dialog).getByRole('button', { name: 'Download' }));
      expect(saved).toEqual([`${ID}-tall.png`]);
      click.mockRestore();
    });

    it("waits for the story's picture while it is on its way, rather than make the card without it", async () => {
      given({
        status: 'PUBLISHED',
        verdictId: 'v1',
        publication: published,
        imageUrl: `/stories/${ID}/image?v=1`,
      });
      // the picture is fetched with a request that never comes back
      const original = globalThis.fetch;
      globalThis.fetch = vi.fn(() => new Promise<Response>(() => undefined));
      try {
        const draw = await drawn();
        open(`/stories/${ID}/approval`);
        fireEvent.click(
          await screen.findByRole('button', { name: 'Download share card' }),
        );
        const dialog = await screen.findByRole('dialog', {
          name: 'Share card',
        });
        expect(
          await within(dialog).findByText('Preparing the card…'),
        ).toBeInTheDocument();
        expect(
          within(dialog).getByRole('button', { name: 'Download' }),
        ).toBeDisabled();
        expect(draw).not.toHaveBeenCalled();
      } finally {
        globalThis.fetch = original;
      }
    });

    it('starts again from the summary and the square size the next time it is opened', async () => {
      given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
      open(`/stories/${ID}/approval`);
      fireEvent.click(
        await screen.findByRole('button', { name: 'Download share card' }),
      );
      let dialog = await screen.findByRole('dialog', { name: 'Share card' });
      fireEvent.change(within(dialog).getByLabelText('What we found'), {
        target: { value: 'Changed' },
      });
      fireEvent.click(within(dialog).getByRole('radio', { name: /Tall/ }));
      // the footer's Close, as well as the cross in the corner
      fireEvent.click(
        within(dialog)
          .getAllByRole('button', { name: 'Close' })
          .at(-1) as HTMLElement,
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Download share card' }),
      );
      dialog = await screen.findByRole('dialog', { name: 'Share card' });
      expect(within(dialog).getByLabelText('What we found')).toHaveValue(
        'What the evidence shows.',
      );
      expect(
        within(dialog).getByRole('radio', { name: /Square/ }),
      ).toBeChecked();
    });
  });

  it('says it is on its way while the website has not got it', async () => {
    given({
      status: 'FINAL_APPROVAL',
      publication: { ...published, state: 'WORKING', url: null, attempts: 2 },
    });
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Publishing to the website'),
    ).toBeInTheDocument();
  });

  it('says why it failed, and tries again', async () => {
    given({
      status: 'FINAL_APPROVAL',
      publication: {
        ...published,
        state: 'FAILED',
        url: null,
        lastError: 'The site refused the picture',
      },
    });
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('The site refused the picture'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(called('RetryStoryPublication')).toHaveLength(1),
    );
  });

  it('shows the note of the last move back on the story, and not one of a move forward', async () => {
    given({
      status: 'IN_PROGRESS',
      lastRemark: {
        at: '2026-11-05T10:00:00.000Z',
        byName: 'Lucas Martin',
        fromStatus: 'READY_FOR_REVIEW',
        toStatus: 'IN_PROGRESS',
        remark: 'The second source does not say that',
      },
    });
    open(`/stories/${ID}/research`);
    const note = await screen.findByRole('region', {
      name: 'Note from the last move',
    });
    expect(note).toHaveTextContent(
      'Sent back from Ready for review to In progress',
    );
    expect(note).toHaveTextContent('The second source does not say that');
    expect(note).toHaveTextContent('Lucas Martin');
  });

  it('shows no note when the last move went forward', async () => {
    given({
      status: 'READY_FOR_REVIEW',
      lastRemark: {
        at: '2026-11-05T10:00:00.000Z',
        byName: 'Lucas Martin',
        fromStatus: 'IN_PROGRESS',
        toStatus: 'READY_FOR_REVIEW',
        remark: 'Please look at the verdict',
      },
    });
    open(`/stories/${ID}/review`);
    await screen.findByRole('heading', { level: 1 });
    expect(
      screen.queryByRole('region', { name: 'Note from the last move' }),
    ).toBeNull();
  });

  it('names a failed unpublish as one, and tries that again, not a publish', async () => {
    given({
      status: 'PUBLISHED',
      verdictId: 'v1',
      publication: {
        ...published,
        action: 'UNPUBLISH',
        state: 'FAILED',
        lastError: 'The site said 401',
      },
    });
    open(`/stories/${ID}/approval`);
    expect(
      await screen.findByText('Could not take it off the website'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Could not publish to the website')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('Trying to take it off the website again'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Trying to publish again')).toBeNull();
  });

  it('takes it off the website only with a remark', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    open(`/stories/${ID}/approval`);
    fireEvent.click(await screen.findByRole('button', { name: 'Unpublish' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Unpublish story',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    expect(within(dialog).getByText(/Write a remark/)).toBeInTheDocument();
    expect(called('UnpublishStory')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText(/Remark/), {
      target: { value: 'Wrong verdict' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => expect(called('UnpublishStory')).toHaveLength(1));
    expect(called('UnpublishStory')[0].variables).toEqual({
      id: 's9',
      remark: 'Wrong verdict',
    });
  });

  it('words the banner with a link to the public site, and has the closing buttons and no folder', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    open(`/stories/${ID}/approval`);
    await screen.findByText('Published on the iVerify website');
    expect(screen.getByRole('link', { name: 'Public site' })).toHaveAttribute(
      'href',
      'https://site.example.org/fact-checks/water',
    );
    expect(
      screen.getByRole('link', { name: 'View on website' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Folder')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Back to stories' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Unpublish' }),
    ).toBeInTheDocument();
  });

  it('dates the research row by the last save of the research fields', async () => {
    given({
      status: 'PUBLISHED',
      publication: published,
      researchSavedAt: '2026-10-12T08:05:00Z',
    });
    open(`/stories/${ID}/approval`);
    await screen.findByText('Published on the iVerify website');
    expect(screen.getByText('Research')).toBeInTheDocument();
    expect(screen.getByText(/12 Oct/)).toBeInTheDocument();
  });

  it('offers no way to take it off to someone who may not', async () => {
    given({ status: 'PUBLISHED', publication: published });
    open(`/stories/${ID}/approval`, ['story.view']);
    await screen.findByText('Published on the iVerify website');
    expect(
      screen.queryByRole('button', { name: 'Unpublish' }),
    ).not.toBeInTheDocument();
  });

  it('offers no link to the page of a story that was taken off the website', async () => {
    given({
      status: 'UNPUBLISHED',
      verdictId: 'v1',
      publication: { ...published, action: 'UNPUBLISH' },
    });
    open(`/stories/${ID}/approval`);
    expect(await screen.findByText('Final quality check')).toBeInTheDocument();
    expect(screen.getByText('Story preview')).toBeInTheDocument();
    expect(screen.queryByText('Open in new tab')).not.toBeInTheDocument();
  });

  it('shows a story that was taken off as a final approval again, and publishes it again', async () => {
    given({
      status: 'UNPUBLISHED',
      verdictId: 'v1',
      publication: {
        ...published,
        action: 'UNPUBLISH',
        remark: 'Wrong verdict',
        url: null,
      },
    });
    open(`/stories/${ID}/approval`);
    expect(await screen.findByText('Final quality check')).toBeInTheDocument();
    expect(
      screen.getByText('This story was taken off the website: Wrong verdict'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit content' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Archive' })).toBeInTheDocument();
    for (const box of await screen.findAllByRole('checkbox'))
      fireEvent.click(box);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Publish to website' }),
      ).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Publish to website' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Publish fact-check',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Confirm and publish' }),
    );
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
    // it was returned to final approval first, then published
    expect(called('MoveStoryBack')[0].variables).toMatchObject({
      id: 's9',
      toStatus: 'FINAL_APPROVAL',
    });
    expect(called('PublishStory')).toHaveLength(1);
  });

  it('is a final approval again as soon as the story is taken off the website', async () => {
    given({ status: 'PUBLISHED', verdictId: 'v1', publication: published });
    open(`/stories/${ID}/approval`);
    fireEvent.click(await screen.findByRole('button', { name: 'Unpublish' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Unpublish story',
    });
    fireEvent.change(within(dialog).getByLabelText(/Remark/), {
      target: { value: 'Wrong verdict' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    expect(await screen.findByText('Final quality check')).toBeInTheDocument();
    expect(screen.getAllByText('Final approval').length).toBeGreaterThan(0);
    expect(screen.queryByText('Unpublished')).not.toBeInTheDocument();
  });

  it('the old address of the page after publishing leads to step 4', async () => {
    given({ status: 'PUBLISHED', publication: published });
    const router = open(`/stories/${ID}/published`);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/stories/${ID}/approval`),
    );
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
  });
});

describe('Changes after the first test round', () => {
  it('says what the request came with on the Research step', async () => {
    given({ attachmentUrls: ['https://example.org/clip.mp4'] });
    open(`/stories/${ID}/research`);
    expect(await screen.findByText('Received media')).toBeInTheDocument();
    expect(screen.getByText('Video')).toBeInTheDocument();
  });

  it('says it was text only when nothing came with the request', async () => {
    given();
    open(`/stories/${ID}/research`);
    expect(await screen.findByText('Received media')).toBeInTheDocument();
    expect(screen.getByText('Text only')).toBeInTheDocument();
  });

  it('shows the category and the number of references in the story details of the review', async () => {
    given({ status: 'READY_FOR_REVIEW', categoryId: 'c2' });
    open(`/stories/${ID}/review`);
    const label = await screen.findByText('References');
    const details = label.closest('dl') as HTMLElement;
    expect(within(details).getByText('Economy')).toBeInTheDocument();
    expect(label.nextElementSibling).toHaveTextContent('1');
  });

  it('puts Add reference at the top of the evidence card', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const title = await screen.findByRole('heading', {
      name: 'Evidence and references',
    });
    const card = title.closest('section, div[class*="rounded"]') as HTMLElement;
    const add = within(card).getByRole('button', { name: /Add reference/ });
    expect(
      title.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      add.compareDocumentPosition(
        screen.getByRole('list', { name: 'Evidence and references' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('puts the error of a bad link under the link, and of a missing title under the title', async () => {
    given();
    open(`/stories/${ID}/writing`);
    await screen.findByLabelText(/^Claim/);
    fireEvent.click(
      screen.getAllByRole('button', { name: /Add reference/ })[0],
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Add Reference/Evidence',
    });
    fireEvent.change(within(dialog).getByLabelText('URL or Source link'), {
      target: { value: 'not a link' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add reference' }),
    );
    expect(
      within(dialog).getByLabelText('URL or Source link'),
    ).toHaveAccessibleDescription(/starts with http/);
    expect(
      within(dialog).getByLabelText(/^Title \/ Description( \*|$)/),
    ).toHaveAccessibleDescription('Give the reference a title.');
    // typing in one takes away only its own message
    fireEvent.change(within(dialog).getByLabelText('URL or Source link'), {
      target: { value: 'https://example.org' },
    });
    expect(
      within(dialog).getByLabelText('URL or Source link'),
    ).not.toHaveAccessibleDescription(/starts with http/);
    expect(
      within(dialog).getByLabelText(/^Title \/ Description( \*|$)/),
    ).toHaveAccessibleDescription('Give the reference a title.');
  });

  it('does not accept a headline of more than 90 characters', async () => {
    given();
    open(`/stories/${ID}/writing`);
    const headline = await screen.findByLabelText(/^Headline/);
    fireEvent.change(headline, { target: { value: 'x'.repeat(91) } });
    expect(
      screen.getByText('The headline can be at most 90 characters.'),
    ).toBeInTheDocument();
    expect(button('Save draft')).toBeDisabled();
    expect(button('Submit for review')).toBeDisabled();
    fireEvent.change(headline, { target: { value: 'x'.repeat(90) } });
    expect(
      screen.queryByText('The headline can be at most 90 characters.'),
    ).not.toBeInTheDocument();
    expect(button('Save draft')).toBeEnabled();
    expect(button('Submit for review')).toBeEnabled();
  });

  it('turns away a picture that is not a JPG, PNG or WebP with the reason under the buttons, and sends nothing', async () => {
    given();
    const original = globalThis.fetch;
    const sent = vi.fn();
    globalThis.fetch = ((...args: unknown[]) => {
      sent(...args);
      return Promise.reject(new Error('not expected'));
    }) as never;
    try {
      open(`/stories/${ID}/writing`);
      const input = await screen.findByLabelText('Choose a picture');
      fireEvent.change(input, {
        target: {
          files: [new File(['x'], 'plan.pdf', { type: 'application/pdf' })],
        },
      });
      expect(
        await screen.findByText(
          'The picture must be a JPG, PNG or WebP image.',
        ),
      ).toBeInTheDocument();
      expect(sent).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = original;
    }
  });
});
