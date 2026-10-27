import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthUser } from '../common/auth-user';
import { InvitationsService } from '../users/invitations.service';
import { AuthService } from './auth.service';
import {
  AllowPendingPasswordChange,
  ClientIp,
  CurrentUser,
  LimitLoginRequests,
  Public,
} from '../common/decorators';
import {
  AcceptInvitationInput,
  AuthPayloadType,
  AuthUserType,
  InvitationInfoType,
  InvitationStateEnum,
  ChangePasswordInput,
  LoginInput,
  UpdateMyProfileInput,
} from './dto/auth.types';

@Resolver()
export class AuthResolver {
  constructor(
    private readonly auth: AuthService,
    private readonly invitations: InvitationsService,
  ) {}

  /** Too many wrong passwords block the email for a while; the error code is TOO_MANY_REQUESTS. */
  @Public()
  @LimitLoginRequests()
  @Mutation(() => AuthPayloadType)
  login(@Args('input') input: LoginInput, @ClientIp() ip: string) {
    return this.auth.login(input.email, input.password, ip);
  }

  /**
   * What the page behind the link in an invitation shows: whether the link can still be used, and who it is for. Anyone with
   * the link can ask; the secret in it is what makes it theirs.
   */
  @Public()
  @LimitLoginRequests()
  @Query(() => InvitationInfoType)
  async invitation(@Args('token') token: string): Promise<InvitationInfoType> {
    const info = await this.invitations.inspect(token);
    return { ...info, state: info.state as InvitationStateEnum };
  }

  /** Chooses the password with the one-time link from an invitation, and signs the person in. The link works once. */
  @Public()
  @LimitLoginRequests()
  @Mutation(() => AuthPayloadType)
  acceptInvitation(
    @Args('input') input: AcceptInvitationInput,
    @ClientIp() ip: string,
  ) {
    return this.auth.acceptInvitation(input.token, input.password, ip);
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
