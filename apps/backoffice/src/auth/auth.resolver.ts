import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthUser } from '../common/auth-user';
import { AuthService } from './auth.service';
import {
  AllowPendingPasswordChange,
  CurrentUser,
  Public,
} from '../common/decorators';
import {
  AuthPayloadType,
  AuthUserType,
  ChangePasswordInput,
  LoginInput,
} from './dto/auth.types';

@Resolver()
export class AuthResolver {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Mutation(() => AuthPayloadType)
  login(@Args('input') input: LoginInput) {
    return this.auth.login(input.email, input.password);
  }

  @Public()
  @Mutation(() => AuthPayloadType)
  refreshTokens(@Args('refreshToken') refreshToken: string) {
    return this.auth.refresh(refreshToken);
  }

  @Public()
  @Mutation(() => Boolean)
  logout(@Args('refreshToken') refreshToken: string) {
    return this.auth.logout(refreshToken);
  }

  /** Replaces the signed-in user's password; the way out of a temporary password. */
  @AllowPendingPasswordChange()
  @Mutation(() => AuthPayloadType)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Args('input') input: ChangePasswordInput,
  ) {
    return this.auth.changePassword(
      user.id,
      input.currentPassword,
      input.newPassword,
    );
  }

  @AllowPendingPasswordChange()
  @Query(() => AuthUserType)
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
