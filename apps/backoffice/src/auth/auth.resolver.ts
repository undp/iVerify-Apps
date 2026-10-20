import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthUser } from '../common/auth-user';
import { AuthService } from './auth.service';
import {
  AllowPendingPasswordChange,
  ClientIp,
  CurrentUser,
  LimitLoginRequests,
  Public,
} from '../common/decorators';
import {
  AuthPayloadType,
  AuthUserType,
  ChangePasswordInput,
  LoginInput,
  UpdateMyProfileInput,
} from './dto/auth.types';

@Resolver()
export class AuthResolver {
  constructor(private readonly auth: AuthService) {}

  /** Too many wrong passwords block the email for a while; the error code is TOO_MANY_REQUESTS. */
  @Public()
  @LimitLoginRequests()
  @Mutation(() => AuthPayloadType)
  login(@Args('input') input: LoginInput, @ClientIp() ip: string) {
    return this.auth.login(input.email, input.password, ip);
  }

  @Public()
  @Mutation(() => AuthPayloadType)
  refreshTokens(
    @Args('refreshToken') refreshToken: string,
    @ClientIp() ip: string,
  ) {
    return this.auth.refresh(refreshToken, ip);
  }

  @Public()
  @Mutation(() => Boolean)
  logout(@Args('refreshToken') refreshToken: string, @ClientIp() ip: string) {
    return this.auth.logout(refreshToken, ip);
  }

  /** Replaces the signed-in user's password; the way out of a temporary password. */
  @AllowPendingPasswordChange()
  @Mutation(() => AuthPayloadType)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Args('input') input: ChangePasswordInput,
    @ClientIp() ip: string,
  ) {
    return this.auth.changePassword(
      user.id,
      input.currentPassword,
      input.newPassword,
      ip,
    );
  }

  @AllowPendingPasswordChange()
  /** The signed-in user changes their own name or the language the interface opens in. */
  @Mutation(() => AuthUserType)
  updateMyProfile(
    @CurrentUser() user: AuthUser,
    @Args('input') input: UpdateMyProfileInput,
    @ClientIp() ip: string,
  ) {
    return this.auth.updateProfile(user, ip, input);
  }

  @Query(() => AuthUserType)
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
