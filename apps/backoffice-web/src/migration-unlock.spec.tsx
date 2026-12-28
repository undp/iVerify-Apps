import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TAP_WINDOW_MS, TAPS_TO_SHOW } from './features/migration/version-line';
import {
  isUnlocked,
  lock,
  UNLOCK_COOKIE,
  UNLOCK_SECONDS,
  unlock,
} from './features/migration/unlock';
import { resetFakeApi } from './test/fake-api';
import { ALL, heading, openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

// The signed-in person of the test app has the ID "1"
const MAY_IMPORT = [...ALL, 'story.import'];

beforeEach(() => {
  resetFakeApi();
  lock();
});
afterEach(() => {
  lock();
  vi.restoreAllMocks();
});

const version = () => screen.findByRole('button', { name: /^Version / });
const tap = (button: HTMLElement, times: number) => {
  for (let i = 0; i < times; i++) fireEvent.click(button);
};

describe('The Migration tab is hidden until it is shown', () => {
  it('is not among the tabs of Configurations at first, even for a person who may import', async () => {
    open('/settings/configurations', MAY_IMPORT);
    await heading('Configurations');
    expect(screen.getByRole('tab', { name: 'Verdicts' })).toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Migration' }),
    ).not.toBeInTheDocument();
  });

  it('opens the first tab when the address asks for the hidden one', async () => {
    open('/settings/configurations?tab=migration', MAY_IMPORT);
    await heading('Configurations');
    expect(screen.getByRole('tab', { name: 'Verdicts' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      screen.queryByText('Migration from Meedan Check'),
    ).not.toBeInTheDocument();
  });

  it('is shown by seven taps on the version line, and tells how many are left from the fourth', async () => {
    const router = open('/profile', MAY_IMPORT);
    const line = await version();
    tap(line, 3);
    expect(screen.queryByText(/more tap/)).not.toBeInTheDocument();
    tap(line, 1);
    expect(
      await screen.findByText('3 more taps to show the migration tool'),
    ).toBeInTheDocument();
    tap(line, 2);
    expect(
      await screen.findByText('1 more tap to show the migration tool'),
    ).toBeInTheDocument();
    expect(isUnlocked('1')).toBe(false);

    tap(line, 1);
    expect(
      await screen.findByText(
        'The migration tool is now shown in Configurations',
      ),
    ).toBeInTheDocument();
    expect(isUnlocked('1')).toBe(true);

    await act(() => router.navigate('/settings/configurations'));
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Migration' }));
    expect(
      await screen.findByText('Migration from Meedan Check'),
    ).toBeInTheDocument();
  });

  it('says so when it is tapped again after it is shown', async () => {
    unlock('1');
    open('/profile', MAY_IMPORT);
    fireEvent.click(await version());
    expect(
      await screen.findByText(
        'The migration tool is already shown in Configurations',
      ),
    ).toBeInTheDocument();
  });

  it('does nothing for a person who may not import stories, however often it is tapped', async () => {
    const router = open('/profile', ALL);
    // For them it is only text, not a button that does nothing
    const line = await screen.findByText(/^Version /);
    expect(
      screen.queryByRole('button', { name: /^Version / }),
    ).not.toBeInTheDocument();
    tap(line, TAPS_TO_SHOW + 3);
    expect(screen.queryByText(/migration tool/)).not.toBeInTheDocument();
    expect(isUnlocked('1')).toBe(false);

    await act(() => router.navigate('/settings/configurations'));
    await heading('Configurations');
    expect(
      screen.queryByRole('tab', { name: 'Migration' }),
    ).not.toBeInTheDocument();
  });

  it('starts counting again when the taps are too far apart', async () => {
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    open('/profile', MAY_IMPORT);
    const line = await version();
    tap(line, 6);
    now += TAP_WINDOW_MS + 1;
    tap(line, 1);
    expect(isUnlocked('1')).toBe(false);
    tap(line, TAPS_TO_SHOW - 1);
    await waitFor(() => expect(isUnlocked('1')).toBe(true));
  });

  it('is not shown to someone else who signs in on the same browser', async () => {
    unlock('someone-else');
    open('/settings/configurations', MAY_IMPORT);
    await heading('Configurations');
    expect(
      screen.queryByRole('tab', { name: 'Migration' }),
    ).not.toBeInTheDocument();
  });

  it('is not shown when the permission was taken away, even if it was shown before', async () => {
    unlock('1');
    open('/settings/configurations', ALL);
    await heading('Configurations');
    expect(
      screen.queryByRole('tab', { name: 'Migration' }),
    ).not.toBeInTheDocument();
  });

  it('can be hidden again from the tab', async () => {
    unlock('1');
    open('/settings/configurations?tab=migration', MAY_IMPORT);
    await screen.findByText('Migration from Meedan Check');
    fireEvent.click(
      screen.getByRole('button', { name: 'Hide this tab again' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('tab', { name: 'Migration' }),
      ).not.toBeInTheDocument(),
    );
    expect(isUnlocked('1')).toBe(false);
    expect(screen.getByRole('tab', { name: 'Verdicts' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});

describe('The remembered unlock', () => {
  it('lasts a day and is for one person', () => {
    const set = vi.spyOn(document, 'cookie', 'set');
    unlock('abc');
    const written = String(set.mock.calls[0][0]);
    expect(written).toContain(`${UNLOCK_COOKIE}=abc`);
    expect(written).toContain(`Max-Age=${UNLOCK_SECONDS}`);
    expect(written).toContain('SameSite=Strict');
    expect(UNLOCK_SECONDS).toBe(86400);
    expect(isUnlocked('abc')).toBe(true);
    expect(isUnlocked('other')).toBe(false);
    expect(isUnlocked(undefined)).toBe(false);
  });
});
