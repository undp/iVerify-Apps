import { fireEvent, render, screen, within } from '@testing-library/react';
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

describe('searching for an image of a claim', () => {
  it('opens an image on the web in the chosen tool, by its address', () => {
    const address = 'https://files.example.org/up/flood photo.jpg';
    tile(address);
    expect(screen.getByRole('link', { name: 'Google Lens' })).toHaveAttribute(
      'href',
      `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(address)}`,
    );
    const tineye = screen.getByRole('link', { name: 'TinEye' });
    expect(tineye).toHaveAttribute(
      'href',
      `https://tineye.com/search?url=${encodeURIComponent(address)}`,
    );
    expect(tineye).toHaveAttribute('target', '_blank');
    expect(tineye).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('sends nothing of a private image anywhere: it is downloaded and uploaded by hand', () => {
    const container = tile(kept('image/jpeg'));
    // Nothing on the page points at a tool with the image in it
    expect(container.querySelector('a[href*="lens.google"]')).toBeNull();
    expect(container.querySelector('a[href*="tineye"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'TinEye' }));
    const dialog = screen.getByRole('dialog', { name: 'Search with TinEye' });
    expect(
      within(dialog).getByText(/This image is private/),
    ).toBeInTheDocument();
    const download = within(dialog).getByRole('link', {
      name: 'Download image',
    });
    expect(download).toHaveAttribute('download', 'claim-image.jpg');
    expect(download.getAttribute('href')).toContain('blob:');
    expect(
      within(dialog).getByRole('link', { name: 'Open TinEye' }),
    ).toHaveAttribute('href', 'https://tineye.com/');
  });

  it('is offered for images only', () => {
    for (const address of [
      kept('video/mp4'),
      kept('audio/ogg'),
      kept('application/pdf'),
      'https://files.example.org/clip.mp4',
      'https://files.example.org/voice.mp3',
      'https://files.example.org/report.pdf',
      'https://example.org/article',
    ]) {
      const container = tile(address);
      expect(container.textContent).not.toContain('Search this image');
    }
  });
});
