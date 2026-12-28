import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeApi, state } from './test/fake-api';
import { heading, openApp as open } from './test/render-app';

vi.mock('./graphql/execute', async () => {
  const { fakeExecute } = await import('./test/fake-api');
  const { GraphqlError } = await import('./graphql/transport');
  return { execute: fakeExecute, GraphqlError };
});

beforeEach(resetFakeApi);

/** An intake that came without text, as a voice note or a photo does; `kinds` is what the API says each file is */
const withFiles = (n: number, kinds: string[], over = {}) => {
  state.intakes.push({
    ...state.intakes[0],
    id: `file${n}`,
    intakeId: `INTAKE-2026-009${n}`,
    description: '',
    title: null,
    url: null,
    channel: 'whatsapp',
    state: 'NEW',
    attachmentUrls: kinds.map((_, i) => `/tipline/media/wamid.${n}${i}`),
    attachmentKinds: kinds,
    ...over,
  });
};
const rowOf = (text: string) =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .find((row) => row.textContent?.includes(text)) as HTMLElement;
const show = async () => {
  open('/intake');
  await heading('Intake');
  await waitFor(() =>
    expect(screen.getAllByRole('row').length).toBeGreaterThan(2),
  );
};
const row = (n: number) => rowOf(`INTAKE-2026-009${n}`);

describe('The intake list for an intake that came with no text', () => {
  it('says what came in instead, by the kind of file the API reports', async () => {
    withFiles(1, ['audio']);
    withFiles(2, ['image']);
    withFiles(3, ['video']);
    withFiles(4, ['document']);
    await show();
    expect(
      await within(row(1)).findByText('Audio file received'),
    ).toBeInTheDocument();
    expect(within(row(2)).getByText('Image received')).toBeInTheDocument();
    expect(within(row(3)).getByText('Video received')).toBeInTheDocument();
    expect(within(row(4)).getByText('Document received')).toBeInTheDocument();
  });

  it('says just "File received" for a file the API could not tell the kind of', async () => {
    withFiles(1, ['file']);
    await show();
    expect(
      await within(row(1)).findByText('File received'),
    ).toBeInTheDocument();
  });

  it('says how many when there are several files', async () => {
    withFiles(1, ['image', 'audio']);
    await show();
    expect(
      await within(row(1)).findByText('2 files received'),
    ).toBeInTheDocument();
  });

  it('says a link was received, and shows the link, when that is all there is', async () => {
    withFiles(1, [], { url: 'https://example.org/post/42/' });
    await show();
    const cell = await waitFor(() => row(1));
    expect(within(cell).getByText('Link received')).toBeInTheDocument();
    // the link as it is read at a glance: no scheme, no trailing slash
    expect(within(cell).getByText('example.org/post/42')).toBeInTheDocument();
  });

  it('says both when a file and a link came together', async () => {
    withFiles(1, ['audio'], { url: 'https://example.org/post' });
    await show();
    const cell = await waitFor(() => row(1));
    expect(within(cell).getByText('Audio file received')).toBeInTheDocument();
    expect(within(cell).getByText('Link received')).toBeInTheDocument();
  });

  it('keeps showing what the person wrote when there is text, and says nothing extra', async () => {
    withFiles(1, ['image'], {
      description: 'Is this bridge safe?',
      url: 'https://example.org/post',
    });
    await show();
    const cell = await waitFor(() => row(1));
    expect(within(cell).getByText('Is this bridge safe?')).toBeInTheDocument();
    expect(within(cell).queryByText('Image received')).not.toBeInTheDocument();
    expect(within(cell).queryByText('Link received')).not.toBeInTheDocument();
  });

  it('has nothing to add for an intake with neither text, files nor a link', async () => {
    withFiles(1, []);
    await show();
    const cell = await waitFor(() => row(1));
    expect(within(cell).queryByText(/received/)).not.toBeInTheDocument();
  });
});
