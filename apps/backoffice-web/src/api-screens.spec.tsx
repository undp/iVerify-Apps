import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphqlError } from './graphql/transport';
import { presetRange } from './lib/date-range';
import { resetFakeApi, state } from './test/fake-api';
import { heading, openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);

const called = (name: string) =>
  state.calls.filter((call) => call.name === name);
// The rows of data: the row that holds a "nothing matches" message is not one
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .filter((row) => !row.querySelector('td[colspan]'));
const rowOf = (text: string) =>
  rows().find((row) => row.textContent?.includes(text)) as HTMLElement;
const openMenu = (name: string) =>
  fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
const choose = async (combobox: HTMLElement, option: string) => {
  fireEvent.keyDown(combobox, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

describe('Intake', () => {
  it('lists the new intakes as the API gives them, and not the rejected ones', async () => {
    open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(screen.queryByText('INTAKE-2026-0006')).not.toBeInTheDocument();
    const radio = rowOf('INTAKE-2026-0004');
    expect(within(radio).getByText('Radio')).toBeInTheDocument();
    expect(within(radio).getByText('Radio claim.')).toBeInTheDocument();
    expect(
      within(rowOf('INTAKE-2026-0001')).getByText('WhatsApp'),
    ).toBeInTheDocument();
    expect(
      within(rowOf('INTAKE-2026-0001')).getByText('10 minutes ago'),
    ).toBeInTheDocument();
    expect(called('Intakes')[0].variables).toMatchObject({
      filter: { state: 'NEW' },
      page: { limit: 10, offset: 0 },
    });
  });

  it('shows how many are new beside Intake in the navigation', async () => {
    open('/intake');
    const link = await screen.findByRole('link', { name: /^Intake/ });
    await waitFor(() => expect(link).toHaveTextContent('5'));
  });

  it('asks the API for what is typed and chosen, and keeps it in the address', async () => {
    const router = open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'voucher' },
    });
    await waitFor(() => expect(rows()).toHaveLength(0));
    expect(router.state.location.search).toContain('q=voucher');
    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'ID numbers' },
    });
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Intakes').at(-1)?.variables).toMatchObject({
      filter: { search: 'ID numbers' },
    });
    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: '' },
    });
    await choose(
      screen.getByRole('combobox', { name: 'Tipline' }),
      'Messenger',
    );
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Intakes').at(-1)?.variables).toMatchObject({
      filter: { channel: 'messenger' },
    });
  });

  it('says when nothing matches', async () => {
    open('/intake?q=nothing-like-this');
    expect(await screen.findByText('No intakes match')).toBeInTheDocument();
  });

  it('says it could not load, and loads when tried again', async () => {
    state.failNext = {
      name: 'Intakes',
      error: new GraphqlError('down', 'NETWORK'),
    };
    open('/intake');
    expect(
      await screen.findByText('This could not be loaded'),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The server cannot be reached',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(rows()).toHaveLength(5));
  });

  it('shows a file the tipline kept, read from the API with the access token', async () => {
    state.intakes[0].attachmentUrls = ['/tipline/media/wamid.1'];
    const original = globalThis.fetch;
    const fetched: { url: string; auth: string | undefined }[] = [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      fetched.push({
        url,
        auth: (init?.headers as Record<string, string> | undefined)
          ?.Authorization,
      });
      return new Response(new Blob(['x'], { type: 'image/jpeg' }), {
        headers: { 'content-type': 'image/jpeg' },
      });
    }) as never;
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = vi.fn();
    try {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      openMenu('Actions for INTAKE-2026-0001');
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
      const dialog = await screen.findByRole('dialog', {
        name: /Admit Intake/,
      });
      expect(
        await within(dialog).findByText('Sent to the tipline'),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(
          within(dialog).getByRole('link', { name: 'Preview' }),
        ).toHaveAttribute('href', 'blob:photo'),
      );
      expect(
        await within(dialog).findByText(/IMAGE • 1 KB/),
      ).toBeInTheDocument();
      expect(fetched[0].url).toMatch(/\/tipline\/media\/wamid\.1$/);
      expect(fetched[0].auth).toMatch(/^Bearer /);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('admits with the ticked checklist and the similar intakes picked, then refreshes', async () => {
    open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    openMenu('Actions for INTAKE-2026-0001');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
    const dialog = await screen.findByRole('dialog', { name: /Admit Intake/ });
    expect(within(dialog).getByLabelText('Title')).toHaveValue(
      '[TEMP] Claim number 1',
    );
    expect(within(dialog).getByText('clip.mp4')).toBeInTheDocument();
    const admit = within(dialog).getByRole('button', {
      name: 'Admit for Fact-Checking',
    });
    await within(dialog).findByText('Is the claim of public interest?');
    expect(admit).toBeDisabled();
    fireEvent.click(
      within(dialog).getByLabelText('Is the claim of public interest?'),
    );
    expect(admit).toBeDisabled();
    fireEvent.click(within(dialog).getByLabelText('Can it be verified?'));
    expect(admit).toBeEnabled();

    expect(
      await within(dialog).findByText(
        /Similar submissions grouped under this claim: 1/,
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'View all' }));
    fireEvent.click(
      within(dialog).getByRole('checkbox', { name: /INTAKE-2026-0002/ }),
    );

    fireEvent.click(admit);
    expect(
      await screen.findByText('The story STORY-2026-005 was created'),
    ).toBeInTheDocument();
    expect(called('AdmitIntake')[0].variables).toEqual({
      input: {
        intakeId: 'i1',
        title: '[TEMP] Claim number 1',
        checklist: [
          { criterionId: 'k1', checked: true },
          { criterionId: 'k2', checked: true },
        ],
        additionalIntakeIds: ['i2'],
      },
    });
    await waitFor(() => expect(rows()).toHaveLength(3));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('starts again from the suggested title and an empty checklist when it is opened again', async () => {
    open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    openMenu('Actions for INTAKE-2026-0001');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
    let dialog = await screen.findByRole('dialog', { name: /Admit Intake/ });
    await within(dialog).findByText('Is the claim of public interest?');
    fireEvent.change(within(dialog).getByLabelText('Title'), {
      target: { value: 'Something else' },
    });
    fireEvent.click(
      within(dialog).getByLabelText('Is the claim of public interest?'),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    openMenu('Actions for INTAKE-2026-0001');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
    dialog = await screen.findByRole('dialog', { name: /Admit Intake/ });
    await within(dialog).findByText('Is the claim of public interest?');
    expect(within(dialog).getByLabelText('Title')).toHaveValue(
      '[TEMP] Claim number 1',
    );
    expect(
      within(dialog).getByLabelText('Is the claim of public interest?'),
    ).not.toBeChecked();
  });

  it('says what each similar submission is, explains the boxes, and lets only a new one be picked', async () => {
    const other = state.intakes.find((i) => i.id === 'i2');
    if (other) other.state = 'REJECTED';
    open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    openMenu('Actions for INTAKE-2026-0001');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
    const dialog = await screen.findByRole('dialog', { name: /Admit Intake/ });
    fireEvent.click(
      await within(dialog).findByRole('button', { name: 'View all' }),
    );
    expect(
      within(dialog).getByText(
        /Tick the submissions that report the same claim/,
      ),
    ).toBeInTheDocument();
    const box = within(dialog).getByRole('checkbox', {
      name: /INTAKE-2026-0002/,
    });
    expect(box).toBeDisabled();
    expect(
      within(dialog).getByText('Rejected', { selector: 'b' }),
    ).toBeInTheDocument();
  });

  it('has Reject between Cancel and Admit, and says why Admit is not available yet', async () => {
    open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    openMenu('Actions for INTAKE-2026-0001');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
    const dialog = await screen.findByRole('dialog', { name: /Admit Intake/ });
    await within(dialog).findByText('Is the claim of public interest?');
    const buttons = within(dialog)
      .getAllByRole('button')
      .map((button) => button.textContent);
    const footer = buttons.slice(buttons.indexOf('Cancel'));
    expect(footer).toEqual(['Cancel', 'Reject', 'Admit for Fact-Checking']);
    expect(within(dialog).getByRole('tooltip')).toHaveTextContent(
      'Tick every item of the intake checklist to admit this intake as a story.',
    );
    for (const box of within(dialog).getAllByRole('checkbox').slice(0, 2))
      fireEvent.click(box);
    await waitFor(() =>
      expect(within(dialog).queryByRole('tooltip')).not.toBeInTheDocument(),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(
      await screen.findByRole('dialog', { name: /Reject Intake/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: /Admit Intake/ }),
    ).not.toBeInTheDocument();
  });

  it('keeps the dialog open and says why when the API refuses', async () => {
    open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    openMenu('Actions for INTAKE-2026-0003');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
    const dialog = await screen.findByRole('dialog', { name: /Admit Intake/ });
    await within(dialog).findByText('Can it be verified?');
    for (const box of within(dialog).getAllByRole('checkbox'))
      fireEvent.click(box);
    state.failNext = {
      name: 'AdmitIntake',
      error: new GraphqlError('The intake was already admitted', 'CONFLICT'),
    };
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Admit for Fact-Checking' }),
    );
    expect(
      await screen.findByText('The intake was already admitted'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('dialog', { name: /Admit Intake/ }),
    ).toBeInTheDocument();
  });

  it('rejects with the reason that was written, or without one', async () => {
    open('/intake');
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    openMenu('Actions for INTAKE-2026-0002');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reject' }));
    let dialog = await screen.findByRole('dialog', { name: 'Reject Intake' });
    fireEvent.change(within(dialog).getByLabelText('Remarks'), {
      target: { value: ' No source ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(
      await screen.findByText('INTAKE-2026-0002 was rejected'),
    ).toBeInTheDocument();
    expect(called('RejectIntake')[0].variables).toEqual({
      id: 'i2',
      reason: 'No source',
    });
    await waitFor(() => expect(rows()).toHaveLength(4));

    openMenu('Actions for INTAKE-2026-0003');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reject' }));
    dialog = await screen.findByRole('dialog', { name: 'Reject Intake' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(called('RejectIntake')).toHaveLength(2));
    expect(called('RejectIntake')[1].variables).toEqual({
      id: 'i3',
      reason: undefined,
    });
  });

  it('offers no menu to someone who may only look', async () => {
    open('/intake', ['intake.view']);
    await heading('Intake');
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(
      screen.queryByRole('button', { name: /^Actions for/ }),
    ).not.toBeInTheDocument();
  });

  it('lists the rejected ones, shows why in Restore, and puts one back', async () => {
    open('/trash/intakes');
    await heading('Rejected Intakes');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Intakes')[0].variables).toMatchObject({
      filter: { state: 'REJECTED' },
    });
    openMenu('Actions for INTAKE-2026-0006');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Restore' }));
    const dialog = await screen.findByRole('dialog', {
      name: /Restore Intake/,
    });
    expect(
      within(dialog).getByText('Not a claim that can be checked'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore' }));
    expect(
      await screen.findByText('INTAKE-2026-0006 was restored'),
    ).toBeInTheDocument();
    expect(called('RestoreIntake')[0].variables).toEqual({ id: 'i6' });
    expect(await screen.findByText('No intakes match')).toBeInTheDocument();
  });
});

describe('Stories', () => {
  it('lists the live stories with their category, status, assignee and verdict', async () => {
    open('/stories');
    await heading('Stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(screen.queryByText('STORY-2026-004')).not.toBeInTheDocument();
    const second = rowOf('STORY-2026-002');
    expect(
      within(second).getByRole('link', { name: 'STORY-2026-002' }),
    ).toHaveAttribute('href', '/stories/STORY-2026-002');
    expect(within(second).getByText('Economy')).toBeInTheDocument();
    expect(within(second).getByText('Final approval')).toBeInTheDocument();
    expect(within(second).getByText('Misleading')).toHaveStyle({
      color: '#ea580c',
    });
    expect(
      within(rowOf('STORY-2026-001')).getByText('Pending'),
    ).toBeInTheDocument();
    expect(
      within(rowOf('STORY-2026-001')).getByText('Not rated yet'),
    ).toBeInTheDocument();
  });

  it('shows a story that was taken off the website as waiting for final approval', async () => {
    state.stories[2].status = 'UNPUBLISHED';
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(
      within(rowOf('STORY-2026-003')).getByText('Final approval'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Unpublished')).not.toBeInTheDocument();
  });

  it('shows the picture a verdict was given, in the API address', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    const image = within(rowOf('STORY-2026-003'))
      .getByText('Correct')
      .querySelector('img');
    expect(image).toHaveAttribute(
      'src',
      expect.stringContaining('/verdicts/v2/icon'),
    );
  });

  it('filters by category through the API', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    await choose(screen.getByRole('combobox', { name: 'Category' }), 'Economy');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { archived: false, categoryId: 'c2' },
    });
  });

  it('filters by status, tipline and time period through the API, all on one row', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    const row = screen.getByLabelText('Search').closest('[class*="auto-fill"]');
    for (const field of [
      screen.getByRole('combobox', { name: 'Status' }),
      screen.getByRole('combobox', { name: 'Category' }),
      screen.getByRole('combobox', { name: 'Tipline' }),
      screen.getByRole('combobox', { name: 'Assignee' }),
      screen.getByRole('button', { name: 'Time Period' }),
    ]) {
      expect(row).toContainElement(field);
    }
    await choose(screen.getByRole('combobox', { name: 'Status' }), 'Pending');
    await waitFor(() =>
      expect(called('Stories').at(-1)?.variables).toMatchObject({
        filter: { archived: false, status: 'PENDING' },
      }),
    );
  });

  it('filters by the tipline a story came through', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    await choose(screen.getByRole('combobox', { name: 'Tipline' }), 'WhatsApp');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { archived: false, channel: 'whatsapp' },
    });
    expect(within(rows()[0]).getByText('STORY-2026-002')).toBeInTheDocument();
    await choose(
      screen.getByRole('combobox', { name: 'Tipline' }),
      'All tiplines',
    );
    await waitFor(() => expect(rows()).toHaveLength(3));
  });

  it('shows the tags of a story and filters by one', async () => {
    state.stories[0].tags = ['urgent', 'health'];
    state.stories[1].tags = ['health'];
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    // the chip under the title narrows the list to that tag
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'urgent' }));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { archived: false, tag: 'urgent' },
    });
    // the filter offers the tags in use, the most used first
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Tag' }), {
      key: 'Enter',
    });
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'All tags',
      'health',
      'urgent',
    ]);
  });

  it('picks the time period from shortcuts or the calendar', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    fireEvent.click(screen.getByRole('button', { name: 'Time Period' }));
    fireEvent.click(screen.getByRole('button', { name: 'Last 2 weeks' }));
    const { from, to } = presetRange('twoWeeks');
    await waitFor(() =>
      expect(called('Stories').at(-1)?.variables).toMatchObject({
        filter: { from: `${from}T00:00:00.000Z`, to: `${to}T23:59:59.999Z` },
      }),
    );
    // and back to any time
    fireEvent.click(screen.getByRole('button', { name: 'Time Period' }));
    fireEvent.click(screen.getByRole('button', { name: 'Any time' }));
    await waitFor(() =>
      expect(
        called('Stories').at(-1)?.variables as { filter: { from?: string } },
      ).toMatchObject({ filter: { from: undefined } }),
    );
  });

  it('gives a story to someone who may be given it', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    await choose(
      screen.getByRole('combobox', { name: 'Assign STORY-2026-001 to' }),
      'Priya Nair',
    );
    expect(
      await screen.findByText('STORY-2026-001 was given to Priya Nair'),
    ).toBeInTheDocument();
    expect(called('AssignStory')[0].variables).toEqual({
      id: 's1',
      userId: 'u3',
    });
    await waitFor(() =>
      expect(
        within(rowOf('STORY-2026-001')).getByRole('combobox'),
      ).toHaveTextContent('Priya Nair'),
    );
  });

  it('shows who has a published story with a lock and the reason, not a drop-down it would refuse', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    const published = within(rowOf('STORY-2026-003'));
    expect(published.queryByRole('combobox')).not.toBeInTheDocument();
    expect(published.getByText('Kwame Mensah')).toBeInTheDocument();
    const reason =
      'Who has a story cannot be changed once it is published or taken off the site.';
    expect(published.getByText(reason)).toBeInTheDocument();
    expect(screen.getAllByTitle(reason).length).toBeGreaterThan(0);
    // the stories that can still be given to someone keep their drop-down
    expect(
      within(rowOf('STORY-2026-001')).getByRole('combobox'),
    ).toBeInTheDocument();
    expect(
      within(rowOf('STORY-2026-002')).getByRole('combobox'),
    ).toBeInTheDocument();
  });

  it('shows who has a story as plain text to someone who cannot assign', async () => {
    open('/stories', ['story.view']);
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(
      screen.queryByRole('combobox', { name: /^Assign STORY/ }),
    ).not.toBeInTheDocument();
    expect(
      within(rowOf('STORY-2026-002')).getByText('Kwame Mensah'),
    ).toBeInTheDocument();
    // no lock and no reason: they never had the drop-down to look for
    expect(
      screen.queryByText(/cannot be changed once it is published/),
    ).not.toBeInTheDocument();
  });

  it('lists the archived ones, and restores one after showing who archived it', async () => {
    open('/trash/stories');
    await heading('Archived Stories');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Stories')[0].variables).toMatchObject({
      filter: { archived: true },
    });
    openMenu('Actions for STORY-2026-004');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Restore' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Restore Archived Stories',
    });
    expect(within(dialog).getByText('Amina Diallo')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Duplicate of another check'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore' }));
    expect(
      await screen.findByText('STORY-2026-004 was restored'),
    ).toBeInTheDocument();
    expect(await screen.findByText('No stories match')).toBeInTheDocument();
  });
});

describe('the dashboard', () => {
  it('counts from the API, and lists the stories updated last', async () => {
    open('/');
    await heading('Fact-checks this week');
    const card = (label: string) =>
      screen.getByText(label, { selector: 'p' }).closest('div') as HTMLElement;
    await waitFor(() =>
      expect(within(card('Pending')).getByText('5')).toBeInTheDocument(),
    );
    // admitted but not started, and being researched
    expect(within(card('In progress')).getByText('1')).toBeInTheDocument();
    expect(within(card('Ready for review')).getByText('0')).toBeInTheDocument();
    expect(within(card('Published')).getByText('1')).toBeInTheDocument();
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(rows()[0]).toHaveTextContent('Story number 1');
  });
  it('counts the published ones over the period that is picked, and says which', async () => {
    const router = open('/');
    await heading('Fact-checks this week');
    await waitFor(() =>
      expect(called('StoryCounts').at(-1)?.variables).toMatchObject({
        from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      }),
    );
    expect(
      screen.getByText('Live on the website this week'),
    ).toBeInTheDocument();
    await choose(screen.getByRole('combobox', { name: 'Period' }), 'This year');
    await heading('Fact-checks this year');
    expect(
      screen.getByText('Live on the website this year'),
    ).toBeInTheDocument();
    expect(router.state.location.search).toContain('period=year');
    const from = (called('StoryCounts').at(-1)?.variables as { from: string })
      .from;
    expect(new Date(from).getMonth()).toBe(0);
  });

  it('shows only what the role may see: with no story access there are no story counts and no story requests', async () => {
    open('/', ['intake.view', 'story.review']);
    await heading('Dashboard');
    expect(screen.getByText('Welcome, Lucas.')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByText('Pending', { selector: 'p' }),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByText('In progress', { selector: 'p' })).toBeNull();
    expect(screen.queryByText('Recently updated stories')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Period' })).toBeNull();
    expect(called('StoryCounts')).toHaveLength(0);
    expect(called('Stories')).toHaveLength(0);
  });

  it('says where to start when the role has neither the stories nor the intake', async () => {
    open('/', ['user.manage']);
    await heading('Dashboard');
    expect(screen.getByText('Nothing to show here yet')).toBeInTheDocument();
    expect(called('StoryCounts')).toHaveLength(0);
    expect(called('NewIntakeCount')).toHaveLength(0);
  });

  it('asks for the most recently changed stories for the list', async () => {
    open('/');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { updatedFirst: true },
      page: { limit: 6 },
    });
  });
});
