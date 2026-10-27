import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  InvitationPurpose,
  User,
  UserInvitation,
} from '@iverify/backoffice-db';
import { createHash, randomBytes } from 'node:crypto';
import { In, IsNull, LessThan, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { RefreshTokensService } from '../auth/refresh-tokens.service';
import { Caller } from '../common/caller';
import { AppConfig } from '../config/configuration';
import { MailService } from '../mail/mail.service';
import { accountLinkEmail } from '../notifications/email-templates';
import { LoginAttemptsService } from '../rate-limit/login-attempts.service';
import { UsersService } from './users.service';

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

  private async deliver(
    user: User,
    purpose: InvitationPurpose,
    by: Caller,
  ): Promise<InvitationOutcome> {
    const { invitationTtlDays: days, publicUrl } = this.config.get('app', {
      infer: true,
    });
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const link = `${publicUrl ?? ''}/invite/${token}`;

    await this.invitations.manager.transaction(async (manager) => {
      // A new link replaces one that was not used
      await manager.delete(UserInvitation, {
        userId: user.id,
        usedAt: IsNull(),
      });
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
    });
    await this.removeOld();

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
