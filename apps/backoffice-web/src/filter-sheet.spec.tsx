import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeApi } from './test/fake-api';
import { heading, openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);
afterEach(() => vi.unstubAllGlobals());

const windowOf = (width: number) =>
  vi.stubGlobal('matchMedia', (query: string) => {
    const max = /max-width:\s*(\d+)px/.exec(query);
    const min = /min-width:\s*(\d+)px/.exec(query);
    return {
      matches: max ? width <= +max[1] : min ? width >= +min[1] : false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });

describe('The filters of a list on a phone', () => {
  it('keep only the search box in the page, with a filter button beside it', async () => {
    windowOf(390);
    open('/stories');
    await heading('Stories');
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: /Status/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
  });

  it('open in a sheet with the rest of the filters, and say how many are set', async () => {
    windowOf(390);
    open('/stories?status=PENDING');
    await heading('Stories');
    fireEvent.click(screen.getByRole('button', { name: 'Filters, 1 set' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filters' });
    expect(within(sheet).getByText('Status')).toBeInTheDocument();
    expect(within(sheet).getByText('Category')).toBeInTheDocument();
    expect(within(sheet).getByText('Time Period')).toBeInTheDocument();
    // saving the filters is there too, and the sheet is closed with "Show results"
    expect(
      within(sheet).getByRole('button', { name: 'Save filter' }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(sheet).getByRole('button', { name: 'Show results' }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('are in the page, as before, on a wide window', async () => {
    windowOf(1280);
    open('/stories');
    await heading('Stories');
    expect(
      screen.getByRole('combobox', { name: /Status/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Filters' }),
    ).not.toBeInTheDocument();
  });
});

describe('The lists on a phone', () => {
  it('show each row as a card, with a label for every value, instead of a table', async () => {
    windowOf(390);
    open('/stories');
    await heading('Stories');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const card = (await screen.findByText('STORY-2026-001')).closest('li');
    expect(card).not.toBeNull();
    const labels = within(card as HTMLElement)
      .getAllByRole('term')
      .map((term) => term.textContent);
    expect(labels).toEqual(
      expect.arrayContaining(['Title', 'Category', 'Status', 'Assignee']),
    );
  });

  it('are tables on a wide window', async () => {
    windowOf(1280);
    open('/stories');
    await heading('Stories');
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });
});
