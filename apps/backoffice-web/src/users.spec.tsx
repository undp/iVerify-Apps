import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphqlError } from './graphql/transport';
import { resetFakeApi, state } from './test/fake-api';
import { heading, openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);

const called = (name: string) =>
  state.calls.filter((call) => call.name === name);
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .filter((row) => !row.querySelector('td[colspan]'));
const rowOf = (text: string) =>
  rows().find((row) => row.textContent?.includes(text)) as HTMLElement;
const openMenu = (name: string) =>
  fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
const choose = async (combobox: HTMLElement, option: string) => {
  fireEvent.keyDown(combobox, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

describe('Users', () => {
  it('lists everyone with their role, state, open stories and last login', async () => {
    open('/settings/users');
    await heading('Users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    const amina = rowOf('Amina Diallo');
    expect(within(amina).getByText('amina@example.org')).toBeInTheDocument();
    expect(within(amina).getByText('Admin')).toBeInTheDocument();
    expect(within(amina).getByText('Active')).toBeInTheDocument();
    expect(within(amina).getByText('1 hour ago')).toBeInTheDocument();
    expect(within(rowOf('Kwame Mensah')).getByText('5')).toBeInTheDocument();
    const invited = rowOf('Tomás Silva');
    expect(within(invited).getByText('Invited')).toBeInTheDocument();
    expect(within(invited).getByText('Never logged in')).toBeInTheDocument();
    expect(
      within(invited).getByText(/Invite sent 1 Oct 2026 · link expires \d/),
    ).toBeInTheDocument();
    expect(
      within(rowOf('Marc Dubois')).getByText('Deactivated'),
    ).toBeInTheDocument();
  });

  it('filters by what is typed, by role and by status', async () => {
    const router = open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'kwame' },
    });
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(router.state.location.search).toContain('q=kwame');
    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: '' },
    });
    await choose(screen.getByRole('combobox', { name: 'Role' }), 'Admin');
    await waitFor(() => expect(rows()).toHaveLength(1));
    await choose(screen.getByRole('combobox', { name: 'Role' }), 'All roles');
    await choose(screen.getByRole('combobox', { name: 'Status' }), 'Invited');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.getByText('Tomás Silva')).toBeInTheDocument();
  });

  it('adds a user and says the invitation was emailed, with no password to pass on', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    fireEvent.click(screen.getByRole('button', { name: /Add User/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New User' });
    expect(within(dialog).queryByLabelText(/Password/)).toBeNull();
    expect(
      within(dialog).getByText(
        /emailed a one-time link to choose their own password/,
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add User' }));
    expect(
      within(dialog).getByText('Enter the full name.'),
    ).toBeInTheDocument();
    expect(called('CreateUser')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText(/Full Name/), {
      target: { value: 'Jane Doe' },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'jane@example.org' },
    });
    expect(
      within(dialog).getByText('Researches claims and writes the report'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add User' }));
    expect(
      await screen.findByText('An invitation was emailed to jane@example.org'),
    ).toBeInTheDocument();
    expect(called('CreateUser')[0].variables).toEqual({
      input: { name: 'Jane Doe', email: 'jane@example.org', roleId: 'r3' },
    });
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('takes the error away from a field when the person starts typing in it', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    fireEvent.click(screen.getByRole('button', { name: /Add User/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New User' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add User' }));
    expect(
      within(dialog).getByText('Enter the full name.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Full Name/), {
      target: { value: 'J' },
    });
    expect(within(dialog).queryByText('Enter the full name.')).toBeNull();
    expect(
      within(dialog).getByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'j' },
    });
    expect(
      within(dialog).queryByText('Enter a valid email address.'),
    ).toBeNull();
  });

  it('gives the admin the link, once, when no email could be sent', async () => {
    state.mailConfigured = false;
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    fireEvent.click(screen.getByRole('button', { name: /Add User/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New User' });
    fireEvent.change(within(dialog).getByLabelText(/Full Name/), {
      target: { value: 'Jane Doe' },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'jane@example.org' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add User' }));
    const link = await screen.findByRole('dialog', {
      name: 'Pass this link on',
    });
    expect(
      within(link).getByText(
        /No email could be sent to Jane Doe \(jane@example.org\)/,
      ),
    ).toBeInTheDocument();
    expect(
      within(link).getByDisplayValue(
        'http://localhost:5173/invite/secret-token',
      ),
    ).toBeInTheDocument();
    expect(
      within(link).getByText(/only time the link is shown/),
    ).toBeInTheDocument();
    fireEvent.click(within(link).getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('keeps the box open and says why when the email is already used', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    fireEvent.click(screen.getByRole('button', { name: /Add User/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New User' });
    fireEvent.change(within(dialog).getByLabelText(/Full Name/), {
      target: { value: 'Jane Doe' },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'kwame@example.org' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add User' }));
    expect(
      await within(dialog).findByText('A user with this email already exists.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('dialog', { name: 'Add New User' }),
    ).toBeInTheDocument();
  });

  it('changes the name and the role of a user', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Kwame Mensah');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    expect(within(dialog).getByLabelText(/^Email/)).not.toHaveAttribute(
      'readonly',
    );
    expect(within(dialog).queryByLabelText('Temporary Password')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Full Name/), {
      target: { value: 'Kwame A. Mensah' },
    });
    await choose(
      within(dialog).getByRole('combobox', { name: /Assign Role/ }),
      'Editor',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Kwame A. Mensah was updated'),
    ).toBeInTheDocument();
    expect(called('UpdateUser')[0].variables).toEqual({
      input: {
        id: 'p2',
        name: 'Kwame A. Mensah',
        email: 'kwame@example.org',
        roleId: 'r2',
      },
    });
  });

  it('changes the email of a user, and says when the address is taken', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Kwame Mensah');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    const email = within(dialog).getByLabelText(/^Email/);

    fireEvent.change(email, { target: { value: 'tomas@example.org' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText('A user with this email already exists.'),
    ).toBeInTheDocument();

    fireEvent.change(email, { target: { value: 'kwame.m@example.org' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Kwame Mensah was updated'),
    ).toBeInTheDocument();
    expect(called('UpdateUser').at(-1)?.variables).toMatchObject({
      input: { id: 'p2', email: 'kwame.m@example.org' },
    });
    expect(await screen.findByText('kwame.m@example.org')).toBeInTheDocument();
  });

  it('sends the new address a new invitation in the same step when the email of an invited person is changed', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Tomás Silva');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'tomas.silva@example.org' },
    });
    expect(
      within(dialog).getByText(
        'The invitation sent to the old address will stop working. When you save, a new invitation is sent to the new address.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'An invitation was emailed to tomas.silva@example.org',
      ),
    ).toBeInTheDocument();
    // one request did both; there is no second step for the admin to remember
    expect(called('UpdateUser')).toHaveLength(1);
    expect(called('ResetUserPassword')).toHaveLength(0);
  });

  it('gives the admin the new link when the invitation to the new address could not be emailed', async () => {
    state.mailConfigured = false;
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Tomás Silva');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'tomas.silva@example.org' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        /No email could be sent to Tomás Silva \(tomas\.silva@example\.org\)/,
      ),
    ).toBeInTheDocument();
  });

  it('does not send an invitation when the email of someone who is active is changed', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Kwame Mensah');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit user' });
    expect(
      within(dialog).queryByText(/invitation sent to the old address/),
    ).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'kwame.m@example.org' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Kwame Mensah was updated'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/invitation was emailed/)).toBeNull();
  });

  it('sends an invited person their invitation again, at once', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Tomás Silva');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Resend invitation' }),
    );
    expect(
      await screen.findByText('An invitation was emailed to tomas@example.org'),
    ).toBeInTheDocument();
    expect(called('ResetUserPassword')[0].variables).toEqual({ id: 'p3' });
  });

  it('asks before sending a password reset link to someone who has signed in, then emails it', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Kwame Mensah');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Send password reset link' }),
    );
    const ask = await screen.findByRole('dialog', {
      name: 'Send a password reset link',
    });
    expect(
      within(ask).getByText(/current password stops working/),
    ).toBeInTheDocument();
    expect(called('ResetUserPassword')).toHaveLength(0);
    fireEvent.click(within(ask).getByRole('button', { name: 'Send link' }));
    expect(
      await screen.findByText('A new link was emailed to kwame@example.org'),
    ).toBeInTheDocument();
    expect(called('ResetUserPassword')[0].variables).toEqual({ id: 'p2' });
  });

  it('sends nothing when the reset is cancelled, and offers no link to someone who is deactivated', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Kwame Mensah');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Send password reset link' }),
    );
    const ask = await screen.findByRole('dialog', {
      name: 'Send a password reset link',
    });
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(called('ResetUserPassword')).toHaveLength(0);

    openMenu('Actions for Marc Dubois');
    await screen.findByRole('menuitem', { name: 'Activate' });
    expect(
      screen.queryByRole('menuitem', { name: /link|invitation/i }),
    ).not.toBeInTheDocument();
  });

  it('shows when the link of an invited person expires, or that it did', async () => {
    state.users[2].invitationExpiresAt = new Date(
      Date.now() - 86_400_000,
    ).toISOString();
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    expect(
      within(rowOf('Tomás Silva')).getByText(/link expired/),
    ).toBeInTheDocument();
  });

  it('deactivates and activates after asking, and says why when the last manager is refused', async () => {
    open('/settings/users');
    await waitFor(() => expect(rows()).toHaveLength(4));
    openMenu('Actions for Marc Dubois');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Activate' }));
    const ask = await screen.findByRole('dialog', { name: 'Activate user' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Activate' }));
    await waitFor(() =>
      expect(
        within(rowOf('Marc Dubois')).getByText('Active'),
      ).toBeInTheDocument(),
    );
    expect(called('SetUserActive')[0].variables).toEqual({
      id: 'p4',
      isActive: true,
    });

    openMenu('Actions for Amina Diallo');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Deactivate' }),
    );
    const sure = await screen.findByRole('dialog', {
      name: 'Deactivate user',
    });
    fireEvent.click(within(sure).getByRole('button', { name: 'Deactivate' }));
    expect(
      await screen.findByText(
        'There must always be at least one active user who can manage users',
      ),
    ).toBeInTheDocument();
    expect(
      within(rowOf('Amina Diallo')).getByText('Active'),
    ).toBeInTheDocument();
  });

  it('says it could not load, and loads when tried again', async () => {
    state.failNext = { name: 'Users', error: new GraphqlError('x', 'NETWORK') };
    open('/settings/users');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(rows()).toHaveLength(4));
  });
});

describe('User roles', () => {
  it('lists the roles with their key and how many users hold them', async () => {
    open('/settings/roles');
    await heading('User roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    const admin = rowOf('Admin');
    expect(within(admin).getByText('ADMIN')).toBeInTheDocument();
    expect(within(admin).getByRole('link', { name: '1 user' })).toHaveAttribute(
      'href',
      '/settings/users?role=r1',
    );
    expect(within(rowOf('Editor')).getByText('0 users')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete the role Admin' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Delete the role Editor' }),
    ).toBeEnabled();
  });

  it('marks the key and the name as required, says digits are allowed in the key, and takes the key error away when typing', async () => {
    open('/settings/roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    fireEvent.click(screen.getByRole('button', { name: /Add Role/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New Role' });
    expect(within(dialog).getByLabelText(/^Role key/)).toBeRequired();
    expect(within(dialog).getByLabelText(/^Role name/)).toBeRequired();
    expect(
      within(dialog).getByText(/Capital letters, digits and underscores only/),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Role' }));
    expect(
      within(dialog).getByText(/Use capital letters, digits and underscores/),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Role key/), {
      target: { value: 'a' },
    });
    expect(
      within(dialog).queryByText(/Use capital letters, digits and underscores/),
    ).toBeNull();
  });

  it('adds a role with its key, then deletes it', async () => {
    open('/settings/roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    fireEvent.click(screen.getByRole('button', { name: /Add Role/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New Role' });
    fireEvent.change(within(dialog).getByLabelText(/^Role key/), {
      target: { value: 'translator' },
    });
    expect(within(dialog).getByLabelText(/^Role key/)).toHaveValue(
      'TRANSLATOR',
    );
    fireEvent.change(within(dialog).getByLabelText(/^Role name/), {
      target: { value: 'Translator' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Role' }));
    expect(
      await screen.findByText('The role Translator was added'),
    ).toBeInTheDocument();
    expect(called('CreateRole')[0].variables).toEqual({
      input: {
        key: 'TRANSLATOR',
        name: 'Translator',
        description: null,
        permissions: [],
        translations: [
          { languageCode: 'fr', name: null, description: null },
          { languageCode: 'es', name: null, description: null },
          { languageCode: 'pt-cv', name: null, description: null },
        ],
      },
    });
    const remove = await screen.findByRole('button', {
      name: 'Delete the role Translator',
    });
    fireEvent.click(remove);
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete User Role',
    });
    fireEvent.click(
      within(confirm).getByRole('button', { name: 'Delete role' }),
    );
    expect(
      await screen.findByText('The role Translator was deleted'),
    ).toBeInTheDocument();
  });

  it('asks for the roles in the interface language', async () => {
    open('/settings/roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(called('Roles')[0].variables).toEqual({ languageCode: 'en' });
  });

  it('shows the name a role has in the interface language', async () => {
    state.roles[0].translations = { en: { name: 'Should not be used' } };
    state.roles[1].translations = { en: { name: 'Chef' } };
    open('/settings/roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(within(rows()[1]).getByText('Chef')).toBeInTheDocument();
  });

  it('edits a role: its name and description, and the name in another language, and keeps the key', async () => {
    open('/settings/roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    const first = state.roles[0];
    fireEvent.click(screen.getByRole('button', { name: `Edit ${first.name}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Role' });
    const key = within(dialog).getByLabelText(/^Role key/);
    expect(key).toHaveValue(first.key);
    expect(key).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(/^Role name/), {
      target: { value: 'Chief Admin' },
    });
    fireEvent.change(within(dialog).getByLabelText('Description'), {
      target: { value: 'Looks after everything' },
    });
    fireEvent.mouseDown(
      within(dialog).getByRole('tab', { name: 'Language support' }),
    );
    fireEvent.change(await within(dialog).findByLabelText(/Name in Français/), {
      target: { value: 'Chef administrateur' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await screen.findByText('Chief Admin was saved'),
    ).toBeInTheDocument();
    expect(called('UpdateRole')[0].variables).toEqual({
      input: {
        id: first.id,
        name: 'Chief Admin',
        description: 'Looks after everything',
        translations: [
          {
            languageCode: 'fr',
            name: 'Chef administrateur',
            description: null,
          },
          { languageCode: 'es', name: null, description: null },
          { languageCode: 'pt-cv', name: null, description: null },
        ],
      },
    });
  });

  it('refuses a role with no name when editing, and goes to the tab that has the problem', async () => {
    open('/settings/roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    fireEvent.click(
      screen.getByRole('button', { name: `Edit ${state.roles[0].name}` }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit Role' });
    fireEvent.change(within(dialog).getByLabelText(/^Role name/), {
      target: { value: '  ' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await within(dialog).findByText('Enter the English name.'),
    ).toBeInTheDocument();
    expect(called('UpdateRole')).toHaveLength(0);
  });

  it('refuses a key that is not in capitals or is already used', async () => {
    open('/settings/roles');
    await waitFor(() => expect(rows()).toHaveLength(3));
    fireEvent.click(screen.getByRole('button', { name: /Add Role/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New Role' });
    fireEvent.change(within(dialog).getByLabelText(/^Role key/), {
      target: { value: '1 bad key' },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Role name/), {
      target: { value: 'Bad' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Role' }));
    expect(within(dialog).getByText(/Use capital letters/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Role key/), {
      target: { value: 'EDITOR' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Role' }));
    expect(
      within(dialog).getByText('A role with this key exists.'),
    ).toBeInTheDocument();
    expect(called('CreateRole')).toHaveLength(0);
  });
});

describe('Role permissions', () => {
  it('shows what each role holds, with the Admin keeping user management', async () => {
    open('/settings/permissions');
    await heading('Role permissions');
    const adminUsers = await screen.findByRole('checkbox', {
      name: 'Admin: User management',
    });
    expect(adminUsers).toBeDisabled();
    expect(adminUsers).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Editor: Review reports' }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Editor: Fact-check' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', {
        name: 'Fact-Checker: Unowned Records Visibility',
      }),
    ).not.toBeChecked();
  });

  it('saves only the roles that changed, with their whole list of permissions', async () => {
    open('/settings/permissions');
    const save = await screen.findByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'Editor: Fact-check' }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Fact-Checker: Unowned Records Visibility',
      }),
    );
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText('Permissions saved')).toBeInTheDocument();
    const updates = called('UpdateRole').map((call) => call.variables);
    expect(updates).toHaveLength(2);
    expect(updates).toContainEqual({
      input: {
        id: 'r2',
        permissions: [
          'story.view_all',
          'story.review',
          'story.set_verdict',
          'story.view',
          'story.edit',
        ],
      },
    });
    expect(updates).toContainEqual({
      input: {
        id: 'r3',
        permissions: ['story.view', 'story.edit', 'story.view_all'],
      },
    });
    await waitFor(() => expect(save).toBeDisabled());
  });

  it('puts back what was ticked with Cancel, and sends nothing', async () => {
    open('/settings/permissions');
    const box = await screen.findByRole('checkbox', {
      name: 'Editor: Fact-check',
    });
    fireEvent.click(box);
    expect(box).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(box).not.toBeChecked();
    expect(called('UpdateRole')).toHaveLength(0);
  });

  it('says why a change was refused and keeps it to try again', async () => {
    open('/settings/permissions');
    const box = await screen.findByRole('checkbox', {
      name: 'Editor: Fact-check',
    });
    fireEvent.click(box);
    state.failNext = {
      name: 'UpdateRole',
      error: new GraphqlError(
        'There must always be at least one active user who can manage roles',
        'CONFLICT',
      ),
    };
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/There must always be at least one active user/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });
});
