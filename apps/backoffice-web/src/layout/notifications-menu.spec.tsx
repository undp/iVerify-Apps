import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeApi, state } from '../test/fake-api';
import { openApp as open } from '../test/render-app';

vi.mock('../graphql/execute', async () => {
  const { fakeExecute } = await import('../test/fake-api');
  const { GraphqlError } = await import('../graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

const called = (name: string) =>
  state.calls.filter((call) => call.name === name);

const note = (id: string, over: object = {}) => ({
  id,
  kind: 'story_assigned',
  storyNumber: 'STORY-2026-014',
  storyTitle: 'Water safety',
  byName: 'Amina Diallo',
  remark: null,
  toStatus: null,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  readAt: null,
  ...over,
});

const openBell = async (name: string | RegExp) => {
  fireEvent.keyDown(await screen.findByRole('button', { name }), {
    key: 'Enter',
  });
};

describe('Notifications', () => {
  beforeEach(() => resetFakeApi());

  it('shows a bell with nothing unread, and says so when there is nothing to read', async () => {
    open('/');
    await openBell('Notifications');
    expect(
      await screen.findByText('You are all caught up.'),
    ).toBeInTheDocument();
  });

  it('counts what is unread on the bell, and words each notification with its facts', async () => {
    state.notifications = [
      note('n1'),
      note('n2', {
        kind: 'story_returned',
        storyNumber: 'STORY-2026-009',
        byName: 'Lucas Martin',
        remark: 'Needs sources',
        toStatus: 'in_progress',
        readAt: new Date().toISOString(),
      }),
      note('n3', {
        kind: 'story_unpublished',
        remark: 'Wrong verdict',
        byName: null,
      }),
    ];
    open('/');
    await openBell('Notifications, 2 unread');
    const menu = await screen.findByRole('menu');
    expect(
      within(menu).getByText(
        /Amina Diallo gave you STORY-2026-014: Water safety/,
      ),
    ).toBeInTheDocument();
    expect(
      within(menu).getByText(
        /Lucas Martin sent STORY-2026-009 back to In progress: “Needs sources”/,
      ),
    ).toBeInTheDocument();
    expect(
      within(menu).getByText(
        /STORY-2026-014 was taken off the website: “Wrong verdict”/,
      ),
    ).toBeInTheDocument();
    expect(within(menu).getAllByText('5 minutes ago')).toHaveLength(3);
  });

  it('says who took a report back from review', async () => {
    state.notifications = [
      note('n1', {
        kind: 'story_withdrawn',
        storyNumber: 'STORY-2026-011',
        storyTitle: 'Tap water',
        byName: 'Priya Nair',
      }),
    ];
    open('/');
    await openBell('Notifications, 1 unread');
    expect(
      within(await screen.findByRole('menu')).getByText(
        'Priya Nair took STORY-2026-011 back from review: Tap water',
      ),
    ).toBeInTheDocument();
  });

  it('opens the story and marks the notification read when it is chosen', async () => {
    state.notifications = [note('n1')];
    const router = open('/');
    await openBell('Notifications, 1 unread');
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /gave you STORY-2026-014/ }),
    );
    await waitFor(() => expect(called('MarkNotificationRead')).toHaveLength(1));
    expect(called('MarkNotificationRead')[0].variables).toEqual({ id: 'n1' });
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/stories/STORY-2026-014'),
    );
  });

  it('marks them all read, and cannot when there is nothing unread', async () => {
    state.notifications = [note('n1'), note('n2')];
    open('/');
    await openBell('Notifications, 2 unread');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mark all as read' }),
    );
    await waitFor(() =>
      expect(called('MarkAllNotificationsRead')).toHaveLength(1),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Mark all as read' }),
      ).toBeDisabled(),
    );
    expect(state.notifications.every((item) => item.readAt)).toBe(true);
  });
});
