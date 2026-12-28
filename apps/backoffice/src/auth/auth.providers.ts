import { Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthResolver } from './auth.resolver';
import { AuthUserFieldsResolver } from './auth-user-fields.resolver';
import { AuthService } from './auth.service';
import { BootstrapService } from './bootstrap.service';
import {
  CREDENTIALS_VERIFIER,
  LocalCredentialsVerifier,
} from './credentials-verifier';
import { AuthGuard } from './guards/auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { PasswordService } from './password.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { TokenService } from './token.service';

/** Login and tokens, the global guards, and the start-up seeding of roles and the first Admin. */
export const authProviders: Provider[] = [
  AuthService,
  AuthResolver,
  AuthUserFieldsResolver,
  PasswordService,
  TokenService,
  RefreshTokensService,
  BootstrapService,
  { provide: CREDENTIALS_VERIFIER, useClass: LocalCredentialsVerifier },
  // Order matters: sign-in is checked first, then the permissions of the signed-in user
  { provide: APP_GUARD, useClass: AuthGuard },
  { provide: APP_GUARD, useClass: PermissionsGuard },
];
