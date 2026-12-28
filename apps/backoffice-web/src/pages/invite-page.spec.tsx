import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from '../auth/auth-context';
import { ToastProvider } from '../components/toast';
import { GraphqlError } from '../graphql/transport';
import { resetFakeApi, state } from '../test/fake-api';
import '../test/render-app';
import { InvitePage } from './invite-page';

vi.mock('../graphql/execute', async () => {
  const { fakeExecute } = await import('../test/fake-api');
  const { GraphqlError } = await import('../graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

const PERSON: AuthUser = {
  id: 'p5',
  email: 'jane@example.org',
  name: 'Jane Doe',
  roleName: 'Fact-Checker',
  permissions: [],
  mustChangePassword: false,
};

const context = (
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue => ({
  status: 'signedOut',
  user: null,
  signIn: vi.fn(async () => PERSON),
  acceptInvitation: vi.fn(async () => PERSON),
  signOut: vi.fn(async () => undefined),
  changePassword: vi.fn(async () => undefined),
  updateProfile: vi.fn(async () => undefined),
  changeAvatar: vi.fn(async () => undefined),
  removeAvatar: vi.fn(async () => undefined),
  can: () => false,
  ...overrides,
});

const GOOD = 'Abcdefghij1!';

const open = (token: string, value: AuthContextValue) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={value}>
        <ToastProvider>
          <MemoryRouter initialEntries={[`/invite/${token}`]}>
            <Routes>
              <Route path="/invite/:token" element={<InvitePage />} />
              <Route path="/" element={<p>start page</p>} />
              <Route path="/login" element={<p>sign in page</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

const fill = (password: string, confirm = password) => {
  fireEvent.change(screen.getByLabelText('New password'), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText('Confirm new password'), {
    target: { value: confirm },
  });
};

beforeEach(resetFakeApi);

describe('The page behind the link of an invitation', () => {
  beforeEach(() => {
    state.invitations['good-token'] = {
      state: 'VALID',
      name: 'Jane Doe',
      email: 'jane@example.org',
      purpose: 'invite',
    };
  });

  it('welcomes the person by name, says which account it is, and takes a password', async () => {
    open('good-token', context());
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Welcome, Jane Doe',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('jane@example.org')).toBeInTheDocument();
    expect(screen.getByText(/This link works once/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Set password and sign in' }),
    ).toBeDisabled();
  });

  it('asks the API about the link in the address, and nobody else', async () => {
    open('good-token', context());
    await screen.findByText('Welcome, Jane Doe');
    expect(
      state.calls.find((call) => call.name === 'Invitation')?.variables,
    ).toEqual({ token: 'good-token' });
  });

  it('waits for a password that meets the rules and matches its confirmation', async () => {
    open('good-token', context());
    await screen.findByText('Welcome, Jane Doe');
    const submit = screen.getByRole('button', {
      name: 'Set password and sign in',
    });
    fill('short');
    expect(submit).toBeDisabled();
    fill(GOOD, 'Different1!x');
    expect(submit).toBeDisabled();
    expect(screen.getByText(/do not match/i)).toBeInTheDocument();
    fill(GOOD);
    expect(submit).toBeEnabled();
  });

  it('sets the password with the link, signs the person in and goes on to the start page', async () => {
    const value = context();
    open('good-token', value);
    await screen.findByText('Welcome, Jane Doe');
    fill(GOOD);
    fireEvent.click(
      screen.getByRole('button', { name: 'Set password and sign in' }),
    );
    await waitFor(() =>
      expect(value.acceptInvitation).toHaveBeenCalledWith('good-token', GOOD),
    );
    expect(await screen.findByText('start page')).toBeInTheDocument();
  });

  it('says so, and asks the API again, when the link was used or expired in the meantime', async () => {
    const value = context({
      acceptInvitation: vi.fn(async () => {
        throw new GraphqlError('This link has expired', 'BAD_REQUEST');
      }),
    });
    open('good-token', value);
    await screen.findByText('Welcome, Jane Doe');
    fill(GOOD);
    fireEvent.click(
      screen.getByRole('button', { name: 'Set password and sign in' }),
    );
    expect(
      await screen.findByText(/The password could not be set/),
    ).toBeInTheDocument();
    expect(screen.queryByText('start page')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        state.calls.filter((call) => call.name === 'Invitation').length,
      ).toBeGreaterThan(1),
    );
  });

  it('is a new password page, not a welcome, after a reset', async () => {
    state.invitations['reset-token'] = {
      state: 'VALID',
      name: 'Jane Doe',
      email: 'jane@example.org',
      purpose: 'reset',
    };
    open('reset-token', context());
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Choose a new password',
      }),
    ).toBeInTheDocument();
  });
});

describe('A link that cannot be used', () => {
  it.each([
    [
      'EXPIRED',
      'This link has expired',
      /Ask an administrator to send you a new one/,
    ],
    ['USED', 'This link was already used', /A link works once/],
    ['UNKNOWN', 'This link is not valid', /whole address from the email/],
  ] as const)(
    'says what is wrong with it when it is %s, and offers no form',
    async (kind, title, body) => {
      state.invitations['bad-token'] = { state: kind };
      open('bad-token', context());
      expect(
        await screen.findByRole('heading', { level: 1, name: title }),
      ).toBeInTheDocument();
      expect(screen.getByText(body)).toBeInTheDocument();
      expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Go to sign in' }),
      ).toHaveAttribute('href', '/login');
    },
  );

  it('is the same page for a link nobody ever made', async () => {
    open('never-made', context());
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'This link is not valid',
      }),
    ).toBeInTheDocument();
  });
});
