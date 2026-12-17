import { Logger } from '@nestjs/common';
import { SubmitterNotifier } from './submitter-notifier';

const STORY = { id: 's1', storyId: 'STORY-2026-001', title: 'Water safety' };
const intake = (id: string, senderEmail: string | null) => ({
  id,
  senderEmail,
  publishedNotifiedAt: null as Date | null,
});
const toldBefore = (id: string, senderEmail: string) => ({
  ...intake(id, senderEmail),
  publishedNotifiedAt: new Date('2026-10-01T10:00:00Z'),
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
      update: jest.fn().mockResolvedValue({ affected: 1 }),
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

  it('looks only for senders of this story who have an address', async () => {
    await notifier.storyPublished(STORY as never, 'https://site/p/1');
    expect(conditions.join(' ')).toContain('intake.storyId = :id');
    expect(conditions.join(' ')).toContain('senderEmail IS NOT NULL');
  });

  it('does not email again someone who was told when the story was published before, and records nothing', async () => {
    waiting = [toldBefore('i1', 'ann@example.org')];
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(mail.send).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('emails only those not told yet when some were told before', async () => {
    waiting = [
      toldBefore('i1', 'ann@example.org'),
      intake('i2', 'bob@example.org'),
    ];
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(mail.send.mock.calls[0][0].to).toBe('bob@example.org');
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
    // Each sender is marked as told once, before the email goes
    expect(repo.update).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        by: null,
        action: 'story.submitters_notified',
        entityId: 's1',
        changes: { storyId: 'STORY-2026-001', count: 2, total: 2 },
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
    // i1 was marked before its email failed, and the mark was taken off again; i2 was marked and stayed so
    expect(repo.update.mock.calls.map((call) => call[1])).toEqual([
      { publishedNotifiedAt: expect.any(Date) },
      { publishedNotifiedAt: null },
      { publishedNotifiedAt: expect.any(Date) },
    ]);
    expect(repo.update.mock.calls[1][0].id._value).toEqual(['i1']);
  });

  it('marks a sender before the email goes, only where nobody has marked them', async () => {
    waiting = [intake('i1', 'ann@example.org')];
    const order: string[] = [];
    repo.update.mockImplementation(async () => {
      order.push('mark');
      return { affected: 1 };
    });
    mail.send.mockImplementation(async () => {
      order.push('send');
    });
    await notifier.storyPublished(STORY as never, 'https://site/p/1');
    expect(order).toEqual(['mark', 'send']);
    const [criteria] = repo.update.mock.calls[0];
    expect(criteria).toHaveProperty('publishedNotifiedAt');
    expect(criteria.publishedNotifiedAt.type).toBe('isNull');
  });

  it('sends nothing to a sender somebody else took at the same moment', async () => {
    waiting = [intake('i1', 'ann@example.org')];
    repo.update.mockResolvedValue({ affected: 0 });
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(mail.send).not.toHaveBeenCalled();
    // they are told, only not by this call: nothing is counted as failed
    expect(
      audit.record.mock.calls.at(-1)?.[0].changes ?? {},
    ).not.toHaveProperty('failed');
  });

  it('records that email is not set up', async () => {
    mail.isConfigured.mockReturnValue(false);
    waiting = [intake('i1', 'ann@example.org')];
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(mail.send).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        by: null,
        action: 'story.submitters_not_notified',
        entityId: 's1',
        changes: { storyId: 'STORY-2026-001', reason: 'not_configured' },
      }),
    );
  });

  it('records that the claim came with no email address', async () => {
    // The database leaves out intakes with no address, or an empty one: none comes back
    waiting = [];
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'story.submitters_not_notified',
        changes: { storyId: 'STORY-2026-001', reason: 'no_address' },
      }),
    );
  });

  it('says no one was reached when the site gave no address to point to', async () => {
    waiting = [
      intake('i1', 'ann@example.org'),
      intake('i2', 'ANN@example.org'),
      intake('i3', 'bob@example.org'),
    ];
    await expect(notifier.storyPublished(STORY as never, null)).resolves.toBe(
      0,
    );
    expect(mail.send).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'story.submitters_not_notified',
        changes: { storyId: 'STORY-2026-001', reason: 'no_link', failed: 2 },
      }),
    );
  });

  it('records a failure when nobody could be reached, keeping the response code and not what the server said', async () => {
    waiting = [intake('i1', 'ann@example.org')];
    mail.send.mockRejectedValue(
      Object.assign(
        new Error('550 5.1.1 <ann@example.org>: Recipient address rejected'),
        { responseCode: 550 },
      ),
    );
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'story.submitters_not_notified',
        changes: {
          storyId: 'STORY-2026-001',
          reason: 'failed',
          failed: 1,
          code: 550,
        },
      }),
    );
  });

  it.each([
    "550 5.1.1 <o'brien@example.org>: rejected",
    '550 "john doe"@example.org: no such user',
  ])(
    'keeps no part of the address in the log or the record (%s)',
    async (said) => {
      const warned = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      waiting = [intake('i1', 'ann@example.org')];
      mail.send.mockRejectedValue(new Error(said));
      await notifier.storyPublished(STORY as never, 'https://site/p/1');
      const kept = JSON.stringify([warned.mock.calls, audit.record.mock.calls]);
      expect(kept).toContain('[address]');
      expect(kept).not.toMatch(/brien|john|doe|example\.org/);
      warned.mockRestore();
    },
  );

  it('records how many were told and how many could not be reached', async () => {
    waiting = [
      intake('i1', 'ann@example.org'),
      intake('i2', 'bob@example.org'),
    ];
    mail.send.mockRejectedValueOnce(new Error('timeout'));
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(1);
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'story.submitters_notified',
        changes: {
          storyId: 'STORY-2026-001',
          count: 1,
          total: 1,
          failed: 1,
        },
      }),
    );
  });

  it('counts everyone told so far when a later publication reaches the rest', async () => {
    waiting = [
      toldBefore('i1', 'ann@example.org'),
      toldBefore('i2', 'bob@example.org'),
      intake('i3', 'carl@example.org'),
    ];
    await notifier.storyPublished(STORY as never, 'https://site/p/1');
    expect(audit.record.mock.calls[0][0].changes).toMatchObject({
      count: 1,
      total: 3,
    });
  });

  it('still says to how many it was sent when a later attempt for the rest fails again', async () => {
    waiting = [
      toldBefore('i1', 'ann@example.org'),
      intake('i2', 'bob@example.org'),
    ];
    mail.send.mockRejectedValue(new Error('timeout'));
    await notifier.storyPublished(STORY as never, 'https://site/p/1');
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'story.submitters_notified',
      changes: { count: 0, total: 1, failed: 1 },
    });
  });

  it('records nothing over an earlier "sent" when email has since been switched off', async () => {
    mail.isConfigured.mockReturnValue(false);
    waiting = [toldBefore('i1', 'ann@example.org')];
    await notifier.storyPublished(STORY as never, 'https://site/p/1');
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('does not email a sender it could not mark as told, so the email cannot go twice, and counts them as not reached', async () => {
    waiting = [intake('i1', 'ann@example.org')];
    repo.update.mockRejectedValue(new Error('connection lost'));
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(mail.send).not.toHaveBeenCalled();
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'story.submitters_not_notified',
      changes: { reason: 'failed', failed: 1 },
    });
  });

  it('still counts the failure when the mark could not be taken off after a refused email', async () => {
    waiting = [intake('i1', 'ann@example.org')];
    mail.send.mockRejectedValue(new Error('550 no such user'));
    repo.update
      .mockResolvedValueOnce({ affected: 1 })
      .mockRejectedValueOnce(new Error('connection lost'));
    await expect(
      notifier.storyPublished(STORY as never, 'https://site/p/1'),
    ).resolves.toBe(0);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'story.submitters_not_notified',
      changes: { reason: 'failed', failed: 1 },
    });
  });
});
