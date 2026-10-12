import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { AppConfig } from '../../../shared/config/configuration';

type TokenType = 'access' | 'refresh';

interface TokenPayload {
  sub: string;
  typ: TokenType;
  jti?: string;
  exp?: number;
}

export interface SignedRefreshToken {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  signAccessToken(userId: string): Promise<string> {
    const { accessSecret, accessTtl } = this.config.get('jwt', { infer: true });
    return this.jwt.signAsync(
      { sub: userId, typ: 'access' satisfies TokenType },
      {
        secret: accessSecret,
        expiresIn: accessTtl as JwtSignOptions['expiresIn'],
        algorithm: 'HS256',
      },
    );
  }

  async signRefreshToken(
    userId: string,
    tokenId: string,
  ): Promise<SignedRefreshToken> {
    const { refreshSecret, refreshTtl } = this.config.get('jwt', {
      infer: true,
    });
    const token = await this.jwt.signAsync(
      { sub: userId, typ: 'refresh' satisfies TokenType },
      {
        secret: refreshSecret,
        expiresIn: refreshTtl as JwtSignOptions['expiresIn'],
        algorithm: 'HS256',
        jwtid: tokenId,
      },
    );
    const { exp } = this.jwt.decode<TokenPayload>(token);
    return { token, expiresAt: new Date(exp * 1000) };
  }

  verifyAccessToken(token: string): Promise<TokenPayload> {
    return this.verify(token, 'access');
  }

  verifyRefreshToken(token: string): Promise<TokenPayload> {
    return this.verify(token, 'refresh');
  }

  private async verify(token: string, type: TokenType): Promise<TokenPayload> {
    const { accessSecret, refreshSecret } = this.config.get('jwt', {
      infer: true,
    });
    try {
      const payload = await this.jwt.verifyAsync<TokenPayload>(token, {
        secret: type === 'access' ? accessSecret : refreshSecret,
        algorithms: ['HS256'],
      });
      if (payload.typ !== type || !payload.sub)
        throw new Error('Wrong token type');
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
