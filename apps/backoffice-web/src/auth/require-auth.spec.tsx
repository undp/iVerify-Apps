import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from './auth-context';
import { RequireAuth } from './require-auth';

const user = (overrides: Partial<AuthUser> = {}): AuthUser => ({
  id: 'u1',
  email: 'ann@example.org',
  name: 'Ann Admin',
  roleName: 'Admin',
  permissions: ['story.view'],
  mustChangePassword: false,
  ...overrides,
});

const context = (
  status: AuthContextValue['status'],
  person: AuthUser | null,
): AuthContextValue => ({
  status,
  user: person,
  signIn: async () => person as AuthUser,
  signOut: async () => undefined,
  changePassword: async () => undefined,
  can: (permission) => !!person?.permissions.includes(permission),
});

const Where = () => <p>at {useLocation().pathname}</p>;

const renderAt = (path: string, value: AuthContextValue, permission?: string) =>
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<Where />} />
          <Route path="/change-password" element={<Where />} />
          <Route element={<RequireAuth permission={permission} />}>
            <Route path="/" element={<p>start</p>} />
            <Route path="/secret" element={<p>secret</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

describe('RequireAuth', () => {
  it('shows the screen to a signed-in person', () => {
    renderAt('/secret', context('signedIn', user()));
    expect(screen.getByText('secret')).toBeInTheDocument();
  });

  it('sends someone who is signed out to the sign-in screen', () => {
    renderAt('/secret', context('signedOut', null));
    expect(screen.getByText('at /login')).toBeInTheDocument();
  });

  it('shows nothing, and does not redirect, while a reload is picking the sign-in up again', () => {
    renderAt('/secret', context('loading', null));
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('at /login')).not.toBeInTheDocument();
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });

  it('sends a person with a temporary password to change it, whatever they asked for', () => {
    renderAt(
      '/secret',
      context('signedIn', user({ mustChangePassword: true })),
    );
    expect(screen.getByText('at /change-password')).toBeInTheDocument();
  });

  it('sends someone without the permission to the start page', () => {
    renderAt('/secret', context('signedIn', user()), 'user.manage');
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });

  it('lets someone with the permission in', () => {
    renderAt(
      '/secret',
      context('signedIn', user({ permissions: ['user.manage'] })),
      'user.manage',
    );
    expect(screen.getByText('secret')).toBeInTheDocument();
  });
});
