import { Check, Plus, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  CategoryChip,
  Checkbox,
  Chip,
  DataTable,
  DateRangeField,
  Dialog,
  EmptyState,
  FilterBar,
  FormField,
  PageHeader,
  Pagination,
  ProgressBar,
  RowMenu,
  SearchFilter,
  Select,
  Skeleton,
  Spinner,
  StatCard,
  StatusBadge,
  Stepper,
  Tabs,
  TextField,
  Textarea,
  VerdictBadge,
  type StoryStatus,
  type VerdictKind,
} from '../components';
import { useToast } from '../components/toast-context';

interface Person {
  id: string;
  name: string;
  email: string;
  role: string;
  state: 'Active' | 'Invited' | 'Deactivated';
  open: number;
  login: string;
  ago: string;
}

const PEOPLE: Person[] = [
  {
    id: '1',
    name: 'Amina Diallo',
    email: 'amina.diallo@iverify.example.org',
    role: 'Supervisor',
    state: 'Active',
    open: 6,
    login: '2 Oct 2026, 08:02',
    ago: 'Today',
  },
  {
    id: '2',
    name: 'Tomás Silva',
    email: 'tomas.silva@iverify.example.org',
    role: 'Fact-checker',
    state: 'Invited',
    open: 0,
    login: 'Never logged in',
    ago: 'Invite sent 1 Oct 2026',
  },
  {
    id: '3',
    name: 'Marc Dubois',
    email: 'marc.dubois@iverify.example.org',
    role: 'Fact-checker',
    state: 'Deactivated',
    open: 0,
    login: '12 Aug 2026, 08:50',
    ago: '51 days ago',
  },
];

const STATUSES: [StoryStatus, string][] = [
  ['pending', 'Pending'],
  ['in_progress', 'In progress'],
  ['ready_for_review', 'Ready for review'],
  ['final_approval', 'Final approval'],
  ['published', 'Published'],
];

const VERDICTS: [VerdictKind, string][] = [
  ['false', 'False'],
  ['misleading', 'Misleading'],
  ['unverified', 'Unverified'],
  ['partial', 'Partially true'],
  ['correct', 'Correct'],
  ['baseless', 'Baseless'],
];

const ROLES = ['Supervisor', 'Admin', 'Editor', 'Fact-checker'].map(
  (value) => ({
    value,
    label: value,
  }),
);

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="border-b border-line pb-2 text-sm font-semibold tracking-wider text-text-muted uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Every component of the kit in every state, for checking it against the design. Only in development: the route is
 * not there in a production build.
 */
export default function ComponentsPage() {
  const toast = useToast();
  // ?dialog opens it on load, so it can be screenshotted
  const [dialog, setDialog] = useState(() =>
    window.location.search.includes('dialog'),
  );
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [range, setRange] = useState({ from: '2026-06-25', to: '2026-09-25' });
  const [tab, setTab] = useState('a');
  const [checked, setChecked] = useState([true, true, false]);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10 p-10">
      <PageHeader
        crumbs={[{ label: 'Settings', to: '/' }, { label: 'Components' }]}
        title="Components"
        description="Everything in the kit, in every state."
        action={
          <Button>
            <Plus aria-hidden="true" className="size-4" /> Add User
          </Button>
        }
      />

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Cancel</Button>
          <Button variant="danger">Remove</Button>
          <Button variant="link">Generate password</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" variant="secondary">
            Small
          </Button>
        </div>
      </Section>

      <Section title="Fields">
        <div className="grid max-w-2xl grid-cols-2 gap-5">
          <FormField label="Full Name" required hint="As it appears on reports">
            {(c) => <TextField {...c} placeholder="e.g. Jane Doe" />}
          </FormField>
          <FormField label="Email" required error="Enter a valid email address">
            {(c) => <TextField {...c} defaultValue="name@" />}
          </FormField>
          <FormField label="Assign Role">
            {(c) => (
              <Select
                {...c}
                value={role}
                onValueChange={setRole}
                options={ROLES}
                placeholder="Choose a role"
              />
            )}
          </FormField>
          <FormField label="Disabled">
            {(c) => <TextField {...c} disabled defaultValue="Locked" />}
          </FormField>
          <FormField
            label="Verdict explanation"
            className="col-span-2"
            counter={{ count: 38, max: 160 }}
            hint="One sentence readers see next to the verdict."
          >
            {(c) => (
              <Textarea
                {...c}
                defaultValue="The information is not factual; it is deceptive."
              />
            )}
          </FormField>
        </div>
        <div className="flex flex-col gap-3">
          {[
            'Is the claim relevant to the public interest?',
            'Is the claim verifiable?',
            'Could verifying it create a backlash?',
          ].map((text, index) => (
            <Checkbox
              key={text}
              label={text}
              checked={checked[index]}
              onCheckedChange={(next) =>
                setChecked((all) => all.map((v, i) => (i === index ? next : v)))
              }
            />
          ))}
          <Checkbox aria-label="Disabled" checked disabled />
        </div>
      </Section>

      <Section title="Filters">
        <FilterBar>
          <SearchFilter
            label="Search"
            placeholder="Search by name or email"
            value={search}
            onChange={setSearch}
            className="w-72"
          />
          <FormField label="Role" className="w-44">
            {(c) => (
              <Select
                {...c}
                value={role}
                onValueChange={setRole}
                options={ROLES}
                emptyLabel="All roles"
              />
            )}
          </FormField>
          <FormField label="Time Period">
            {(c) => (
              <DateRangeField id={c.id} value={range} onChange={setRange} />
            )}
          </FormField>
        </FilterBar>
      </Section>

      <Section title="Badges">
        <div className="flex flex-wrap items-center gap-3">
          {STATUSES.map(([status, label]) => (
            <StatusBadge key={status} status={status}>
              {label}
            </StatusBadge>
          ))}
          <Badge tone="published">Active</Badge>
          <Badge tone="review">Invited</Badge>
          <Badge tone="pending">Deactivated</Badge>
          <Chip>Fact-checker</Chip>
          <CategoryChip>Environment and Health</CategoryChip>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          {VERDICTS.map(([kind, label]) => (
            <VerdictBadge key={kind} kind={kind}>
              {label}
            </VerdictBadge>
          ))}
          <VerdictBadge kind={null}>Not rated yet</VerdictBadge>
        </div>
        <div className="flex items-center gap-4">
          <Avatar name="Kwame Mensah" />
          <Avatar name="Marc Dubois" muted />
          <Avatar name="Kwame Mensah" size="lg" />
        </div>
      </Section>

      <Section title="Counters and progress">
        <div className="grid grid-cols-4 gap-6">
          <StatCard
            tint="pending"
            label="Pending"
            value={46}
            caption="Claims waiting in Intake"
          />
          <StatCard
            tint="progress"
            label="In progress"
            value={12}
            caption="Being researched or written"
          />
          <StatCard
            tint="review"
            label="Ready for review"
            value={5}
            caption="Waiting for an editor"
          />
          <StatCard
            tint="published"
            label="Published"
            value={9}
            caption="Live on the website this week"
          />
        </div>
        <div className="max-w-sm">
          <ProgressBar value={3} max={5} label="Quality check" />
        </div>
      </Section>

      <Section title="Table">
        <DataTable
          label="People"
          rows={PEOPLE}
          rowId={(p) => p.id}
          columns={[
            {
              key: 'name',
              header: 'Name',
              cell: (p) => (
                <div className="flex items-center gap-3">
                  <Avatar name={p.name} muted={p.state === 'Deactivated'} />
                  <div className="flex flex-col">
                    <span className="text-text">{p.name}</span>
                    <span className="text-[13px] text-text-muted">
                      {p.email}
                    </span>
                  </div>
                </div>
              ),
            },
            { key: 'role', header: 'Role', cell: (p) => <Chip>{p.role}</Chip> },
            {
              key: 'status',
              header: 'Status',
              cell: (p) => (
                <Badge
                  tone={
                    p.state === 'Active'
                      ? 'published'
                      : p.state === 'Invited'
                        ? 'review'
                        : 'pending'
                  }
                >
                  {p.state}
                </Badge>
              ),
            },
            { key: 'open', header: 'Open stories', cell: (p) => p.open },
            {
              key: 'login',
              header: 'Last login',
              cell: (p) => (
                <div className="flex flex-col">
                  <span>{p.login}</span>
                  <span className="text-[13px] text-text-muted">{p.ago}</span>
                </div>
              ),
            },
            {
              key: 'action',
              header: 'Action',
              className: 'text-right',
              cell: (p) => (
                <RowMenu
                  name={p.name}
                  items={[
                    {
                      label: 'Admit',
                      icon: <Check />,
                      onSelect: () => toast.success('Admitted'),
                    },
                    {
                      label: 'Reject',
                      icon: <X />,
                      danger: true,
                      onSelect: () => toast.error('Could not reject'),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
        <Pagination
          page={page}
          pageSize={size}
          total={43}
          onPageChange={setPage}
          onPageSizeChange={setSize}
        />
        <DataTable
          label="Loading"
          rows={[]}
          rowId={() => ''}
          loading
          loadingRows={2}
          columns={[
            { key: 'a', header: 'Name', cell: () => null },
            { key: 'b', header: 'Role', cell: () => null },
          ]}
        />
        <DataTable
          label="Empty"
          rows={[]}
          rowId={() => ''}
          columns={[{ key: 'a', header: 'Name', cell: () => null }]}
          empty={
            <EmptyState
              title="No users match"
              description="Try another search."
            />
          }
        />
      </Section>

      <Section title="Tabs and steps">
        <Tabs
          label="Example"
          value={tab}
          onValueChange={setTab}
          tabs={[
            { value: 'a', label: 'Verdicts', content: 'Verdicts content' },
            { value: 'b', label: 'Categories', content: 'Categories content' },
            { value: 'c', label: 'Languages', content: 'Languages content' },
          ]}
        />
        <Stepper
          current={1}
          steps={[
            { label: 'Research', to: '#' },
            { label: 'Writing the report', to: '#' },
            { label: 'Editorial review' },
            { label: 'Final approval and publishing' },
          ]}
        />
      </Section>

      <Section title="Windows, messages and loading">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setDialog(true)}>Open dialog</Button>
          <Button
            variant="secondary"
            onClick={() => toast.success('User added')}
          >
            Success toast
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast.error('Could not save the change')}
          >
            Error toast
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast.info('An editor will look at it shortly')}
          >
            Info toast
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast.warning('Someone else is editing this story')}
          >
            Warning toast
          </Button>
          <Spinner />
          <div className="w-48">
            <Skeleton />
          </div>
        </div>
      </Section>

      <Dialog
        open={dialog}
        onOpenChange={setDialog}
        title="Add New User"
        icon={<UserPlus />}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(false)}>
              Cancel
            </Button>
            <Button onClick={() => setDialog(false)}>Add User</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <FormField label="Full Name" required>
            {(c) => <TextField {...c} placeholder="e.g. Jane Doe" />}
          </FormField>
          <FormField
            label="Temporary Password"
            action={
              <Button variant="link" className="text-xs">
                Generate password
              </Button>
            }
          >
            {(c) => <TextField {...c} defaultValue="kP8#mQ2$vL9!" />}
          </FormField>
        </div>
      </Dialog>
    </div>
  );
}
