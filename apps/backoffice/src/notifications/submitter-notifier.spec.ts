import { SubmitterNotifier } from './submitter-notifier';

const STORY = { id: 's1', storyId: 'STORY-2026-001', title: 'Water safety' };
const intake = (id: string, senderEmail: string | null) => ({
  id,
  senderEmail,
  publishedNotifiedAt: null,
});

describe('SubmitterNotifier', () => {
  let waiting: ReturnType<typeof intake>[];
  let repo: { createQueryBuilder: jest.Mock; update: jest.Mock };
  let mail: { isConfigured: jest.Mock; send: jest.Mock };
  let audit: { record: jest.Mock };
  let notifier: SubmitterNotifier;
  let conditions: string[];

  beforeEach(() => {
    waiting = [];
    conditions = [];
    const builder = {
      where: (sql: string) => (conditions.push(sql), builder),
      andWhere: (sql: string) => (conditions.push(sql), builder),
      getMany: async () => waiting,
    };
    repo = {
      createQueryBuilder: jest.fn().mockReturnValue(builder),
      update: jest.fn().mockResolvedValue(undefined),
    };
    mail = {
      isConfigured: jest.fn().mockReturnValue(true),
      send: jest.fn().mockResolvedValue(undefined),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    notifier = new SubmitterNotifier(
      repo as never,
      mail as never,
      audit as never,
      {
        get: (key: string) =>
          key === 'publishing' ? { language: 'en' } : { timezone: 'UTC' },
      } as never,
    );
  });

  it('looks only for senders of this story who have an address and have not been told', async () => {
    await notifier.storyPublished(STORY as never, 'https://site/p/1');
    expect(conditions.join(' ')).toContain('intake.storyId = :id');
    expect(conditions.join(' ')).toContain('senderEmail IS NOT NULL');
    expect(conditions.join(' ')).toContain('publishedNotifiedAt IS NULL');
  });

  it('emails each sender the title and the address, then marks them as told and audits it', async () => {
    waiting = [
      intake('i1', 'Ann@Example.org'),
      intake('i2', 'bob@example.org'),
    ];
    const told = await notifier.storyPublished(
      STORY as never,
      'https://site/p/1',
    );

    expect(told).toBe(2);
    expect(mail.send).toHaveBeenCalledTimes(2);
    expect(mail.send.mock.calls[0][0]).toMatchObject({
      to: 'ann@example.org',
      subject: 'The content you reported has been fact-checked',
    });
    expect(mail.send.mock.calls[0][0].html).toContain('Water safety');
    expect(mail.send.mock.calls[0][0].html).toContain('https://site/p/1');
    expect(repo.update).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        by: null,
        action: 'story.submitters_notified',
        entityId: 's1',
        changes: { storyId: 'STORY-2026-001', count: 2 },
      }),
    );
  });

  it('sends one email to a person who sent the claim in more than once', async () => {
    waiting = [
      intake('i1', 'ann@example.org'),
      intake('i2', 'ANN@example.org'),
    ];
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledTimes(1);
  });

  it('leaves a sender it could not reach to be told next time, and goes on to the others', async () => {
    waiting = [
      intake('i1', 'ann@example.org'),
      intake('i2', 'bob@example.org'),
    ];
    mail.send.mockRejectedValueOnce(new Error('550 no such user'));
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(1);
    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(repo.update.mock.calls)).not.toContain('i1');
  });

  it('does nothing, and asks the database nothing, when email is not set up', async () => {
    mail.isConfigured.mockReturnValue(false);
    waiting = [intake('i1', 'ann@example.org')];
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('does nothing when the site gave no address to point to', async () => {
    waiting = [intake('i1', 'ann@example.org')];
    await expect(notifier.storyPublished(STORY as never, null)).resolves.toBe(
      0,
    );
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('does not audit when nobody was told', async () => {
    await notifier.storyPublished(STORY as never, 'https://site/p/1');
    expect(audit.record).not.toHaveBeenCalled();
  });
});
