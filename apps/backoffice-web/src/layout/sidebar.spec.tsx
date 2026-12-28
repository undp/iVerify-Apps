import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from '../auth/auth-context';
import { Sidebar } from './sidebar';

vi.mock('../graphql/execute', () => ({
  execute: vi.fn(async () => ({ intakes: { total: 46 } })),
}));

const person = (permissions: string[]): AuthUser => ({
  id: 'u1',
  email: 'ann@example.org',
  name: 'Ann',
  roleName: 'Role',
  permissions,
  mustChangePassword: false,
});

const renderSidebar = (permissions: string[], path = '/') => {
  const user = person(permissions);
  const value: AuthContextValue = {
    status: 'signedIn',
    user,
    signIn: async () => user,
    acceptInvitation: async () => user,
    signOut: async () => undefined,
    changePassword: async () => undefined,
    can: (permission) => permissions.includes(permission),
  };
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={[path]}>
          <Sidebar />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

const ADMIN = [
  'intake.view',
  'story.view',
  'user.manage',
  'role.manage',
  'config.manage',
];

describe('Sidebar', () => {
  it('shows the whole navigation of the design to someone who may use everything', async () => {
    renderSidebar(ADMIN);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
    for (const name of [
      'Dashboard',
      'Intake',
      'Stories',
      'Users',
      'User roles',
      'Role permissions',
      'Configurations',
      'Rejected intakes',
      'Archived stories',
    ]) {
      expect(
        screen.getByRole('link', { name: new RegExp(name) }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole('button', { name: 'Settings' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trash' })).toBeInTheDocument();
  });

  it('shows how many intakes are new beside Intake', async () => {
    renderSidebar(ADMIN);
    expect(await screen.findByText('46')).toBeInTheDocument();
  });

  it('leaves out what the person has no permission for, and the groups that are left empty', () => {
    renderSidebar(['story.view']);
    fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
    expect(screen.getByRole('link', { name: 'Stories' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Archived stories' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Intake/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Rejected intakes' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Settings' }),
    ).not.toBeInTheDocument();
  });

  it('does not ask for the intake count without the permission', () => {
    renderSidebar(['story.view']);
    expect(screen.queryByText('46')).not.toBeInTheDocument();
  });

  it('marks the page the person is on', () => {
    renderSidebar(ADMIN, '/stories');
    expect(screen.getByRole('link', { name: 'Stories' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('starts with Settings and Trash closed, and opens and folds them away', () => {
    renderSidebar(ADMIN);
    const settings = screen.getByRole('button', { name: 'Settings' });
    const trash = screen.getByRole('button', { name: 'Trash' });
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    expect(trash).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('link', { name: 'Users' }),
    ).not.toBeInTheDocument();

    fireEvent.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument();

    fireEvent.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('link', { name: 'Users' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the group open that holds the page the person is on', () => {
    renderSidebar(ADMIN, '/settings/users');
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Trash' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});
