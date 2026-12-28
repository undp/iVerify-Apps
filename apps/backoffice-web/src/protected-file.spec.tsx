import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProtectedFile } from './api/protected-file';

const sent = vi.hoisted(() => ({ type: '' }));
vi.mock('./features/story-workspace/story-image', () => ({
  authorised: async () => ({
    ok: true,
    blob: async () => new Blob(['content'], { type: sent.type }),
  }),
}));

describe('a file the API keeps', () => {
  const made: Blob[] = [];
  const { createObjectURL, revokeObjectURL } = URL;
  beforeEach(() => {
    made.length = 0;
    URL.createObjectURL = vi.fn((file: Blob) => {
      made.push(file);
      return 'blob:kept';
    });
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  });

  const load = async (type: string) => {
    sent.type = type;
    const { result } = renderHook(() =>
      useProtectedFile('/tipline/media/wamid.1'),
    );
    await waitFor(() => expect(result.current).not.toBeNull());
    return result.current;
  };

  it('keeps the type of a picture, a recording, a video and a PDF, without its parameters', async () => {
    for (const type of ['image/jpeg', 'video/3gpp', 'application/pdf']) {
      expect((await load(type))?.type).toBe(type);
    }
    const voice = await load('audio/ogg; codecs=opus');
    expect(voice?.type).toBe('audio/ogg');
    expect(made.at(-1)?.type).toBe('audio/ogg');
    expect(voice?.saveAs).toBeUndefined();
  });

  it('saves a document under an ending its program knows, and anything else under none', async () => {
    const word =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    expect((await load(word))?.saveAs).toBe('file.docx');
    expect((await load('text/html'))?.saveAs).toBe('file');
  });

  it('hands over anything a browser could run as plain bytes, so it is only saved', async () => {
    for (const type of [
      'text/html',
      'image/svg+xml',
      'application/xhtml+xml',
      'audio/x+xml',
      'text/xml',
      '',
    ]) {
      expect((await load(type))?.type).toBe('application/octet-stream');
      expect(made.at(-1)?.type).toBe('application/octet-stream');
    }
  });
});
