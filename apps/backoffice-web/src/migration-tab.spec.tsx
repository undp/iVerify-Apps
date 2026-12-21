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
    expect(within(steps).getByText(/3\. Import/)).toHaveTextContent(
      'next stage',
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
