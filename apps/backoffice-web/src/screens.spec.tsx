import { screen, waitFor } from '@testing-library/react';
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
