import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthUser } from '../common/auth-user';
import { toAuthUser } from './to-auth-user';
import {
  CREDENTIALS_VERIFIER,
  CredentialsVerifier,
} from './credentials-verifier';
import { RefreshToken } from '../database/entities/refresh-token.entity';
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
    private readonly tokens: TokenService,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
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

    const revoked = await this.refreshTokens.update(
      { id: payload.jti, userId: payload.sub, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!revoked.affected) {
      // Unknown, expired-and-removed or already used: a used token coming back means it may have leaked
      await this.revokeAll(payload.sub);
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
    await this.refreshTokens.update(
      { id: payload.jti, userId: payload.sub, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    return true;
  }

  /** Resolves an access token to the signed-in user, using their current role and permissions. */
  async authenticate(accessToken: string): Promise<AuthUser> {
    const payload = await this.tokens.verifyAccessToken(accessToken);
    const user = await this.users.findById(payload.sub);
    if (!user?.isActive)
      throw new UnauthorizedException('Invalid or expired token');
    return toAuthUser(user);
  }

  private revokeAll(userId: string) {
    return this.refreshTokens.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private async issueTokens(user: User): Promise<AuthResult> {
    const tokenId = randomUUID();
    const [accessToken, refresh] = await Promise.all([
      this.tokens.signAccessToken(user.id),
      this.tokens.signRefreshToken(user.id, tokenId),
    ]);
    await this.refreshTokens.insert({
      id: tokenId,
      userId: user.id,
      expiresAt: refresh.expiresAt,
    });
    return { accessToken, refreshToken: refresh.token, user: toAuthUser(user) };
  }
}
