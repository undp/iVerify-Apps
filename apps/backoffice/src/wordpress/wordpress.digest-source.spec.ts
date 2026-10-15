import { WordPressDigestSource } from './wordpress.digest-source';

describe('WordPressDigestSource', () => {
  let client: Record<string, jest.Mock>;
  let settings: { subscribersApiKey?: string };
  let source: WordPressDigestSource;

  beforeEach(() => {
    client = {
      isConfigured: jest.fn().mockReturnValue(true),
      listSubscribers: jest.fn().mockResolvedValue(['a@example.org']),
      listPostsSince: jest.fn().mockResolvedValue([]),
      mediaAddress: jest.fn().mockResolvedValue('https://site/uploads/1.png'),
    };
    settings = { subscribersApiKey: 'key' };
    source = new WordPressDigestSource(
      client as never,
      {
        get: () => settings,
      } as never,
    );
  });

  it('is set up when the site is and the key for the subscribers is there', () => {
    expect(source.isConfigured()).toBe(true);
    settings.subscribersApiKey = undefined;
    expect(source.isConfigured()).toBe(false);
    settings.subscribersApiKey = 'key';
    client.isConfigured.mockReturnValue(false);
    expect(source.isConfigured()).toBe(false);
  });

  it('asks the newsletter plugin for the subscribers with the key', async () => {
    await expect(source.subscribers()).resolves.toEqual(['a@example.org']);
    expect(client.listSubscribers).toHaveBeenCalledWith('key');
  });

  it('turns posts into items: a readable title, the address, the picture and the time in UTC', async () => {
    client.listPostsSince.mockResolvedValue([
      {
        id: 1,
        link: 'https://site/p/1',
        title: { rendered: 'Water &amp; health &#8211; the facts' },
        date_gmt: '2026-10-15T03:04:05',
        featured_media: 9,
      },
    ]);
    const since = new Date('2026-10-14T00:00:00Z');
    await expect(source.itemsSince(since)).resolves.toEqual([
      {
        title: 'Water & health – the facts',
        link: 'https://site/p/1',
        thumbnailUrl: 'https://site/uploads/1.png',
        publishedAt: new Date('2026-10-15T03:04:05Z'),
      },
    ]);
    expect(client.listPostsSince).toHaveBeenCalledWith(since);
    expect(client.mediaAddress).toHaveBeenCalledWith(9);
  });

  it('lists a post without a picture, or whose picture cannot be read, without one', async () => {
    const post = (id: number, featured_media: number) => ({
      id,
      link: `https://site/p/${id}`,
      title: { rendered: `Post ${id}` },
      date_gmt: '2026-10-15T03:04:05',
      featured_media,
    });
    client.listPostsSince.mockResolvedValue([post(1, 0), post(2, 5)]);
    client.mediaAddress.mockRejectedValue(new Error('timeout'));
    const items = await source.itemsSince(new Date());
    expect(items.map((item) => item.thumbnailUrl)).toEqual([null, null]);
    expect(client.mediaAddress).toHaveBeenCalledTimes(1);
  });
});
