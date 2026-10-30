import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from '../auth/auth-context';
import { AppShell } from './app-shell';

vi.mock('../graphql/execute', () => ({
  execute: vi.fn(async () => ({
    intakes: { total: 46 },
    savedFilters: [],
  })),
}));
// The top bar has its own tests and its own data
vi.mock('./header', () => ({ Header: () => <header>top bar</header> }));

const PERMISSIONS = ['intake.view', 'story.view', 'user.manage'];
const user: AuthUser = {
  id: 'u1',
  email: 'ann@example.org',
  name: 'Ann',
  roleName: 'Role',
  permissions: PERMISSIONS,
  mustChangePassword: false,
};
const auth: AuthContextValue = {
  status: 'signedIn',
  user,
  signIn: async () => user,
  acceptInvitation: async () => user,
  signOut: async () => undefined,
  changePassword: async () => undefined,
  can: (permission) => PERMISSIONS.includes(permission),
};

/** A window of this width, as the browser answers a media query about it */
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

const open = (path = '/') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="*" element={<p>the page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('The navigation on a wide window', () => {
  it('is the full sidebar, which can be folded to icons and opened again, and remembers which', () => {
    windowOf(1440);
    const first = open();
    expect(screen.getByRole('link', { name: 'Stories' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse menu' }));
    expect(screen.getByRole('link', { name: 'Stories' })).toBeInTheDocument();
    // folded: icons only, with the name for who cannot see the icon
    expect(screen.queryByText('Collapse menu')).not.toBeInTheDocument();
    expect(localStorage.getItem('iverify.navigation')).toBe('rail');
    first.unmount();

    // the next visit starts the way it was left
    open();
    expect(
      screen.getByRole('button', { name: 'Expand menu' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
    expect(
      screen.getByRole('button', { name: 'Collapse menu' }),
    ).toBeInTheDocument();
    expect(localStorage.getItem('iverify.navigation')).toBe('full');
  });
});

describe('The navigation on a tablet', () => {
  beforeEach(() => windowOf(820));

  it('starts as a ribbon of icons, each with the name of its page, and the number of new intakes on the corner', async () => {
    open('/intake');
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const intake = within(nav).getByRole('link', { name: 'Intake' });
    expect(intake).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Stories' })).toBeVisible();
    expect(await within(intake).findByText('46')).toBeInTheDocument();
    // the groups are icons that open a list
    expect(
      within(nav).getByRole('button', { name: 'Settings' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trash' })).toBeInTheDocument();
  });

  it('opens a group beside its icon with the pages in it', async () => {
    open();
    const settings = screen.getByRole('button', { name: 'Settings' });
    fireEvent.keyDown(settings, { key: 'Enter' });
    const users = await screen.findByRole('menuitem', { name: 'Users' });
    expect(users).toHaveAttribute('href', '/settings/users');
  });

  it('can be opened to the full sidebar', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
    expect(
      screen.getByRole('button', { name: 'Collapse menu' }),
    ).toBeInTheDocument();
  });
});

describe('The navigation on a phone', () => {
  beforeEach(() => windowOf(390));

  const panel = () => document.getElementById('nav-drawer') as HTMLElement;

  it('is out of the way, behind a handle on the left edge, and takes no room from the page', () => {
    open();
    expect(screen.getByText('the page')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    // not reachable by keyboard or screen reader while it is away
    expect(panel()).toHaveAttribute('inert');
  });

  it('slides out when the handle is tapped, and goes away when a page is chosen', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(panel()).not.toHaveAttribute('inert');
    fireEvent.click(screen.getByRole('link', { name: /Stories/ }));
    expect(panel()).toHaveAttribute('inert');
  });

  it('goes away on Escape and when the dark area beside it is tapped', () => {
    open();
    const handle = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(handle);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(panel()).toHaveAttribute('inert');

    fireEvent.click(handle);
    expect(panel()).not.toHaveAttribute('inert');
    fireEvent.click(document.querySelector('.bg-slate-900\\/40') as Element);
    expect(panel()).toHaveAttribute('inert');
  });

  it('follows a finger dragging the handle to the right, and stays out if it is let go early', () => {
    open();
    const handle = screen.getByRole('button', { name: 'Open menu' });
    Object.defineProperty(panel(), 'offsetWidth', { value: 288 });

    fireEvent.pointerDown(handle, { clientX: 5, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 40, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 40, pointerId: 1 });
    expect(panel()).toHaveAttribute('inert');

    fireEvent.pointerDown(handle, { clientX: 5, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 220, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 220, pointerId: 1 });
    expect(panel()).not.toHaveAttribute('inert');
  });

  it('is put away by dragging the panel back to the left', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    Object.defineProperty(panel(), 'offsetWidth', { value: 288 });
    fireEvent.pointerDown(panel(), { clientX: 280, pointerId: 1 });
    fireEvent.pointerMove(panel(), { clientX: 60, pointerId: 1 });
    fireEvent.pointerUp(panel(), { clientX: 60, pointerId: 1 });
    expect(panel()).toHaveAttribute('inert');
  });
});
