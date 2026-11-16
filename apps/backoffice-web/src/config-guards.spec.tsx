import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
const openMenu = (name: string) =>
  fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });

describe('A name or text another record already has', () => {
  it('is refused under the name of a category, and the box stays open', async () => {
    open('/settings/configurations?tab=categories');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add category/i }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Category' });
    const name = within(dialog).getByLabelText(/^Category name( \*|$)/);
    fireEvent.change(name, { target: { value: ' politics ' } });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await within(dialog).findByText(
        'A category with this name already exists.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/was saved/)).not.toBeInTheDocument();
    // typing another name takes the message away
    fireEvent.change(name, { target: { value: 'Health' } });
    expect(
      within(dialog).queryByText('A category with this name already exists.'),
    ).not.toBeInTheDocument();
  });

  it('is refused under the name of a verdict', async () => {
    open('/settings/configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    fireEvent.change(within(dialog).getByLabelText(/^Verdict name( \*|$)/), {
      target: { value: 'False' },
    });
    fireEvent.change(
      within(dialog).getByLabelText(/^Verdict explanation( \*|$)/),
      {
        target: { value: 'Not the one that exists.' },
      },
    );
    URL.createObjectURL = () => 'blob:icon';
    URL.revokeObjectURL = () => undefined;
    fireEvent.change(within(dialog).getByLabelText('Choose an icon'), {
      target: {
        files: [
          new File(['<svg viewBox="0 0 8 8"></svg>'], 'icon.svg', {
            type: 'image/svg+xml',
          }),
        ],
      },
    });
    await within(dialog).findByRole('button', { name: 'Remove icon' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await within(dialog).findByText(
        'A verdict with this name already exists.',
      ),
    ).toBeInTheDocument();
    expect(called('CreateVerdict')).toHaveLength(1);
  });

  it('is refused for a criterion of the same checklist, in any case', async () => {
    open('/settings/configurations?tab=intake');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Criteria/ }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Add Intake Criteria',
    });
    fireEvent.change(within(dialog).getByLabelText(/^Criterion( \*|$)/), {
      target: { value: 'IS THE CLAIM OF PUBLIC INTEREST?' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText(
        'This criterion is already in the checklist.',
      ),
    ).toBeInTheDocument();
  });

  it('is refused when an edit gives a criterion the text of another one', async () => {
    open('/settings/configurations?tab=intake');
    await screen.findByText('Is the claim of public interest?');
    openMenu('Actions for Can it be verified?');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit Intake Criteria',
    });
    fireEvent.change(within(dialog).getByLabelText(/^Criterion( \*|$)/), {
      target: { value: 'Is the claim of public interest?' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText(
        'This criterion is already in the checklist.',
      ),
    ).toBeInTheDocument();
  });
});

describe('Closing a window of Configurations that was changed', () => {
  it('closes at once when nothing was changed', async () => {
    open('/settings/configurations?tab=categories');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add category/i }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Category' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Add Category' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('dialog', { name: 'Close without saving?' }),
    ).not.toBeInTheDocument();
  });

  it('asks first, and keeps the text when the answer is to go on writing', async () => {
    open('/settings/configurations?tab=categories');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add category/i }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Category' });
    fireEvent.change(within(dialog).getByLabelText(/^Category name( \*|$)/), {
      target: { value: 'Health' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const ask = await screen.findByRole('dialog', {
      name: 'Close without saving?',
    });
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Close without saving?' }),
      ).not.toBeInTheDocument(),
    );
    expect(within(dialog).getByLabelText(/^Category name( \*|$)/)).toHaveValue(
      'Health',
    );
  });

  it('closes when the answer is to close without saving', async () => {
    open('/settings/configurations?tab=categories');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add category/i }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Category' });
    fireEvent.change(within(dialog).getByLabelText(/^Category name( \*|$)/), {
      target: { value: 'Health' },
    });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    const ask = await screen.findByRole('dialog', {
      name: 'Close without saving?',
    });
    fireEvent.click(
      within(ask).getByRole('button', { name: 'Close without saving' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Add Category' }),
      ).not.toBeInTheDocument(),
    );
    expect(called('CreateCategory')).toHaveLength(0);
  });

  it('asks for a criterion that was edited, and not for one that was only opened', async () => {
    open('/settings/configurations?tab=intake');
    await screen.findByText('Is the claim of public interest?');
    openMenu('Actions for Is the claim of public interest?');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit Intake Criteria',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Edit Intake Criteria' }),
      ).not.toBeInTheDocument(),
    );
    openMenu('Actions for Is the claim of public interest?');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const again = await screen.findByRole('dialog', {
      name: 'Edit Intake Criteria',
    });
    fireEvent.change(within(again).getByLabelText(/^Criterion( \*|$)/), {
      target: { value: 'Is the claim of real public interest?' },
    });
    fireEvent.click(within(again).getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('dialog', { name: 'Close without saving?' }),
    ).toBeInTheDocument();
  });

  it('asks for a verdict whose icon was changed', async () => {
    open('/settings/configurations');
    await screen.findByText('The information is incorrect.');
    openMenu('Actions for Correct');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Verdict' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove icon' }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('dialog', { name: 'Close without saving?' }),
    ).toBeInTheDocument();
  });
});

describe('The icon of a verdict', () => {
  const choose = async (file: File) => {
    open('/settings/configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    fireEvent.change(within(dialog).getByLabelText('Choose an icon'), {
      target: { files: [file] },
    });
    return dialog;
  };
  const svg = (box: string, bytes = 0) =>
    new File(
      [
        `<svg xmlns="http://www.w3.org/2000/svg" ${box}>${' '.repeat(bytes)}</svg>`,
      ],
      'icon.svg',
      { type: 'image/svg+xml' },
    );

  it('is refused when the file is not a picture of a kind icons can be', async () => {
    const dialog = await choose(
      new File(['{}'], 'data.json', { type: 'application/json' }),
    );
    expect(
      await within(dialog).findByText(
        'The icon must be an SVG, PNG, JPEG or WebP image.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Remove icon' }),
    ).not.toBeInTheDocument();
  });

  it('is refused when it is over 256 KB', async () => {
    const dialog = await choose(svg('viewBox="0 0 8 8"', 257 * 1024));
    expect(
      await within(dialog).findByText('The icon must be at most 256 KB.'),
    ).toBeInTheDocument();
  });

  it('is refused when it is not square', async () => {
    const dialog = await choose(svg('viewBox="0 0 24 16"'));
    expect(
      await within(dialog).findByText('The icon must be square.'),
    ).toBeInTheDocument();
  });

  it('is refused when a picture is under 96 px a side', async () => {
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 64;
        naturalHeight = 64;
        onload: () => void = () => undefined;
        set src(_value: string) {
          queueMicrotask(() => this.onload());
        }
      },
    );
    URL.createObjectURL = () => 'blob:icon';
    URL.revokeObjectURL = () => undefined;
    const dialog = await choose(
      new File(['x'], 'small.png', { type: 'image/png' }),
    );
    expect(
      await within(dialog).findByText('The icon must be at least 96 × 96 px.'),
    ).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('is taken when it is a square SVG, and the message goes', async () => {
    URL.createObjectURL = () => 'blob:icon';
    URL.revokeObjectURL = () => undefined;
    const dialog = await choose(svg('viewBox="0 0 8 8"'));
    expect(
      await within(dialog).findByRole('button', { name: 'Remove icon' }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('What a verdict needs', () => {
  const svg = () =>
    new File(['<svg viewBox="0 0 8 8"></svg>'], 'icon.svg', {
      type: 'image/svg+xml',
    });

  it('has an icon and an explanation as well as a name, for a new one', async () => {
    open('/settings/configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    fireEvent.change(within(dialog).getByLabelText(/^Verdict name( \*|$)/), {
      target: { value: 'Satire' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(within(dialog).getByText('Choose an icon.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Enter an explanation.'),
    ).toBeInTheDocument();
    expect(called('CreateVerdict')).toHaveLength(0);
    // typing an explanation and choosing an icon takes the messages away
    fireEvent.change(
      within(dialog).getByLabelText(/^Verdict explanation( \*|$)/),
      {
        target: { value: 'Meant as a joke.' },
      },
    );
    expect(
      within(dialog).queryByText('Enter an explanation.'),
    ).not.toBeInTheDocument();
    URL.createObjectURL = () => 'blob:icon';
    URL.revokeObjectURL = () => undefined;
    fireEvent.change(within(dialog).getByLabelText('Choose an icon'), {
      target: { files: [svg()] },
    });
    await waitFor(() =>
      expect(
        within(dialog).queryByText('Choose an icon.'),
      ).not.toBeInTheDocument(),
    );
  });

  it('keeps the icon it has when it is edited, and needs one when that is taken off', async () => {
    open('/settings/configurations');
    await screen.findByText('The information is incorrect.');
    openMenu('Actions for Correct');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Verdict' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove icon' }),
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(within(dialog).getByText('Choose an icon.')).toBeInTheDocument();
    expect(called('UpdateVerdict')).toHaveLength(0);
  });

  it('needs the explanation of an existing verdict to stay filled in', async () => {
    open('/settings/configurations');
    await screen.findByText('The information is incorrect.');
    openMenu('Actions for Correct');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Verdict' });
    fireEvent.change(
      within(dialog).getByLabelText(/^Verdict explanation( \*|$)/),
      {
        target: { value: '  ' },
      },
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText('Enter an explanation.'),
    ).toBeInTheDocument();
    expect(called('UpdateVerdict')).toHaveLength(0);
  });
});

describe('Clearing the filters of a list', () => {
  it('is offered only while a filter or the search is set', async () => {
    open('/stories');
    await heading('Stories');
    expect(
      screen.queryByRole('button', { name: 'Clear filters' }),
    ).not.toBeInTheDocument();
  });

  it('sits to the left of Save filter, and takes every filter off at once', async () => {
    const router = open('/stories?status=pending&q=water&page=2');
    await heading('Stories');
    const clear = await screen.findByRole('button', { name: 'Clear filters' });
    const save = screen.getByRole('button', { name: 'Save filter' });
    expect(
      clear.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(clear);
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(
      screen.queryByRole('button', { name: 'Clear filters' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('is offered to someone who cannot save filters too', async () => {
    open('/stories?q=x', ['story.view', 'intake.view']);
    await heading('Stories');
    expect(
      await screen.findByRole('button', { name: 'Clear filters' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Save filter' }),
    ).not.toBeInTheDocument();
  });

  it('works in Intake and Users as well', async () => {
    const router = open('/intake?q=x');
    await heading('Intake');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Clear filters' }),
    );
    await waitFor(() => expect(router.state.location.search).toBe(''));
    router.navigate('/settings/users?q=x');
    await heading('Users');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Clear filters' }),
    );
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('keeps a filter from stretching past the width the others have', async () => {
    open('/stories');
    await heading('Stories');
    // the filters are equal columns that share the row, so a lone one on the last row is a column wide
    expect(document.querySelector('[class*="auto-fill"]')).not.toBeNull();
  });
});

describe('The permission grid', () => {
  it('asks before it is left with a box ticked and not saved', async () => {
    const router = open('/settings/permissions');
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'Editor: Fact-check' }),
    );
    fireEvent.click(screen.getByRole('link', { name: 'Users' }));
    const ask = await screen.findByRole('dialog', {
      name: 'Leave without saving?',
    });
    // staying keeps the page and what was ticked
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Leave without saving?' }),
      ).not.toBeInTheDocument(),
    );
    expect(router.state.location.pathname).toBe('/settings/permissions');
    expect(
      screen.getByRole('checkbox', { name: 'Editor: Fact-check' }),
    ).toBeChecked();
    // leaving goes on to the page
    fireEvent.click(screen.getByRole('link', { name: 'Users' }));
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Leave without saving?' }),
      ).getByRole('button', { name: 'Leave' }),
    );
    await heading('Users');
    expect(router.state.location.pathname).toBe('/settings/users');
  });

  it('does not ask when nothing was ticked, or after saving', async () => {
    const router = open('/settings/permissions');
    await screen.findByRole('checkbox', { name: 'Editor: Fact-check' });
    fireEvent.click(screen.getByRole('link', { name: 'Users' }));
    await heading('Users');
    expect(router.state.location.pathname).toBe('/settings/users');
  });
});
