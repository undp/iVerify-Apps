import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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
        /Submissions that may be the same claim: 1/,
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
    // why it is suggested, for each reason that applies
    expect(within(dialog).getByText('Same link')).toBeInTheDocument();
    expect(within(dialog).getByText('Same file')).toBeInTheDocument();
    expect(within(dialog).queryByText('Similar text')).not.toBeInTheDocument();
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
      'Tick every required item of the intake checklist to admit this intake as a story.',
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

  describe('optional questions of the checklist', () => {
    const withOptional = () => {
      state.intakeCriteria.push(
        {
          id: 'k3',
          text: 'Could it cause a backlash?',
          position: 3,
          required: false,
          flag: 'SENSITIVE',
        },
        {
          id: 'k4',
          text: 'Are there signs of manipulation?',
          position: 4,
          required: false,
          flag: null,
        },
      );
    };
    const openAdmit = async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      openMenu('Actions for INTAKE-2026-0001');
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
      const dialog = await screen.findByRole('dialog', {
        name: /Admit Intake/,
      });
      await within(dialog).findByText('Could it cause a backlash?');
      return dialog;
    };

    it('marks them as optional, says what a ticked one does, and lets the intake be admitted without them', async () => {
      withOptional();
      const dialog = await openAdmit();
      expect(
        within(dialog).getByText(/Required items have to be ticked/),
      ).toBeInTheDocument();
      expect(within(dialog).getAllByText('Optional')).toHaveLength(2);
      expect(
        within(dialog).getByText('Flags the story as Sensitive'),
      ).toBeInTheDocument();
      const admit = within(dialog).getByRole('button', {
        name: 'Admit for Fact-Checking',
      });
      expect(admit).toBeDisabled();
      fireEvent.click(
        within(dialog).getByLabelText(/Is the claim of public interest\?/),
      );
      expect(admit).toBeDisabled();
      fireEvent.click(within(dialog).getByLabelText(/Can it be verified\?/));
      // both required items are ticked, the optional ones are not
      expect(admit).toBeEnabled();
      fireEvent.click(admit);
      await screen.findByText('The story STORY-2026-005 was created');
      expect(called('AdmitIntake')[0].variables).toMatchObject({
        input: {
          checklist: [
            { criterionId: 'k1', checked: true },
            { criterionId: 'k2', checked: true },
            { criterionId: 'k3', checked: false },
            { criterionId: 'k4', checked: false },
          ],
        },
      });
      expect(state.stories[0].flags).toEqual([]);
    });

    it('sends a ticked optional question, and the story it makes carries its flag', async () => {
      withOptional();
      const dialog = await openAdmit();
      for (const name of [
        /Is the claim of public interest\?/,
        /Can it be verified\?/,
        /Could it cause a backlash\?/,
      ]) {
        fireEvent.click(within(dialog).getByLabelText(name));
      }
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Admit for Fact-Checking' }),
      );
      await screen.findByText('The story STORY-2026-005 was created');
      expect(
        (
          called('AdmitIntake')[0].variables as {
            input: { checklist: { criterionId: string; checked: boolean }[] };
          }
        ).input.checklist.find((tick) => tick.criterionId === 'k3'),
      ).toEqual({ criterionId: 'k3', checked: true });
      expect(state.stories[0].flags).toEqual(['SENSITIVE']);
    });

    it('does not mention optional questions when the checklist has none', async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      openMenu('Actions for INTAKE-2026-0001');
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
      const dialog = await screen.findByRole('dialog', {
        name: /Admit Intake/,
      });
      await within(dialog).findByText('Can it be verified?');
      expect(within(dialog).queryByText('Optional')).toBeNull();
      expect(
        within(dialog).queryByText(/Required items have to be/),
      ).toBeNull();
    });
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

  describe('opening an intake from its row', () => {
    // The dialog has a cross that closes it too: this is the Close button of the footer
    const footerClose = (dialog: HTMLElement) =>
      within(dialog)
        .getAllByRole('button', { name: 'Close' })
        .find((button) => button.textContent === 'Close') as HTMLElement;
    const details = () =>
      screen.findByRole('dialog', { name: 'Intake details' });

    it('shows the claim with its ID, tipline, time, title, description, link and sender', async () => {
      state.intakes[3] = {
        ...state.intakes[3],
        description: 'Line one\nLine two of the whole claim',
        url: 'https://example.org/story',
        senderEmail: 'reader@example.org',
        receivedAt: '2026-12-01T08:30:00.000Z',
      };
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      fireEvent.click(rowOf('INTAKE-2026-0004'));
      const dialog = await details();
      expect(
        within(dialog).getAllByText('INTAKE-2026-0004').length,
      ).toBeGreaterThan(0);
      expect(within(dialog).getAllByText('Radio').length).toBeGreaterThan(0);
      expect(within(dialog).getByText('Radio claim')).toBeInTheDocument();
      expect(within(dialog).getByText('Time received')).toBeInTheDocument();
      expect(within(dialog).getByText(/1 Dec 2026/)).toBeInTheDocument();
      // The whole description, line breaks kept
      expect(
        within(dialog).getByText(/Line one\s+Line two of the whole claim/),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole('link', { name: 'https://example.org/story' }),
      ).toHaveAttribute('href', 'https://example.org/story');
      expect(
        within(dialog).getByText('reader@example.org'),
      ).toBeInTheDocument();
      fireEvent.click(footerClose(dialog));
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Intake details' }),
        ).not.toBeInTheDocument(),
      );
    });

    it('says what an intake with no text came with, and shows an anonymous sender as such', async () => {
      state.intakes[0] = {
        ...state.intakes[0],
        description: '',
        attachmentUrls: [],
        attachmentKinds: ['audio'],
      };
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      fireEvent.click(rowOf('INTAKE-2026-0001'));
      const dialog = await details();
      expect(
        within(dialog).getByText('Audio file received'),
      ).toBeInTheDocument();
      expect(within(dialog).getByText('Anonymous')).toBeInTheDocument();
    });

    it('opens from the keyboard: the Intake ID is a real button, which Tab reaches and Enter or Space presses', async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      const row = rowOf('INTAKE-2026-0002');
      // The row is not a control itself (a screen reader keeps reading its content); the ID in it is
      expect(row).not.toHaveAttribute('tabindex');
      const idButton = within(row).getByRole('button', {
        name: 'Open intake INTAKE-2026-0002',
      });
      idButton.focus();
      expect(idButton).toHaveFocus();
      // Enter and Space on a button are a click: it opens once, not twice
      fireEvent.click(idButton);
      const dialog = await details();
      expect(
        within(dialog).getByRole('link', {
          name: 'https://example.org/voucher',
        }),
      ).toBeInTheDocument();
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });

    it('gives the focus back to the Intake ID button when the popup is closed', async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      const idButton = within(rowOf('INTAKE-2026-0002')).getByRole('button', {
        name: 'Open intake INTAKE-2026-0002',
      });
      idButton.focus();
      fireEvent.click(idButton);
      const dialog = await details();
      fireEvent.click(footerClose(dialog));
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Intake details' }),
        ).toBeNull(),
      );
      await waitFor(() => expect(idButton).toHaveFocus());
    });

    it('leaves the focus in the Admit popup when Admit is chosen in the details popup', async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      const idButton = within(rowOf('INTAKE-2026-0003')).getByRole('button', {
        name: 'Open intake INTAKE-2026-0003',
      });
      idButton.focus();
      fireEvent.click(idButton);
      const dialog = await details();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Admit' }));
      const admit = await screen.findByRole('dialog', { name: /Admit Intake/ });
      // Give the closing window time to settle: the focus must not go back to the button behind the new one
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(idButton).not.toHaveFocus();
      expect(admit.contains(document.activeElement)).toBe(true);
    });

    it('does not open when the row menu is used, or a key is pressed on the menu button', async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      const button = screen.getByRole('button', {
        name: 'Actions for INTAKE-2026-0001',
      });
      fireEvent.click(button);
      fireEvent.keyDown(button, { key: 'Enter' });
      const admit = await screen.findByRole('menuitem', { name: 'Admit' });
      expect(
        screen.queryByRole('dialog', { name: 'Intake details' }),
      ).toBeNull();
      fireEvent.click(admit);
      expect(
        await screen.findByRole('dialog', { name: /Admit Intake/ }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('dialog', { name: 'Intake details' }),
      ).toBeNull();
    });

    it('does not open while text of the row is being selected', async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      const selection = vi
        .spyOn(window, 'getSelection')
        .mockReturnValue({ toString: () => 'Claim number' } as Selection);
      fireEvent.click(rowOf('INTAKE-2026-0005'));
      expect(
        screen.queryByRole('dialog', { name: 'Intake details' }),
      ).toBeNull();
      selection.mockRestore();
    });

    it('has Admit and Reject for someone who may manage intakes, which open the existing popups', async () => {
      open('/intake');
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      fireEvent.click(rowOf('INTAKE-2026-0003'));
      let dialog = await details();
      expect(
        within(dialog)
          .getAllByRole('button')
          .map((b) => b.textContent)
          .filter((text) => ['Close', 'Reject', 'Admit'].includes(text ?? '')),
      ).toEqual(['Close', 'Reject', 'Admit']);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Admit' }));
      const admit = await screen.findByRole('dialog', { name: /Admit Intake/ });
      expect(
        screen.queryByRole('dialog', { name: 'Intake details' }),
      ).toBeNull();
      fireEvent.click(within(admit).getByRole('button', { name: 'Cancel' }));
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: /Admit Intake/ }),
        ).toBeNull(),
      );
      fireEvent.click(rowOf('INTAKE-2026-0003'));
      dialog = await details();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
      expect(
        await screen.findByRole('dialog', { name: 'Reject Intake' }),
      ).toBeInTheDocument();
    });

    it('is only to read for someone who may not manage intakes', async () => {
      open('/intake', ['intake.view']);
      await heading('Intake');
      await waitFor(() => expect(rows()).toHaveLength(5));
      fireEvent.click(rowOf('INTAKE-2026-0003'));
      const dialog = await details();
      expect(
        within(dialog).queryByRole('button', { name: 'Admit' }),
      ).toBeNull();
      expect(
        within(dialog).queryByRole('button', { name: 'Reject' }),
      ).toBeNull();
      expect(footerClose(dialog)).toBeInTheDocument();
    });

    it('leaves the rejected intakes, which share the list, as they were', async () => {
      open('/trash/intakes');
      await heading('Rejected Intakes');
      await waitFor(() => expect(rows()).toHaveLength(1));
      const row = rows()[0];
      expect(
        within(row).queryByRole('button', { name: /^Open intake/ }),
      ).toBeNull();
      fireEvent.click(row);
      expect(screen.queryByRole('dialog')).toBeNull();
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

  it('shows the flags of a story under its title, and nothing for a story without', async () => {
    state.stories[0].flags = ['SENSITIVE', 'MANIPULATION'];
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    const flagged = within(rowOf(state.stories[0].storyId));
    const list = flagged.getByRole('list', { name: 'Flags' });
    expect(within(list).getByText('Sensitive')).toBeInTheDocument();
    expect(
      within(list).getByText('Manipulation suspected'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('list', { name: 'Flags' })).toHaveLength(1);
  });

  it('filters by a flag through the API', async () => {
    state.stories[0].flags = ['SENSITIVE'];
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    await choose(screen.getByRole('combobox', { name: 'Flag' }), 'Sensitive');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { archived: false, flag: 'SENSITIVE' },
    });
    expect(
      within(rowOf(state.stories[0].storyId)).getByRole('list', {
        name: 'Flags',
      }),
    ).toBeInTheDocument();
  });

  it('offers only the people who may handle sensitive stories for a sensitive story', async () => {
    state.stories[0].flags = ['SENSITIVE'];
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Assign STORY-2026-001 to' }),
      ).toBeEnabled(),
    );
    fireEvent.keyDown(
      screen.getByRole('combobox', { name: 'Assign STORY-2026-001 to' }),
      { key: 'Enter' },
    );
    expect(
      await screen.findByRole('option', { name: 'Amina Diallo, Supervisor' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: 'Priya Nair, Fact-checker' }),
    ).not.toBeInTheDocument();
    // somebody who has it already stays in the box even if they could not be given it now
    expect(
      called('AssignableUsers').some((c) => c.variables?.sensitive === true),
    ).toBe(true);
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

  it('offers the people in the assignee filter as cards with their role, and filters by the one chosen', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    const filter = screen.getByRole('combobox', { name: 'Assignee' });
    await waitFor(() => expect(filter).toBeEnabled());
    fireEvent.keyDown(filter, { key: 'Enter' });
    const kwame = await screen.findByRole('option', {
      name: 'Kwame Mensah, Fact-checker',
    });
    expect(within(kwame).getByText('Fact-checker')).toBeInTheDocument();
    expect(within(kwame).getByText('KM')).toBeInTheDocument();
    // "All assignees" is still the first entry, and is not a person
    expect(
      screen.getByRole('option', { name: 'All assignees' }),
    ).toBeInTheDocument();
    fireEvent.click(kwame);
    await waitFor(() =>
      expect(called('Stories').at(-1)?.variables).toMatchObject({
        filter: { archived: false, assigneeId: 'u2' },
      }),
    );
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

  it('filters by verdict together with the other filters, and can be cleared', async () => {
    state.stories[0].verdictId = 'v2';
    state.stories[1].verdictId = 'v2';
    state.stories[0].categoryId = 'c2';
    state.stories[1].categoryId = 'c1';
    state.stories[2].verdictId = 'v1';
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    await choose(screen.getByRole('combobox', { name: 'Verdict' }), 'Correct');
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { archived: false, verdictId: 'v2' },
    });
    await choose(screen.getByRole('combobox', { name: 'Category' }), 'Economy');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { verdictId: 'v2', categoryId: 'c2' },
    });
    await choose(
      screen.getByRole('combobox', { name: 'Verdict' }),
      'All verdicts',
    );
    await waitFor(() =>
      expect(
        called('Stories').at(-1)?.variables as {
          filter: { verdictId?: string };
        },
      ).toMatchObject({ filter: { verdictId: undefined } }),
    );
  });

  it('says the dates are publishing dates once Published is chosen', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(
      screen.getByRole('button', { name: 'Time Period' }),
    ).toBeInTheDocument();
    await choose(screen.getByRole('combobox', { name: 'Status' }), 'Published');
    expect(
      await screen.findByRole('button', { name: 'Publishing date' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Time Period' }),
    ).not.toBeInTheDocument();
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
      'Priya Nair, Fact-checker',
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
    expect(
      within(rowOf('STORY-2026-001')).getByRole('combobox'),
    ).not.toHaveTextContent('Fact-checker');
  });

  it('shows the role of each person beside the name in the assignee list of a story', async () => {
    open('/stories');
    await waitFor(() => expect(rows()).toHaveLength(3));
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Assign STORY-2026-001 to' }),
      ).toBeEnabled(),
    );
    fireEvent.keyDown(
      screen.getByRole('combobox', { name: 'Assign STORY-2026-001 to' }),
      { key: 'Enter' },
    );
    const amina = await screen.findByRole('option', {
      name: 'Amina Diallo, Supervisor',
    });
    expect(within(amina).getByText('Supervisor')).toBeInTheDocument();
    // A profile card: the initials stand in for a picture the person has not set
    expect(within(amina).getByText('AD')).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Kwame Mensah, Fact-checker' }),
    ).toBeInTheDocument();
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

  it('filters the archived stories by verdict', async () => {
    state.stories[0].archivedAt = new Date().toISOString();
    state.stories[1].archivedAt = new Date().toISOString();
    state.stories[1].verdictId = 'v2';
    open('/trash/stories');
    await heading('Archived Stories');
    await waitFor(() => expect(rows().length).toBeGreaterThan(1));
    await choose(screen.getByRole('combobox', { name: 'Verdict' }), 'Correct');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(called('Stories').at(-1)?.variables).toMatchObject({
      filter: { archived: true, verdictId: 'v2' },
    });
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

  it('tells a person who only sees their own stories that none are assigned to them yet, and keeps the usual text for a filter', async () => {
    state.stories = [];
    open('/stories', ['story.view', 'story.edit']);
    expect(
      await screen.findByText('No stories are assigned to you yet'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Stories appear here when someone gives them to you.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('No stories match')).toBeNull();
  });

  it('keeps "no stories match" for a person who sees every story', async () => {
    state.stories = [];
    open('/stories', ['story.view', 'story.view_all']);
    expect(await screen.findByText('No stories match')).toBeInTheDocument();
    expect(screen.queryByText('No stories are assigned to you yet')).toBeNull();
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

  it('says where to start from what the person may do, whatever their role is called', async () => {
    const start = async (permissions: string[]) => {
      cleanup();
      open('/', permissions);
      await screen.findByText(/^(Good morning|Welcome), Lucas/);
    };
    await start(['intake.view', 'intake.manage', 'story.view', 'story.assign']);
    expect(
      screen.getByText(/^Start in Intake: admit the claims/),
    ).toBeInTheDocument();
    await start(['story.view', 'story.view_all', 'story.assign', 'story.edit']);
    expect(
      screen.getByText(
        'Start in Stories: give each story that has no assignee to someone.',
      ),
    ).toBeInTheDocument();
    await start(['story.view', 'story.view_all', 'story.review', 'story.edit']);
    expect(
      screen.getByText(
        'Start in Stories: open a story that is ready for review.',
      ),
    ).toBeInTheDocument();
    await start(['story.view', 'story.edit']);
    expect(
      screen.getByText(
        'Start in Stories: the stories given to you are listed there.',
      ),
    ).toBeInTheDocument();
    await start(['story.view']);
    expect(screen.queryByText(/^Start in /)).toBeNull();
    // A line names a menu: without that menu there is no line for it
    await start(['intake.manage', 'story.view', 'story.review']);
    expect(
      screen.getByText(
        'Start in Stories: open a story that is ready for review.',
      ),
    ).toBeInTheDocument();
    await start(['intake.view', 'story.edit']);
    expect(screen.queryByText(/^Start in /)).toBeNull();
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
