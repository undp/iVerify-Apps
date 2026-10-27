import {
  Args,
  ID,
  Int,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { ParseUUIDPipe } from '@nestjs/common';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import {
  CreateUserInput,
  toUserType,
  UpdateUserInput,
  UserInvitationType,
  UserType,
} from './dto/users.types';
import { InvitationOutcome, InvitationsService } from './invitations.service';
import { UsersService } from './users.service';

const sent = ({
  user,
  purpose,
  expiresAt,
  emailSent,
  link,
}: InvitationOutcome): UserInvitationType => ({
  user: toUserType(user),
  purpose,
  expiresAt,
  emailSent,
  link,
});

/** User management. Every operation needs the user.manage permission. */
@Resolver(() => UserType)
@RequirePermissions('user.manage')
export class UsersResolver {
  constructor(
    private readonly users: UsersService,
    private readonly invitations: InvitationsService,
  ) {}

  @ResolveField(() => Date, { nullable: true })
  async invitationExpiresAt(@Parent() user: UserType): Promise<Date | null> {
    return (
      (await this.invitations.pendingExpiry([user.id])).get(user.id) ?? null
    );
  }

  @ResolveField(() => Int)
  openStories(@Parent() user: UserType): Promise<number> {
    return this.users.countOpenStories(user.id);
  }

  @Query(() => [UserType], { name: 'users' })
  async listUsers() {
    return (await this.users.findAll()).map(toUserType);
  }

  @Query(() => UserType)
  async user(@Args('id', { type: () => ID }, ParseUUIDPipe) id: string) {
    return toUserType(await this.users.getById(id));
  }

  /**
   * Adds a user and emails them a one-time link to choose their own password (it works once and expires in 7 days). The
   * link comes back in the answer only when no email went out.
   */
  @Mutation(() => UserInvitationType)
  async createUser(
    @Args('input') input: CreateUserInput,
    @CurrentCaller() by: Caller,
  ) {
    return sent(await this.invitations.invite(input, by));
  }

  @Mutation(() => UserType)
  async updateUser(
    @Args('input') input: UpdateUserInput,
    @CurrentCaller() by: Caller,
  ) {
    const { id, ...changes } = input;
    return toUserType(await this.users.update(id, changes, by));
  }

  /** Deactivating a user also ends their sessions. Nobody can deactivate the last user able to manage users. */
  @Mutation(() => UserType)
  async setUserActive(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @Args('isActive') isActive: boolean,
    @CurrentCaller() by: Caller,
  ) {
    return toUserType(await this.users.setActive(id, isActive, by));
  }

  /**
   * Sends the user a new one-time link: their invitation again if they have never signed in, otherwise a password reset,
   * which makes the current password stop working and ends their sessions.
   */
  @Mutation(() => UserInvitationType)
  async resetUserPassword(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return sent(await this.invitations.send(id, by));
  }
}
