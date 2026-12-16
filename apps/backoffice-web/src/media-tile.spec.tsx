import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MediaTile } from './components/media-tile';
import './i18n';

// A kept file is read from the API with the access token: here it is there at once, with the type its address names
vi.mock('./api/protected-file', () => ({
  isInternalAddress: (address: string) => address.startsWith('/'),
  useProtectedFile: (address: string | null) =>
    address
      ? {
          url: `blob:${address}`,
          type: decodeURIComponent(address.split('?type=')[1]),
          size: 2048,
        }
      : null,
}));

const kept = (type: string) =>
  `/tipline/media/wamid.1?type=${encodeURIComponent(type)}`;
const tile = (address: string) =>
  render(<MediaTile address={address} />).container;

describe('a file that came with a claim', () => {
  it('has a player when it is a recording or a video', () => {
    const audio = tile(kept('audio/ogg; codecs=opus')).querySelector('audio');
    expect(audio).toHaveAttribute('controls');
    expect(audio?.getAttribute('src')).toContain('blob:/tipline/media/');
    expect(screen.getByText(/AUDIO/)).toBeInTheDocument();
    const video = tile(kept('video/mp4')).querySelector('video');
    expect(video).toHaveAttribute('controls');
    expect(video?.getAttribute('src')).toContain('blob:/tipline/media/');
  });

  it('has a link that opens it in a new tab when it is a PDF', () => {
    const container = tile(kept('application/pdf'));
    expect(container.querySelector('audio, video')).toBeNull();
    expect(screen.getByText(/PDF/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Preview' })).toHaveAttribute(
      'target',
      '_blank',
    );
  });

  it('asks for a recording or a video on the web only when it is played', () => {
    for (const [name, element] of [
      ['voice.mp3', 'audio'],
      ['clip.mp4', 'video'],
    ]) {
      const player = tile(`https://files.example.org/${name}`).querySelector(
        element,
      );
      expect(player).toHaveAttribute('preload', 'none');
      expect(player).toHaveAttribute(
        'src',
        `https://files.example.org/${name}`,
      );
    }
  });

  it('has no player for a video no browser plays, or for a page', () => {
    expect(
      tile('https://files.example.org/old.avi').querySelector('video'),
    ).toBeNull();
    expect(
      tile('https://example.org/watch/123').querySelector('audio, video'),
    ).toBeNull();
  });
});
