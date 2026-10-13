import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { RefreshToken } from '../database/entities/refresh-token.entity';

/** Owns the refresh token records. Other features revoke sessions through this service. */
@Injectable()
export class RefreshTokensService {
  constructor(
    @InjectRepository(RefreshToken)
    private readonly tokens: Repository<RefreshToken>,
  ) {}

  async store(id: string, userId: string, expiresAt: Date): Promise<void> {
    await this.tokens.insert({ id, userId, expiresAt });
  }

  /** Revokes one token. Returns false when it was unknown or had already been revoked. */
  async revoke(id: string, userId: string): Promise<boolean> {
    const result = await this.tokens.update(
      { id, userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    return !!result.affected;
  }

  /** Ends every session of the user. */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.tokens.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }
}
