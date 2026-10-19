import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import i18n from 'i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AuthContext,
  type AuthContextValue,
  type AuthUser,
} from './auth/auth-context';
import { ToastProvider } from './components/toast';
import { routes } from './routes';

const ALL = [
  'intake.view',
  'intake.admit',
  'intake.reject',
  'story.view',
  'story.assign',
  'story.edit',
  'story.review',
  'story.set_verdict',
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

const open = (path: string, permissions = ALL) => {
  const value: AuthContextValue = {
    status: 'signedIn',
    user: user(permissions),
    signIn: vi.fn(),
    signOut: vi.fn(),
    changePassword: vi.fn(),
    can: (permission) => permissions.includes(permission),
  };
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthContext.Provider value={value}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return router;
};

const heading = (name: string | RegExp) =>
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

describe('every screen opens', () => {
  it.each([
    ['/', 'Fact-checks this week'],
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

  it.each(['research', 'writing', 'review', 'approval', 'published'])(
    'a story at %s',
    async (step) => {
      open(`/stories/STORY-2026-0418/${step}`);
      expect(
        await heading('Video shows flooding in the capital this week'),
      ).toBeInTheDocument();
    },
  );

  it('a story ID that is no story', async () => {
    open('/stories/STORY-9999-0000/research');
    expect(await screen.findByText('Story not found')).toBeInTheDocument();
  });

  it('a story with no step goes to its research', async () => {
    const router = open('/stories/STORY-2026-0418');
    await screen.findByText('Claim to check');
    expect(router.state.location.pathname).toBe(
      '/stories/STORY-2026-0418/research',
    );
  });

  it('keeps people out of what they may not use', async () => {
    const router = open('/settings/users', ['story.view']);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});

describe('Intake', () => {
  it('filters by what is typed and by tipline, and keeps that in the address', async () => {
    const router = open('/intake');
    await heading('Intake');
    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'voucher' },
    });
    expect(screen.getByText('INT-2026-0411')).toBeInTheDocument();
    expect(screen.queryByText('INT-2026-0412')).not.toBeInTheDocument();
    expect(router.state.location.search).toContain('q=voucher');
  });

  it('admits only when every checklist item is ticked', async () => {
    open('/intake');
    await heading('Intake');
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for INT-2026-0412' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Admit' }));
    const dialog = await screen.findByRole('dialog', { name: /Admit Intake/ });
    const admit = within(dialog).getByRole('button', {
      name: 'Admit for Fact-Checking',
    });
    expect(admit).toBeDisabled();
    for (const box of within(dialog).getAllByRole('checkbox'))
      fireEvent.click(box);
    expect(admit).toBeEnabled();
    fireEvent.click(admit);
    expect(
      await screen.findByText('INT-2026-0412 was admitted for fact-checking'),
    ).toBeInTheDocument();
  });

  it('rejects with a reason', async () => {
    open('/intake');
    await heading('Intake');
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for INT-2026-0411' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject Intake' });
    fireEvent.change(within(dialog).getByLabelText('Remarks'), {
      target: { value: 'No source' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(
      await screen.findByText('INT-2026-0411 was rejected'),
    ).toBeInTheDocument();
  });

  it('offers only what the person may do', async () => {
    open('/intake', ['intake.view', 'intake.reject']);
    await heading('Intake');
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for INT-2026-0412' }),
      { key: 'Enter' },
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Reject' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Admit' }),
    ).not.toBeInTheDocument();
  });

  it('restores a rejected intake after showing why it was rejected', async () => {
    open('/trash/intakes');
    await heading('Rejected Intakes');
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for INT-2026-0412' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Restore' }));
    const dialog = await screen.findByRole('dialog', {
      name: /Restore Intake/,
    });
    expect(
      within(dialog).getByText(/dubious, sensationalist/),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore' }));
    expect(
      await screen.findByText('INT-2026-0412 was restored'),
    ).toBeInTheDocument();
  });
});

describe('Stories', () => {
  it('lists the stories and filters by category', async () => {
    open('/stories');
    await heading('Stories');
    expect(
      screen.getByRole('link', { name: 'STORY-2026-0418' }),
    ).toHaveAttribute('href', '/stories/STORY-2026-0418');
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Category' }), {
      key: 'Enter',
    });
    fireEvent.click(await screen.findByRole('option', { name: 'Security' }));
    expect(screen.getByText('STORY-2026-0411')).toBeInTheDocument();
    expect(screen.queryByText('STORY-2026-0418')).not.toBeInTheDocument();
  });

  it('gives a story to someone', async () => {
    open('/stories');
    await heading('Stories');
    fireEvent.keyDown(
      screen.getByRole('combobox', { name: 'Assign STORY-2026-0415 to' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Priya Nair' }));
    expect(
      await screen.findByText('STORY-2026-0415 was given to Priya Nair'),
    ).toBeInTheDocument();
  });

  it('restores an archived story', async () => {
    open('/trash/stories');
    await heading('Archived Stories');
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for STORY-2026-0418' }),
      { key: 'Enter' },
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Restore' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Restore Archived Stories',
    });
    expect(within(dialog).getByText('Amina Diallo')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore' }));
    expect(
      await screen.findByText('STORY-2026-0418 was restored'),
    ).toBeInTheDocument();
  });
});

describe('a story', () => {
  it('needs a reference to leave Research, and takes a new one', async () => {
    const router = open('/stories/STORY-2026-0418/research');
    await screen.findByText('Claim to check');
    for (const remove of screen.getAllByRole('button', { name: /^Remove / }))
      fireEvent.click(remove);
    expect(
      screen.getByRole('button', { name: 'Continue to writing' }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Add reference/ }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Add Reference/Evidence',
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add reference' }),
    );
    expect(
      within(dialog).getByText('Give the reference a title.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Title / Description'), {
      target: { value: 'City report' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add reference' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('City report')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Continue to writing' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/writing$/),
    );
  });

  it('shows the step the person is on and links the others', async () => {
    open('/stories/STORY-2026-0418/writing');
    await screen.findByText('Writing the report', { selector: 'h2' });
    expect(
      screen.getByRole('link', { name: '2. Writing the report' }),
    ).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('link', { name: '1. Research' })).toHaveAttribute(
      'href',
      '/stories/STORY-2026-0418/research',
    );
  });

  it('will not submit a report without a headline', async () => {
    const router = open('/stories/STORY-2026-0418/writing');
    const headline = await screen.findByLabelText('Headline');
    fireEvent.change(headline, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect(
      await screen.findByText(
        'This is needed before the report can be submitted.',
      ),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/writing$/);
  });

  it('counts the headline against its limit', async () => {
    open('/stories/STORY-2026-0418/writing');
    expect(await screen.findByText('62 / 90')).toBeInTheDocument();
  });

  it('approves only when every criterion is ticked, and sends back only with notes', async () => {
    const router = open('/stories/STORY-2026-0418/review');
    await screen.findByText('Report preview');
    expect(screen.getByText('5 of 7 checked')).toBeInTheDocument();
    const approve = screen.getByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: /Send back to fact-checker/ }),
    );
    expect(
      screen.getByText(
        'Write what should change before sending the story back.',
      ),
    ).toBeInTheDocument();
    for (const name of [
      'No personal data or harmful content is exposed',
      'Language is clear, neutral and free of opinion',
    ]) {
      fireEvent.click(screen.getByRole('checkbox', { name }));
    }
    expect(approve).toBeEnabled();
    fireEvent.click(approve);
    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/approval$/),
    );
  });

  it('publishes after the quality check, with a confirmation', async () => {
    const router = open('/stories/STORY-2026-0418/approval');
    await screen.findByText('Final quality check');
    const publish = screen.getByRole('button', { name: 'Publish to website' });
    expect(publish).toBeDisabled();
    for (const box of screen.getAllByRole('checkbox').slice(3, 5))
      fireEvent.click(box);
    expect(publish).toBeEnabled();
    fireEvent.click(publish);
    const dialog = await screen.findByRole('dialog', {
      name: 'Publish fact-check',
    });
    expect(
      within(dialog).getByText('5 of 5 final quality checks passed'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Confirm and publish' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/published$/),
    );
  });

  it('archives a story from the final approval step', async () => {
    const router = open('/stories/STORY-2026-0418/approval');
    await screen.findByText('Final quality check');
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    const dialog = await screen.findByRole('dialog', { name: 'Archive Story' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Archive story' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/trash/stories'),
    );
  });

  it('shows what was published and how to share it', async () => {
    open('/stories/STORY-2026-0418/published');
    expect(
      await screen.findByText('Published on the iVerify website'),
    ).toBeInTheDocument();
    expect(screen.getByText('2 of 5 accounts shared')).toBeInTheDocument();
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
});

describe('the dashboard', () => {
  it('changes its numbers with the period', async () => {
    open('/');
    await heading('Fact-checks this week');
    expect(screen.getByText('46')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Period' }), {
      key: 'Enter',
    });
    fireEvent.click(await screen.findByRole('option', { name: 'Today' }));
    expect(await heading('Fact-checks today')).toBeInTheDocument();
    expect(screen.getByText('12', { selector: 'p' })).toBeInTheDocument();
  });
});
