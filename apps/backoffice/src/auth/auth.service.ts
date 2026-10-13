import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { User } from '../database/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthUser } from '../common/auth-user';
import { toAuthUser } from './to-auth-user';
import {
  CREDENTIALS_VERIFIER,
  CredentialsVerifier,
} from './credentials-verifier';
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
  ) {}

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.credentials.verify(email, password);
    if (!user) throw new UnauthorizedException('Invalid email or password');

    await this.users.markLoggedIn(user.id);
    return this.issueTokens(user);
  }

  /** Swaps a refresh token for a new pair. Each refresh token works once. */
  async refresh(refreshToken: string): Promise<AuthResult> {
    const payload = await this.tokens.verifyRefreshToken(refreshToken);

    if (!(await this.refreshTokens.revoke(payload.jti, payload.sub))) {
      // Unknown, expired-and-removed or already used: a used token coming back means it may have leaked
      await this.refreshTokens.revokeAllForUser(payload.sub);
      this.logger.warn(
        `Refresh token reuse detected for user ${payload.sub}; all sessions revoked`,
      );
      throw new UnauthorizedException('Invalid or expired token');
    }

    const user = await this.users.findById(payload.sub);
    if (!user?.isActive)
      throw new UnauthorizedException('Invalid or expired token');
    return this.issueTokens(user);
  }

  async logout(refreshToken: string): Promise<boolean> {
    const payload = await this.tokens.verifyRefreshToken(refreshToken);
    await this.refreshTokens.revoke(payload.jti, payload.sub);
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
  ): Promise<AuthResult> {
    const user = await this.users.findById(userId);
    if (
      !user ||
      !(await this.passwords.verify(currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException('The current password is not correct');
    }
    if (newPassword === currentPassword) {
      throw new BadRequestException(
        'The new password must be different from the current one',
      );
    }

    await this.users.setPassword(
      userId,
      await this.passwords.hash(newPassword),
      { mustChangePassword: false },
    );
    await this.refreshTokens.revokeAllForUser(userId);
    return this.issueTokens(await this.users.findById(userId));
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
