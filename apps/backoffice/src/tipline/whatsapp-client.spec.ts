import { GraphWhatsAppClient, WhatsAppError } from './whatsapp-client';

const settings = {
  accessToken: 'token-1',
  phoneNumberId: '1055',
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

describe('GraphWhatsAppClient', () => {
  let calls: { url: string; init: RequestInit }[];
  let answer: (url: string) => Response;
  let client: GraphWhatsAppClient;
  const original = global.fetch;

  beforeEach(() => {
    calls = [];
    answer = () => json({});
    global.fetch = jest.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(answer(url));
    }) as never;
    client = new GraphWhatsAppClient({
      get: () => ({ whatsapp: settings }),
    } as never);
  });
  afterEach(() => {
    global.fetch = original;
  });

  it('is set up only with the token, the number, the verify token and the secret', () => {
    expect(client.isConfigured()).toBe(true);
    const missing = new GraphWhatsAppClient({
      get: () => ({ whatsapp: { ...settings, appSecret: undefined } }),
    } as never);
    expect(missing.isConfigured()).toBe(false);
  });

  it('asks Meta for the number, with the token', async () => {
    answer = () =>
      json({ display_phone_number: '+232 30', verified_name: 'iVerify' });
    await expect(client.account()).resolves.toEqual({
      displayPhoneNumber: '+232 30',
      verifiedName: 'iVerify',
    });
    expect(calls[0].url).toBe(
      'https://graph.example/v21.0/1055?fields=display_phone_number,verified_name',
    );
    expect(
      (calls[0].init.headers as Record<string, string>).Authorization,
    ).toBe('Bearer token-1');
  });

  it('sends a text to a person', async () => {
    await client.sendText('2323', 'Hello');
    expect(calls[0].url).toBe('https://graph.example/v21.0/1055/messages');
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({
      messaging_product: 'whatsapp',
      to: '2323',
      type: 'text',
      text: { body: 'Hello' },
    });
  });

  it('sends a menu as a list, with titles cut to what WhatsApp allows', async () => {
    await client.sendMenu('2323', 'Choose', 'A very long button label here', [
      { id: 'm1', title: 'A title that is far too long for a row' },
    ]);
    const body = JSON.parse(calls[0].init.body as string);
    expect(body.type).toBe('interactive');
    expect(body.interactive.action.button.length).toBeLessThanOrEqual(20);
    expect(
      body.interactive.action.sections[0].rows[0].title.length,
    ).toBeLessThanOrEqual(24);
    expect(body.interactive.action.sections[0].rows[0].id).toBe('m1');
  });

  it('says why when Meta refuses', async () => {
    answer = () =>
      json({ error: { message: 'Invalid OAuth access token' } }, 401);
    await expect(client.sendText('2323', 'Hi')).rejects.toMatchObject({
      name: 'WhatsAppError',
      message: 'Invalid OAuth access token',
      status: 401,
    });
  });

  it('says so when Meta cannot be reached', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('timeout'))) as never;
    await expect(client.account()).rejects.toBeInstanceOf(WhatsAppError);
  });

  it('downloads a file in two steps: its address, then the file with the token', async () => {
    answer = (url) =>
      url.endsWith('/media-1')
        ? json({ url: 'https://cdn.example/file', mime_type: 'image/jpeg' })
        : new Response(Buffer.from('bytes'), { status: 200 });
    const file = await client.downloadMedia('media-1');
    expect(file.mimeType).toBe('image/jpeg');
    expect(file.data).toEqual(Buffer.from('bytes'));
    expect(calls.map((call) => call.url)).toEqual([
      'https://graph.example/v21.0/media-1',
      'https://cdn.example/file',
    ]);
    expect(
      (calls[1].init.headers as Record<string, string>).Authorization,
    ).toBe('Bearer token-1');
  });
});
