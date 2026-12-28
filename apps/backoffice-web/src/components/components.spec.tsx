import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { useProtectedFile } from '../api/protected-file';
import { presetRange, toDateString } from '../lib/date-range';
import {
  Button,
  Checkbox,
  DataTable,
  DateRangeField,
  Dialog,
  ErrorBoundary,
  FormField,
  PageHeader,
  Pagination,
  ProgressBar,
  RowMenu,
  Select,
  Stepper,
  Tabs,
  TextField,
  ToastProvider,
  VerdictBadge,
} from '.';
import { useToast } from './toast-context';

describe('Button', () => {
  it('refuses clicks while loading and says it is busy', () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: /Save/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('FormField', () => {
  it('ties the label, hint and error to the control', () => {
    render(
      <FormField label="Email" required hint="Work address" error="Invalid">
        {(control) => <TextField {...control} />}
      </FormField>,
    );
    const input = screen.getByLabelText(/Email/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const described = input.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(described.split(' ')[0])).toHaveTextContent(
      'Invalid',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid');
  });

  it('shows a character counter', () => {
    render(
      <FormField label="Name" counter={{ count: 4, max: 10 }}>
        {(control) => <TextField {...control} />}
      </FormField>,
    );
    expect(screen.getByText('4 / 10')).toBeInTheDocument();
  });
});

vi.mock('../api/protected-file', () => ({
  useProtectedFile: vi.fn(() => null),
}));

describe('Select', () => {
  const options = [
    { value: 'a', label: 'Admin' },
    { value: 'e', label: 'Editor' },
  ];

  it('shows the placeholder and reports the choice', () => {
    const onValueChange = vi.fn();
    render(
      <Select
        aria-label="Role"
        value=""
        onValueChange={onValueChange}
        options={options}
        placeholder="Choose"
      />,
    );
    const trigger = screen.getByRole('combobox', { name: 'Role' });
    expect(trigger).toHaveTextContent('Choose');
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(screen.getByRole('option', { name: 'Editor' }));
    expect(onValueChange).toHaveBeenCalledWith('e');
  });

  it('can clear the choice back to empty', () => {
    const onValueChange = vi.fn();
    render(
      <Select
        aria-label="Role"
        value="a"
        onValueChange={onValueChange}
        options={options}
        emptyLabel="All roles"
      />,
    );
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    fireEvent.click(screen.getByRole('option', { name: 'All roles' }));
    expect(onValueChange).toHaveBeenCalledWith('');
  });

  describe('an option with a description', () => {
    const people = [
      { value: 'p1', label: 'Fiona Diop', description: 'Fact-Checker' },
      {
        value: 'p2',
        label: 'Maria Fernanda Rodriguez Castellanos',
        description: 'Senior Editorial Reviewer and Publisher',
      },
      { value: 'p3', label: 'Lucas Martin' },
    ];

    it('shows it beside the label in the list, and a screen reader reads both', () => {
      render(
        <Select
          aria-label="Assign to"
          value=""
          onValueChange={() => undefined}
          options={people}
        />,
      );
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
      const fiona = screen.getByRole('option', {
        name: 'Fiona Diop, Fact-Checker',
      });
      expect(within(fiona).getByText('Fact-Checker')).toBeInTheDocument();
      expect(fiona).toHaveAttribute('title', 'Fiona Diop, Fact-Checker');
      // An option with none is as it was: its name only
      const lucas = screen.getByRole('option', { name: 'Lucas Martin' });
      expect(lucas).not.toHaveAttribute('title');
    });

    it('shows only the label in the box once it is chosen', () => {
      render(
        <Select
          aria-label="Assign to"
          value="p1"
          onValueChange={() => undefined}
          options={people}
        />,
      );
      const box = screen.getByRole('combobox', { name: 'Assign to' });
      expect(box).toHaveTextContent('Fiona Diop');
      expect(box).not.toHaveTextContent('Fact-Checker');
    });

    it('lets a long name wrap, cuts a long role short, and keeps the whole of both in the hint', () => {
      render(
        <Select
          aria-label="Assign to"
          value=""
          onValueChange={() => undefined}
          options={people}
        />,
      );
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
      const long = screen.getByRole('option', {
        name: 'Maria Fernanda Rodriguez Castellanos, Senior Editorial Reviewer and Publisher',
      });
      expect(long).toHaveAttribute(
        'title',
        'Maria Fernanda Rodriguez Castellanos, Senior Editorial Reviewer and Publisher',
      );
      // The name is shown whole, over as many lines as it needs
      expect(
        within(long).getByText('Maria Fernanda Rodriguez Castellanos'),
      ).not.toHaveClass('truncate');
      expect(
        within(long).getByText('Senior Editorial Reviewer and Publisher'),
      ).toHaveClass('truncate');
    });
  });

  describe('an option with a profile picture', () => {
    const people = [
      {
        value: 'p1',
        label: 'Fiona Diop',
        description: 'Fact-Checker',
        avatar: { src: null },
      },
      {
        value: 'p2',
        label: 'Maria Fernanda Rodriguez Castellanos',
        description: 'Senior Editorial Reviewer and Publisher',
        avatar: { src: null },
      },
    ];

    it('is a card: the initials while there is no picture, the name, and the role under it', () => {
      render(
        <Select
          aria-label="Assign to"
          value=""
          onValueChange={() => undefined}
          options={people}
        />,
      );
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
      const fiona = screen.getByRole('option', {
        name: 'Fiona Diop, Fact-Checker',
      });
      expect(within(fiona).getByText('FD')).toBeInTheDocument();
      const name = within(fiona).getByText('Fiona Diop');
      const role = within(fiona).getByText('Fact-Checker');
      // The role is under the name, not beside it
      expect(name.parentElement?.parentElement).toBe(role.parentElement);
      expect(role.parentElement).toHaveClass('flex-col');
      // A long role is still cut short, the long name wraps, and the whole of both is in the hint
      const long = screen.getByRole('option', {
        name: 'Maria Fernanda Rodriguez Castellanos, Senior Editorial Reviewer and Publisher',
      });
      expect(
        within(long).getByText('Senior Editorial Reviewer and Publisher'),
      ).toHaveClass('truncate');
      expect(long).toHaveAttribute(
        'title',
        'Maria Fernanda Rodriguez Castellanos, Senior Editorial Reviewer and Publisher',
      );
    });

    it('shows only the name in the box once it is chosen', () => {
      render(
        <Select
          aria-label="Assign to"
          value="p1"
          onValueChange={() => undefined}
          options={people}
        />,
      );
      const box = screen.getByRole('combobox', { name: 'Assign to' });
      expect(box).toHaveTextContent('Fiona Diop');
      expect(box).not.toHaveTextContent('Fact-Checker');
      expect(box).not.toHaveTextContent('FD');
    });

    it('asks for the pictures only once the list has been opened', () => {
      const asked = vi.mocked(useProtectedFile);
      asked.mockClear();
      render(
        <Select
          aria-label="Assign to"
          value=""
          onValueChange={() => undefined}
          options={[
            {
              value: 'p1',
              label: 'Fiona Diop',
              description: 'Fact-Checker',
              avatar: { src: '/users/p1/avatar?v=1' },
            },
          ]}
        />,
      );
      // Closed: the option exists, but no picture is asked for
      expect(asked).not.toHaveBeenCalledWith('/users/p1/avatar?v=1');
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
      expect(asked).toHaveBeenCalledWith('/users/p1/avatar?v=1');
    });

    it('scrolls when there are more people than fit', () => {
      const many = Array.from({ length: 40 }, (_, index) => ({
        value: `p${index}`,
        label: `Person ${index}`,
        description: 'Editor',
        avatar: { src: null },
      }));
      render(
        <Select
          aria-label="Assign to"
          value=""
          onValueChange={() => undefined}
          options={many}
        />,
      );
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
      expect(screen.getAllByRole('option')).toHaveLength(40);
      expect(
        screen.getAllByRole('option')[0].closest('[role=listbox]'),
      ).toHaveClass('max-h-72');
    });
  });
});

describe('Checkbox', () => {
  it('toggles from its label', () => {
    const onCheckedChange = vi.fn();
    render(
      <Checkbox
        checked={false}
        onCheckedChange={onCheckedChange}
        label="Is it verifiable?"
      />,
    );
    fireEvent.click(screen.getByLabelText('Is it verifiable?'));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });
});

describe('DataTable', () => {
  const columns = [{ key: 'n', header: 'Name', cell: (r: string) => r }];

  it('draws a row for each item', () => {
    render(
      <DataTable
        label="People"
        columns={columns}
        rows={['Ana', 'Bo']}
        rowId={(r) => r}
      />,
    );
    const table = screen.getByRole('table', { name: 'People' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
  });

  it('shows the empty state only when there is nothing and it is not loading', () => {
    const { rerender } = render(
      <DataTable
        label="P"
        columns={columns}
        rows={[]}
        rowId={(r) => r}
        empty="Nobody"
      />,
    );
    expect(screen.getByText('Nobody')).toBeInTheDocument();
    rerender(
      <DataTable
        label="P"
        columns={columns}
        rows={[]}
        rowId={(r) => r}
        empty="Nobody"
        loading
      />,
    );
    expect(screen.queryByText('Nobody')).not.toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
  });
});

describe('Pagination', () => {
  it('says which rows are shown and moves between pages', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        page={2}
        pageSize={10}
        total={43}
        onPageChange={onPageChange}
        onPageSizeChange={() => undefined}
      />,
    );
    expect(screen.getByText('Showing 11-20 of 43')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('cannot go before the first page or past the last', () => {
    render(
      <Pagination
        page={1}
        pageSize={10}
        total={5}
        onPageChange={() => undefined}
        onPageSizeChange={() => undefined}
      />,
    );
    expect(screen.getByText('Showing 1-5 of 5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('reports a new page size', () => {
    const onPageSizeChange = vi.fn();
    render(
      <Pagination
        page={1}
        pageSize={10}
        total={50}
        onPageChange={() => undefined}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    fireEvent.change(screen.getByLabelText('Rows per page'), {
      target: { value: '25' },
    });
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });
});

describe('DateRangeField', () => {
  function Harness({
    onChange,
    initial = { from: '', to: '' },
  }: {
    onChange: (v: unknown) => void;
    initial?: { from: string; to: string };
  }) {
    const [value, setValue] = useState(initial);
    return (
      <DateRangeField
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    );
  }
  const open = () =>
    fireEvent.click(
      screen.getByRole('button', { name: /Any time|–|From|Until/ }),
    );
  const day = (n: number) =>
    within(screen.getByRole('grid'))
      .getAllByRole('button')
      .find((button) => button.textContent === String(n)) as HTMLElement;
  const thisMonth = (n: number) => {
    const now = new Date();
    return toDateString(new Date(now.getFullYear(), now.getMonth(), n));
  };

  it('says Any time until a period is chosen, and opens shortcuts beside a calendar', () => {
    render(<Harness onChange={() => undefined} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    open();
    const picker = screen.getByRole('dialog', { name: 'Choose a period' });
    for (const name of [
      'Last day',
      'Last week',
      'Last 2 weeks',
      'Last month',
    ]) {
      expect(within(picker).getByRole('button', { name })).toBeInTheDocument();
    }
    expect(within(picker).getByRole('grid')).toBeInTheDocument();
    expect(screen.queryByLabelText(/YYYY-MM-DD/)).not.toBeInTheDocument();
  });

  it('sets a period that ends today from a shortcut, and closes', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Last week' }));
    expect(onChange).toHaveBeenLastCalledWith(presetRange('week'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // the shortcut is shown as chosen when it is opened again
    fireEvent.click(screen.getByRole('button', { name: /–/ }));
    expect(screen.getByRole('button', { name: 'Last week' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('makes a period from two clicks on the calendar, whichever comes first', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    open();
    fireEvent.click(day(20));
    expect(screen.getByText(/Pick the last day/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(day(5));
    expect(onChange).toHaveBeenLastCalledWith({
      from: thisMonth(5),
      to: thisMonth(20),
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('moves between months, and a period can span them', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    open();
    fireEvent.click(day(28));
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    fireEvent.click(day(3));
    const now = new Date();
    expect(onChange).toHaveBeenLastCalledWith({
      from: thisMonth(28),
      to: toDateString(new Date(now.getFullYear(), now.getMonth() + 1, 3)),
    });
  });

  it('clears the period with Any time', () => {
    const onChange = vi.fn();
    render(
      <Harness
        onChange={onChange}
        initial={{ from: '2026-06-01', to: '2026-06-30' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /–/ }));
    // it opens on the month the period starts in
    expect(screen.getByRole('grid', { name: /June 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Any time' }));
    expect(onChange).toHaveBeenLastCalledWith({ from: '', to: '' });
  });

  it('closes on Escape and when something else is clicked, without changing the period', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    open();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    open();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Dialog', () => {
  it('shows the title, body and footer, and closes from its button', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog
        open
        onOpenChange={onOpenChange}
        title="Add New User"
        footer={<button>Save</button>}
      >
        body
      </Dialog>,
    );
    expect(
      screen.getByRole('dialog', { name: 'Add New User' }),
    ).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('stays open on Escape while locked', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open locked onOpenChange={onOpenChange} title="T">
        x
      </Dialog>,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('RowMenu', () => {
  it('opens a list and runs the chosen action', () => {
    const onSelect = vi.fn();
    render(
      <RowMenu
        name="INT-1"
        items={[
          { label: 'Admit', onSelect },
          { label: 'Reject', danger: true, onSelect: () => undefined },
        ]}
      />,
    );
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Actions for INT-1' }),
      { key: 'Enter' },
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Admit' }));
    expect(onSelect).toHaveBeenCalled();
  });
});

describe('Tabs', () => {
  it('draws only the open tab and switches', () => {
    const onValueChange = vi.fn();
    render(
      <Tabs
        label="Config"
        value="a"
        onValueChange={onValueChange}
        tabs={[
          { value: 'a', label: 'Verdicts', content: 'first' },
          { value: 'b', label: 'Categories', content: 'second' },
        ]}
      />,
    );
    expect(screen.getByText('first')).toBeInTheDocument();
    expect(screen.queryByText('second')).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Categories' }));
    expect(onValueChange).toHaveBeenCalledWith('b');
  });
});

describe('Stepper', () => {
  it('numbers the steps and marks the current one', () => {
    render(
      <MemoryRouter>
        <Stepper
          current={1}
          steps={[
            { label: 'Research', to: '/r' },
            { label: 'Writing the report', to: '/w' },
            { label: 'Editorial review' },
          ]}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('link', { name: '2. Writing the report' }),
    ).toHaveAttribute('aria-current', 'step');
    expect(
      screen.getByRole('link', { name: '1. Research' }),
    ).not.toHaveAttribute('aria-current');
    expect(screen.getByText('3. Editorial review')).toBeInTheDocument();
  });
});

describe('Stepper does not move the page', () => {
  it('only slides its own bar when the step changes, and never scrolls the page on a new render', () => {
    const scroll = vi.fn();
    const original = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scroll;
    const steps = [
      { label: 'Research', to: '/r' },
      { label: 'Writing the report', to: '/w' },
    ];
    const view = (text: string) => (
      <MemoryRouter>
        <Stepper current={1} steps={steps} />
        <input aria-label="Field" value={text} readOnly />
      </MemoryRouter>
    );
    const { rerender } = render(view('a'));
    rerender(view('ab'));
    rerender(view('abc'));
    expect(scroll).not.toHaveBeenCalled();
    window.HTMLElement.prototype.scrollIntoView = original;
  });
});

describe('Toast', () => {
  function Trigger() {
    const toast = useToast();
    return (
      <>
        <button onClick={() => toast.success('Saved')}>ok</button>
        <button onClick={() => toast.error('Failed')}>bad</button>
        <button onClick={() => toast.info('FYI')}>info</button>
        <button onClick={() => toast.warning('Careful')}>warn</button>
      </>
    );
  }

  it('shows a message and lets it be dismissed; an error is an alert', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('ok'));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    fireEvent.click(screen.getByText('bad'));
    expect(screen.getByRole('alert')).toHaveTextContent('Failed');
    fireEvent.click(
      within(screen.getByRole('status')).getByRole('button', {
        name: 'Dismiss',
      }),
    );
    // It plays its exit animation first, then is taken out
    expect(screen.getByText('Saved').closest('div')).toHaveClass(
      'motion-safe:animate-toast-out',
    );
    await waitFor(() =>
      expect(screen.queryByText('Saved')).not.toBeInTheDocument(),
    );
  });

  it('shows info and warning messages too, as polite status messages', () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('info'));
    fireEvent.click(screen.getByText('warn'));
    expect(screen.getAllByRole('status').map((n) => n.textContent)).toEqual([
      'FYI',
      'Careful',
    ]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('needs its provider', () => {
    const quiet = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    expect(() => render(<Trigger />)).toThrow(/ToastProvider/);
    quiet.mockRestore();
  });
});

describe('ErrorBoundary', () => {
  it('shows a message when a screen fails, and draws it again on retry', () => {
    const quiet = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    let fail = true;
    const Broken = () => {
      if (fail) throw new Error('boom');
      return <p>fine</p>;
    };
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('fine')).toBeInTheDocument();
    quiet.mockRestore();
  });
});

describe('PageHeader, ProgressBar and VerdictBadge', () => {
  it('shows crumbs, the title and the action', () => {
    render(
      <MemoryRouter>
        <PageHeader
          crumbs={[{ label: 'Settings', to: '/s' }, { label: 'Users' }]}
          title="Users"
          description="Everyone who can sign in."
          action={<button>Add User</button>}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Users' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/s',
    );
    expect(
      screen.getByText('Users', { selector: '[aria-current="page"]' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add User' }),
    ).toBeInTheDocument();
  });

  it('reports progress', () => {
    render(<ProgressBar value={3} max={5} label="Quality check" />);
    const bar = screen.getByRole('progressbar', { name: 'Quality check' });
    expect(bar).toHaveAttribute('aria-valuenow', '3');
    expect(bar.firstElementChild).toHaveStyle({ width: '60%' });
  });

  it('names the verdict, or says it has none', () => {
    const { rerender } = render(
      <VerdictBadge kind="false">False</VerdictBadge>,
    );
    expect(screen.getByText('False')).toBeInTheDocument();
    rerender(<VerdictBadge kind={null}>Not rated yet</VerdictBadge>);
    expect(screen.getByText('Not rated yet')).toBeInTheDocument();
  });
});
