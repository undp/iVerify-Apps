import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { UserInvitation } from '@iverify/backoffice-db';
import { Caller } from '../common/caller';
import { InvitationsService } from './invitations.service';

const by: Caller = {
  user: {
    id: 'admin-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'r1',
    roleName: 'Admin',
    permissions: ['user.manage'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

const person = (over: object = {}) => ({
  id: 'user-1',
  email: 'new.person@example.org',
  name: 'New Person',
  isActive: true,
  passwordHash: null,
  lastLoginAt: null,
  language: null,
  ...over,
});

const sha = (text: string) => createHash('sha256').update(text).digest('hex');

describe('InvitationsService', () => {
  let repo: {
    manager: { transaction: jest.Mock };
    delete: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let manager: { delete: jest.Mock; insert: jest.Mock };
  let users: {
    create: jest.Mock;
    getById: jest.Mock;
    findById: jest.Mock;
    invalidatePassword: jest.Mock;
  };
  let refreshTokens: { revokeAllForUser: jest.Mock };
  let loginAttempts: { clearForUser: jest.Mock };
  let mail: { isConfigured: jest.Mock; send: jest.Mock };
  let audit: { record: jest.Mock };
  let appConfig: { publicUrl?: string; invitationTtlDays: number };
  let service: InvitationsService;
  let update: Record<string, jest.Mock>;

  /** The secret in the link of the one invitation that was made */
  const secret = () => {
    const hash = manager.insert.mock.calls[0][1].tokenHash as string;
    const link = (
      mail.send.mock.calls[0]?.[0]?.text as string | undefined
    )?.match(/\/invite\/(\S+)/);
    return { hash, link: link?.[1] };
  };

  beforeEach(() => {
    manager = {
      delete: jest.fn().mockResolvedValue(undefined),
      insert: jest.fn().mockResolvedValue(undefined),
    };
    update = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      returning: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ raw: [] }),
    };
    repo = {
      manager: {
        transaction: jest.fn((work: (m: typeof manager) => unknown) =>
          work(manager),
        ),
      },
      delete: jest.fn().mockResolvedValue(undefined),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => update),
    };
    users = {
      create: jest.fn().mockResolvedValue(person()),
      getById: jest.fn().mockResolvedValue(person()),
      findById: jest.fn().mockResolvedValue(person()),
      invalidatePassword: jest.fn().mockResolvedValue(undefined),
    };
    refreshTokens = { revokeAllForUser: jest.fn() };
    loginAttempts = { clearForUser: jest.fn() };
    mail = {
      isConfigured: jest.fn().mockReturnValue(true),
      send: jest.fn().mockResolvedValue(undefined),
    };
    audit = { record: jest.fn() };
    appConfig = {
      publicUrl: 'https://backoffice.example.org',
      invitationTtlDays: 7,
    };
    service = new InvitationsService(
      repo as never,
      users as never,
      refreshTokens as never,
      loginAttempts as never,
      mail as never,
      audit as never,
      {
        get: jest.fn((key: string) =>
          key === 'app' ? appConfig : { language: 'en' },
        ),
      } as never,
    );
  });

  describe('invite', () => {
    const data = {
      email: 'new.person@example.org',
      name: 'New Person',
      roleId: 'r2',
    };

    it('makes the user with no password, and one that has to be chosen', async () => {
      await service.invite(data, by);
      expect(users.create).toHaveBeenCalledWith(
        { ...data, passwordHash: null, mustChangePassword: true },
        by,
      );
    });

    it('keeps only a hash of the secret, which works for 7 days', async () => {
      const outcome = await service.invite(data, by);
      const { hash, link } = secret();
      expect(link).toBeDefined();
      expect(hash).toBe(sha(link as string));
      expect(link).toHaveLength(43);
      const row = manager.insert.mock.calls[0][1];
      expect(row).toMatchObject({ userId: 'user-1', purpose: 'invite' });
      const days = (row.expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(6.99);
      expect(days).toBeLessThan(7.01);
      expect(outcome.expiresAt).toEqual(row.expiresAt);
    });

    it('replaces a link that was not used', async () => {
      await service.invite(data, by);
      expect(manager.delete).toHaveBeenCalledWith(UserInvitation, {
        userId: 'user-1',
        usedAt: expect.anything(),
      });
      expect(manager.delete.mock.invocationCallOrder[0]).toBeLessThan(
        manager.insert.mock.invocationCallOrder[0],
      );
    });

    it('emails the link in the language of the site, and does not give it to the admin', async () => {
      const outcome = await service.invite(data, by);
      const email = mail.send.mock.calls[0][0];
      expect(email.to).toBe('new.person@example.org');
      expect(email.text).toContain('https://backoffice.example.org/invite/');
      expect(email.text).toContain('7 days');
      expect(email.subject).toBe('Your iVerify Fact-Checking Portal account');
      expect(outcome).toMatchObject({
        emailSent: true,
        link: null,
        purpose: 'invite',
      });
    });

    it('uses the language the person already chose, when they have one', async () => {
      users.create.mockResolvedValue(person({ language: 'fr' }));
      await service.invite(data, by);
      expect(mail.send.mock.calls[0][0].subject).toBe(
        'Votre compte iVerify Fact-Checking Portal',
      );
    });

    it('gives the admin the link, once, when email is not set up', async () => {
      mail.isConfigured.mockReturnValue(false);
      const outcome = await service.invite(data, by);
      expect(mail.send).not.toHaveBeenCalled();
      expect(outcome.emailSent).toBe(false);
      expect(outcome.link).toMatch(
        /^https:\/\/backoffice\.example\.org\/invite\/\S{43}$/,
      );
      expect(manager.insert.mock.calls[0][1].tokenHash).toBe(
        sha((outcome.link as string).split('/invite/')[1]),
      );
    });

    it('does the same, and still makes the user, when the mail server refuses', async () => {
      mail.send.mockRejectedValue(new Error('connection refused'));
      const outcome = await service.invite(data, by);
      expect(users.create).toHaveBeenCalled();
      expect(outcome).toMatchObject({ emailSent: false });
      expect(outcome.link).toContain('/invite/');
    });

    it('has no link to give when the address of the back office is not known', async () => {
      appConfig.publicUrl = undefined;
      const outcome = await service.invite(data, by);
      expect(mail.send).not.toHaveBeenCalled();
      expect(outcome.emailSent).toBe(false);
      expect(outcome.link).toMatch(/^\/invite\//);
    });

    it('records who sent it, what for and until when, and never the secret', async () => {
      await service.invite(data, by);
      const event = audit.record.mock.calls[0][0];
      expect(event).toMatchObject({
        by,
        action: 'user.invitation_sent',
        entityId: 'user-1',
        changes: { email: 'new.person@example.org', purpose: 'invite' },
      });
      expect(audit.record.mock.calls[0][1]).toBe(manager);
      expect(JSON.stringify(event)).not.toContain(secret().link as string);
    });
  });

  describe('send', () => {
    it('sends a person who has never signed in their invitation again, without touching a password', async () => {
      const outcome = await service.send('user-1', by);
      expect(users.invalidatePassword).not.toHaveBeenCalled();
      expect(outcome.purpose).toBe('invite');
    });

    it('treats someone who has signed in as a password reset: the password stops working and sessions end', async () => {
      users.getById.mockResolvedValue(
        person({ passwordHash: 'hash', lastLoginAt: new Date() }),
      );
      const outcome = await service.send('user-1', by);
      expect(users.invalidatePassword).toHaveBeenCalledWith('user-1', by);
      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
      expect(loginAttempts.clearForUser).toHaveBeenCalledWith(
        'new.person@example.org',
        'user-1',
      );
      expect(outcome.purpose).toBe('reset');
      expect(mail.send.mock.calls[0][0].subject).toBe(
        'Choose a new iVerify Fact-Checking Portal password',
      );
    });

    it('keeps calling it a reset when the link is sent again, although the password is already gone', async () => {
      users.getById.mockResolvedValue(
        person({ passwordHash: null, lastLoginAt: new Date() }),
      );
      const outcome = await service.send('user-1', by);
      expect(outcome.purpose).toBe('reset');
    });

    it('refuses someone who is deactivated, and sends nothing', async () => {
      users.getById.mockResolvedValue(person({ isActive: false }));
      await expect(service.send('user-1', by)).rejects.toThrow(/deactivated/);
      expect(manager.insert).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });
  });

  describe('inspect', () => {
    const row = (over: object = {}) => ({
      userId: 'user-1',
      purpose: 'invite',
      expiresAt: new Date(Date.now() + 86_400_000),
      usedAt: null,
      ...over,
    });

    it('says who a link that can be used is for', async () => {
      repo.findOne.mockResolvedValue(row());
      const info = await service.inspect('secret');
      expect(repo.findOne).toHaveBeenCalledWith({
        where: { tokenHash: sha('secret') },
      });
      expect(info).toMatchObject({
        state: 'valid',
        name: 'New Person',
        email: 'new.person@example.org',
        purpose: 'invite',
      });
    });

    it('says nothing about who a link is for when it cannot be used', async () => {
      const none = { purpose: null, name: null, email: null, expiresAt: null };
      repo.findOne.mockResolvedValue(null);
      expect(await service.inspect('x')).toEqual({ state: 'unknown', ...none });
      repo.findOne.mockResolvedValue(row({ usedAt: new Date() }));
      expect(await service.inspect('x')).toEqual({ state: 'used', ...none });
      repo.findOne.mockResolvedValue(
        row({ expiresAt: new Date(Date.now() - 1000) }),
      );
      expect(await service.inspect('x')).toEqual({ state: 'expired', ...none });
    });

    it('treats a link of someone who was deactivated as not a link', async () => {
      repo.findOne.mockResolvedValue(row());
      users.findById.mockResolvedValue(person({ isActive: false }));
      expect((await service.inspect('x')).state).toBe('unknown');
    });
  });

  describe('consume', () => {
    it('uses the link up in one statement that only works while it is unused and not expired', async () => {
      update.execute.mockResolvedValue({
        raw: [{ userId: 'user-1', purpose: 'invite' }],
      });
      const user = await service.consume('secret');
      expect(user.id).toBe('user-1');
      expect(update.where).toHaveBeenCalledWith('"tokenHash" = :hash', {
        hash: sha('secret'),
      });
      expect(update.andWhere).toHaveBeenCalledWith('"usedAt" IS NULL');
      expect(update.andWhere).toHaveBeenCalledWith('"expiresAt" > now()');
    });

    it('gives the same answer for every way a link can be no good', async () => {
      update.execute.mockResolvedValue({ raw: [] });
      await expect(service.consume('nope')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.consume('nope')).rejects.toThrow(
        /expired or has already been used/,
      );

      update.execute.mockResolvedValue({ raw: [{ userId: 'user-1' }] });
      users.findById.mockResolvedValue(person({ isActive: false }));
      await expect(service.consume('nope')).rejects.toThrow(
        /expired or has already been used/,
      );
    });
  });

  describe('pendingExpiry', () => {
    it("gives when each person's newest unused link expires, and leaves out those with none", async () => {
      const first = new Date('2026-11-01');
      const second = new Date('2026-11-03');
      repo.find.mockResolvedValue([
        { userId: 'a', expiresAt: first },
        { userId: 'a', expiresAt: second },
        { userId: 'b', expiresAt: first },
      ]);
      const map = await service.pendingExpiry(['a', 'b', 'c']);
      expect(map.get('a')).toEqual(second);
      expect(map.get('b')).toEqual(first);
      expect(map.has('c')).toBe(false);
    });

    it('asks nothing for nobody', async () => {
      expect((await service.pendingExpiry([])).size).toBe(0);
      expect(repo.find).not.toHaveBeenCalled();
    });
  });
});
