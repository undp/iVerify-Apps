import { of } from 'rxjs';
import { AppService } from './app.service';

describe('Triage AppService', () => {
  const unitedwaveClient = {
    getPostsCount: jest.fn(),
    getPosts: jest.fn(),
    formatDate: jest.fn((date: Date) => `formatted ${date.toISOString()}`),
  };
  const checkClient = {
    getLatestMeedanReport: jest.fn(),
    createItemFromWp: jest.fn(),
    createItemFromRadio: jest.fn(),
  };
  const translate = { get: jest.fn() };
  const backoffice = { submit: jest.fn(), latestReceivedAt: jest.fn() };
  const s3 = { uploadFile: jest.fn() };

  const buildService = (config: Record<string, unknown>) =>
    new AppService(
      unitedwaveClient as any,
      checkClient as any,
      config as any,
      translate as any,
      backoffice as any,
      s3 as any,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    backoffice.submit.mockResolvedValue({
      intakeId: 'INTAKE-2026-0001',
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
    expect(checkClient.getLatestMeedanReport).not.toHaveBeenCalled();
    expect(unitedwaveClient.getPostsCount).not.toHaveBeenCalled();
  });

  describe('with the back office as the target', () => {
    const config = {
      intakeTarget: 'backoffice',
      enableRadioMessages: 'true',
      submissionsBucket: 'media-bucket',
      submissionsKeyPrefix: 'cv/',
    };

    it('sends a tip from the website as an intake, and never to Meedan Check', async () => {
      const result = await buildService(config).createItemFromWp(
        ' https://example.org/post ',
        ' Is this true? ',
        undefined,
        'sender@example.org',
      );

      expect(result).toMatchObject({ intakeId: 'INTAKE-2026-0001' });
      expect(backoffice.submit).toHaveBeenCalledWith({
        channel: 'website',
        url: 'https://example.org/post',
        content: 'Is this true?',
        email: 'sender@example.org',
        attachmentUrls: undefined,
      });
      expect(checkClient.createItemFromWp).not.toHaveBeenCalled();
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
      const sent = backoffice.submit.mock.calls[0][0];
      expect(sent.url).toBeUndefined();
      expect(sent.attachmentUrls).toHaveLength(2);
      expect(sent.attachmentUrls[1]).toMatch(
        /^https:\/\/files\.example\.org\/cv\/triage\/.*-photo\.jpg$/,
      );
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
      expect(backoffice.submit).not.toHaveBeenCalled();
    });

    it('goes on with the radio from the time of the newest radio intake', async () => {
      backoffice.latestReceivedAt.mockResolvedValue(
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
      expect(backoffice.latestReceivedAt).toHaveBeenCalledWith('radio');
      expect(unitedwaveClient.getPostsCount).toHaveBeenCalledWith(
        'formatted 2026-10-01T08:00:00.000Z',
      );
      const sent = backoffice.submit.mock.calls[0][0];
      expect(sent).toMatchObject({
        channel: 'radio',
        url: 'https://radio.example.org/clip.mp3',
        title: 'radio - flood - 2026-10-02 09:30:00',
        content: 'A claim on the radio',
      });
      expect(sent.externalReference).toMatch(/^radio:[0-9a-f]{40}$/);
      expect(new Date(sent.receivedAt).getTime()).not.toBeNaN();
      expect(checkClient.createItemFromRadio).not.toHaveBeenCalled();
      expect(checkClient.getLatestMeedanReport).not.toHaveBeenCalled();
    });

    it('starts from the beginning when the back office has no radio intake yet', async () => {
      backoffice.latestReceivedAt.mockResolvedValue(null);
      unitedwaveClient.getPostsCount.mockReturnValue(of(0));
      await buildService(config).pullRadioMessages();
      expect(unitedwaveClient.getPostsCount).toHaveBeenCalledWith(undefined);
    });

    it('gives the same reference to the same post, so a repeat makes no second intake', async () => {
      backoffice.latestReceivedAt.mockResolvedValue(null);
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
      expect(backoffice.submit).toHaveBeenCalledTimes(1);
    });

    it('does not stop the import when one post is refused', async () => {
      backoffice.latestReceivedAt.mockResolvedValue(null);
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
      backoffice.submit
        .mockRejectedValueOnce(new Error('refused'))
        .mockResolvedValueOnce({ created: true });
      const created = await buildService(config).pullRadioMessages();
      expect(created).toBe(1);
      expect(backoffice.submit).toHaveBeenCalledTimes(2);
    });

    it('does nothing when it cannot find where it stopped', async () => {
      backoffice.latestReceivedAt.mockRejectedValue(new Error('down'));
      await expect(
        buildService(config).pullRadioMessages(),
      ).resolves.toBeUndefined();
      expect(unitedwaveClient.getPostsCount).not.toHaveBeenCalled();
    });
  });

  describe('with Meedan Check as the target', () => {
    it('still sends tips there, and not to the back office', async () => {
      checkClient.createItemFromWp.mockReturnValue(of({ data: {} }));
      translate.get.mockReturnValue('message_from_website');
      await buildService({ intakeTarget: 'meedan' }).createItemFromWp(
        'https://example.org',
        'x',
      );
      expect(checkClient.createItemFromWp).toHaveBeenCalled();
      expect(backoffice.submit).not.toHaveBeenCalled();
    });
  });
});
