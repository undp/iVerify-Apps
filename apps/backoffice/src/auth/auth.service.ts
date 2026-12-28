import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { User } from '@iverify/backoffice-db';
import { InvitationsService } from '../users/invitations.service';
import { UsersService } from '../users/users.service';
import { AuthUser } from '../common/auth-user';
import { toAuthUser } from './to-auth-user';
import {
  CREDENTIALS_VERIFIER,
  CredentialsVerifier,
} from './credentials-verifier';
import { SecurityLogService } from '../audit/security-log.service';
import { LoginAttemptsService } from '../rate-limit/login-attempts.service';
import { TooManyRequestsError } from '../rate-limit/too-many-requests.error';
import { PasswordService } from './password.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { TokenService } from './token.service';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(CREDENTIALS_VERIFIER)
    private readonly credentials: CredentialsVerifier,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly refreshTokens: RefreshTokensService,
    private readonly loginAttempts: LoginAttemptsService,
    private readonly securityLog: SecurityLogService,
    private readonly invitations: InvitationsService,
  ) {}

  /**
   * The attempt is counted before the password is looked at, and the count is cleared when it works,
   * so only a limited number of guesses ever reach the password check.
   */
  async login(
    email: string,
    password: string,
    ip: string,
  ): Promise<AuthResult> {
    try {
      await this.loginAttempts.consumeLogin(email, ip);
    } catch (error) {
      await this.noteLoginBlock(error, email, ip);
      throw error;
    }

    const user = await this.credentials.verify(email, password);
    if (!user) {
      // The text typed as the email is not stored: people sometimes type a password there
      const account = await this.users.findByEmail(email);
      await this.securityLog.record({
        type: 'login.failed',
        userId: account?.id ?? null,
        ip,
        details: { accountKnown: !!account },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.loginAttempts.clearLogin(email, ip);
    await this.users.markLoggedIn(user.id);
    await this.securityLog.record({
      type: 'login.succeeded',
      userId: user.id,
      ip,
      details: user.mustChangePassword ? { mustChangePassword: true } : null,
    });
    return this.issueTokens(user);
  }

  /**
   * Chooses the person's password with the one-time link they were sent, and signs them in. The link is used up first, so it
   * cannot be used twice, and every other session of the person ends.
   */
  async acceptInvitation(
    token: string,
    password: string,
    ip: string,
  ): Promise<AuthResult> {
    const user = await this.invitations.consume(token);
    await this.users.setPassword(user.id, await this.passwords.hash(password), {
      mustChangePassword: false,
    });
    await this.refreshTokens.revokeAllForUser(user.id);
    await this.loginAttempts.clearForUser(user.email, user.id);
    await this.users.markLoggedIn(user.id);
    await this.securityLog.record({
      type: 'password.changed',
      userId: user.id,
      ip,
    });
    await this.securityLog.record({
      type: 'login.succeeded',
      userId: user.id,
      ip,
      details: { via: 'invitation' },
    });
    return this.issueTokens(await this.users.getById(user.id));
  }

  /** Notes in the security log that a block has just begun; the refused attempts after it are not logged. */
  private async noteLoginBlock(
    error: unknown,
    email: string,
    ip: string,
  ): Promise<void> {
    if (!(error instanceof TooManyRequestsError) || !error.block.started)
      return;
    const account = await this.users.findByEmail(email);
    await this.securityLog.record({
      type: 'login.blocked',
      userId: account?.id ?? null,
      ip,
      details: {
        scope: error.block.scope,
        retryAfterSeconds: error.retryAfterSeconds,
        accountKnown: !!account,
      },
    });
  }

  /** Swaps a refresh token for a new pair. Each refresh token works once. */
  async refresh(refreshToken: string, ip: string): Promise<AuthResult> {
    const payload = await this.tokens.verifyRefreshToken(refreshToken);

    if (!(await this.refreshTokens.revoke(payload.jti, payload.sub))) {
      // Unknown, expired-and-removed or already used: a used token coming back means it may have leaked
      await this.refreshTokens.revokeAllForUser(payload.sub);
      this.logger.warn(
        `Refresh token reuse detected for user ${payload.sub}; all sessions revoked`,
      );
      await this.securityLog.record({
        type: 'token.reuse_detected',
        userId: payload.sub,
        ip,
      });
      throw new UnauthorizedException('Invalid or expired token');
    }

    const user = await this.users.findById(payload.sub);
    if (!user?.isActive)
      throw new UnauthorizedException('Invalid or expired token');
    return this.issueTokens(user);
  }

  async logout(refreshToken: string, ip: string): Promise<boolean> {
    const payload = await this.tokens.verifyRefreshToken(refreshToken);
    if (await this.refreshTokens.revoke(payload.jti, payload.sub)) {
      await this.securityLog.record({
        type: 'logout',
        userId: payload.sub,
        ip,
      });
    }
    return true;
  }

  /**
   * Replaces the user's own password. This is also how a temporary password is retired: the flag is
   * cleared, every other session of the user ends, and a fresh pair of tokens is returned.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    ip: string,
  ): Promise<AuthResult> {
    try {
      await this.loginAttempts.consumePasswordChange(userId);
    } catch (error) {
      if (error instanceof TooManyRequestsError && error.block.started) {
        await this.securityLog.record({
          type: 'password.change_blocked',
          userId,
          ip,
          details: { retryAfterSeconds: error.retryAfterSeconds },
        });
      }
      throw error;
    }

    const user = await this.users.findById(userId);
    if (
      !user ||
      !(await this.passwords.verify(currentPassword, user.passwordHash))
    ) {
      await this.securityLog.record({
        type: 'password.change_failed',
        userId,
        ip,
      });
      throw new UnauthorizedException('The current password is not correct');
    }
    if (newPassword === currentPassword) {
      throw new BadRequestException(
        'The new password must be different from the current one',
      );
    }

    await this.loginAttempts.clearPasswordChange(userId);
    await this.users.setPassword(
      userId,
      await this.passwords.hash(newPassword),
      { mustChangePassword: false },
    );
    await this.refreshTokens.revokeAllForUser(userId);
    await this.securityLog.record({ type: 'password.changed', userId, ip });
    return this.issueTokens(await this.users.findById(userId));
  }

  /** The signed-in user changes their own name or language. */
  async updateProfile(
    user: AuthUser,
    ip: string,
    changes: { name?: string; language?: string | null },
  ): Promise<AuthUser> {
    return toAuthUser(
      await this.users.updateProfile(user.id, changes, { user, ip }),
    );
  }

  /** Resolves an access token to the signed-in user, using their current role and permissions. */
  async authenticate(accessToken: string): Promise<AuthUser> {
    const payload = await this.tokens.verifyAccessToken(accessToken);
    const user = await this.users.findById(payload.sub);
    if (!user?.isActive)
      throw new UnauthorizedException('Invalid or expired token');
    return toAuthUser(user);
  }

  private async issueTokens(user: User): Promise<AuthResult> {
    const tokenId = randomUUID();
    const [accessToken, refresh] = await Promise.all([
      this.tokens.signAccessToken(user.id),
      this.tokens.signRefreshToken(user.id, tokenId),
    ]);
    await this.refreshTokens.store(tokenId, user.id, refresh.expiresAt);
    return { accessToken, refreshToken: refresh.token, user: toAuthUser(user) };
  }
}
