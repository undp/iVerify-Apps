import { Injectable } from '@nestjs/common';
import { User } from '../database/entities/user.entity';
import { UsersService } from '../users/users.service';
import { PasswordService } from './password.service';

export const CREDENTIALS_VERIFIER = Symbol('CREDENTIALS_VERIFIER');

/**
 * The one place that decides whether an email and password are valid. Login only
 * talks to this interface, so using another source of users (for example WordPress,
 * if the client still wants it) means providing a different implementation.
 */
export interface CredentialsVerifier {
  /** Returns the active user, or null when the credentials are not valid */
  verify(email: string, password: string): Promise<User | null>;
}

/** Checks the credentials against the Backoffice's own user table. */
@Injectable()
export class LocalCredentialsVerifier implements CredentialsVerifier {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
  ) {}

  async verify(email: string, password: string): Promise<User | null> {
    const user = await this.users.findByEmail(email);
    if (!user?.passwordHash) {
      await this.passwords.spendVerificationTime(password);
      return null;
    }
    const valid = await this.passwords.verify(password, user.passwordHash);
    return valid && user.isActive ? user : null;
  }
}
