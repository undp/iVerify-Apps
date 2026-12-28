import { Readable } from 'node:stream';
import { S3Service } from './s3.service';

describe('S3Service.addressOf', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  const address = () => new S3Service().addressOf('media', 'triage/a.jpg');

  it('is the bucket address when nothing is set, as before', () => {
    delete process.env.S3_PUBLIC_BASE_URL;
    delete process.env.S3_ENDPOINT;
    expect(address()).toBe('https://media.s3.amazonaws.com/triage/a.jpg');
  });

  it('follows a compatible server, with the bucket in the path', () => {
    delete process.env.S3_PUBLIC_BASE_URL;
    process.env.S3_ENDPOINT = 'http://localhost:9090/';
    expect(address()).toBe('http://localhost:9090/media/triage/a.jpg');
  });

  it('prefers the public address when one is set', () => {
    process.env.S3_ENDPOINT = 'http://localhost:9090';
    process.env.S3_PUBLIC_BASE_URL = 'https://cdn.example.org/';
    expect(address()).toBe('https://cdn.example.org/triage/a.jpg');
  });
});

describe('S3Service.uploadFile', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  const sentAcl = async (options?: { acl?: string | null }) => {
    const service = new S3Service();
    const send = jest.fn().mockResolvedValue({});
    (service as unknown as { s3Client: { send: jest.Mock } }).s3Client = {
      send,
    };
    await service.uploadFile(
      'media',
      Buffer.from('x'),
      'image/png',
      'a.png',
      options,
    );
    return send.mock.calls[0][0].input.ACL;
  };

  it('puts the ACL of the deployment, public-read when none is set', async () => {
    delete process.env.S3_OBJECT_ACL;
    await expect(sentAcl()).resolves.toBe('public-read');
    process.env.S3_OBJECT_ACL = 'bucket-owner-full-control';
    await expect(sentAcl()).resolves.toBe('bucket-owner-full-control');
  });

  it('puts no ACL at all when the file must stay private', async () => {
    delete process.env.S3_OBJECT_ACL;
    await expect(sentAcl({ acl: null })).resolves.toBeUndefined();
  });

  it('puts a file that comes as a stream with its size, so it need not be kept whole in memory', async () => {
    const service = new S3Service();
    const send = jest.fn().mockResolvedValue({});
    (service as unknown as { s3Client: { send: jest.Mock } }).s3Client = {
      send,
    };
    const stream = Readable.from([Buffer.from('abc')]);
    await service.uploadFile('media', stream, 'video/mp4', 'a.mp4', {
      contentLength: 3,
    });
    const input = send.mock.calls[0][0].input;
    expect(input.Body).toBe(stream);
    expect(input.ContentLength).toBe(3);
    expect(input.ContentType).toBe('video/mp4');
  });
});
