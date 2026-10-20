import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { heading, openApp as open } from './test/render-app';
import { resetFakeApi } from './test/fake-api';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);

describe('every screen opens', () => {
  it.each([
    ['/', 'Fact-checks'],
    ['/intake', 'Intake'],
    ['/trash/intakes', 'Rejected Intakes'],
    ['/stories', 'Stories'],
    ['/trash/stories', 'Archived Stories'],
    ['/settings/users', 'Users'],
    ['/settings/roles', 'User roles'],
    ['/settings/permissions', 'Role permissions'],
    ['/settings/configurations', 'Configurations'],
    ['/profile', 'My profile'],
  ])('%s', async (path, title) => {
    open(path);
    expect(await heading(title)).toBeInTheDocument();
  });

  it.each(['research', 'writing', 'review', 'approval'])(
    'a story at %s',
    async (step) => {
      open(`/stories/STORY-2026-001/${step}`);
      expect(await heading('Story number 1')).toBeInTheDocument();
    },
  );

  it('a story ID that is no story', async () => {
    open('/stories/STORY-9999-0000/research');
    expect(await screen.findByText('Story not found')).toBeInTheDocument();
  });

  it('keeps people out of what they may not use', async () => {
    const router = open('/settings/users', ['story.view']);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});

describe('Users and roles', () => {
  it('adds a user with a generated temporary password', async () => {
    open('/settings/users');
    await heading('Users');
    fireEvent.click(screen.getByRole('button', { name: /Add User/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New User' });
    const password = within(dialog).getByLabelText(
      'Temporary Password',
    ) as HTMLInputElement;
    expect(password.value).toMatch(/^.{12}$/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add User' }));
    expect(
      within(dialog).getByText('Enter the full name.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Full Name/), {
      target: { value: 'Jane Doe' },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'jane@iverify.example.org' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add User' }));
    expect(await screen.findByText('Jane Doe was added')).toBeInTheDocument();
  });

  it('filters users by status', async () => {
    open('/settings/users?state=invited');
    await heading('Users');
    expect(screen.getByText('Tomás Silva')).toBeInTheDocument();
    expect(screen.queryByText('Amina Diallo')).not.toBeInTheDocument();
  });

  it('can delete only a role nobody holds', async () => {
    open('/settings/roles');
    await heading('User roles');
    expect(
      screen.getByRole('button', { name: 'Delete the role Editor' }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Add Role/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New Role' });
    fireEvent.change(within(dialog).getByLabelText('Role key'), {
      target: { value: 'translator' },
    });
    fireEvent.change(within(dialog).getByLabelText('English'), {
      target: { value: 'Translator' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Role' }));
    const remove = await screen.findByRole('button', {
      name: 'Delete the role Translator',
    });
    expect(remove).toBeEnabled();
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

  it('refuses a role key that is not in capitals', async () => {
    open('/settings/roles');
    await heading('User roles');
    fireEvent.click(screen.getByRole('button', { name: /Add Role/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add New Role' });
    fireEvent.change(within(dialog).getByLabelText('Role key'), {
      target: { value: '1 bad key' },
    });
    fireEvent.change(within(dialog).getByLabelText('English'), {
      target: { value: 'Bad' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Role' }));
    expect(within(dialog).getByText(/Use capital letters/)).toBeInTheDocument();
  });

  it("keeps the Admin's user management, and saves only what changed", async () => {
    open('/settings/permissions');
    await heading('Role permissions');
    expect(
      screen.getByRole('checkbox', { name: 'Admin: User management' }),
    ).toBeDisabled();
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Editor: Fact-check' }),
    );
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText('Permissions saved')).toBeInTheDocument();
    expect(save).toBeDisabled();
  });
});

describe('Configurations', () => {
  it('opens the tab named in the address, and switches', async () => {
    const router = open('/settings/configurations?tab=languages');
    await heading('Configurations');
    expect(
      await screen.findByText(
        'Built-in language · Shown to new users and on the website by default',
      ),
    ).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Categories' }));
    await screen.findByText(
      'Elections, government decisions and statements by public officials.',
    );
    expect(router.state.location.search).toBe('?tab=categories');
  });

  it('adds a verdict only with a name and a real colour', async () => {
    open('/settings/configurations');
    await heading('Configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    fireEvent.change(within(dialog).getByLabelText('Colour'), {
      target: { value: 'orange' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText('Use a hex colour, like #EA8A3C.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();
  });

  it('shows what is translated and what is missing in the verdict dialog', async () => {
    open('/settings/configurations');
    fireEvent.keyDown(
      await screen.findByRole('button', { name: 'Actions for Baseless' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Verdict' });
    fireEvent.mouseDown(
      within(dialog).getByRole('tab', { name: 'Language support' }),
    );
    expect(await within(dialog).findAllByText('Missing')).toHaveLength(1);
    expect(within(dialog).getAllByText('Translated')).toHaveLength(1);
  });

  it('will not remove a category that still has stories', async () => {
    open('/settings/configurations?tab=categories');
    fireEvent.keyDown(
      await screen.findByRole('button', { name: 'Actions for Politics' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove Category',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText(
        'The category Politics still has stories, so it cannot be removed.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Elections, government decisions and statements by public officials.',
      ),
    ).toBeInTheDocument();
  });

  it('moves a criterion with the arrow keys', async () => {
    open('/settings/configurations?tab=intake');
    await screen.findByText('Is a factual claim that can be checked');
    const handles = screen.getAllByRole('button', { name: 'Reorder' });
    fireEvent.keyDown(handles[0], { key: 'ArrowDown' });
    const list = screen.getByRole('list', { name: 'Intake criteria' });
    const items = within(list)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(items[0]).toContain('Is of public interest');
    expect(items[1]).toContain('Is a factual claim that can be checked');
  });

  it('makes another language the default, and keeps one default', async () => {
    open('/settings/configurations?tab=languages');
    await screen.findByText('Current default');
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Set as default' })[0],
    );
    expect(
      await screen.findByText('French is now the default language'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Current default')).toHaveLength(1);
  });

  it('refuses a language code that is taken', async () => {
    open('/settings/configurations?tab=languages');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Language/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Language' });
    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: 'Francais' },
    });
    fireEvent.change(within(dialog).getByLabelText('Code'), {
      target: { value: 'fr' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      within(dialog).getByText('This language exists.'),
    ).toBeInTheDocument();
  });

  it('saves the image ratio only when it changed', async () => {
    open('/settings/configurations?tab=story');
    const save = await screen.findByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /4:3/ }));
    expect(screen.getByText('Preview · 4:3')).toBeInTheDocument();
    fireEvent.click(save);
    expect(await screen.findByText('Story settings saved')).toBeInTheDocument();
  });

  it('shows the tipline platforms, the WhatsApp details, disconnecting it and pausing the bot', async () => {
    open('/settings/configurations?tab=tipline');
    expect(await screen.findByText('Messaging Platforms')).toBeInTheDocument();
    expect(screen.getByText('+232 30 968 702')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Platforms' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const pause = screen.getByRole('switch', { name: 'Pause the bot' });
    expect(pause).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(pause);
    expect(pause).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(
      screen.getByRole('button', { name: 'Configured details below' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'WhatsApp tipline',
    });
    expect(
      within(dialog).getByDisplayValue('https://wa.me/23230968702'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Disconnect from this account',
      }),
    );
    expect(
      await screen.findByText('WhatsApp was disconnected'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Not connected', { selector: 'p' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Main Menu' }));
    expect(
      screen.getByText('Main Menu is not available yet.'),
    ).toBeInTheDocument();
  });
});
