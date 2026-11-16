import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  InvitationPurpose,
  User,
  UserInvitation,
} from '@iverify/backoffice-db';
import { createHash, randomBytes } from 'node:crypto';
import { EntityManager, In, IsNull, LessThan, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { RefreshTokensService } from '../auth/refresh-tokens.service';
import { Caller } from '../common/caller';
import { AppConfig } from '../config/configuration';
import { MailService } from '../mail/mail.service';
import { accountLinkEmail } from '../notifications/email-templates';
import { LoginAttemptsService } from '../rate-limit/login-attempts.service';
import { normaliseEmail, UserChanges, UsersService } from './users.service';

/** What a link in an invitation is, as far as the person who opens it can be told. */
export type InvitationState = 'valid' | 'expired' | 'used' | 'unknown';

export interface InvitationInfo {
  state: InvitationState;
  purpose: InvitationPurpose | null;
  /** Only for a link that can still be used */
  name: string | null;
  email: string | null;
  expiresAt: Date | null;
}

/** What happened when an invitation was sent. */
export interface InvitationOutcome {
  user: User;
  purpose: InvitationPurpose;
  expiresAt: Date;
  emailSent: boolean;
  /** The link itself, only when no email went out, so that an admin can pass it on. It is not kept anywhere. */
  link: string | null;
}

/** A link that was made and stored, and not yet sent. */
interface Issued {
  link: string;
  expiresAt: Date;
  days: number;
}

/** Links that were used or have long expired are removed after this many days. */
const KEEP_USED_DAYS = 30;

const hashOf = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/**
 * The one-time link that lets a person choose their own password. A new user gets one in an email instead of a password an
 * admin has to pass on; an admin who resets a password sends one too. Only a hash of the secret in the link is stored. The
 * link works once and expires (7 days by default), and a newer link replaces an older one that was not used.
 */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    @InjectRepository(UserInvitation)
    private readonly invitations: Repository<UserInvitation>,
    private readonly users: UsersService,
    private readonly refreshTokens: RefreshTokensService,
    private readonly loginAttempts: LoginAttemptsService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Adds the user, with no password yet, and emails them their link. */
  async invite(
    data: { email: string; name: string; roleId: string },
    by: Caller,
  ): Promise<InvitationOutcome> {
    const user = await this.users.create(
      { ...data, passwordHash: null, mustChangePassword: true },
      by,
    );
    return this.deliver(user, 'invite', by);
  }

  /**
   * Sends the user a new link. A person who has never signed in gets their invitation again; for someone who has, it is a
   * password reset: the current password stops working and their sessions end, so the link is the only way in.
   */
  async send(id: string, by: Caller): Promise<InvitationOutcome> {
    const user = await this.users.getById(id);
    if (!user.isActive) {
      throw new BadRequestException(
        `${user.name} is deactivated. Activate them before sending a link`,
      );
    }
    const purpose: InvitationPurpose = user.lastLoginAt ? 'reset' : 'invite';
    if (purpose === 'reset') {
      await this.users.invalidatePassword(id, by);
      await this.refreshTokens.revokeAllForUser(id);
      await this.loginAttempts.clearForUser(user.email, id);
    }
    return this.deliver(await this.users.getById(id), purpose, by);
  }

  /**
   * Changes a user and, when the email changes while a link is waiting to be used (an invitation, or the link of a reset),
   * withdraws every such link, which went to the old address, and makes a new one for the new address, all in one
   * transaction: the email is never changed with the old link still working, nor with no new link to follow. The email is
   * sent once that is saved; if it cannot be sent, the link comes back in the answer for the admin to pass on, as it does
   * when a user is added.
   *
   * Someone who has never signed in is waiting for their invitation even when no link is left (it expired), so they get a
   * new one. A deactivated person has the old links withdrawn but is sent none: sending is refused until they are active.
   */
  async update(
    id: string,
    changes: UserChanges,
    by: Caller,
  ): Promise<{ user: User; invitation: InvitationOutcome | null }> {
    const before = await this.users.getById(id);
    const email =
      changes.email !== undefined ? normaliseEmail(changes.email) : undefined;
    if (!email || email === before.email) {
      return {
        user: await this.users.update(id, changes, by),
        invitation: null,
      };
    }
    const waiting = await this.invitations.find({
      where: { userId: id, usedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
    const purpose: InvitationPurpose | null =
      waiting[0]?.purpose ?? (before.lastLoginAt ? null : 'invite');
    if (!purpose) {
      return {
        user: await this.users.update(id, changes, by),
        invitation: null,
      };
    }

    const made: { link: Issued | null } = { link: null };
    const user = await this.users.update(id, changes, by, async (manager) => {
      if (before.isActive) {
        made.link = await this.issue(
          manager,
          { ...before, email },
          purpose,
          by,
        );
      } else {
        await this.withdraw(manager, id);
      }
    });
    if (!made.link) return { user, invitation: null };
    await this.removeOld();
    return {
      user,
      invitation: await this.dispatch(user, purpose, made.link),
    };
  }

  private async deliver(
    user: User,
    purpose: InvitationPurpose,
    by: Caller,
  ): Promise<InvitationOutcome> {
    const issued = await this.invitations.manager.transaction((manager) =>
      this.issue(manager, user, purpose, by),
    );
    await this.removeOld();
    return this.dispatch(user, purpose, issued);
  }

  /** Takes back the links of the person that were not used. */
  private async withdraw(manager: EntityManager, userId: string) {
    await manager.delete(UserInvitation, { userId, usedAt: IsNull() });
  }

  /** Makes the link, in the given transaction, replacing one that was not used. Nothing is sent yet. */
  private async issue(
    manager: EntityManager,
    user: User,
    purpose: InvitationPurpose,
    by: Caller,
  ): Promise<Issued> {
    const { invitationTtlDays: days, publicUrl } = this.config.get('app', {
      infer: true,
    });
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const link = `${publicUrl ?? ''}/invite/${token}`;

    // A new link replaces one that was not used
    await this.withdraw(manager, user.id);
    await manager.insert(UserInvitation, {
      userId: user.id,
      tokenHash: hashOf(token),
      purpose,
      expiresAt,
    });
    await this.audit.record(
      {
        by,
        action: 'user.invitation_sent',
        entityType: 'user',
        entityId: user.id,
        changes: {
          email: user.email,
          purpose,
          expiresAt: expiresAt.toISOString(),
        },
      },
      manager,
    );
    return { link, expiresAt, days };
  }

  /** Emails the link made by `issue`, and tells what happened. */
  private async dispatch(
    user: User,
    purpose: InvitationPurpose,
    { link, expiresAt, days }: Issued,
  ): Promise<InvitationOutcome> {
    const emailSent = await this.email(user, purpose, link, days);
    // Without an email the admin is given the link, once, to pass on; a link with no address in front of it is no use
    return {
      user,
      purpose,
      expiresAt,
      emailSent,
      link: emailSent ? null : link,
    };
  }

  /** Sends the email if email is set up; a failure never stops the user being made, and is reported to the admin. */
  private async email(
    user: User,
    purpose: InvitationPurpose,
    link: string,
    days: number,
  ): Promise<boolean> {
    if (!this.mail.isConfigured() || !link.startsWith('http')) return false;
    try {
      const language = this.config.get('publishing', { infer: true }).language;
      await this.mail.send({
        ...accountLinkEmail({
          language: user.language ?? language,
          purpose,
          name: user.name,
          link,
          days,
        }),
        to: user.email,
      });
      return true;
    } catch (error) {
      this.logger.warn(
        `Could not email the ${purpose} link to ${user.email}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  /** What the page behind a link can show. Says nothing about a link that does not exist beyond that it is not one. */
  async inspect(token: string): Promise<InvitationInfo> {
    const row = await this.find(token);
    const none = { purpose: null, name: null, email: null, expiresAt: null };
    if (!row) return { state: 'unknown', ...none };
    if (row.usedAt) return { state: 'used', ...none };
    if (row.expiresAt.getTime() <= Date.now()) {
      return { state: 'expired', ...none };
    }
    const user = await this.users.findById(row.userId);
    if (!user?.isActive) return { state: 'unknown', ...none };
    return {
      state: 'valid',
      purpose: row.purpose,
      name: user.name,
      email: user.email,
      expiresAt: row.expiresAt,
    };
  }

  /**
   * Uses the link up: at most one request can do it, however many arrive together. Gives the user it belonged to. Every
   * way a link can be no good (never existed, used, expired, user deactivated) gets the same answer.
   */
  async consume(token: string): Promise<User> {
    const result = await this.invitations
      .createQueryBuilder()
      .update(UserInvitation)
      .set({ usedAt: () => 'now()' })
      .where('"tokenHash" = :hash', { hash: hashOf(token) })
      .andWhere('"usedAt" IS NULL')
      .andWhere('"expiresAt" > now()')
      .returning(['id', 'userId', 'purpose'])
      .execute();
    const used = (result.raw as { userId: string }[])[0];
    const user = used ? await this.users.findById(used.userId) : null;
    if (!user?.isActive) {
      throw new BadRequestException(
        'This link has expired or has already been used. Ask an administrator to send you a new one',
      );
    }
    return user;
  }

  /** When the newest link of each person that has not been used expires (people with none are left out). */
  async pendingExpiry(userIds: string[]): Promise<Map<string, Date>> {
    const result = new Map<string, Date>();
    if (!userIds.length) return result;
    const rows = await this.invitations.find({
      where: { userId: In(userIds), usedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    for (const row of rows) result.set(row.userId, row.expiresAt);
    return result;
  }

  private find(token: string): Promise<UserInvitation | null> {
    return this.invitations.findOne({ where: { tokenHash: hashOf(token) } });
  }

  private async removeOld(): Promise<void> {
    const cutoff = new Date(Date.now() - KEEP_USED_DAYS * 24 * 60 * 60 * 1000);
    try {
      await this.invitations.delete({ expiresAt: LessThan(cutoff) });
    } catch (error) {
      this.logger.warn(
        `Could not remove old invitations: ${(error as Error).message}`,
      );
    }
  }
}
