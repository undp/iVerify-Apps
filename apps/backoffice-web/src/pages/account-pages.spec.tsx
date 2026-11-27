import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from '../auth/auth-context';
import { authFailure } from '../auth/errors';
import { ToastProvider } from '../components/toast';
import { GraphqlError } from '../graphql/transport';
import { ChangePasswordPage } from './change-password-page';
import { LoginPage } from './login-page';
import { ProfilePage } from './profile-page';

const PERSON: AuthUser = {
  id: '1',
  email: 'kwame@example.org',
  name: 'Kwame Mensah',
  roleName: 'Fact-checker',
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

const renderPage = (
  element: React.ReactNode,
  value: AuthContextValue,
  path = '/',
) =>
  render(
    // The language picker asks for the configured languages; with no API here it keeps the delivered three
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthContext.Provider value={value}>
        <ToastProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/" element={element} />
              <Route path="/profile" element={<p>profile page</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('authFailure', () => {
  it('sorts the answers of the API', () => {
    expect(authFailure(new GraphqlError('x', 'NETWORK'))).toBe('network');
    expect(authFailure(new GraphqlError('x', 'TOO_MANY_REQUESTS'))).toBe(
      'tooMany',
    );
    expect(authFailure(new GraphqlError('x', 'RATE_LIMITED'))).toBe('tooMany');
    expect(
      authFailure(
        new GraphqlError(
          'The current password is not correct',
          'UNAUTHENTICATED',
        ),
      ),
    ).toBe('wrongPassword');
    expect(
      authFailure(
        new GraphqlError(
          'The new password must be different from the current one',
          'BAD_REQUEST',
        ),
      ),
    ).toBe('samePassword');
    expect(
      authFailure(
        new GraphqlError('Invalid email or password', 'UNAUTHENTICATED'),
      ),
    ).toBe('invalid');
    expect(authFailure(new Error('boom'))).toBe('other');
  });
});

describe('LoginPage', () => {
  it('asks for both fields, then signs in with what was typed and the keep-signed-in choice', async () => {
    const value = context();
    renderPage(<LoginPage />, value);
    const submit = screen.getByRole('button', { name: 'Sign in' });
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter your email and your password.',
    );
    expect(value.signIn).not.toHaveBeenCalled();
    type('Email', ' kwame@example.org ');
    type('Password', 'secret-password');
    expect(submit).toBeEnabled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(submit);
    await waitFor(() =>
      expect(value.signIn).toHaveBeenCalledWith(
        'kwame@example.org',
        'secret-password',
        false,
      ),
    );
  });

  it.each([
    ['UNAUTHENTICATED', 'Invalid email or password.'],
    [
      'TOO_MANY_REQUESTS',
      'Too many attempts. Wait a few minutes and try again.',
    ],
    [
      'NETWORK',
      'The server cannot be reached. Check your connection and try again.',
    ],
  ])('says in words what a %s answer means', async (code, words) => {
    const value = context({
      signIn: vi.fn(async () => {
        throw new GraphqlError('refused', code);
      }),
    });
    renderPage(<LoginPage />, value);
    type('Email', 'a@b.org');
    type('Password', 'wrong');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
    // The person can try again
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('shows the password only when asked', () => {
    renderPage(<LoginPage />, context());
    const box = screen.getByLabelText('Password');
    expect(box).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(box).toHaveAttribute('type', 'text');
  });

  it('explains what to do about a forgotten password', () => {
    renderPage(<LoginPage />, context());
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(
      screen.getByRole('dialog', { name: 'Forgot your password?' }),
    ).toHaveTextContent('Ask an administrator');
  });

  it('sends someone who is already signed in on', () => {
    renderPage(
      <LoginPage />,
      context({ status: 'signedIn', user: PERSON }),
      '/',
    );
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });
});

describe('the password form (on the change-password screen)', () => {
  const temporary: AuthUser = { ...PERSON, mustChangePassword: true };
  const fill = (next = 'Abcdefghij1!', confirm = next) => {
    type('Temporary password', 'temp-password');
    type('New password', next);
    type('Confirm new password', confirm);
  };

  it('keeps the button off until the four rules are met and the two match', () => {
    renderPage(
      <ChangePasswordPage />,
      context({ status: 'signedIn', user: temporary }),
    );
    const submit = screen.getByRole('button', { name: 'Save and continue' });
    fill('Abcdefghij1', 'Abcdefghij1');
    expect(submit).toBeDisabled();
    fill('Abcdefghij1!', 'Abcdefghij1?');
    expect(submit).toBeDisabled();
    expect(screen.getByText('The passwords do not match.')).toBeInTheDocument();
    fill();
    expect(submit).toBeEnabled();
  });

  it('shows which rules are met and how strong the password is', () => {
    renderPage(
      <ChangePasswordPage />,
      context({ status: 'signedIn', user: temporary }),
    );
    expect(screen.getByText('Not set')).toBeInTheDocument();
    type('New password', 'Abcdefghij1!');
    expect(screen.getByText('Strong')).toBeInTheDocument();
    expect(screen.getAllByText('(done)')).toHaveLength(4);
  });

  it('changes the password, and says so', async () => {
    const value = context({ status: 'signedIn', user: temporary });
    renderPage(<ChangePasswordPage />, value);
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    await waitFor(() =>
      expect(value.changePassword).toHaveBeenCalledWith(
        'temp-password',
        'Abcdefghij1!',
      ),
    );
    expect(await screen.findByText('Password updated')).toBeInTheDocument();
  });

  it('puts a wrong current password under that field', async () => {
    const value = context({
      status: 'signedIn',
      user: temporary,
      changePassword: vi.fn(async () => {
        throw new GraphqlError(
          'The current password is not correct',
          'UNAUTHENTICATED',
        );
      }),
    });
    renderPage(<ChangePasswordPage />, value);
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    expect(
      await screen.findByText('The current password is not correct.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Temporary password')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    // the message goes away as soon as the field is typed in
    fireEvent.change(screen.getByLabelText('Temporary password'), {
      target: { value: 'something else' },
    });
    expect(
      screen.queryByText('The current password is not correct.'),
    ).not.toBeInTheDocument();
  });

  it('lets the person sign out instead', () => {
    const value = context({ status: 'signedIn', user: temporary });
    renderPage(<ChangePasswordPage />, value);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(value.signOut).toHaveBeenCalled();
  });

  it('sends someone who has no temporary password to the profile', () => {
    renderPage(
      <ChangePasswordPage />,
      context({ status: 'signedIn', user: PERSON }),
    );
    expect(screen.getByText('profile page')).toBeInTheDocument();
  });
});

describe('ProfilePage', () => {
  it('shows who the person is', () => {
    renderPage(<ProfilePage />, context({ status: 'signedIn', user: PERSON }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'My profile' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Kwame Mensah').length).toBeGreaterThan(0);
    expect(screen.getAllByText('kwame@example.org').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Fact-checker').length).toBeGreaterThan(0);
  });

  it('offers to add a photo when there is none, and sends the one that is chosen', async () => {
    const value = context({ status: 'signedIn', user: PERSON });
    renderPage(<ProfilePage />, value);
    expect(
      screen.getByRole('button', { name: 'Add a photo' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove photo' }),
    ).not.toBeInTheDocument();
    const photo = new File(['x'], 'me.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Choose a photo'), {
      target: { files: [photo] },
    });
    await waitFor(() => expect(value.changeAvatar).toHaveBeenCalledWith(photo));
    expect(await screen.findByText('Your photo was saved')).toBeInTheDocument();
  });

  it('offers to replace or remove the photo that is there', async () => {
    const value = context({
      status: 'signedIn',
      user: { ...PERSON, avatarUrl: '/users/1/avatar?v=1' },
    });
    renderPage(<ProfilePage />, value);
    expect(
      screen.getByRole('button', { name: 'Replace photo' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
    await waitFor(() => expect(value.removeAvatar).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText('Your photo was removed'),
    ).toBeInTheDocument();
  });

  it('says why when the photo could not be kept', async () => {
    const value = context({
      status: 'signedIn',
      user: PERSON,
      changeAvatar: vi.fn(async () => {
        throw new GraphqlError(
          'The picture must be at most 512 KB',
          'BAD_REQUEST',
        );
      }),
    });
    renderPage(<ProfilePage />, value);
    fireEvent.change(screen.getByLabelText('Choose a photo'), {
      target: { files: [new File(['x'], 'big.png', { type: 'image/png' })] },
    });
    expect(await screen.findByText(/at most 512 KB/)).toBeInTheDocument();
  });

  it('accepts a large photo of any shape, since it is cut to a square and made small before it is sent', async () => {
    const value = context({ status: 'signedIn', user: PERSON });
    renderPage(<ProfilePage />, value);
    const photo = new File([new Uint8Array(4 * 1024 * 1024)], 'wide.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(screen.getByLabelText('Choose a photo'), {
      target: { files: [photo] },
    });
    await waitFor(() => expect(value.changeAvatar).toHaveBeenCalledWith(photo));
  });

  it('refuses a photo that is not a PNG, JPEG or WebP, or is over 10 MB, without sending it', async () => {
    const changeAvatar = vi.fn(async () => undefined);
    renderPage(
      <ProfilePage />,
      context({ status: 'signedIn', user: PERSON, changeAvatar }),
    );
    const chooser = screen.getByLabelText('Choose a photo');
    fireEvent.change(chooser, {
      target: { files: [new File(['x'], 'a.gif', { type: 'image/gif' })] },
    });
    expect(
      await screen.findByText('The photo must be a PNG, JPEG or WebP.'),
    ).toBeInTheDocument();
    fireEvent.change(chooser, {
      target: {
        files: [
          new File([new Uint8Array(11 * 1024 * 1024)], 'big.png', {
            type: 'image/png',
          }),
        ],
      },
    });
    expect(
      await screen.findByText('The photo must be at most 10 MB.'),
    ).toBeInTheDocument();
    expect(changeAvatar).not.toHaveBeenCalled();
  });

  it('shows an error under the name when it is empty or over 200 characters, and keeps Save off', () => {
    renderPage(<ProfilePage />, context({ status: 'signedIn', user: PERSON }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const box = screen.getByRole('textbox', { name: 'Full name' });
    fireEvent.change(box, { target: { value: '   ' } });
    expect(screen.getByText('Enter your name.')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'x'.repeat(201) } });
    expect(
      screen.getByText('The name can be at most 200 characters.'),
    ).toBeInTheDocument();
    const form = box.closest('form') as HTMLElement;
    expect(within(form).getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(box, { target: { value: 'x'.repeat(200) } });
    expect(within(form).getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('keeps Save for the language off until the language is changed', () => {
    renderPage(<ProfilePage />, context({ status: 'signedIn', user: PERSON }));
    const [save] = screen.getAllByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
  });

  it('shows member since, the role with what it allows, and when the password last changed', () => {
    renderPage(
      <ProfilePage />,
      context({
        status: 'signedIn',
        user: {
          ...PERSON,
          roleDescription: 'Research claims and write reports',
          createdAt: '2026-03-12T09:00:00Z',
          passwordChangedAt: '2026-08-14T09:00:00Z',
        },
      }),
    );
    expect(screen.getByText('12 Mar 2026')).toBeInTheDocument();
    expect(
      screen.getByText(/Research claims and write reports/),
    ).toBeInTheDocument();
    expect(screen.getByText('Last changed 14 Aug 2026.')).toBeInTheDocument();
  });

  it('edits the name with the Edit link, and says when it is saved', async () => {
    const value = context({ status: 'signedIn', user: PERSON });
    renderPage(<ProfilePage />, value);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const field = screen.getByRole('textbox', { name: 'Full name' });
    expect(field).toHaveValue('Kwame Mensah');
    fireEvent.change(field, { target: { value: '  Kwame A. Mensah ' } });
    fireEvent.submit(screen.getByRole('textbox', { name: 'Full name' }));
    await waitFor(() =>
      expect(value.updateProfile).toHaveBeenCalledWith({
        name: 'Kwame A. Mensah',
      }),
    );
    expect(await screen.findByText('Name saved')).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Full name' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the name form open and says why when the name could not be saved', async () => {
    const value = context({
      status: 'signedIn',
      user: PERSON,
      updateProfile: vi.fn(async () => {
        throw new GraphqlError('x', 'NETWORK');
      }),
    });
    renderPage(<ProfilePage />, value);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Full name' }), {
      target: { value: 'Someone Else' },
    });
    fireEvent.submit(screen.getByRole('textbox', { name: 'Full name' }));
    expect(
      await screen.findByText(/cannot be reached|connection/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Full name' }),
    ).toBeInTheDocument();
  });

  it('has the password section with its own button', () => {
    renderPage(<ProfilePage />, context({ status: 'signedIn', user: PERSON }));
    expect(
      screen.getByRole('button', { name: 'Update password' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Forgot your current password?' }),
    ).toBeInTheDocument();
  });
});
