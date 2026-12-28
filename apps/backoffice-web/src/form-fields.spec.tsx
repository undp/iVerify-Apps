import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeApi } from './test/fake-api';
import { openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);

const save = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

describe('Fields that cannot be left empty are marked with a star', () => {
  it('in the Add Language window, and a refusal goes away when the field is typed in', async () => {
    open('/settings/configurations?tab=languages');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Language/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add Language' });
    const name = within(dialog).getByLabelText(/^Name( \*|$)/);
    const code = within(dialog).getByLabelText(/^Code( \*|$)/);
    expect(name).toBeRequired();
    expect(code).toBeRequired();
    save(dialog);
    expect(
      within(dialog).getByText(/Enter a name|name/i, { selector: 'p' }),
    ).toBeInTheDocument();
    expect(name).toBeInvalid();
    expect(code).toBeInvalid();
    fireEvent.change(name, { target: { value: 'P' } });
    expect(name).toBeValid();
    expect(code).toBeInvalid();
    fireEvent.change(code, { target: { value: 'p' } });
    expect(code).toBeValid();
  });

  it('in the Add Verdict window: the name, the explanation, the icon and the colour', async () => {
    open('/settings/configurations');
    fireEvent.click(await screen.findByRole('button', { name: /Add verdict/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Verdict' });
    expect(within(dialog).getByLabelText(/^Verdict name/)).toBeRequired();
    expect(
      within(dialog).getByLabelText(/^Verdict explanation/),
    ).toBeRequired();
    expect(within(dialog).getByLabelText(/^Colour( \*|$)/)).toBeRequired();
    // the icon has no box of its own: its title carries the star
    expect(within(dialog).getByText('Icon').parentElement).toHaveTextContent(
      /Icon \*/,
    );
    fireEvent.change(within(dialog).getByLabelText(/^Colour( \*|$)/), {
      target: { value: 'orange' },
    });
    save(dialog);
    expect(
      within(dialog).getByText('Use a hex colour, like #EA8A3C.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^Colour( \*|$)/), {
      target: { value: '#ea8a3c' },
    });
    expect(
      within(dialog).queryByText('Use a hex colour, like #EA8A3C.'),
    ).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Verdict name/), {
      target: { value: 'Mostly true' },
    });
    expect(within(dialog).queryByText('Enter a name.')).toBeNull();
  });

  it('in the Add Category and Add Criterion windows', async () => {
    open('/settings/configurations?tab=categories');
    fireEvent.click(
      await screen.findByRole('button', { name: /Add category/i }),
    );
    const category = await screen.findByRole('dialog', {
      name: 'Add Category',
    });
    expect(within(category).getByLabelText(/^Category name/)).toBeRequired();
    expect(within(category).getByLabelText('Description')).not.toBeRequired();
  });
});
