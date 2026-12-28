import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import { FailedAttemptsService, hashKeyPart } from './failed-attempts.service';
import { TooManyRequestsError } from './too-many-requests.error';

const emailKey = (email: string) => hashKeyPart(email.trim().toLowerCase());

/** The rules for failed logins and failed password changes. The numbers come from the environment. */
@Injectable()
export class LoginAttemptsService {
  constructor(
    private readonly attempts: FailedAttemptsService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /**
   * Counts a login attempt for this email from this address, then for this email from anywhere, and
   * throws when either is blocked. The second count is skipped when the first is blocked, so one
   * address cannot use up the allowance of everyone else who signs in with that email.
   */
  async consumeLogin(email: string, ip: string): Promise<void> {
    const { loginPair, loginEmail } = this.config.get('rateLimit', {
      infer: true,
    });
    const hashedEmail = emailKey(email);

    const pair = await this.attempts.consume(
      `login:pair:${hashedEmail}:${hashKeyPart(ip)}`,
      loginPair,
    );
    if (pair.wait) {
      throw new TooManyRequestsError(pair.wait, {
        started: pair.blockStarted,
        scope: 'ip-email',
      });
    }

    const overall = await this.attempts.consume(
      `login:email:${hashedEmail}`,
      loginEmail,
    );
    if (overall.wait) {
      throw new TooManyRequestsError(overall.wait, {
        started: overall.blockStarted,
        scope: 'email',
      });
    }
  }

  /** A successful login clears the counters for that email. */
  async clearLogin(email: string, ip: string): Promise<void> {
    const hashedEmail = emailKey(email);
    await this.attempts.reset([
      `login:pair:${hashedEmail}:${hashKeyPart(ip)}`,
      `login:email:${hashedEmail}`,
    ]);
  }

  /** Counts an attempt to change the password of this user, and throws when they are blocked. */
  async consumePasswordChange(userId: string): Promise<void> {
    const { passwordChange } = this.config.get('rateLimit', { infer: true });
    const result = await this.attempts.consume(
      `password-change:${userId}`,
      passwordChange,
    );
    if (result.wait) {
      throw new TooManyRequestsError(result.wait, {
        started: result.blockStarted,
        scope: 'password-change',
      });
    }
  }

  async clearPasswordChange(userId: string): Promise<void> {
    await this.attempts.reset([`password-change:${userId}`]);
  }

  /** Forgets every counter of a user, for when an admin resets their password. */
  async clearForUser(email: string, userId: string): Promise<void> {
    const hashedEmail = emailKey(email);
    await this.attempts.resetPrefix(`login:pair:${hashedEmail}:`);
    await this.attempts.reset([
      `login:email:${hashedEmail}`,
      `password-change:${userId}`,
    ]);
  }
}
