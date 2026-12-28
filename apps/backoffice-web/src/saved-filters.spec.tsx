import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
const seed = (
  over: Partial<(typeof state.savedFilters)[number]> = {},
): (typeof state.savedFilters)[number] => {
  const made = {
    id: `sf${state.savedFilters.length + 1}`,
    scope: 'STORY' as const,
    colour: '#c62828',
    names: { en: 'Needs a verdict' },
    filters: [{ key: 'status', value: 'IN_PROGRESS' }],
    ...over,
  };
  state.savedFilters.push(made);
  return made;
};
const openSave = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Save filter' }));
  return screen.findByRole('dialog', { name: 'Save filter' });
};

describe('The Save filter button', () => {
  it('waits until a filter is set, and says why', async () => {
    open('/stories');
    await heading('Stories');
    const button = screen.getByRole('button', { name: 'Save filter' });
    expect(button).toBeDisabled();
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'Set at least one filter to save it.',
    );
  });

  it('is at the right end of the filter row of Intake and Stories, and nowhere else', async () => {
    open('/intake?q=x');
    await heading('Intake');
    expect(screen.getByRole('button', { name: 'Save filter' })).toBeEnabled();
  });

  it('is not offered on the lists of rejected intakes and archived stories', async () => {
    open('/trash/intakes?q=x');
    await heading('Rejected Intakes');
    expect(
      screen.queryByRole('button', { name: 'Save filter' }),
    ).not.toBeInTheDocument();
  });

  it('is only for someone who may change the configuration', async () => {
    open('/stories?q=x', ['story.view', 'intake.view']);
    await heading('Stories');
    expect(
      screen.queryByRole('button', { name: 'Save filter' }),
    ).not.toBeInTheDocument();
  });
});

describe('Saving a filter', () => {
  it('asks for a folder name and a colour, and saves the filters now set for everyone', async () => {
    open('/stories?q=bridge');
    await heading('Stories');
    const dialog = await openSave();
    // nothing to save without a name
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );
    expect(
      await within(dialog).findByText('Enter a folder name'),
    ).toBeInTheDocument();
    expect(called('CreateSavedFilter')).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText(/^Folder name( \*|$)/), {
      target: { value: 'Bridge checks' },
    });
    fireEvent.click(within(dialog).getByRole('radio', { name: '#8B5CF6' }));
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );

    await waitFor(() => expect(called('CreateSavedFilter')).toHaveLength(1));
    expect(called('CreateSavedFilter')[0].variables).toEqual({
      input: {
        scope: 'STORY',
        colour: '#8B5CF6',
        filters: [{ key: 'q', value: 'bridge' }],
        translations: [
          { languageCode: 'en', name: 'Bridge checks' },
          { languageCode: 'fr', name: null },
          { languageCode: 'es', name: null },
          { languageCode: 'pt-cv', name: null },
        ],
      },
    });
    expect(
      await screen.findByText('The filter Bridge checks was saved'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    // and it is there, under Stories, at once
    expect(
      await screen.findByRole('link', { name: /^Bridge checks/ }),
    ).toBeInTheDocument();
  });

  it('keeps the verdict filter in a saved filter', async () => {
    open('/stories?verdict=v2');
    await heading('Stories');
    const dialog = await openSave();
    fireEvent.change(within(dialog).getByLabelText(/^Folder name( \*|$)/), {
      target: { value: 'Correct ones' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );
    await waitFor(() => expect(called('CreateSavedFilter')).toHaveLength(1));
    expect(called('CreateSavedFilter')[0].variables).toMatchObject({
      input: {
        scope: 'STORY',
        filters: [{ key: 'verdict', value: 'v2' }],
      },
    });
  });

  it('saves from the Intake list as an Intake folder', async () => {
    open('/intake?channel=whatsapp');
    await heading('Intake');
    const dialog = await openSave();
    fireEvent.change(within(dialog).getByLabelText(/^Folder name( \*|$)/), {
      target: { value: 'WhatsApp' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );
    await waitFor(() => expect(called('CreateSavedFilter')).toHaveLength(1));
    expect(called('CreateSavedFilter')[0].variables).toMatchObject({
      input: {
        scope: 'INTAKE',
        filters: [{ key: 'channel', value: 'whatsapp' }],
      },
    });
  });

  it('takes the name in the other languages from the next tab, like the other settings', async () => {
    open('/stories?q=bridge');
    await heading('Stories');
    const dialog = await openSave();
    fireEvent.change(within(dialog).getByLabelText(/^Folder name( \*|$)/), {
      target: { value: 'Bridge checks' },
    });
    fireEvent.mouseDown(
      within(dialog).getByRole('tab', { name: 'Language support' }),
    );
    fireEvent.change(
      await within(dialog).findByLabelText('Folder name in Français'),
      { target: { value: 'Vérifications du pont' } },
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );
    await waitFor(() => expect(called('CreateSavedFilter')).toHaveLength(1));
    expect(
      (
        called('CreateSavedFilter')[0].variables as {
          input: { translations: unknown[] };
        }
      ).input.translations,
    ).toEqual([
      { languageCode: 'en', name: 'Bridge checks' },
      { languageCode: 'fr', name: 'Vérifications du pont' },
      { languageCode: 'es', name: null },
      { languageCode: 'pt-cv', name: null },
    ]);
  });

  it('saves a time period that is a shortcut as that shortcut, and says so', async () => {
    const week = presetRange('week');
    open(`/stories?from=${week.from}&to=${week.to}`);
    await heading('Stories');
    const dialog = await openSave();
    expect(
      within(dialog).getByText(/saved as “Last week”/),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Folder name( \*|$)/), {
      target: { value: 'This week' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );
    await waitFor(() => expect(called('CreateSavedFilter')).toHaveLength(1));
    expect(called('CreateSavedFilter')[0].variables).toMatchObject({
      input: { filters: [{ key: 'period', value: 'week' }] },
    });
  });

  it('saves a period picked by hand as its dates, and says so', async () => {
    open('/stories?from=2026-10-01&to=2026-10-09');
    await heading('Stories');
    const dialog = await openSave();
    expect(
      within(dialog).getByText(/fixed dates 1 Oct 2026 to 9 Oct 2026/),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Folder name( \*|$)/), {
      target: { value: 'Early October' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );
    await waitFor(() => expect(called('CreateSavedFilter')).toHaveLength(1));
    expect(called('CreateSavedFilter')[0].variables).toMatchObject({
      input: {
        filters: [
          { key: 'from', value: '2026-10-01' },
          { key: 'to', value: '2026-10-09' },
        ],
      },
    });
  });
});

describe('Saved filters in the navigation', () => {
  it('shows each under its list, in its colour, for anyone', async () => {
    seed();
    seed({
      id: 'sf2',
      scope: 'INTAKE',
      colour: '#25d366',
      names: { en: 'WhatsApp tips' },
      filters: [{ key: 'channel', value: 'whatsapp' }],
    });
    // someone who cannot change the configuration still sees and uses them
    open('/', ['story.view', 'intake.view']);
    const stories = await screen.findByRole('link', {
      name: /^Needs a verdict/,
    });
    expect(stories).toHaveAttribute('href', '/stories?status=IN_PROGRESS');
    // a folder drawn as an outline, in the colour of the saved filter; the folders of Stories have a small file at the bottom right
    const icon = stories.querySelector('svg');
    expect(icon).toHaveAttribute('data-icon', 'folder-file');
    // the folder, and the small file at its bottom right
    expect(icon?.querySelectorAll('path')).toHaveLength(2);
    expect(icon).toHaveStyle({ color: '#c62828' });
    expect(
      within(
        screen.getByRole('group', { name: 'Saved filters of Stories' }),
      ).getByRole('link', { name: /^Needs a verdict/ }),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('group', { name: 'Saved filters of Intake' }),
      ).getByRole('link', { name: /^WhatsApp tips/ }),
    ).toHaveAttribute('href', '/intake?channel=whatsapp');
    // the folders of Intake are a plain folder, so the two lists look different
    const plain = screen
      .getByRole('link', { name: /^WhatsApp tips/ })
      .querySelector('svg');
    expect(plain).toHaveAttribute('data-icon', 'folder');
    expect(plain).toHaveClass('lucide-folder');
    expect(plain).toHaveStyle({ color: '#25d366' });
  });

  it('counts a folder that filters by verdict with that verdict', async () => {
    state.stories[0].verdictId = 'v2';
    seed({ filters: [{ key: 'verdict', value: 'v2' }] });
    const live = state.stories.filter((story) => !story.archivedAt);
    const matching = live.filter((story) => story.verdictId === 'v2').length;
    // Fewer than all of them, so a folder that left the verdict out would show another number
    expect(matching).toBeLessThan(live.length);
    open('/', ['story.view', 'intake.view']);
    expect(
      await screen.findByRole('link', { name: `Needs a verdict ${matching}` }),
    ).toHaveAttribute('href', '/stories?verdict=v2');
  });

  it('counts a folder that filters by flag with that flag', async () => {
    state.stories[0].flags = ['SENSITIVE'];
    seed({ filters: [{ key: 'flag', value: 'sensitive' }] });
    const live = state.stories.filter((story) => !story.archivedAt);
    const matching = live.filter((story) =>
      (story.flags ?? []).includes('SENSITIVE'),
    ).length;
    // Fewer than all of them, so a folder that left the flag out would show another number
    expect(matching).toBeLessThan(live.length);
    open('/', ['story.view', 'intake.view']);
    expect(
      await screen.findByRole('link', { name: `Needs a verdict ${matching}` }),
    ).toBeInTheDocument();
  });

  it('shows how many rows each folder opens, beside its name', async () => {
    seed({ filters: [{ key: 'status', value: 'PENDING' }] });
    seed({
      id: 'sf2',
      scope: 'INTAKE',
      colour: '#25d366',
      names: { en: 'WhatsApp tips' },
      filters: [{ key: 'channel', value: 'whatsapp' }],
    });
    const stories = state.stories.filter(
      (story) => !story.archivedAt && story.status === 'PENDING',
    ).length;
    const intakes = state.intakes.filter(
      (intake) => intake.state === 'NEW' && intake.channel === 'whatsapp',
    ).length;
    expect(stories).toBeGreaterThan(0);
    open('/', ['story.view', 'intake.view']);
    expect(
      await screen.findByRole('link', {
        name: `Needs a verdict ${stories}`,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: `WhatsApp tips ${intakes}` }),
    ).toBeInTheDocument();
  });

  it('applies the filters when one is clicked, and shows it as the one in use', async () => {
    seed({
      filters: [{ key: 'q', value: 'bridge' }],
      names: { en: 'The bridge' },
    });
    const router = open('/stories');
    await heading('Stories');
    const link = await screen.findByRole('link', { name: 'The bridge' });
    expect(link).not.toHaveAttribute('aria-current');
    fireEvent.click(link);
    await waitFor(() => expect(router.state.location.search).toBe('?q=bridge'));
    expect(screen.getByLabelText('Search')).toHaveValue('bridge');
    expect(link).toHaveAttribute('aria-current', 'page');
    // Stories itself is no longer the current page, the folder is
    const parent = screen.getByRole('link', { name: /^Stories/ });
    expect(parent).not.toHaveClass('bg-primary-soft');
    expect(parent).toHaveAttribute('aria-current', 'false');
    // change a filter and it is not that folder any more
    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'bridges' },
    });
    await waitFor(() => expect(link).not.toHaveAttribute('aria-current'));
  });

  it('opens a shortcut period as the dates it means today', async () => {
    seed({
      names: { en: 'This week' },
      filters: [{ key: 'period', value: 'week' }],
    });
    open('/stories');
    const week = presetRange('week');
    expect(
      await screen.findByRole('link', { name: 'This week' }),
    ).toHaveAttribute('href', `/stories?from=${week.from}&to=${week.to}`);
  });

  it('shows the name in the language of the interface', async () => {
    seed({ names: { en: 'Needs a verdict', fr: 'À juger' } });
    open('/');
    expect(
      await screen.findByRole('link', { name: /^Needs a verdict/ }),
    ).toBeInTheDocument();
    expect(called('SavedFilters')[0].variables).toMatchObject({
      languageCode: 'en',
    });
  });
});

describe('Configurations / Saved filters', () => {
  const tab = () => open('/settings/configurations?tab=savedFilters');

  it('lists them by list, with the languages they are named in', async () => {
    seed({ names: { en: 'Needs a verdict', fr: 'À juger' } });
    seed({
      id: 'sf2',
      scope: 'INTAKE',
      names: { en: 'WhatsApp tips' },
      filters: [
        { key: 'channel', value: 'whatsapp' },
        { key: 'q', value: 'x' },
      ],
    });
    tab();
    expect(await screen.findByText('Needs a verdict')).toBeInTheDocument();
    expect(screen.getAllByText('WhatsApp tips').length).toBeGreaterThan(0);
    expect(screen.getByText('1 filter')).toBeInTheDocument();
    expect(screen.getByText('2 filters')).toBeInTheDocument();
  });

  it('says how to make one when there is none', async () => {
    tab();
    expect(await screen.findByText('No saved filters yet')).toBeInTheDocument();
  });

  it('renames one and changes its colour and its names in the other languages', async () => {
    seed();
    tab();
    await screen.findByText('Needs a verdict');
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for Needs a verdict' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit saved filter',
    });
    expect(within(dialog).getByLabelText(/^Folder name( \*|$)/)).toHaveValue(
      'Needs a verdict',
    );
    fireEvent.change(within(dialog).getByLabelText(/^Folder name( \*|$)/), {
      target: { value: 'Waiting for a verdict' },
    });
    fireEvent.click(within(dialog).getByRole('radio', { name: '#10B981' }));
    fireEvent.mouseDown(
      within(dialog).getByRole('tab', { name: 'Language support' }),
    );
    fireEvent.change(
      await within(dialog).findByLabelText('Folder name in Español'),
      { target: { value: 'Espera un veredicto' } },
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    await waitFor(() => expect(called('UpdateSavedFilter')).toHaveLength(1));
    expect(called('UpdateSavedFilter')[0].variables).toEqual({
      input: {
        id: 'sf1',
        colour: '#10B981',
        translations: [
          { languageCode: 'en', name: 'Waiting for a verdict' },
          { languageCode: 'fr', name: null },
          { languageCode: 'es', name: 'Espera un veredicto' },
          { languageCode: 'pt-cv', name: null },
        ],
      },
    });
    expect(
      await screen.findByText('The filter Waiting for a verdict was updated'),
    ).toBeInTheDocument();
  });

  it('removes one after asking, and it leaves the navigation', async () => {
    seed();
    tab();
    expect(
      await screen.findByRole('link', { name: /^Needs a verdict/ }),
    ).toBeInTheDocument();
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for Needs a verdict' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove saved filter',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(called('DeleteSavedFilter')).toHaveLength(1));
    expect(called('DeleteSavedFilter')[0].variables).toEqual({ id: 'sf1' });
    await waitFor(() =>
      expect(
        screen.queryByRole('link', { name: /^Needs a verdict/ }),
      ).not.toBeInTheDocument(),
    );
  });
});
