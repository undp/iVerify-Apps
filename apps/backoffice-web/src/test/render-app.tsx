import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, expect, vi } from 'vitest';
import { LanguageSync } from '../layout/language-sync';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from '../auth/auth-context';
import { ToastProvider } from '../components/toast';
import { routes } from '../routes';

export const ALL = [
  'intake.view',
  'intake.manage',
  'intake.view_contact',
  'story.view',
  'story.assign',
  'story.edit',
  'story.review',
  'story.set_verdict',
  'story.handle_sensitive',
  'story.publish',
  'story.archive',
  'story.unpublish',
  'user.manage',
  'role.manage',
  'config.manage',
];

const user = (permissions: string[]): AuthUser => ({
  id: '1',
  email: 'lucas@example.org',
  name: 'Lucas Martin',
  roleName: 'Supervisor',
  permissions,
  mustChangePassword: false,
});

/**
 * Opens the app at an address as a signed-in person. `languageSync` also keeps the interface in step with the
 * configured languages, as the real app does (it asks for the list of languages, so a test of that list leaves it off).
 */
export const openApp = (
  path: string,
  permissions = ALL,
  { languageSync = false }: { languageSync?: boolean } = {},
) => {
  const value: AuthContextValue = {
    status: 'signedIn',
    user: user(permissions),
    signIn: vi.fn(),
    acceptInvitation: vi.fn(),
    signOut: vi.fn(),
    changePassword: vi.fn(),
    updateProfile: vi.fn(),
    changeAvatar: vi.fn(),
    removeAvatar: vi.fn(),
    can: (permission) => permissions.includes(permission),
  };
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {languageSync && <LanguageSync />}
      <AuthContext.Provider value={value}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return router;
};

export const heading = (name: string | RegExp) =>
  screen.findByRole('heading', { level: 1, name });

// A text that has no translation shows its key; collect them so a screen cannot ship with one
const missing = new Set<string>();
beforeAll(() => {
  i18n.options.saveMissing = true;
  i18n.on('missingKey', (_languages, _namespace, key) => missing.add(key));
});
afterEach(() => {
  expect([...missing]).toEqual([]);
  missing.clear();
});
