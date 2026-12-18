import { BadRequestException } from '@nestjs/common';
import { fileFingerprint, IntakeValidationError } from '@iverify/backoffice-db';
import { of } from 'rxjs';
import { AppService } from './app.service';

describe('Triage AppService', () => {
  const unitedwaveClient = {
    getPostsCount: jest.fn(),
    getPosts: jest.fn(),
    formatDate: jest.fn((date: Date) => `formatted ${date.toISOString()}`),
  };
  const intakes = { receive: jest.fn(), latestReceivedAt: jest.fn() };
  const backoffice = { intakes };
  const s3 = { uploadFile: jest.fn() };

  const buildService = (config: Record<string, unknown>) =>
    new AppService(
      unitedwaveClient as any,
      config as any,
      backoffice as any,
      s3 as any,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    intakes.receive.mockResolvedValue({
      intake: { id: 'i1', intakeId: 'INTAKE-2026-0001', state: 'new' },
      created: true,
    });
    s3.uploadFile.mockImplementation(
      async (_b, _buf, _type, key) => `https://files.example.org/${key}`,
    );
  });

  it('skips the radio import when the feature is switched off', async () => {
    const result = await buildService({
      enableRadioMessages: 'false',
    }).pullRadioMessages();

    expect(result).toBeUndefined();
    expect(unitedwaveClient.getPostsCount).not.toHaveBeenCalled();
  });

  describe('writing to the back office', () => {
    const config = {
      enableRadioMessages: 'true',
      submissionsBucket: 'media-bucket',
      submissionsKeyPrefix: 'cv/',
    };

    it('sends a tip from the website as an intake', async () => {
      const result = await buildService(config).createItemFromWp(
        ' https://example.org/post ',
        ' Is this true? ',
        undefined,
        'sender@example.org',
      );

      expect(result).toEqual({
        id: 'i1',
        intakeId: 'INTAKE-2026-0001',
        state: 'new',
        created: true,
      });
      expect(intakes.receive).toHaveBeenCalledWith({
        channel: 'website',
        url: 'https://example.org/post',
        content: 'Is this true?',
        email: 'sender@example.org',
        attachmentUrls: undefined,
        attachmentHashes: undefined,
      });
    });

    it('keeps the files in the bucket and sends their addresses', async () => {
      await buildService(config).createItemFromWp(undefined, 'See the video', [
        {
          originalname: 'my clip (1).mp4',
          buffer: Buffer.from('x'),
          mimetype: 'video/mp4',
        },
        {
          originalname: 'photo.jpg',
          buffer: Buffer.from('y'),
          mimetype: 'image/jpeg',
        },
      ]);

      expect(s3.uploadFile).toHaveBeenCalledTimes(2);
      const [bucket, , type, key] = s3.uploadFile.mock.calls[0];
      expect(bucket).toBe('media-bucket');
      expect(type).toBe('video/mp4');
      expect(key).toMatch(/^cv\/triage\/[0-9a-f-]{36}-myclip_1_.mp4$/);
      const sent = intakes.receive.mock.calls[0][0];
      expect(sent.url).toBeUndefined();
      expect(sent.attachmentUrls).toHaveLength(2);
      expect(sent.attachmentUrls[1]).toMatch(
        /^https:\/\/files\.example\.org\/cv\/triage\/.*-photo\.jpg$/,
      );
      // the fingerprint of each file, in the same order
      expect(sent.attachmentHashes).toEqual([
        fileFingerprint(Buffer.from('x')),
        fileFingerprint(Buffer.from('y')),
      ]);
    });

    it('does not make an intake when a file could not be kept', async () => {
      s3.uploadFile.mockRejectedValue(new Error('Access denied'));
      await expect(
        buildService(config).createItemFromWp(undefined, 'x', [
          {
            originalname: 'a.jpg',
            buffer: Buffer.from('x'),
            mimetype: 'image/jpeg',
          },
        ]),
      ).rejects.toThrow('Access denied');
      expect(intakes.receive).not.toHaveBeenCalled();
    });

    it('accepts common MIME aliases and uploads with attachment disposition', async () => {
      await buildService(config).createItemFromWp(undefined, 'Voice note', [
        {
          originalname: 'note.m4a',
          buffer: Buffer.from('audio-bytes'),
          mimetype: 'audio/x-m4a',
        },
        {
          originalname: 'pic.jpg',
          buffer: Buffer.from('jpg-bytes'),
          mimetype: 'image/jpg',
        },
        {
          originalname: 'doc.pdf',
          buffer: Buffer.from('%PDF-1.7\nbody'),
          mimetype: 'application/pdf',
        },
      ]);

      expect(s3.uploadFile).toHaveBeenCalledTimes(3);
      expect(s3.uploadFile.mock.calls[0][2]).toBe('audio/mp4');
      expect(s3.uploadFile.mock.calls[0][4]).toEqual({
        contentDisposition: 'attachment',
      });
      expect(s3.uploadFile.mock.calls[1][2]).toBe('image/jpeg');
      expect(s3.uploadFile.mock.calls[2][2]).toBe('application/pdf');
    });

    it('rejects unsupported MIME types, oversized files, too many files and non-PDF bytes', async () => {
      const svc = buildService(config);
      await expect(
        svc.createItemFromWp(undefined, 'x', [
          {
            originalname: 'xss.html',
            buffer: Buffer.from('<script>alert(1)</script>'),
            mimetype: 'text/html',
          },
        ]),
      ).rejects.toThrow(BadRequestException);
      await expect(
        svc.createItemFromWp(undefined, 'x', [
          {
            originalname: 'icon.svg',
            buffer: Buffer.from('<svg/>'),
            mimetype: 'image/svg+xml',
          },
        ]),
      ).rejects.toThrow(BadRequestException);
      await expect(
        svc.createItemFromWp(
          undefined,
          'x',
          Array.from({ length: 6 }, (_, i) => ({
            originalname: `${i}.jpg`,
            buffer: Buffer.from('a'),
            mimetype: 'image/jpeg',
          })),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        svc.createItemFromWp(undefined, 'x', [
          {
            originalname: 'big.jpg',
            buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
            mimetype: 'image/jpeg',
          },
        ]),
      ).rejects.toThrow(BadRequestException);
      await expect(
        svc.createItemFromWp(undefined, 'x', [
          {
            originalname: 'fake.pdf',
            buffer: Buffer.from('not a pdf'),
            mimetype: 'application/pdf',
          },
        ]),
      ).rejects.toThrow(BadRequestException);
      expect(s3.uploadFile).not.toHaveBeenCalled();
    });

    it('handles radio posts with missing filters without crashing', async () => {
      intakes.latestReceivedAt.mockResolvedValue(null);
      unitedwaveClient.getPostsCount.mockReturnValue(of(1));
      unitedwaveClient.getPosts.mockResolvedValue([
        {
          clip_url: 'https://radio.example.org/c.mp3',
          source_text: 'No filters field',
          date_reported: '2026-10-02 09:30:00',
          filters: undefined,
        },
      ]);
      const created = await buildService(config).pullRadioMessages();
      expect(created).toBe(1);
    });

    it('answers 400 with the reason when the submission cannot be recorded', async () => {
      intakes.receive.mockRejectedValue(
        new IntakeValidationError('The url must be a web address'),
      );
      await expect(
        buildService(config).createItemFromWp('not a link', undefined),
      ).rejects.toEqual(
        new BadRequestException('The url must be a web address'),
      );
    });

    it('goes on with the radio from the time of the newest radio intake', async () => {
      intakes.latestReceivedAt.mockResolvedValue(
        new Date('2026-10-01T08:00:00Z'),
      );
      unitedwaveClient.getPostsCount.mockReturnValue(of(1));
      unitedwaveClient.getPosts.mockResolvedValue([
        {
          clip_url: 'https://radio.example.org/clip.mp3',
          clip_name: 'clip',
          source_text: 'A claim on the radio',
          keywords: 'flood',
          date_reported: '2026-10-02 09:30:00',
          filters: 'Désinfo - Politique',
        },
      ]);

      const created = await buildService(config).pullRadioMessages();

      expect(created).toBe(1);
      expect(intakes.latestReceivedAt).toHaveBeenCalledWith('radio');
      expect(unitedwaveClient.getPostsCount).toHaveBeenCalledWith(
        'formatted 2026-10-01T08:00:00.000Z',
      );
      const sent = intakes.receive.mock.calls[0][0];
      expect(sent).toMatchObject({
        channel: 'radio',
        url: 'https://radio.example.org/clip.mp3',
        title: 'radio - flood - 2026-10-02 09:30:00',
        content: 'A claim on the radio',
      });
      expect(sent.externalReference).toMatch(/^radio:[0-9a-f]{40}$/);
      expect(sent.receivedAt).toBeInstanceOf(Date);
    });

    it('starts from the beginning when the back office has no radio intake yet', async () => {
      intakes.latestReceivedAt.mockResolvedValue(null);
      unitedwaveClient.getPostsCount.mockReturnValue(of(0));
      await buildService(config).pullRadioMessages();
      expect(unitedwaveClient.getPostsCount).toHaveBeenCalledWith(undefined);
    });

    it('gives the same reference to the same post, so a repeat makes no second intake', async () => {
      intakes.latestReceivedAt.mockResolvedValue(null);
      unitedwaveClient.getPostsCount.mockReturnValue(of(2));
      const post = {
        clip_url: 'u',
        clip_name: 'n',
        source_text: 't',
        date_reported: '2026-10-02 09:30:00',
        filters: '',
      };
      unitedwaveClient.getPosts.mockResolvedValue([post, { ...post }]);
      const created = await buildService(config).pullRadioMessages();
      // the second is a duplicate within the same pull
      expect(created).toBe(1);
      expect(intakes.receive).toHaveBeenCalledTimes(1);
    });

    it('does not stop the import when one post is refused', async () => {
      intakes.latestReceivedAt.mockResolvedValue(null);
      unitedwaveClient.getPostsCount.mockReturnValue(of(2));
      unitedwaveClient.getPosts.mockResolvedValue([
        {
          clip_url: 'a',
          source_text: 'one',
          date_reported: '2026-10-02 09:30:00',
          filters: '',
        },
        {
          clip_url: 'b',
          source_text: 'two',
          date_reported: '2026-10-02 09:31:00',
          filters: '',
        },
      ]);
      intakes.receive
        .mockRejectedValueOnce(new Error('refused'))
        .mockResolvedValueOnce({ created: true });
      const created = await buildService(config).pullRadioMessages();
      expect(created).toBe(1);
      expect(intakes.receive).toHaveBeenCalledTimes(2);
    });

    it('does nothing when it cannot find where it stopped', async () => {
      intakes.latestReceivedAt.mockRejectedValue(new Error('down'));
      await expect(
        buildService(config).pullRadioMessages(),
      ).resolves.toBeUndefined();
      expect(unitedwaveClient.getPostsCount).not.toHaveBeenCalled();
    });
  });
});
