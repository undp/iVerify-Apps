import { solidPng } from './image-info';
import {
  isPrivateAddress,
  RemoteImageError,
  RemoteImageFetcher,
} from './remote-image';

class TestFetcher extends RemoteImageFetcher {
  hosts: Record<string, string[]> = {
    'images.example.org': ['93.184.216.34'],
  };
  protected override async addressesOf(host: string): Promise<string[]> {
    if (!this.hosts[host]) throw new Error('ENOTFOUND');
    return this.hosts[host];
  }
}

const fetcher = (allowPrivate = false) =>
  new TestFetcher({
    get: () => ({ allowPrivateImageHosts: allowPrivate }),
  } as never);

const picture = solidPng(120, 80, [10, 20, 30]);
const answer = (body: Uint8Array | string, init: ResponseInit = {}) =>
  new Response(body as ConstructorParameters<typeof Response>[0], init);

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '0.0.0.0',
    '100.64.0.1',
    '::1',
    '::',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    // an IPv4 address written inside an IPv6 one in hexadecimal, which is how a web address gives it back
    '::ffff:7f00:1',
    '::ffff:a9fe:a9fe',
    '::ffff:0a00:0001',
    '0:0:0:0:0:ffff:7f00:1',
    '::127.0.0.1',
    '::7f00:1',
    '64:ff9b::7f00:1',
    '::ffff:0:7f00:1',
    '::ffff:0:a9fe:a9fe',
    '64:ff9b:1::1',
    '64:ff9b::a9fe:a9fe',
    '2002:7f00:1::',
    '2002:a9fe:a9fe::1',
    'fec0::1',
    'ff02::1',
    '100::1',
    'fe80::1%eth0',
    'not an address',
  ])('%s is inside a network', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each([
    '93.184.216.34',
    '8.8.8.8',
    '172.32.0.1',
    '2606:4700::1111',
    '::ffff:5db8:d822', // 93.184.216.34
    '64:ff9b::5db8:d822',
    '2002:5db8:d822::1',
    '2001:db8::1',
  ])('%s is public', (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });
});

describe('RemoteImageFetcher', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  const fails = (address: string, allowPrivate = false) =>
    fetcher(allowPrivate)
      .fetch(address)
      .then(
        () => null,
        (error: RemoteImageError) => error.message,
      );

  it('fetches a picture and says what it is', async () => {
    fetchMock.mockImplementation(async () => answer(picture));
    const result = await fetcher().fetch('https://images.example.org/a.png');
    expect(result.info).toEqual({
      mimeType: 'image/png',
      width: 120,
      height: 80,
    });
    expect(result.data.equals(picture)).toBe(true);
  });

  it('goes by what the bytes are, not by what the server says they are', async () => {
    fetchMock.mockImplementation(async () =>
      answer(picture, { headers: { 'content-type': 'text/html' } }),
    );
    const result = await fetcher().fetch('https://images.example.org/a');
    expect(result.info.mimeType).toBe('image/png');
  });

  it.each([
    ['not an address', 'is not a web address'],
    ['ftp://images.example.org/a.png', 'is not an http or https address'],
    ['file:///etc/passwd', 'is not an http or https address'],
  ])('refuses %s without asking anyone', async (address, reason) => {
    expect(await fails(address)).toBe(reason);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    'http://127.0.0.1/a.png',
    'http://localhost/a.png',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/a.png',
    'http://192.168.0.5/a.png',
    // web addresses turn ::ffff:127.0.0.1 into ::ffff:7f00:1, which used to pass as public
    'http://[::ffff:127.0.0.1]/a.png',
    'http://[::ffff:169.254.169.254]/latest/meta-data/',
    'http://[::ffff:7f00:1]:4040/a.png',
    'http://[64:ff9b::a9fe:a9fe]/latest/meta-data/',
    'http://[2002:7f00:1::]/a.png',
  ])('refuses an address inside the network: %s', async (address) => {
    const f = fetcher();
    f.hosts['localhost'] = ['127.0.0.1'];
    expect(
      await f.fetch(address).catch((error: RemoteImageError) => error.message),
    ).toMatch(/private network/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a name that points inside the network', async () => {
    const f = fetcher();
    f.hosts['sneaky.example.org'] = ['93.184.216.34', '10.0.0.8'];
    expect(
      await f
        .fetch('https://sneaky.example.org/a.png')
        .catch((error: RemoteImageError) => error.message),
    ).toMatch(/private network/);
  });

  it('allows them when the settings say so (for trying things locally)', async () => {
    fetchMock.mockImplementation(async () => answer(picture));
    await expect(
      fetcher(true).fetch('http://127.0.0.1:4040/img/ok-1.png'),
    ).resolves.toBeDefined();
  });

  it('says when the host does not exist', async () => {
    expect(await fails('https://nowhere.example.org/a.png')).toBe(
      'host nowhere.example.org was not found',
    );
  });

  it('follows a redirect, and checks where it leads', async () => {
    fetchMock
      .mockImplementationOnce(async () =>
        answer('', {
          status: 302,
          headers: { location: 'https://images.example.org/real.png' },
        }),
      )
      .mockImplementationOnce(async () => answer(picture));
    await expect(
      fetcher().fetch('https://images.example.org/a.png'),
    ).resolves.toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock.mockImplementationOnce(async () =>
      answer('', {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      }),
    );
    expect(await fails('https://images.example.org/a.png')).toMatch(
      /private network/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up on a redirect that never ends', async () => {
    fetchMock.mockImplementation(async () =>
      answer('', {
        status: 301,
        headers: { location: 'https://images.example.org/again.png' },
      }),
    );
    expect(await fails('https://images.example.org/a.png')).toBe(
      'redirects too many times',
    );
  });

  it('says what the other site answered when it is not a picture', async () => {
    fetchMock.mockImplementation(async () => answer('nope', { status: 404 }));
    expect(await fails('https://images.example.org/a.png')).toBe(
      'answered 404',
    );
  });

  it('refuses something that is not a PNG, JPEG or WebP picture', async () => {
    fetchMock.mockImplementation(async () =>
      answer('<html>Sign in to see this</html>'),
    );
    expect(await fails('https://images.example.org/a.png')).toBe(
      'is not a PNG, JPEG or WebP picture',
    );
  });

  it('refuses a picture that is too large, by what the server declares and by what it sends', async () => {
    fetchMock.mockImplementationOnce(async () =>
      answer(picture, {
        headers: { 'content-length': String(6 * 1024 * 1024) },
      }),
    );
    expect(await fails('https://images.example.org/a.png')).toBe(
      'is larger than 5 MB',
    );

    fetchMock.mockImplementationOnce(async () =>
      answer(new Uint8Array(5 * 1024 * 1024 + 10)),
    );
    expect(await fails('https://images.example.org/b.png')).toBe(
      'is larger than 5 MB',
    );
  });

  it('refuses a picture that is too large in pixels', async () => {
    fetchMock.mockImplementation(async () =>
      answer(solidPng(7000, 10, [1, 2, 3])),
    );
    expect(await fails('https://images.example.org/a.png')).toMatch(
      /more than 6000 pixels/,
    );
  });

  it('says when the other site cannot be reached', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new TypeError('fetch failed'), {
        cause: new Error('connect ECONNREFUSED'),
      }),
    );
    expect(await fails('https://images.example.org/a.png')).toBe(
      'could not be reached (connect ECONNREFUSED)',
    );
  });

  it('says when it takes too long', async () => {
    const timeout = new Error('timed out');
    timeout.name = 'TimeoutError';
    fetchMock.mockRejectedValue(timeout);
    expect(await fails('https://images.example.org/a.png')).toBe(
      'no answer within 20 seconds',
    );
  });
});
