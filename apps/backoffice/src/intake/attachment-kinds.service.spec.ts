import {
  AttachmentKindsService,
  kindFromAddress,
  kindOfMime,
} from './attachment-kinds.service';

describe('What a stored file is', () => {
  it.each([
    ['audio/ogg; codecs=opus', 'audio'],
    ['AUDIO/MPEG', 'audio'],
    ['image/jpeg', 'image'],
    ['image/webp', 'image'],
    ['video/mp4', 'video'],
    ['application/pdf', 'document'],
    ['text/plain', 'document'],
    [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'document',
    ],
    ['application/octet-stream', 'file'],
    ['application/zip', 'file'],
  ] as const)('%s is %s', (mimeType, kind) => {
    expect(kindOfMime(mimeType)).toBe(kind);
  });
});

describe('What an address says', () => {
  it.each([
    ['/tipline/media/wamid.1?kind=audio', 'audio'],
    ['/tipline/media/wamid.1?kind=sticker', 'image'],
    ['/tipline/media/wamid.1?kind=document', 'document'],
    ['https://files.example.org/up/photo.PNG?x=1', 'image'],
    ['https://files.example.org/up/voice.opus', 'audio'],
    ['https://files.example.org/up/clip.mp4', 'video'],
    ['https://files.example.org/up/report.pdf', 'document'],
  ] as const)('%s is %s', (address, kind) => {
    expect(kindFromAddress(address)).toBe(kind);
  });

  it('does not guess when it says nothing', () => {
    expect(kindFromAddress('/tipline/media/wamid.1')).toBeNull();
    expect(kindFromAddress('/tipline/media/wamid.1?kind=hologram')).toBeNull();
    expect(kindFromAddress('https://example.org/thing')).toBeNull();
  });
});

describe('AttachmentKindsService', () => {
  const storage = {
    isConfigured: jest.fn(() => true),
    mimeType: jest.fn(),
  };
  const service = () => new AttachmentKindsService(storage as never);

  beforeEach(() => {
    jest.clearAllMocks();
    storage.isConfigured.mockReturnValue(true);
  });

  it('takes the kind from the address when it says, without asking the bucket', async () => {
    const kinds = await service().of([
      '/tipline/media/wamid.1?kind=audio',
      'https://files.example.org/a.png',
    ]);
    expect(kinds).toEqual(['audio', 'image']);
    expect(storage.mimeType).not.toHaveBeenCalled();
  });

  it('asks the bucket for a tipline file kept before the address said, and remembers the answer', async () => {
    storage.mimeType.mockResolvedValue('audio/ogg; codecs=opus');
    const kinds = service();
    const address = '/tipline/media/wamid.HBgL%3D';
    await expect(kinds.of([address])).resolves.toEqual(['audio']);
    await expect(kinds.of([address])).resolves.toEqual(['audio']);
    // looked up by the message id as the files are named in the bucket, and only once
    expect(storage.mimeType).toHaveBeenCalledTimes(1);
    expect(storage.mimeType).toHaveBeenCalledWith('tipline/wamid.HBgL=');
  });

  it('keeps the order of the attachments', async () => {
    storage.mimeType.mockResolvedValueOnce('image/jpeg');
    await expect(
      service().of([
        '/tipline/media/wamid.a?kind=video',
        '/tipline/media/wamid.b',
        'https://example.org/thing',
      ]),
    ).resolves.toEqual(['video', 'image', 'file']);
  });

  it('says just a file when nothing can tell, and does not remember a file that is not there yet', async () => {
    storage.mimeType.mockResolvedValue(null);
    const kinds = service();
    await expect(kinds.of(['/tipline/media/wamid.x'])).resolves.toEqual([
      'file',
    ]);
    storage.mimeType.mockResolvedValue('image/png');
    await expect(kinds.of(['/tipline/media/wamid.x'])).resolves.toEqual([
      'image',
    ]);
  });

  it('does not stop a list when the bucket cannot be reached, and tries again next time', async () => {
    storage.mimeType.mockRejectedValueOnce(new Error('timeout'));
    const kinds = service();
    await expect(kinds.of(['/tipline/media/wamid.y'])).resolves.toEqual([
      'file',
    ]);
    storage.mimeType.mockResolvedValue('video/mp4');
    await expect(kinds.of(['/tipline/media/wamid.y'])).resolves.toEqual([
      'video',
    ]);
  });

  it('says just a file when no bucket is set up', async () => {
    storage.isConfigured.mockReturnValue(false);
    await expect(service().of(['/tipline/media/wamid.z'])).resolves.toEqual([
      'file',
    ]);
    expect(storage.mimeType).not.toHaveBeenCalled();
  });
});
