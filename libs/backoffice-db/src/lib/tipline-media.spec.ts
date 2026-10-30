import { mediaAddress, mediaKey, TIPLINE_MEDIA_ADDRESS } from './tipline-media';

describe('The address of a file sent to a tipline', () => {
  it('names the file by its message, and says what kind of file it is when that is known', () => {
    expect(mediaAddress('wamid.A=')).toBe('/tipline/media/wamid.A%3D');
    expect(mediaAddress('wamid.A', 'audio')).toBe(
      '/tipline/media/wamid.A?kind=audio',
    );
  });

  it('leaves out a kind that is not a plain word, so nothing odd gets into an address', () => {
    expect(mediaAddress('wamid.A', 'au dio')).toBe('/tipline/media/wamid.A');
    expect(mediaAddress('wamid.A', '../x')).toBe('/tipline/media/wamid.A');
    expect(mediaAddress('wamid.A', '')).toBe('/tipline/media/wamid.A');
  });

  it('is recognised with or without the kind, and the file is found by the message alone', () => {
    expect(TIPLINE_MEDIA_ADDRESS.test(mediaAddress('wamid.A'))).toBe(true);
    expect(TIPLINE_MEDIA_ADDRESS.test(mediaAddress('wamid.A', 'image'))).toBe(
      true,
    );
    expect(TIPLINE_MEDIA_ADDRESS.test('/tipline/media/a?kind=')).toBe(false);
    // the key in the bucket does not depend on the kind
    expect(mediaKey('wamid.A')).toBe('tipline/wamid.A');
  });
});
