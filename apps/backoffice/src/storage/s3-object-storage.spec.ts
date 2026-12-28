import { StorageError } from './object-storage';
import { S3Like, S3ObjectStorage } from './s3-object-storage';

const settings = {
  bucket: 'media',
  region: 'us-east-1',
  endpoint: undefined,
  forcePathStyle: false,
  keyPrefix: 'cv/',
};

class TestStorage extends S3ObjectStorage {
  readonly send = jest.fn();
  protected override client(): S3Like {
    return { send: this.send };
  }
}

const storage = (overrides: object = {}) =>
  new TestStorage({ get: () => ({ ...settings, ...overrides }) } as never);

const awsError = (status: number, name = 'Error') =>
  Object.assign(new Error(`${name} ${status}`), {
    name,
    $metadata: { httpStatusCode: status },
  });

describe('S3ObjectStorage', () => {
  it('is set up when there is a bucket', () => {
    expect(storage().isConfigured()).toBe(true);
    expect(storage({ bucket: undefined }).isConfigured()).toBe(false);
  });

  it('puts a file in the bucket under the prefixed key, with its type', async () => {
    const s3 = storage();
    s3.send.mockResolvedValue({});
    await s3.put('stories/story-2026-001', Buffer.from('bytes'), 'image/png');
    const command = s3.send.mock.calls[0][0];
    expect(command.input).toEqual({
      Bucket: 'media',
      Key: 'cv/stories/story-2026-001',
      Body: Buffer.from('bytes'),
      ContentType: 'image/png',
    });
  });

  it('reads a file back with its type', async () => {
    const s3 = storage();
    s3.send.mockResolvedValue({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
      ContentType: 'image/jpeg',
    });
    await expect(s3.get('stories/x')).resolves.toEqual({
      data: Buffer.from([1, 2, 3]),
      mimeType: 'image/jpeg',
    });
    expect(s3.send.mock.calls[0][0].input).toEqual({
      Bucket: 'media',
      Key: 'cv/stories/x',
    });
  });

  it.each([
    ['NoSuchKey', 404],
    ['NotFound', 404],
    ['Other', 404],
  ])('gives null for a file that is not there (%s)', async (name, status) => {
    const s3 = storage();
    s3.send.mockRejectedValue(awsError(status, name));
    await expect(s3.get('x')).resolves.toBeNull();
  });

  it('says whether a file exists', async () => {
    const s3 = storage();
    s3.send.mockResolvedValueOnce({});
    await expect(s3.exists('x')).resolves.toBe(true);
    s3.send.mockRejectedValueOnce(awsError(404, 'NotFound'));
    await expect(s3.exists('x')).resolves.toBe(false);
  });

  it('gives the type a file was stored with, without reading it, and null when it is not there', async () => {
    const s3 = storage();
    s3.send.mockResolvedValueOnce({ ContentType: 'audio/ogg; codecs=opus' });
    await expect(s3.mimeType('x')).resolves.toBe('audio/ogg; codecs=opus');
    expect(s3.send.mock.calls[0][0].input.Key).toBe('cv/x');
    // a head request: the file itself is not fetched
    expect(s3.send.mock.calls[0][0].constructor.name).toBe('HeadObjectCommand');
    s3.send.mockResolvedValueOnce({});
    await expect(s3.mimeType('x')).resolves.toBe('application/octet-stream');
    s3.send.mockRejectedValueOnce(awsError(404, 'NotFound'));
    await expect(s3.mimeType('x')).resolves.toBeNull();
  });

  it('deletes a file, and does not mind when there is none', async () => {
    const s3 = storage();
    s3.send.mockResolvedValueOnce({});
    await s3.delete('x');
    expect(s3.send.mock.calls[0][0].input.Key).toBe('cv/x');
    s3.send.mockRejectedValueOnce(awsError(404, 'NoSuchKey'));
    await expect(s3.delete('x')).resolves.toBeUndefined();
  });

  it.each([
    [500, true],
    [503, true],
    [429, true],
    [403, false],
    [400, false],
  ])(
    'a failure with status %p: try again later is %p',
    async (status, retry) => {
      const s3 = storage();
      s3.send.mockRejectedValue(awsError(status));
      const error = await s3
        .put('x', Buffer.from('b'), 'image/png')
        .catch((e) => e);
      expect(error).toBeInstanceOf(StorageError);
      expect(error.retryable).toBe(retry);
      expect(error.missing).toBe(false);
    },
  );

  it('treats no answer at all as something to try again', async () => {
    const s3 = storage();
    s3.send.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const error = await s3.get('x').catch((e) => e);
    expect(error.retryable).toBe(true);
    expect(error.message).toContain('ECONNREFUSED');
  });

  it('refuses to do anything without a bucket, without calling S3', async () => {
    const s3 = storage({ bucket: undefined });
    const error = await s3
      .put('x', Buffer.from('b'), 'image/png')
      .catch((e) => e);
    expect(error).toMatchObject({ retryable: false });
    expect(s3.send).not.toHaveBeenCalled();
  });
});
