import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from '../auth/auth-context';
import '../test/render-app';
import { UserMenu } from './user-menu';

const user: AuthUser = {
  id: 'u1',
  email: 'amina@example.org',
  name: 'Amina Diallo',
  roleName: 'Supervisor',
  permissions: [],
  mustChangePassword: false,
};

const open = (signOut = vi.fn(async () => undefined)) => {
  const value: AuthContextValue = {
    status: 'signedIn',
    user,
    signIn: async () => user,
    acceptInvitation: async () => user,
    signOut,
    changePassword: async () => undefined,
    updateProfile: async () => undefined,
    changeAvatar: async () => undefined,
    removeAvatar: async () => undefined,
    can: () => true,
  };
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<UserMenu />} />
          <Route path="/profile" element={<p>profile page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  fireEvent.keyDown(screen.getByRole('button', { name: 'Account menu' }), {
    key: 'Enter',
  });
  return signOut;
};

describe('The person menu', () => {
  it('shows the name and role, and opens a menu with Profile and Log out', async () => {
    open();
    expect(screen.getByText('Amina Diallo')).toBeInTheDocument();
    expect(screen.getByText('Supervisor')).toBeInTheDocument();
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Profile',
      'Log out',
    ]);
  });

  it('goes to the profile', async () => {
    open();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Profile' }));
    expect(await screen.findByText('profile page')).toBeInTheDocument();
  });

  it('logs out', async () => {
    const signOut = open();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Log out' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });
});
