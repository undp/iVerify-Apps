import { fileFingerprint, Intake } from '@iverify/backoffice-db';
import { IntakeFingerprints } from './intake-fingerprints.service';

const intake = (id: string, attachmentUrls: string[]): Intake =>
  ({ id, attachmentUrls, attachmentHashes: [] }) as unknown as Intake;

describe('IntakeFingerprints', () => {
  let batches: Intake[][];
  let saved: { id: string; hashes: string[] }[];
  let storage: { isConfigured: jest.Mock; get: jest.Mock };
  let service: IntakeFingerprints;

  beforeEach(() => {
    batches = [];
    saved = [];
    storage = { isConfigured: jest.fn().mockReturnValue(true), get: jest.fn() };
    // One chain that answers both the search (what still lacks fingerprints) and each update
    let hashes: string[] = [];
    let id = '';
    const chain: Record<string, jest.Mock> = {};
    for (const name of [
      'orderBy',
      'addOrderBy',
      'skip',
      'take',
      'update',
      'andWhere',
    ]) {
      chain[name] = jest.fn(() => chain);
    }
    chain.where = jest.fn((_: string, params?: { id: string }) => {
      if (params) id = params.id;
      return chain;
    });
    chain.set = jest.fn((values: { attachmentHashes: string[] }) => {
      hashes = values.attachmentHashes;
      return chain;
    });
    chain.execute = jest.fn(() => {
      saved.push({ id, hashes });
      return Promise.resolve({ affected: 1 });
    });
    chain.getMany = jest.fn(() => Promise.resolve(batches.shift() ?? []));
    service = new IntakeFingerprints(
      { createQueryBuilder: jest.fn(() => chain) } as never,
      storage as never,
    );
  });

  it('does nothing when there is nowhere to read files from', async () => {
    storage.isConfigured.mockReturnValue(false);
    await expect(service.backfill()).resolves.toBe(0);
    expect(storage.get).not.toHaveBeenCalled();
  });

  it("fingerprints the files the tipline kept, with an empty text for those that are gone or are not the tipline's", async () => {
    const photo = Buffer.from('a photo');
    storage.get.mockImplementation((key: string) =>
      Promise.resolve(
        key.endsWith('wamid.1')
          ? { data: photo, mimeType: 'image/jpeg' }
          : null,
      ),
    );
    batches = [
      [
        intake('one', [
          '/tipline/media/wamid.1?kind=image',
          // no longer in storage
          '/tipline/media/wamid.2',
          // a file on the web is not the back office's to read
          'https://files.example.org/a.png',
        ]),
      ],
    ];

    await expect(service.backfill()).resolves.toBe(1);

    expect(saved).toEqual([
      { id: 'one', hashes: [fileFingerprint(photo), '', ''] },
    ]);
    expect(storage.get).toHaveBeenCalledTimes(2);
  });

  it('leaves an intake for the next start when storage fails, and goes on with the others', async () => {
    storage.get.mockImplementation((key: string) =>
      key.endsWith('down')
        ? Promise.reject(new Error('storage is down'))
        : Promise.resolve({ data: Buffer.from('x'), mimeType: 'a/b' }),
    );
    batches = [
      [
        intake('failing', ['/tipline/media/ok', '/tipline/media/down']),
        intake('fine', ['/tipline/media/ok']),
      ],
    ];

    await expect(service.backfill()).resolves.toBe(1);

    // saved with nothing for the failing one: it will be tried again at the next start
    expect(saved.map((row) => row.id)).toEqual(['fine']);
  });

  it('stops when storage keeps failing, instead of trying every old file', async () => {
    storage.get.mockRejectedValue(new Error('storage is down'));
    batches = [
      Array.from({ length: 10 }, (_, i) =>
        intake(`i${i}`, [`/tipline/media/m${i}`]),
      ),
    ];

    await expect(service.backfill()).resolves.toBe(0);

    expect(storage.get).toHaveBeenCalledTimes(3);
    expect(saved).toEqual([]);
  });

  it('goes on until nothing is left, and never takes one intake twice', async () => {
    storage.get.mockResolvedValue({ data: Buffer.from('x'), mimeType: 'a/b' });
    const again = intake('again', ['/tipline/media/m1']);
    batches = [
      [intake('first', ['/tipline/media/m0']), again],
      // the search finds one that was already done: it must not be done twice
      [again, intake('last', ['/tipline/media/m2'])],
    ];

    await expect(service.backfill()).resolves.toBe(3);

    expect(saved.map((row) => row.id)).toEqual(['first', 'again', 'last']);
  });
});
