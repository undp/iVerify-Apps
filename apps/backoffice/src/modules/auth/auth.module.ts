import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AUTH_ENTITIES } from './auth.entities';
import { AuthResolver } from './authentication/auth.resolver';
import { AuthService } from './authentication/auth.service';
import {
  CREDENTIALS_VERIFIER,
  LocalCredentialsVerifier,
} from './authentication/credentials-verifier';
import { PasswordService } from './authentication/password.service';
import { TokenService } from './authentication/token.service';
import { BootstrapService } from './bootstrap.service';
import { AuthGuard } from './guards/auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { RolesService } from './roles/roles.service';
import { UsersService } from './users/users.service';

/** Who you are and what you may do: login and tokens, users, roles and the permission grid. */
@Module({
  imports: [JwtModule.register({}), TypeOrmModule.forFeature(AUTH_ENTITIES)],
  providers: [
    AuthService,
    AuthResolver,
    PasswordService,
    TokenService,
    UsersService,
    RolesService,
    BootstrapService,
    { provide: CREDENTIALS_VERIFIER, useClass: LocalCredentialsVerifier },
    // Order matters: sign-in is checked first, then the permissions of the signed-in user
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AuthModule {}
