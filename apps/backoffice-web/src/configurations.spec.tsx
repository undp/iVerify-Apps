import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as files from './features/configurations/configurations-files';
import { GraphqlError } from './graphql/transport';
import { setLanguage } from './i18n';
import { resetFakeApi, state } from './test/fake-api';
import { heading, openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

vi.mock('./features/configurations/configurations-files', async (original) => ({
  ...(await original<
    typeof import('./features/configurations/configurations-files')
  >()),
  uploadVerdictIcon: vi.fn().mockResolvedValue(undefined),
  uploadDefaultThumbnail: vi.fn().mockResolvedValue(undefined),
  resetDefaultThumbnail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('qrcode', () => ({
  default: { toDataURL: async () => 'data:image/png;base64,QR' },
}));

beforeEach(resetFakeApi);
// A test that switches the interface language must not leave it switched
afterEach(() => setLanguage('en'));

const called = (name: string) =>
  state.calls.filter((call) => call.name === name);
const openMenu = (name: string) =>
  fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });

describe('Configurations', () => {
  it('opens the tab named in the address, and switches', async () => {
    const router = open('/settings/configurations?tab=languages');
    await heading('Configurations');
    expect(
      await screen.findByText(
        'Built-in language · Shown to new users and on the website by default',
      ),
    ).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Categories' }));
    await screen.findByText('Elections and government');
    expect(router.state.location.search).toBe('?tab=categories');
  });
});

describe('Final quality check criteria', () => {
  it('has its own tab, like the other two checklists', async () => {
    open('/settings/configurations?tab=final');
    await heading('Configurations');
    expect(
      await screen.findByText(
        'What is checked once more before a story is published.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add Criteria' }),
    ).toBeInTheDocument();
  });
});

describe('Languages', () => {
  it('lists them with the default marked, and no way to remove the built-in ones', async () => {
    open('/settings/configurations?tab=languages');
    expect(await screen.findByText('Current default')).toBeInTheDocument();
    expect(screen.getByText('Based on Français')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove Kabuverdianu' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove Français' }),
    ).not.toBeInTheDocument();
  });

  it('makes another language the default, and keeps one default', async () => {
    open('/settings/configurations?tab=languages');
    await screen.findByText('Current default');
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Set as default' })[0],
    );
    // it asks first, and nothing changes until the question is answered
    const ask = await screen.findByRole('dialog', {
      name: 'Set as default language',
    });
    expect(called('SetDefaultLanguage')).toHaveLength(0);
    fireEvent.click(
      within(ask).getByRole('button', { name: 'Set as default' }),
    );
    expect(
      await screen.findByText('Français is now the default language'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByText('Current default')).toHaveLength(1),
    );
    expect(called('SetDefaultLanguage')[0].variables).toEqual({ id: 'l2' });
  });

  it('refuses a code that is taken or not a code, and adds one that is fine', async () => {
    open('/settings/configurations?tab=languages');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Language/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Language' });
    fireEvent.change(within(dialog).getByLabelText(/^Name( \*|$)/), {
      target: { value: 'Portuguese' },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Code( \*|$)/), {
      target: { value: 'fr' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText('This language exists.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Code( \*|$)/), {
      target: { value: '1' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText(/Use 2 or 3 lower-case letters/),
    ).toBeInTheDocument();
    expect(called('CreateLanguage')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText(/^Code( \*|$)/), {
      target: { value: 'pt' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(await screen.findByText('Portuguese was added')).toBeInTheDocument();
    expect(called('CreateLanguage')[0].variables).toEqual({
      input: { name: 'Portuguese', code: 'pt', baseLanguageId: 'l1' },
    });
    expect(await screen.findByText('Portuguese')).toBeInTheDocument();
  });

  it('asks before closing the Add Language popup with something typed in it', async () => {
    open('/settings/configurations?tab=languages');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Language/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Language' });
    // nothing typed: it closes at once
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Add Language' }),
      ).not.toBeInTheDocument(),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Language/ }),
    );
    const again = await screen.findByRole('dialog', { name: 'Add Language' });
    fireEvent.change(within(again).getByLabelText(/^Name( \*|$)/), {
      target: { value: 'Portuguese' },
    });
    fireEvent.click(within(again).getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('dialog', { name: 'Close without saving?' }),
    ).toBeInTheDocument();
    expect(called('CreateLanguage')).toHaveLength(0);
  });

  it('removes a language after asking', async () => {
    open('/settings/configurations?tab=languages');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove Kabuverdianu' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove Language',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText('Kabuverdianu was removed'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('Based on Français')).not.toBeInTheDocument(),
    );
  });

  it('offers an added language in the language picker, and no longer once it is removed', async () => {
    open('/settings/configurations?tab=languages');
    const picker = async () => {
      fireEvent.click(
        await screen.findByRole('button', { name: 'Interface language' }),
      );
      return screen.findByRole('listbox', { name: 'Interface language' });
    };
    let list = await picker();
    expect(
      within(list).getByRole('option', { name: /Kabuverdianu/ }),
    ).toBeInTheDocument();
    fireEvent.keyDown(list, { key: 'Escape' });

    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove Kabuverdianu' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove Language',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await screen.findByText('Kabuverdianu was removed');
    list = await picker();
    expect(
      within(list).queryByRole('option', { name: /Kabuverdianu/ }),
    ).not.toBeInTheDocument();
  });

  it('opens the interface in an added language with the texts of its base language', async () => {
    open('/settings/configurations?tab=languages', undefined, {
      languageSync: true,
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Interface language' }),
    );
    const list = await screen.findByRole('listbox', {
      name: 'Interface language',
    });
    fireEvent.click(within(list).getByRole('button', { name: /Kabuverdianu/ }));
    // Kabuverdianu is based on French, which has the interface text
    expect(
      (await screen.findAllByText('Vérifications')).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('PT-CV')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('pt-cv');
  });

  it('offers an added language on the profile', async () => {
    open('/profile');
    fireEvent.click(
      await screen.findByRole('combobox', { name: /Default language/ }),
    );
    expect(
      await screen.findByRole('option', { name: 'Kabuverdianu' }),
    ).toBeInTheDocument();
  });

  it('says it could not load, and loads when tried again', async () => {
    state.failNext = {
      name: 'Languages',
      error: new GraphqlError('x', 'NETWORK'),
    };
    open('/settings/configurations?tab=languages');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Current default')).toBeInTheDocument();
  });
});

describe('Verdicts', () => {
  it('lists them with the icon, the explanation and what is translated', async () => {
    open('/settings/configurations');
    expect(
      await screen.findByText('The information is incorrect.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Correct')).toBeInTheDocument();
    expect(
      document.querySelector('img[src$="/verdicts/v2/icon"]'),
    ).not.toBeNull();
  });

  it('adds a verdict only with a name and a real colour', async () => {
    open('/settings/configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    fireEvent.change(within(dialog).getByLabelText(/^Colour( \*|$)/), {
      target: { value: 'orange' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText('Use a hex colour, like #EA8A3C.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();
    // a verdict has an icon and an explanation too
    expect(within(dialog).getByText('Choose an icon.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Enter an explanation.'),
    ).toBeInTheDocument();
    expect(called('CreateVerdict')).toHaveLength(0);
  });

  it('adds a verdict with its English text and colour', async () => {
    open('/settings/configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    fireEvent.change(within(dialog).getByLabelText(/^Verdict name( \*|$)/), {
      target: { value: 'Satire' },
    });
    fireEvent.change(
      within(dialog).getByLabelText(/^Verdict explanation( \*|$)/),
      {
        target: { value: 'Meant as a joke.' },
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
      await screen.findByText('The verdict Satire was saved'),
    ).toBeInTheDocument();
    const sent = called('CreateVerdict')[0].variables as {
      input: { colour: string; translations: { languageCode: string }[] };
    };
    expect(sent.input.colour).toBe('#EA8A3C');
    expect(sent.input.translations[0]).toEqual({
      languageCode: 'en',
      name: 'Satire',
      description: 'Meant as a joke.',
    });
    expect(await screen.findByText('Meant as a joke.')).toBeInTheDocument();
  });

  it('shows what is translated and what is missing in the verdict dialog', async () => {
    open('/settings/configurations');
    await screen.findByText('The information is incorrect.');
    openMenu('Actions for False');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Verdict' });
    fireEvent.mouseDown(
      within(dialog).getByRole('tab', { name: 'Language support' }),
    );
    expect(await within(dialog).findAllByText('Translated')).toHaveLength(1);
    expect(within(dialog).getAllByText('Missing')).toHaveLength(2);
    fireEvent.change(within(dialog).getByLabelText('Español name'), {
      target: { value: 'Falso' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await screen.findByText('The verdict False was saved'),
    ).toBeInTheDocument();
    const sent = called('UpdateVerdict')[0].variables as {
      input: { translations: { languageCode: string; name: string | null }[] };
    };
    expect(
      sent.input.translations.find((item) => item.languageCode === 'es')?.name,
    ).toBe('Falso');
    expect(
      sent.input.translations.find((item) => item.languageCode === 'pt-cv')
        ?.name,
    ).toBeNull();
  });

  it('removes a verdict after asking', async () => {
    open('/settings/configurations');
    await screen.findByText('The information is incorrect.');
    openMenu('Actions for False');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove Verdict',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText('The verdict False was removed'),
    ).toBeInTheDocument();
  });
});

describe('Reordering verdicts and categories', () => {
  it('moves a verdict with the arrow keys and sends the new order', async () => {
    open('/settings/configurations');
    await screen.findByText('The information is incorrect.');
    fireEvent.keyDown(screen.getAllByRole('button', { name: 'Reorder' })[0], {
      key: 'ArrowDown',
    });
    const list = screen.getByRole('list', { name: 'Verdicts' });
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(
      'Correct',
    );
    await waitFor(() => expect(called('ReorderVerdicts')).toHaveLength(1));
    expect(called('ReorderVerdicts')[0].variables).toEqual({
      ids: ['v2', 'v1'],
    });
  });

  it('moves a category with the arrow keys and sends the new order', async () => {
    open('/settings/configurations?tab=categories');
    await screen.findByText('Elections and government');
    fireEvent.keyDown(screen.getAllByRole('button', { name: 'Reorder' })[1], {
      key: 'ArrowUp',
    });
    await waitFor(() => expect(called('ReorderCategories')).toHaveLength(1));
    expect(called('ReorderCategories')[0].variables).toEqual({
      ids: ['c2', 'c1'],
    });
  });
});

describe('Categories', () => {
  it('shows how many stories each holds', async () => {
    open('/settings/configurations?tab=categories');
    expect(await screen.findByText('3 stories')).toBeInTheDocument();
    expect(screen.getByText('0 stories')).toBeInTheDocument();
  });

  it('will not remove a category that still has stories', async () => {
    open('/settings/configurations?tab=categories');
    await screen.findByText('Elections and government');
    openMenu('Actions for Politics');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove Category',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText(
        'The category Politics still has stories, so it cannot be removed.',
      ),
    ).toBeInTheDocument();
    expect(called('DeleteCategory')).toHaveLength(0);
  });

  it('adds, changes and removes a category', async () => {
    open('/settings/configurations?tab=categories');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add category/i }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Category' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Category name( \*|$)/), {
      target: { value: 'Health' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await screen.findByText('The category Health was saved'),
    ).toBeInTheDocument();
    openMenu('Actions for Health');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Remove Category' }),
      ).getByRole('button', { name: 'Remove' }),
    );
    expect(
      await screen.findByText('The category Health was removed'),
    ).toBeInTheDocument();
  });
});

describe('Criteria', () => {
  it('lists the intake criteria in order, with what is translated', async () => {
    open('/settings/configurations?tab=intake');
    await screen.findByText('Is the claim of public interest?');
    const list = screen.getByRole('list', { name: 'Intake criteria' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(
      screen.queryByText('Headline matches the verdict'),
    ).not.toBeInTheDocument();
  });

  it('moves a criterion with the arrow keys and sends the new order', async () => {
    open('/settings/configurations?tab=intake');
    await screen.findByText('Is the claim of public interest?');
    const handles = screen.getAllByRole('button', { name: 'Reorder' });
    fireEvent.keyDown(handles[0], { key: 'ArrowDown' });
    const list = screen.getByRole('list', { name: 'Intake criteria' });
    const items = within(list)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(items[0]).toContain('Can it be verified?');
    await waitFor(() => expect(called('ReorderCriteria')).toHaveLength(1));
    expect(called('ReorderCriteria')[0].variables).toEqual({
      kind: 'INTAKE',
      ids: ['k2', 'k1'],
    });
  });

  describe('optional intake questions and their flags', () => {
    const openAdd = async () => {
      open('/settings/configurations?tab=intake');
      await screen.findByText('Is the claim of public interest?');
      fireEvent.click(screen.getByRole('button', { name: /Add Criteria/ }));
      return screen.findByRole('dialog');
    };
    const flagBox = (dialog: HTMLElement) =>
      within(dialog).getByRole('combobox', { name: 'Flag when ticked' });

    it('starts a new intake criterion as required, with the flag out of reach until it is optional', async () => {
      const dialog = await openAdd();
      const required = within(dialog).getByRole('switch', {
        name: 'Required to admit',
      });
      expect(required).toHaveAttribute('aria-checked', 'true');
      expect(flagBox(dialog)).toBeDisabled();
      fireEvent.click(required);
      expect(required).toHaveAttribute('aria-checked', 'false');
      expect(flagBox(dialog)).toBeEnabled();
    });

    it('adds an optional criterion that flags the story, and sends both options', async () => {
      const dialog = await openAdd();
      fireEvent.change(within(dialog).getByLabelText(/^Criterion( \*|$)/), {
        target: { value: 'Is a minor involved?' },
      });
      fireEvent.click(
        within(dialog).getByRole('switch', { name: 'Required to admit' }),
      );
      fireEvent.keyDown(flagBox(dialog), { key: 'Enter' });
      fireEvent.click(await screen.findByRole('option', { name: 'Sensitive' }));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(called('CreateCriterion')).toHaveLength(1));
      expect(called('CreateCriterion')[0].variables).toMatchObject({
        input: { kind: 'INTAKE', required: false, flag: 'SENSITIVE' },
      });
      // the list says it is optional and what it adds
      const row = (await screen.findByText('Is a minor involved?')).closest(
        'li',
      ) as HTMLElement;
      expect(within(row).getByText('Optional')).toBeInTheDocument();
      expect(
        within(row).getByText('Adds the flag Sensitive'),
      ).toBeInTheDocument();
    });

    it('shows an optional criterion as optional, and turns it back to required without a flag', async () => {
      const item = state.criterionItems.find((c) => c.id === 'k2');
      if (item) {
        item.required = false;
        item.flag = 'MANIPULATION';
      }
      open('/settings/configurations?tab=intake');
      const row = (await screen.findByText('Can it be verified?')).closest(
        'li',
      ) as HTMLElement;
      expect(within(row).getByText('Optional')).toBeInTheDocument();
      expect(
        within(row).getByText('Adds the flag Manipulation suspected'),
      ).toBeInTheDocument();
      // the other one stays plain
      const plain = screen
        .getByText('Is the claim of public interest?')
        .closest('li') as HTMLElement;
      expect(within(plain).queryByText('Optional')).toBeNull();

      openMenu('Actions for Can it be verified?');
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog');
      const required = within(dialog).getByRole('switch', {
        name: 'Required to admit',
      });
      expect(required).toHaveAttribute('aria-checked', 'false');
      expect(flagBox(dialog)).toHaveTextContent('Manipulation suspected');
      fireEvent.click(required);
      expect(flagBox(dialog)).toBeDisabled();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(called('UpdateCriterion')).toHaveLength(1));
      expect(called('UpdateCriterion')[0].variables).toMatchObject({
        input: { id: 'k2', required: true, flag: null },
      });
    });

    it.each(['review', 'final'])(
      'has no such options for the %s checklist',
      async (tab) => {
        open(`/settings/configurations?tab=${tab}`);
        await heading('Configurations');
        fireEvent.click(await screen.findByRole('button', { name: /^Add/ }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).queryByRole('switch')).toBeNull();
        expect(
          within(dialog).queryByRole('combobox', { name: 'Flag when ticked' }),
        ).toBeNull();
      },
    );
  });

  it('adds a criterion for the review checklist, and removes one', async () => {
    open('/settings/configurations?tab=review');
    await screen.findByText('Headline matches the verdict');
    fireEvent.click(
      screen.getByRole('button', {
        name: /Add Criteria/,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByText('Enter the text.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Criterion( \*|$)/), {
      target: { value: 'Sources are named' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(called('CreateCriterion')).toHaveLength(1));
    const sent = called('CreateCriterion')[0].variables as {
      input: { kind: string; translations: unknown[] };
    };
    expect(sent.input.kind).toBe('REVIEW');
    expect(sent.input.translations[0]).toEqual({
      languageCode: 'en',
      text: 'Sources are named',
    });
    await screen.findByText('Sources are named');
    openMenu('Actions for Sources are named');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Remove',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText('Sources are named')).not.toBeInTheDocument(),
    );
  });
});

describe('Story settings', () => {
  it('shows the saved shape and saves a new one only when it changed', async () => {
    open('/settings/configurations?tab=story');
    const save = await screen.findByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    expect(screen.getByText('Preview · 16:9')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /4:3/ }));
    expect(screen.getByText('Preview · 4:3')).toBeInTheDocument();
    fireEvent.click(save);
    expect(await screen.findByText('Story settings saved')).toBeInTheDocument();
    expect(called('SetStoryAspectRatio')[0].variables).toEqual({
      input: { width: 4, height: 3 },
    });
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Save changes' }),
      ).toBeDisabled(),
    );
  });

  it('cuts the picture of the example card to the chosen shape too, not only the big preview', async () => {
    open('/settings/configurations?tab=story');
    await screen.findByRole('button', { name: 'Save changes' });
    const card = screen.getByTestId('card-picture');
    expect(card.getAttribute('style')).toContain('16 / 9');
    fireEvent.click(screen.getByRole('radio', { name: /4:3/ }));
    expect(screen.getByTestId('card-picture').getAttribute('style')).toContain(
      '4 / 3',
    );
    fireEvent.click(screen.getByRole('radio', { name: /Custom/ }));
    fireEvent.change(screen.getByLabelText(/^Width( \*|$)/), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText(/^Height( \*|$)/), {
      target: { value: '2' },
    });
    expect(screen.getByTestId('card-picture').getAttribute('style')).toContain(
      '5 / 2',
    );
  });

  it('keeps 1.91:1 as 191 to 100 and takes a ratio of its own', async () => {
    open('/settings/configurations?tab=story');
    await screen.findByRole('button', { name: 'Save changes' });
    fireEvent.click(screen.getByRole('radio', { name: /1\.91:1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(called('SetStoryAspectRatio')).toHaveLength(1));
    expect(called('SetStoryAspectRatio')[0].variables).toEqual({
      input: { width: 191, height: 100 },
    });
    fireEvent.click(await screen.findByRole('radio', { name: /Custom/ }));
    fireEvent.change(screen.getByLabelText(/^Width( \*|$)/), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText(/^Height( \*|$)/), {
      target: { value: '2' },
    });
    expect(screen.getByText('Preview · 5:2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(called('SetStoryAspectRatio')).toHaveLength(2));
    expect(called('SetStoryAspectRatio')[1].variables).toEqual({
      input: { width: 5, height: 2 },
    });
  });

  describe('the default thumbnail', () => {
    const picture = (name: string, type: string, bytes = 1000) =>
      new File([new Uint8Array(bytes)], name, { type });
    const choose = async (file: File) => {
      await screen.findByRole('button', { name: 'Save changes' });
      fireEvent.change(screen.getByLabelText('Choose a picture'), {
        target: { files: [file] },
      });
    };

    beforeEach(() => {
      vi.mocked(files.uploadDefaultThumbnail).mockClear();
      vi.mocked(files.resetDefaultThumbnail).mockClear();
      URL.createObjectURL = vi.fn(() => 'blob:picture');
      URL.revokeObjectURL = vi.fn();
    });

    it('refuses a file that is not a JPG, PNG or WebP, with a message under the button', async () => {
      open('/settings/configurations?tab=story');
      await choose(picture('animation.gif', 'image/gif'));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Use a JPG, PNG or WebP picture.',
      );
      expect(
        screen.getByRole('button', { name: 'Save changes' }),
      ).toBeDisabled();
    });

    it('refuses a picture larger than 2 MB', async () => {
      open('/settings/configurations?tab=story');
      await choose(picture('big.png', 'image/png', 2 * 1024 * 1024 + 1));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The picture is larger than 2 MB.',
      );
      expect(files.uploadDefaultThumbnail).not.toHaveBeenCalled();
    });

    it('keeps a good picture until Save changes, shows it, and then sends it', async () => {
      open('/settings/configurations?tab=story');
      await choose(picture('cover.png', 'image/png'));
      expect(
        await screen.findByText('cover.png is saved with Save changes.'),
      ).toBeInTheDocument();
      expect(files.uploadDefaultThumbnail).not.toHaveBeenCalled();
      expect(
        screen.getByTestId('card-picture').querySelector('img'),
      ).toHaveAttribute('src', 'blob:picture');

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('Story settings saved'),
      ).toBeInTheDocument();
      expect(files.uploadDefaultThumbnail).toHaveBeenCalledTimes(1);
    });

    it('shows the reason under the button when the API refuses the picture', async () => {
      vi.mocked(files.uploadDefaultThumbnail).mockRejectedValueOnce(
        new GraphqlError(
          'The thumbnail must be cropped to 16:9',
          'BAD_REQUEST',
        ),
      );
      open('/settings/configurations?tab=story');
      await choose(picture('cover.png', 'image/png'));
      await screen.findByText('cover.png is saved with Save changes.');
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /cropped to 16:9/,
      );
      expect(
        screen.getByRole('button', { name: 'Save changes' }),
      ).toBeEnabled();
    });

    it('asks before putting the delivered thumbnail and 16:9 back, and does it at once after', async () => {
      state.storySettings.aspectWidth = 4;
      state.storySettings.aspectHeight = 3;
      open('/settings/configurations?tab=story');
      await screen.findByText('Preview · 4:3');
      fireEvent.click(
        screen.getByRole('button', { name: 'Reset to defaults' }),
      );
      const ask = await screen.findByRole('dialog', {
        name: 'Reset to defaults?',
      });
      expect(files.resetDefaultThumbnail).not.toHaveBeenCalled();
      expect(called('SetStoryAspectRatio')).toHaveLength(0);

      fireEvent.click(within(ask).getByRole('button', { name: 'Reset' }));
      expect(
        await screen.findByText(
          'The delivered thumbnail and the 16:9 ratio are back',
        ),
      ).toBeInTheDocument();
      expect(files.resetDefaultThumbnail).toHaveBeenCalledTimes(1);
      expect(called('SetStoryAspectRatio')[0].variables).toEqual({
        input: { width: 16, height: 9 },
      });
      expect(screen.getByText('Preview · 16:9')).toBeInTheDocument();
    });

    it('sends nothing when the reset is cancelled', async () => {
      open('/settings/configurations?tab=story');
      await screen.findByRole('button', { name: 'Save changes' });
      fireEvent.click(
        screen.getByRole('button', { name: 'Reset to defaults' }),
      );
      const ask = await screen.findByRole('dialog', {
        name: 'Reset to defaults?',
      });
      fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(files.resetDefaultThumbnail).not.toHaveBeenCalled();
    });
  });

  it('warns before leaving the tab with a change that is not saved', async () => {
    const router = open('/settings/configurations?tab=story');
    await screen.findByRole('button', { name: 'Save changes' });
    fireEvent.click(screen.getByRole('radio', { name: /4:3/ }));
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Categories' }));
    const ask = await screen.findByRole('dialog', {
      name: 'Leave without saving?',
    });
    expect(router.state.location.search).toBe('?tab=story');

    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    // Also the dialog that is only hidden from the accessibility tree while it closes: until it is gone the rest of the page
    // is hidden too, and the tab cannot be found
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { hidden: true }),
      ).not.toBeInTheDocument(),
    );
    expect(router.state.location.search).toBe('?tab=story');

    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
    await waitFor(() =>
      expect(router.state.location.search).toBe('?tab=categories'),
    );
  });

  it('does not ask again after Cancel, when the focus goes back to the tab that was clicked', async () => {
    const router = open('/settings/configurations?tab=story');
    await screen.findByRole('button', { name: 'Save changes' });
    fireEvent.click(screen.getByRole('radio', { name: /4:3/ }));
    const tab = screen.getByRole('tab', { name: 'Categories' });
    // A click on a tab also gives it the focus; the dialog hands the focus back to it when it closes
    act(() => tab.focus());
    fireEvent.mouseDown(tab);
    const ask = await screen.findByRole('dialog', {
      name: 'Leave without saving?',
    });
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { hidden: true }),
      ).not.toBeInTheDocument(),
    );
    expect(document.activeElement).toBe(tab);
    // Time for a second question to come up, if the focus alone were enough to open the tab
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(
      screen.queryByRole('dialog', { hidden: true }),
    ).not.toBeInTheDocument();
    expect(router.state.location.search).toBe('?tab=story');
  });

  it('lets the tab be left freely when nothing was changed', async () => {
    const router = open('/settings/configurations?tab=story');
    await screen.findByRole('button', { name: 'Save changes' });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Categories' }));
    await waitFor(() =>
      expect(router.state.location.search).toBe('?tab=categories'),
    );
  });

  it('says so when there is no place to keep a picture', async () => {
    state.storySettings.storageConfigured = false;
    open('/settings/configurations?tab=story');
    expect(
      await screen.findByText(/no place to keep pictures/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload image' })).toBeDisabled();
  });
});

describe('Tipline', () => {
  const tipline = () => open('/settings/configurations?tab=tipline');

  it('shows WhatsApp online with its number, and the details with the entry point and QR code', async () => {
    tipline();
    expect(await screen.findByText('Messaging Platforms')).toBeInTheDocument();
    expect(await screen.findByText('Online')).toBeInTheDocument();
    expect(screen.getByText('+232 30 968 702')).toBeInTheDocument();
    expect(screen.getByText('Active (Automated Intake)')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Configured details below' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'WhatsApp tipline',
    });
    expect(
      within(dialog).getByDisplayValue('https://wa.me/23230968702'),
    ).toBeInTheDocument();
    expect(await within(dialog).findByAltText('QR code')).toHaveAttribute(
      'src',
      'data:image/png;base64,QR',
    );
    expect(
      within(dialog).getByRole('link', { name: 'Download QR code' }),
    ).toHaveAttribute('download');
  });

  it('says why WhatsApp is offline, and asks again on request', async () => {
    state.tiplineWhatsapp = {
      ...state.tiplineWhatsapp,
      online: false,
      error: 'Invalid OAuth access token',
      displayPhoneNumber: null,
      entryPoint: null,
    };
    tipline();
    expect(await screen.findByText('Offline')).toBeInTheDocument();
    expect(screen.getByText('Invalid OAuth access token')).toBeInTheDocument();
    state.tiplineWhatsapp = {
      ...state.tiplineWhatsapp,
      online: true,
      error: null,
      displayPhoneNumber: '+232 30 968 702',
    };
    const whatsapp = screen.getByRole('article', { name: 'WhatsApp' });
    fireEvent.click(
      within(whatsapp).getByRole('button', { name: 'Check again' }),
    );
    expect(await within(whatsapp).findByText('Online')).toBeInTheDocument();
  });

  it('says what to set when WhatsApp is not set up', async () => {
    state.tiplineWhatsapp = {
      ...state.tiplineWhatsapp,
      configured: false,
      online: false,
      displayPhoneNumber: null,
      entryPoint: null,
    };
    tipline();
    expect(
      await screen.findByText(/WhatsApp is not set up yet/),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Learn requirements' })[0],
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Set up WhatsApp',
    });
    expect(
      within(dialog).getByText('WHATSAPP_ACCESS_TOKEN'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('/triage/tipline/whatsapp/webhook'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/where the triage service is deployed/),
    ).toBeInTheDocument();
  });

  it('switches the WhatsApp bot off and on again', async () => {
    tipline();
    const whatsapp = await screen.findByRole('switch', {
      name: 'Take claims through WhatsApp',
    });
    await waitFor(() => expect(whatsapp).toBeEnabled());
    expect(whatsapp).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(whatsapp);
    await waitFor(() =>
      expect(whatsapp).toHaveAttribute('aria-checked', 'false'),
    );
    expect(called('SetTiplineChannelEnabled')[0].variables).toEqual({
      channel: 'WHATSAPP',
      enabled: false,
    });
    expect(await screen.findByText('Switched off')).toBeInTheDocument();
    fireEvent.click(whatsapp);
    await waitFor(() =>
      expect(whatsapp).toHaveAttribute('aria-checked', 'true'),
    );
  });

  it('says what to set when Messenger is not set up, with its own settings and webhook', async () => {
    tipline();
    expect(
      await screen.findByText(/Messenger is not set up yet/),
    ).toBeInTheDocument();
    const messenger = screen.getByRole('article', { name: 'Messenger' });
    fireEvent.click(
      within(messenger).getByRole('button', { name: 'Learn requirements' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Set up Messenger',
    });
    expect(
      within(dialog).getByText('MESSENGER_PAGE_ACCESS_TOKEN'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('MESSENGER_PAGE_ID')).toBeInTheDocument();
    expect(
      within(dialog).getByText('/triage/tipline/messenger/webhook'),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText('WHATSAPP_ACCESS_TOKEN'),
    ).not.toBeInTheDocument();
  });

  it('shows the Messenger Page that is connected, with its entry point and QR code', async () => {
    state.tiplineMessenger = {
      ...state.tiplineMessenger,
      configured: true,
      online: true,
      verifiedName: 'iVerify Tipline',
      entryPoint: 'https://m.me/iverify',
      checkedAt: '2026-11-02T09:00:00.000Z',
    };
    tipline();
    const messenger = await screen.findByRole('article', {
      name: 'Messenger',
    });
    expect(await within(messenger).findByText('Online')).toBeInTheDocument();
    expect(within(messenger).getByText('iVerify Tipline')).toBeInTheDocument();
    fireEvent.click(
      within(messenger).getByRole('button', {
        name: 'Configured details below',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Messenger tipline',
    });
    expect(
      within(dialog).getByDisplayValue('https://m.me/iverify'),
    ).toBeInTheDocument();
    expect(
      await within(dialog).findByRole('link', { name: 'Download QR code' }),
    ).toHaveAttribute('download', 'messenger-tipline-qr.png');
  });

  it('says why Messenger is offline, for instance when Meta does not send the messages of the Page to the app', async () => {
    state.tiplineMessenger = {
      ...state.tiplineMessenger,
      configured: true,
      online: false,
      error:
        "Meta is not sending this Page's messages to the app: subscribe the app to the Page with the messages field",
    };
    tipline();
    const messenger = await screen.findByRole('article', {
      name: 'Messenger',
    });
    expect(await within(messenger).findByText('Offline')).toBeInTheDocument();
    expect(
      within(messenger).getByText(/subscribe the app to the Page/),
    ).toBeInTheDocument();
  });

  it('switches the Messenger bot on and off like the WhatsApp one', async () => {
    tipline();
    const messenger = await screen.findByRole('switch', {
      name: 'Take claims through Messenger',
    });
    await waitFor(() => expect(messenger).toBeEnabled());
    expect(messenger).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(messenger);
    await waitFor(() =>
      expect(messenger).toHaveAttribute('aria-checked', 'true'),
    );
    expect(called('SetTiplineChannelEnabled')[0].variables).toEqual({
      channel: 'MESSENGER',
      enabled: true,
    });
  });

  it('says when triage has not checked WhatsApp yet', async () => {
    state.tiplineWhatsapp = { ...state.tiplineWhatsapp, checkedAt: null };
    tipline();
    const whatsapp = await screen.findByRole('article', { name: 'WhatsApp' });
    expect(
      await within(whatsapp).findByText(
        'Not checked by the triage service yet',
      ),
    ).toBeInTheDocument();
  });

  it('lists the menu, adds an option that answers with a text, and puts it in order', async () => {
    tipline();
    fireEvent.click(await screen.findByRole('button', { name: 'Main Menu' }));
    expect(await screen.findByText('Submit a claim')).toBeInTheDocument();
    expect(
      screen.getByText('This tipline is run by fact-checkers.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('2/10 main menu options available'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add option/ }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Add Menu Option',
    });
    fireEvent.click(
      within(dialog).getByRole('radio', { name: /Answers with a text/ }),
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(within(dialog).getByText('Enter a label.')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter the answer.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Label( \*|$)/), {
      target: { value: 'Contact' },
    });
    fireEvent.change(
      within(dialog).getByLabelText(/^Text of the answer( \*|$)/),
      {
        target: { value: 'Write to us at tips@example.org' },
      },
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await screen.findByText('The menu option Contact was saved'),
    ).toBeInTheDocument();
    const sent = called('CreateTiplineMenuItem')[0].variables as {
      input: { kind: string; translations: unknown[] };
    };
    expect(sent.input.kind).toBe('REPLY');
    expect(sent.input.translations[0]).toEqual({
      languageCode: 'en',
      label: 'Contact',
      reply: 'Write to us at tips@example.org',
    });
    await screen.findByText('Write to us at tips@example.org');
    fireEvent.keyDown(screen.getAllByRole('button', { name: 'Reorder' })[0], {
      key: 'ArrowDown',
    });
    await waitFor(() => expect(called('ReorderTiplineMenu')).toHaveLength(1));
    expect(called('ReorderTiplineMenu')[0].variables).toEqual({
      ids: ['tm2', 'tm1', 'tm12'],
    });
  });

  it('changes and removes a menu option', async () => {
    tipline();
    fireEvent.click(await screen.findByRole('button', { name: 'Main Menu' }));
    await screen.findByText('About');
    openMenu('Actions for About');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit Menu Option',
    });
    fireEvent.change(within(dialog).getByLabelText(/^Label( \*|$)/), {
      target: { value: 'About us' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await screen.findByText('The menu option About us was saved'),
    ).toBeInTheDocument();
    openMenu('Actions for About us');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Remove Menu Option' }),
      ).getByRole('button', { name: 'Remove' }),
    );
    expect(
      await screen.findByText('The menu option About us was removed'),
    ).toBeInTheDocument();
  });

  it('does not offer an eleventh option', async () => {
    state.tiplineMenu = Array.from({ length: 10 }, (_, index) => ({
      id: `x${index}`,
      kind: 'SUBMIT_CLAIM' as const,
      texts: { en: { label: `Option ${index}` } },
    }));
    tipline();
    fireEvent.click(await screen.findByRole('button', { name: 'Main Menu' }));
    await screen.findByText('Option 9');
    expect(screen.getByRole('button', { name: /Add option/ })).toBeDisabled();
  });

  const openBotContent = async () => {
    tipline();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Bot Content & Translations' }),
    );
    await screen.findByRole('button', { name: 'Greetings' });
  };
  const sectionOf = (name: string) =>
    screen
      .getByRole('button', { name: name })
      .closest('section') as HTMLElement;
  const greeting = () =>
    screen.getByLabelText('Greetings: custom bot response');

  it('shows each bot message as a section, with whether it is customized and the delivered text', async () => {
    await openBotContent();
    expect(greeting()).toHaveValue('Welcome to the tipline.');
    expect(
      within(sectionOf('Greetings')).getByText('Customized'),
    ).toBeVisible();
    expect(
      within(sectionOf('Greetings')).getByText(
        'Welcome to the iVerify tipline.',
      ),
    ).toBeInTheDocument();
    // The Menu button still has the delivered text, and starts closed
    expect(within(sectionOf('Menu button')).getByText('Default')).toBeVisible();
    expect(
      screen.queryByLabelText('Menu button: custom bot response'),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Menu button' }));
    expect(
      screen.getByLabelText('Menu button: custom bot response'),
    ).toHaveValue('Options');
  });

  it('keeps changes in two languages until Save changes, then sends them together', async () => {
    await openBotContent();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    fireEvent.change(greeting(), {
      target: { value: 'Hello from the tipline.' },
    });
    expect(
      screen.getByText('You have changes that are not saved'),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Français' }));
    fireEvent.change(greeting(), { target: { value: 'Bonjour.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The message was saved'),
    ).toBeInTheDocument();
    const sent = called('UpdateTiplineMessage');
    expect(sent).toHaveLength(1);
    expect(sent[0].variables).toEqual({
      input: {
        id: 'bm1',
        translations: [
          { languageCode: 'en', text: 'Hello from the tipline.' },
          { languageCode: 'fr', text: 'Bonjour.' },
        ],
      },
    });
    expect(
      await screen.findByText('All changes are saved'),
    ).toBeInTheDocument();
    expect(greeting()).toHaveValue('Bonjour.');
  });

  it('wants the English text of a message that was changed', async () => {
    await openBotContent();
    fireEvent.change(greeting(), { target: { value: ' ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Enter the message.')).toBeInTheDocument();
    expect(called('UpdateTiplineMessage')).toHaveLength(0);
  });

  it('puts the delivered text back, and drops what was typed with Discard', async () => {
    await openBotContent();
    fireEvent.click(screen.getByRole('button', { name: 'Restore default' }));
    expect(greeting()).toHaveValue('Welcome to the iVerify tipline.');
    expect(
      screen.queryByRole('button', { name: 'Restore default' }),
    ).not.toBeInTheDocument();
    expect(within(sectionOf('Greetings')).getByText('Default')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(greeting()).toHaveValue('Welcome to the tipline.');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(called('UpdateTiplineMessage')).toHaveLength(0);
  });

  it('asks before leaving the messages with something not saved', async () => {
    await openBotContent();
    fireEvent.change(greeting(), { target: { value: 'Changed.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Main Menu' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Leave without saving?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(greeting()).toHaveValue('Changed.');
    fireEvent.click(screen.getByRole('button', { name: 'Main Menu' }));
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Leave without saving?' }),
      ).getByRole('button', { name: 'Leave' }),
    );
    expect(await screen.findByText('Submit a claim')).toBeInTheDocument();
  });

  it('shows the Greetings image upload as not available yet', async () => {
    await openBotContent();
    expect(
      screen.getByText(
        'Sending an image with the greeting is not available yet.',
      ),
    ).toBeInTheDocument();
  });
});
