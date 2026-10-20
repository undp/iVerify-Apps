import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphqlError } from './graphql/transport';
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

  it('shows the tipline platforms, the WhatsApp details, disconnecting it and pausing the bot', async () => {
    open('/settings/configurations?tab=tipline');
    expect(await screen.findByText('Messaging Platforms')).toBeInTheDocument();
    expect(screen.getByText('+232 30 968 702')).toBeInTheDocument();
    const pause = screen.getByRole('switch', { name: 'Pause the bot' });
    fireEvent.click(pause);
    expect(pause).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(
      screen.getByRole('button', { name: 'Configured details below' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'WhatsApp tipline',
    });
    expect(
      within(dialog).getByDisplayValue('https://wa.me/23230968702'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Disconnect from this account',
      }),
    );
    expect(
      await screen.findByText('WhatsApp was disconnected'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Main Menu' }));
    expect(
      screen.getByText('Main Menu is not available yet.'),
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
    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: 'Portuguese' },
    });
    fireEvent.change(within(dialog).getByLabelText('Code'), {
      target: { value: 'fr' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText('This language exists.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Code'), {
      target: { value: '1' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText(/Use 2 or 3 lower-case letters/),
    ).toBeInTheDocument();
    expect(called('CreateLanguage')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText('Code'), {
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
    fireEvent.change(within(dialog).getByLabelText('Colour'), {
      target: { value: 'orange' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText('Use a hex colour, like #EA8A3C.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();
    expect(called('CreateVerdict')).toHaveLength(0);
  });

  it('adds a verdict with its English text and colour', async () => {
    open('/settings/configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    fireEvent.change(within(dialog).getByLabelText('Verdict name'), {
      target: { value: 'Satire' },
    });
    fireEvent.change(within(dialog).getByLabelText('Verdict explanation'), {
      target: { value: 'Meant as a joke.' },
    });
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
    fireEvent.change(within(dialog).getByLabelText('Category name'), {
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
    fireEvent.change(within(dialog).getByLabelText('Criterion'), {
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
    fireEvent.change(screen.getByLabelText('Width'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Height'), {
      target: { value: '2' },
    });
    expect(screen.getByText('Preview · 5:2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(called('SetStoryAspectRatio')).toHaveLength(2));
    expect(called('SetStoryAspectRatio')[1].variables).toEqual({
      input: { width: 5, height: 2 },
    });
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
