import { GraphMessengerClient, MessengerError } from './messenger-client';

const settings = {
  pageAccessToken: 'page-token',
  pageId: '555',
  verifyToken: 'v',
  appSecret: 's',
  apiVersion: 'v21.0',
  graphUrl: 'https://graph.example',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('GraphMessengerClient', () => {
  let calls: { url: string; init: RequestInit }[];
  let answer: (url: string) => Response;
  let client: GraphMessengerClient;
  const original = global.fetch;
  const header = (init: RequestInit, name: string) =>
    (init.headers as Record<string, string>)?.[name];

  beforeEach(() => {
    calls = [];
    answer = () => json({});
    global.fetch = jest.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(answer(url));
    }) as never;
    client = new GraphMessengerClient({ messenger: settings } as never);
  });
  afterEach(() => {
    global.fetch = original;
  });

  it('is set up only with the Page token, the Page, the verify token and the secret', () => {
    expect(client.isConfigured()).toBe(true);
    for (const missing of [
      'pageAccessToken',
      'pageId',
      'verifyToken',
      'appSecret',
    ]) {
      const without = new GraphMessengerClient({
        messenger: { ...settings, [missing]: undefined },
      } as never);
      expect(without.isConfigured()).toBe(false);
    }
  });

  it('asks Meta for the Page with its token, and gives the address that opens a conversation', async () => {
    answer = () =>
      json({ id: '555', name: 'iVerify Tipline', username: 'iverify' });
    await expect(client.page()).resolves.toEqual({
      id: '555',
      name: 'iVerify Tipline',
      entryPoint: 'https://m.me/iverify',
    });
    expect(calls[0].url).toBe(
      'https://graph.example/v21.0/me?fields=id,name,username',
    );
    expect(header(calls[0].init, 'Authorization')).toBe('Bearer page-token');
  });

  it('uses the Page ID in the address when the Page has no short name', async () => {
    answer = () => json({ id: '555', name: 'iVerify Tipline' });
    await expect(client.page()).resolves.toMatchObject({
      entryPoint: 'https://m.me/555',
    });
  });

  it('refuses a token that belongs to another Page than the one that is set', async () => {
    answer = () => json({ id: '999', name: 'Other' });
    await expect(client.page()).rejects.toThrow(/belongs to the Page 999/);
  });

  it('reads what the app is subscribed to on the Page, and says nothing when Meta will not tell', async () => {
    answer = () =>
      json({
        data: [{ subscribed_fields: ['messages', 'messaging_postbacks'] }],
      });
    await expect(client.subscribedFields()).resolves.toEqual([
      'messages',
      'messaging_postbacks',
    ]);
    expect(calls[0].url).toBe(
      'https://graph.example/v21.0/555/subscribed_apps',
    );
    answer = () => json({ error: { message: 'no' } }, 403);
    await expect(client.subscribedFields()).resolves.toBeNull();
  });

  it('sends a text as an answer to the person', async () => {
    await client.sendText('7001', 'Thank you');
    expect(calls[0].url).toBe('https://graph.example/v21.0/me/messages');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      recipient: { id: '7001' },
      messaging_type: 'RESPONSE',
      message: { text: 'Thank you' },
    });
  });

  it('cuts a text that is too long for Messenger', async () => {
    await client.sendText('7001', 'x'.repeat(2500));
    const sent = JSON.parse(calls[0].init.body as string);
    expect(sent.message.text).toHaveLength(2000);
  });

  it('sends the menu as quick replies with titles Messenger accepts, carrying the option id', async () => {
    await client.sendMenu('7001', 'Choose', 'Options', [
      { id: 'm1', title: 'Submit a claim' },
      { id: 'm2', title: 'A title that is far too long for a button' },
    ]);
    const sent = JSON.parse(calls[0].init.body as string);
    expect(sent.message.text).toBe('Choose');
    expect(sent.message.quick_replies).toEqual([
      { content_type: 'text', title: 'Submit a claim', payload: 'm1' },
      {
        content_type: 'text',
        title: 'A title that is far…',
        payload: 'm2',
      },
    ]);
    expect(sent.message.quick_replies[1].title).toHaveLength(20);
  });

  it('offers at most the 13 quick replies Messenger allows', async () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({
      id: `m${i}`,
      title: `Option ${i}`,
    }));
    await client.sendMenu('7001', 'Choose', 'Options', rows);
    const sent = JSON.parse(calls[0].init.body as string);
    expect(sent.message.quick_replies).toHaveLength(13);
  });

  it('fetches a file from its address without sending the Page token', async () => {
    answer = () =>
      new Response(Buffer.from('jpeg'), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      });
    const file = await client.download('https://cdn.example/a.jpg');
    expect(file.mimeType).toBe('image/jpeg');
    expect(file.data.toString()).toBe('jpeg');
    expect(header(calls[0].init, 'Authorization')).toBeUndefined();
  });

  it('says why Messenger refused, with its own words', async () => {
    answer = () =>
      json({ error: { message: 'Error validating access token' } }, 400);
    await expect(client.sendText('7001', 'hi')).rejects.toEqual(
      expect.objectContaining({
        name: 'MessengerError',
        message: 'Error validating access token',
        status: 400,
      }),
    );
    await expect(client.sendText('7001', 'hi')).rejects.toBeInstanceOf(
      MessengerError,
    );
  });

  it('says so when Messenger cannot be reached', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('offline'))) as never;
    await expect(client.sendText('7001', 'hi')).rejects.toThrow(
      /could not be reached: offline/,
    );
  });
});
