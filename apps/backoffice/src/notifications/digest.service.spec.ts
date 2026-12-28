import { DigestService, localTime } from './digest.service';

describe('localTime', () => {
  it('shows the date and the minutes of the clock in the time zone', () => {
    const instant = new Date('2026-10-15T23:30:00Z');
    expect(localTime(instant, 'UTC')).toEqual({
      date: '2026-10-15',
      minutes: 23 * 60 + 30,
    });
    // Colombo is five and a half hours ahead of UTC, so it is already the next morning there
    expect(localTime(instant, 'Asia/Colombo')).toEqual({
      date: '2026-10-16',
      minutes: 5 * 60,
    });
  });

  it('shows midnight as 0, not 24', () => {
    expect(localTime(new Date('2026-10-15T00:00:00Z'), 'UTC').minutes).toBe(0);
  });
});

describe('DigestService', () => {
  const at = (time: string) => new Date(`2026-10-15T${time}:00Z`);
  const item = (title: string) => ({
    title,
    link: `https://site/${title}`,
    thumbnailUrl: null,
    publishedAt: new Date('2026-10-15T01:00:00Z'),
  });

  let claimed: boolean;
  let runs: { createQueryBuilder: jest.Mock; update: jest.Mock };
  let source: {
    isConfigured: jest.Mock;
    subscribers: jest.Mock;
    itemsSince: jest.Mock;
  };
  let mail: { isConfigured: jest.Mock; send: jest.Mock };
  let audit: { record: jest.Mock };
  let digest: DigestService;
  let settings: { time: string; timezone: string; subscribersApiKey?: string };

  beforeEach(() => {
    claimed = true;
    settings = { time: '00:00', timezone: 'UTC', subscribersApiKey: 'key' };
    const insert = {
      values: jest.fn().mockReturnThis(),
      orIgnore: jest.fn().mockReturnThis(),
      returning: jest.fn().mockReturnThis(),
      execute: async () => ({
        raw: claimed ? [{ runDate: '2026-10-15' }] : [],
      }),
    };
    runs = {
      createQueryBuilder: jest.fn().mockReturnValue({
        insert: () => insert,
      }),
      update: jest.fn().mockResolvedValue(undefined),
    };
    source = {
      isConfigured: jest.fn().mockReturnValue(true),
      subscribers: jest
        .fn()
        .mockResolvedValue(['a@example.org', 'b@example.org']),
      itemsSince: jest.fn().mockResolvedValue([item('one'), item('two')]),
    };
    mail = {
      isConfigured: jest.fn().mockReturnValue(true),
      send: jest.fn().mockResolvedValue(undefined),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    digest = new DigestService(
      runs as never,
      source as never,
      mail as never,
      audit as never,
      {
        get: (key: string) =>
          key === 'digest' ? settings : { language: 'en' },
      } as never,
    );
  });

  it('sends the digest once the time has come: one message to the subscribers, hidden from each other', async () => {
    await expect(digest.tick(at('00:05'))).resolves.toBe(true);

    expect(mail.send).toHaveBeenCalledTimes(1);
    const email = mail.send.mock.calls[0][0];
    expect(email.to).toBeUndefined();
    expect(email.bcc).toEqual(['a@example.org', 'b@example.org']);
    expect(email.html).toContain('https://site/one');
    expect(email.html).toContain('https://site/two');
  });

  it('asks the site for the last 24 hours', async () => {
    await digest.tick(at('00:05'));
    expect(source.itemsSince).toHaveBeenCalledWith(
      new Date('2026-10-14T00:05:00Z'),
    );
  });

  it('records what it did, in its own table and in the audit log', async () => {
    await digest.tick(at('00:05'));
    expect(runs.update).toHaveBeenCalledWith(
      { runDate: '2026-10-15' },
      expect.objectContaining({ subscribers: 2, items: 2 }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        by: null,
        action: 'digest.sent',
        entityId: '2026-10-15',
        changes: { subscribers: 2, items: 2 },
      }),
    );
  });

  it('waits for the time, and does not send long after it', async () => {
    await expect(digest.tick(at('23:59'))).resolves.toBe(false);
    settings.time = '06:00';
    await expect(digest.tick(at('05:59'))).resolves.toBe(false);
    await expect(digest.tick(at('08:00'))).resolves.toBe(false);
    expect(runs.createQueryBuilder).not.toHaveBeenCalled();
    await expect(digest.tick(at('07:59'))).resolves.toBe(true);
  });

  it('uses the time of day in its own time zone', async () => {
    settings = {
      time: '06:00',
      timezone: 'Asia/Colombo',
      subscribersApiKey: 'k',
    };
    // 00:30 UTC is 06:00 in Colombo
    await expect(digest.tick(at('00:30'))).resolves.toBe(true);
  });

  it('sends nothing when another instance (or an earlier tick) already took the day', async () => {
    claimed = false;
    await expect(digest.tick(at('00:05'))).resolves.toBe(false);
    expect(source.subscribers).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('sends nothing on a day with nothing fact-checked, but notes that the day is done', async () => {
    source.itemsSince.mockResolvedValue([]);
    await expect(digest.tick(at('00:05'))).resolves.toBe(true);
    expect(mail.send).not.toHaveBeenCalled();
    expect(runs.update).toHaveBeenCalledWith(
      { runDate: '2026-10-15' },
      expect.objectContaining({ items: 0 }),
    );
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('sends nothing when there is nobody to send to', async () => {
    source.subscribers.mockResolvedValue([]);
    await digest.tick(at('00:05'));
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('writes to each address once, in any case, in batches of 50', async () => {
    source.subscribers.mockResolvedValue([
      ' A@example.org ',
      'a@example.org',
      ...Array.from({ length: 120 }, (_, i) => `p${i}@example.org`),
    ]);
    await digest.tick(at('00:05'));
    const sizes = mail.send.mock.calls.map(([email]) => email.bcc.length);
    expect(sizes).toEqual([50, 50, 21]);
    expect(mail.send.mock.calls[0][0].bcc[0]).toBe('a@example.org');
  });

  it('lists at most 50 fact-checks', async () => {
    source.itemsSince.mockResolvedValue(
      Array.from({ length: 80 }, (_, i) => item(`i${i}`)),
    );
    await digest.tick(at('00:05'));
    expect(mail.send.mock.calls[0][0].html.match(/Learn more/g)).toHaveLength(
      50,
    );
  });

  it('keeps the reason when it fails, and does not try that day again', async () => {
    mail.send.mockRejectedValue(new Error('connection refused'));
    await expect(digest.tick(at('00:05'))).resolves.toBe(false);
    expect(runs.update).toHaveBeenCalledWith(
      { runDate: '2026-10-15' },
      expect.objectContaining({ error: 'connection refused' }),
    );
    claimed = false; // the row is there, so the next minute finds the day taken
    await expect(digest.tick(at('00:06'))).resolves.toBe(false);
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['email is not set up', () => mail.isConfigured.mockReturnValue(false)],
    [
      'the site is not set up',
      () => source.isConfigured.mockReturnValue(false),
    ],
    [
      'there is no key for the subscribers',
      () => (settings.subscribersApiKey = undefined),
    ],
  ])('is switched off when %s', async (_name, change) => {
    change();
    expect(digest.isEnabled()).toBe(false);
    await expect(digest.tick(at('00:05'))).resolves.toBe(false);
    expect(runs.createQueryBuilder).not.toHaveBeenCalled();
  });
});
