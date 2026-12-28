import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphqlError } from './graphql/transport';
import { lock, unlock } from './features/migration/unlock';
import { resetFakeApi, state } from './test/fake-api';
import { ALL, heading, openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

const KEY = 'secret-key-123';
const MAY_IMPORT = [...ALL, 'story.import'];

const REPORT = {
  teamName: 'iVerify Honduras',
  itemsInWorkspace: 293,
  matching: 38,
  read: 38,
  wouldCreate: 36,
  alreadyHere: 1,
  cannotImport: 1,
  ready: false,
  problems: [
    {
      checkId: 9001,
      message: 'The description is 60000 characters, the most allowed is 50000',
    },
  ],
  byMeedanStatus: [{ name: 'VERDADERO', count: 10 }],
  byReportState: [
    { name: 'published', count: 24 },
    { name: 'none', count: 11 },
  ],
  byImportedStatus: [
    { name: 'published', count: 24 },
    { name: 'pending', count: 7 },
  ],
  withRatingJustification: 27,
  withEvidence: 27,
  withCategory: 27,
  withPicture: 27,
  withSubmitterEmail: 4,
  verdicts: [
    { name: 'ENGAÑOSO', stories: 6, found: false },
    { name: 'VERDADERO', stories: 10, found: true },
  ],
  categories: [{ name: 'Elecciones 2025', stories: 5, found: false }],
  findings: [
    { code: 'already_here', severity: 'INFO', count: 1, detail: null },
    { code: 'verdict_missing', severity: 'MUST', count: 6, detail: null },
    { code: 'category_missing', severity: 'SHOULD', count: 5, detail: null },
    {
      code: 'server_language',
      severity: 'SHOULD',
      count: 1,
      detail: 'en|es-hn',
    },
  ],
};

beforeEach(() => {
  resetFakeApi();
  lock();
  unlock('1');
});

const called = (name: string) =>
  state.calls.filter((call) => call.name === name);

const fill = async () => {
  fireEvent.change(await screen.findByLabelText(/^Workspace/), {
    target: { value: 'iverify-honduras-cheki' },
  });
  fireEvent.change(screen.getByLabelText(/^API key/), {
    target: { value: KEY },
  });
  fireEvent.change(screen.getByLabelText(/^From/), {
    target: { value: '2025-01-01' },
  });
};
const openTab = async () => {
  const router = open('/settings/configurations?tab=migration', MAY_IMPORT);
  await heading('Configurations');
  await screen.findByRole('heading', { name: 'Migration from Meedan Check' });
  return router;
};

describe('The migration tab, step 1: connect', () => {
  it('shows the steps, with the import marked as the next stage', async () => {
    await openTab();
    const steps = screen.getByRole('list', { name: 'Steps' });
    expect(within(steps).getByText(/1\. Connect/)).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(within(steps).getByText(/3\. Import/)).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('asks for what is missing before it asks Meedan anything', async () => {
    await openTab();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Check the connection' }),
    );
    expect((await screen.findAllByText('This is required')).length).toBe(3);
    expect(called('ProbeMeedan')).toHaveLength(0);
  });

  it('refuses a workspace name with other characters, and an end before the start', async () => {
    await openTab();
    await fill();
    fireEvent.change(screen.getByLabelText(/^Workspace/), {
      target: { value: 'a b!' },
    });
    fireEvent.change(screen.getByLabelText(/^Until/), {
      target: { value: '2024-01-01' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    expect(
      await screen.findByText(
        'Use letters, digits, dashes and underscores only',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('The end is before the start')).toBeInTheDocument();
    expect(called('ProbeMeedan')).toHaveLength(0);
  });

  it('tests the connection, and says what Meedan has', async () => {
    await openTab();
    await fill();
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    expect(
      await screen.findByText(
        'Connected to iVerify Honduras: 293 items in the workspace, 38 created in these dates.',
      ),
    ).toBeInTheDocument();
    expect(called('ProbeMeedan')[0].variables).toEqual({
      input: {
        workspace: 'iverify-honduras-cheki',
        apiKey: KEY,
        startDate: '2025-01-01T00:00:00.000Z',
        endDate: null,
        language: 'en',
        resolvedStatus: 'final_approval',
        verdictAliases: [],
        categoryAliases: [],
        importImages: false,
      },
    });
    expect(
      screen.getByRole('button', { name: 'Run the check' }),
    ).toBeInTheDocument();
  });

  it('sends the end of the last day when an end date is given', async () => {
    await openTab();
    await fill();
    fireEvent.change(screen.getByLabelText(/^Until/), {
      target: { value: '2025-12-31' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    await screen.findByText(/Connected to/);
    expect(
      (called('ProbeMeedan')[0].variables as { input: { endDate: string } })
        .input.endDate,
    ).toBe('2025-12-31T23:59:59.999Z');
  });

  it.each([
    ['MEEDAN_KEY', 'Meedan did not accept the key.'],
    [
      'MEEDAN_WORKSPACE',
      'Meedan has no workspace with this name for this key.',
    ],
    ['MEEDAN_UNREACHABLE', 'Meedan did not answer. Try again in a moment.'],
    ['MEEDAN_BUSY', 'Meedan is busy or failed. Try again in a moment.'],
  ])('says in words of the screen what went wrong: %s', async (code, text) => {
    state.migration.probeError = new GraphqlError('English from the API', code);
    await openTab();
    await fill();
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByText(/Connected to/)).not.toBeInTheDocument();
  });

  it('offers no check when no item matches the dates', async () => {
    state.migration.probe.matching = 0;
    await openTab();
    await fill();
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    expect(
      await screen.findByText(/Nothing was created in these dates/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Run the check' }),
    ).not.toBeInTheDocument();
  });

  it('forgets the test when something is changed after it', async () => {
    await openTab();
    await fill();
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    await screen.findByText(/Connected to/);
    fireEvent.change(screen.getByLabelText(/^Workspace/), {
      target: { value: 'another-team' },
    });
    await waitFor(() =>
      expect(screen.queryByText(/Connected to/)).not.toBeInTheDocument(),
    );
  });

  it('keeps the key in the hidden box until it is shown', async () => {
    await openTab();
    await fill();
    expect(screen.getByLabelText(/^API key/)).toHaveAttribute(
      'type',
      'password',
    );
  });
});

describe('The migration tab, step 2: the check', () => {
  const startCheck = async () => {
    await openTab();
    await fill();
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Run the check' }),
    );
  };

  it('shows the progress while it runs, then the report', async () => {
    state.migration.check = { report: REPORT };
    state.migration.runningReads = 1;
    await startCheck();
    expect(
      await screen.findByText('Reading Meedan: 10 of 38 items'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Progress of the check' }),
    ).toHaveAttribute('aria-valuenow', '10');
    expect(await screen.findByText('Would be added')).toBeInTheDocument();
    expect(called('StartMigrationCheck')).toHaveLength(1);
  });

  it('reports the totals, what must be fixed first and what only should be', async () => {
    state.migration.check = { report: REPORT };
    state.migration.runningReads = 0;
    await startCheck();
    await screen.findByText('Would be added');
    const totals = screen.getByText('Would be added').closest('div')!;
    expect(totals).toHaveTextContent('36');
    expect(
      screen.getByText('6 stories need a verdict that is not here'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('5 stories have a category that is not here'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 story is already here')).toBeInTheDocument();
    expect(
      screen.getByText(/Fix the items marked "Must fix" before importing/),
    ).toBeInTheDocument();
    // The worst come first
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    const must = items.findIndex((text) => text?.includes('need a verdict'));
    const info = items.findIndex((text) => text?.includes('already here'));
    expect(must).toBeLessThan(info);
  });

  it('says the language of the site and of Meedan when they differ', async () => {
    state.migration.check = { report: REPORT };
    state.migration.runningReads = 0;
    await startCheck();
    expect(
      await screen.findByText(
        /The site is set to "en" and the Meedan names are in "es-hn"/,
      ),
    ).toBeInTheDocument();
  });

  it('lists the verdicts and categories with whether they are here', async () => {
    state.migration.check = { report: REPORT };
    state.migration.runningReads = 0;
    await startCheck();
    const verdicts = (await screen.findByText('Verdicts in Meedan')).closest(
      'section',
    )!;
    expect(
      within(verdicts).getByText('ENGAÑOSO').closest('tr'),
    ).toHaveTextContent('Not here');
    expect(
      within(verdicts).getByText('VERDADERO').closest('tr'),
    ).toHaveTextContent('Here');
    const categories = screen
      .getByText('Categories in Meedan')
      .closest('section')!;
    expect(
      within(categories).getByText('Elecciones 2025').closest('tr'),
    ).toHaveTextContent('Not here');
  });

  it('lists what cannot be imported, with the check ID and why', async () => {
    state.migration.check = { report: REPORT };
    state.migration.runningReads = 0;
    await startCheck();
    expect(await screen.findByText('9001')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The description is 60000 characters, the most allowed is 50000',
      ),
    ).toBeInTheDocument();
  });

  it('says nothing has to be fixed when the report is ready', async () => {
    state.migration.check = {
      report: {
        ...REPORT,
        ready: true,
        cannotImport: 0,
        problems: [],
        findings: [],
      },
    };
    state.migration.runningReads = 0;
    await startCheck();
    expect(
      await screen.findByText('Nothing has to be fixed before importing.'),
    ).toBeInTheDocument();
  });

  it('says why a check that failed stopped, in words of the screen', async () => {
    state.migration.check = {
      status: 'FAILED',
      failure: 'busy',
      failureMessage: 'English text of the API',
    };
    state.migration.runningReads = 0;
    await startCheck();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Meedan is busy or failed. Try again in a moment.',
    );
    expect(
      screen.queryByText('English text of the API'),
    ).not.toBeInTheDocument();
  });

  it('can be stopped while it runs', async () => {
    state.migration.runningReads = 100;
    await startCheck();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Stop the check' }),
    );
    expect(
      await screen.findByText('The check was stopped.'),
    ).toBeInTheDocument();
    expect(called('CancelMigrationCheck')[0].variables).toEqual({
      id: 'check-1',
    });
  });

  it('goes back to the connection with what was typed, and runs the check again with it', async () => {
    state.migration.check = { report: REPORT };
    state.migration.runningReads = 0;
    await startCheck();
    await screen.findByText('Would be added');

    fireEvent.click(
      screen.getByRole('button', { name: 'Run the check again' }),
    );
    await waitFor(() => expect(called('StartMigrationCheck')).toHaveLength(2));
    expect(
      (
        called('StartMigrationCheck')[1].variables as {
          input: { apiKey: string };
        }
      ).input.apiKey,
    ).toBe(KEY);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Change the connection' }),
    );
    expect(await screen.findByLabelText(/^Workspace/)).toHaveValue(
      'iverify-honduras-cheki',
    );
  });
});

describe('The key', () => {
  it('is nowhere in the address, the browser storage or the cookies', async () => {
    state.migration.check = { report: REPORT };
    state.migration.runningReads = 0;
    const router = await openTab();
    await fill();
    fireEvent.click(
      screen.getByRole('button', { name: 'Check the connection' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Run the check' }),
    );
    await screen.findByText('Would be added');
    expect(JSON.stringify(router.state.location)).not.toContain(KEY);
    expect(JSON.stringify({ ...localStorage })).not.toContain(KEY);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(KEY);
    expect(document.cookie).not.toContain(KEY);
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it('is gone when the tab is hidden and shown again', async () => {
    await openTab();
    await fill();
    fireEvent.click(
      screen.getByRole('button', { name: 'Hide this tab again' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('tab', { name: 'Migration' }),
      ).not.toBeInTheDocument(),
    );
    unlock('1');
    // The tab comes back, and the form is empty
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Migration' }));
    expect(await screen.findByLabelText(/^API key/)).toHaveValue('');
    expect(screen.getByLabelText(/^Workspace/)).toHaveValue('');
  });
});

describe('Who sees the tab', () => {
  it('is not shown to a person who may not import, even if it was shown before', async () => {
    open('/settings/configurations?tab=migration', ALL);
    await heading('Configurations');
    expect(
      screen.queryByRole('tab', { name: 'Migration' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Connect to Meedan Check'),
    ).not.toBeInTheDocument();
  });
});

const choose = async (combobox: HTMLElement, option: string | RegExp) => {
  fireEvent.keyDown(combobox, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

/** The Apply button of the row of a missing name */
const applyFor = async (name: string) =>
  within(
    (
      await screen.findByRole('combobox', {
        name: `What to do about ${name}`,
      })
    ).closest('tr') as HTMLElement,
  ).getByRole('button', { name: 'Apply' });

const reportWith = (changes: Record<string, unknown>) => ({
  ...REPORT,
  ...changes,
});

/** Runs a check that ends with the report given, up to the point where the report is shown */
const checked = async (
  report: Record<string, unknown>,
  permissions = MAY_IMPORT,
) => {
  state.migration.check = { report };
  state.migration.runningReads = 0;
  open('/settings/configurations?tab=migration', permissions);
  await heading('Configurations');
  await fill();
  fireEvent.click(screen.getByRole('button', { name: 'Check the connection' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Run the check' }));
  await screen.findByText('Would be added');
};

describe('The migration tab, fixing what is missing', () => {
  it('offers, for a name that is not here, to add it or to use one that is here', async () => {
    await checked(REPORT);
    const select = await screen.findByRole('combobox', {
      name: 'What to do about ENGAÑOSO',
    });
    fireEvent.keyDown(select, { key: 'Enter' });
    expect(
      await screen.findByRole('option', { name: 'Add it as a new verdict' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Use "False"' }),
    ).toBeInTheDocument();
    // What is here already has nothing to decide
    expect(
      screen.queryByRole('combobox', { name: 'What to do about VERDADERO' }),
    ).not.toBeInTheDocument();
  });

  it('adds a verdict only after it is named and confirmed, and then asks for the check again', async () => {
    await checked(REPORT);
    await choose(
      await screen.findByRole('combobox', {
        name: 'What to do about ENGAÑOSO',
      }),
      'Add it as a new verdict',
    );
    fireEvent.click(await applyFor('ENGAÑOSO'));
    const dialog = await screen.findByRole('dialog', {
      name: 'Add a new verdict?',
    });
    expect(dialog).toHaveTextContent('The verdict "ENGAÑOSO" will be added');
    expect(called('CreateVerdict')).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(called('CreateVerdict')).toHaveLength(1));
    expect(called('CreateVerdict')[0].variables).toEqual({
      input: {
        colour: '#6b7280',
        translations: [
          {
            languageCode: 'en',
            name: 'ENGAÑOSO',
            description: 'Added from Meedan Check',
          },
          { languageCode: 'es', name: 'ENGAÑOSO' },
        ],
      },
    });
    expect(
      await screen.findByText(/Something changed after this check/),
    ).toBeInTheDocument();
    // What the check said is out of date, so the import is not offered until it is run again
    expect(
      screen.queryByRole('button', { name: 'Start the import' }),
    ).not.toBeInTheDocument();
  });

  it('adds nothing when the question is answered with Cancel', async () => {
    await checked(REPORT);
    await choose(
      await screen.findByRole('combobox', {
        name: 'What to do about Elecciones 2025',
      }),
      'Add it as a new category',
    );
    fireEvent.click(await applyFor('Elecciones 2025'));
    const dialog = await screen.findByRole('dialog', {
      name: 'Add a new category?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(called('CreateCategory')).toHaveLength(0);
  });

  it('reads a Meedan name as one that is here, and sends that with the next check', async () => {
    await checked(REPORT);
    await choose(
      await screen.findByRole('combobox', {
        name: 'What to do about ENGAÑOSO',
      }),
      'Use "False"',
    );
    fireEvent.click(await applyFor('ENGAÑOSO'));
    expect(await screen.findByText(/Read as "False"/)).toBeInTheDocument();
    expect(called('CreateVerdict')).toHaveLength(0);

    fireEvent.click(
      (
        await screen.findAllByRole('button', { name: 'Run the check again' })
      )[0],
    );
    await waitFor(() => expect(called('StartMigrationCheck')).toHaveLength(2));
    expect(
      (
        called('StartMigrationCheck')[1].variables as {
          input: { verdictAliases: unknown };
        }
      ).input.verdictAliases,
    ).toEqual([{ from: 'ENGAÑOSO', to: 'False' }]);
  });

  it('lists everything it would add before adding anything, and adds it after one confirmation', async () => {
    await checked(REPORT);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add all 2 missing as new' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add 2 items?' });
    expect(dialog).toHaveTextContent('verdict: ENGAÑOSO');
    expect(dialog).toHaveTextContent('category: Elecciones 2025');
    expect(called('CreateVerdict')).toHaveLength(0);
    expect(called('CreateCategory')).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(called('CreateVerdict')).toHaveLength(1));
    await waitFor(() => expect(called('CreateCategory')).toHaveLength(1));
    expect(await screen.findByText('2 items were added')).toBeInTheDocument();
  });
});

describe('The migration tab, after something was fixed', () => {
  it('does not add again what is already added or mapped, with "Add all" or with the choices', async () => {
    await checked(REPORT);
    await choose(
      await screen.findByRole('combobox', {
        name: 'What to do about ENGAÑOSO',
      }),
      'Use "False"',
    );
    fireEvent.click(await applyFor('ENGAÑOSO'));
    expect(await screen.findByText(/Read as "False"/)).toBeInTheDocument();
    // Only the category is left to add
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add the 1 missing as new' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add 1 item?' });
    expect(dialog).not.toHaveTextContent('ENGAÑOSO');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(called('CreateCategory')).toHaveLength(1));
    expect(called('CreateVerdict')).toHaveLength(0);
    // The stale report shows them as done, with nothing left to choose
    expect(await screen.findByText('Added')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Add all/ }),
    ).not.toBeInTheDocument();
  });

  it('does not take a name like "constructor" for one that was mapped', async () => {
    await checked(
      reportWith({
        verdicts: [{ name: 'constructor', stories: 2, found: false }],
        categories: [],
      }),
    );
    expect(
      await screen.findByRole('combobox', {
        name: 'What to do about constructor',
      }),
    ).toBeInTheDocument();
  });
});

describe('The migration tab, step 3: the import', () => {
  const clean = reportWith({
    ready: true,
    cannotImport: 0,
    problems: [],
    verdicts: [{ name: 'VERDADERO', stories: 36, found: true }],
    categories: [],
    findings: [
      { code: 'already_here', severity: 'INFO', count: 1, detail: null },
    ],
  });

  it('is not offered while a verdict that stories need is missing', async () => {
    await checked(REPORT);
    expect(
      screen.queryByRole('button', { name: 'Start the import' }),
    ).not.toBeInTheDocument();
  });

  it('is offered after a check with nothing blocking, and says what will happen', async () => {
    await checked(clean);
    expect(
      await screen.findByText(
        '36 stories will be added. 1 already here are left alone.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Start the import' }),
    ).toBeEnabled();
  });

  it('starts with the check it follows and the key, shows the progress, then the result', async () => {
    state.migration.importJob = {
      created: 36,
      alreadyHere: 1,
      failed: 1,
      failures: [{ checkId: 9001, message: 'Could not be saved: too long' }],
      warnings: [{ name: 'No category called "Elecciones 2025"', count: 5 }],
    };
    state.migration.importRunningReads = 1;
    await checked(clean);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Start the import' }),
    );
    expect(
      await screen.findByText('Importing: 10 of 38 items read'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Progress of the import' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('The import is finished.'),
    ).toBeInTheDocument();
    expect(called('StartMigrationImport')[0].variables).toMatchObject({
      checkId: 'check-1',
      acknowledgeSkipped: false,
      input: { workspace: 'iverify-honduras-cheki', apiKey: KEY },
    });
    expect(
      screen.getByText('Could not be saved: too long'),
    ).toBeInTheDocument();
    expect(screen.getByText('9001')).toBeInTheDocument();
    expect(
      screen.getByText('No category called "Elecciones 2025"'),
    ).toBeInTheDocument();
    // The report of what would happen is gone once it happened
    expect(
      screen.queryByText(/Nothing has been written/),
    ).not.toBeInTheDocument();
    // After the import there is a way on: another check, or another connection; the fix choices are gone
    expect(
      screen.getByRole('button', { name: 'Run the check again' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change the connection' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Run the check again' }),
    );
    await waitFor(() => expect(called('StartMigrationCheck')).toHaveLength(2));
    expect(
      await screen.findByRole('button', { name: 'Start the import' }),
    ).toBeInTheDocument();
  });

  it('needs the person to confirm that stories which cannot be imported are left out', async () => {
    await checked(
      reportWith({
        ready: true,
        findings: [
          { code: 'cannot_import', severity: 'SHOULD', count: 1, detail: null },
        ],
        verdicts: [],
        categories: [],
      }),
    );
    const start = await screen.findByRole('button', {
      name: 'Start the import',
    });
    expect(start).toBeDisabled();
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /I understand that 1 story cannot be imported/,
      }),
    );
    expect(start).toBeEnabled();
    fireEvent.click(start);
    await waitFor(() =>
      expect(called('StartMigrationImport')[0].variables).toMatchObject({
        acknowledgeSkipped: true,
      }),
    );
  });

  it('keeps the pictures only when asked to, and not at all with nowhere to keep them', async () => {
    await checked(clean);
    const pictures = await screen.findByRole('checkbox', {
      name: /Also keep the pictures of the 27 stories/,
    });
    fireEvent.click(pictures);
    fireEvent.click(screen.getByRole('button', { name: 'Start the import' }));
    await waitFor(() =>
      expect(called('StartMigrationImport')[0].variables).toMatchObject({
        input: { importImages: true },
      }),
    );
  });

  it('says what the API refused, in its words', async () => {
    await checked(clean);
    state.failNext = {
      name: 'StartMigrationImport',
      error: new GraphqlError('An import is already running', 'CONFLICT'),
    };
    fireEvent.click(
      await screen.findByRole('button', { name: 'Start the import' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An import is already running',
    );
  });

  it('can be stopped, and what was added stays', async () => {
    state.migration.importRunningReads = 100;
    await checked(clean);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Start the import' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Stop the import' }),
    );
    expect(
      await screen.findByText(/The import was stopped\. What was added stays/),
    ).toBeInTheDocument();
    expect(called('CancelMigrationImport')[0].variables).toEqual({
      id: 'import-1',
    });
  });

  it('says why an import that failed stopped, in words of the screen', async () => {
    state.migration.importJob = { status: 'FAILED', failure: 'busy' };
    state.migration.importRunningReads = 0;
    await checked(clean);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Start the import' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Meedan is busy or failed. What was added so far stays',
    );
  });

  it('keeps the key out of the page, the address and the storage', async () => {
    state.migration.importRunningReads = 0;
    await checked(clean);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Start the import' }),
    );
    await screen.findByText('The import is finished.');
    expect(document.body.innerHTML).not.toContain(KEY);
    expect(
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ).not.toContain(KEY);
    expect(document.cookie).not.toContain(KEY);
  });
});
