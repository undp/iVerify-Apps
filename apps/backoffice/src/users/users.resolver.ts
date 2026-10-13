import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ParseUUIDPipe } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators';
import {
  CreateUserInput,
  toUserType,
  UpdateUserInput,
  UserType,
  UserWithTemporaryPasswordType,
} from './dto/users.types';
import { UsersService, UserWithTemporaryPassword } from './users.service';

const withPassword = ({
  user,
  temporaryPassword,
}: UserWithTemporaryPassword): UserWithTemporaryPasswordType => ({
  user: toUserType(user),
  temporaryPassword,
});

/** User management. Every operation needs the user.manage permission. */
@Resolver()
@RequirePermissions('user.manage')
export class UsersResolver {
  constructor(private readonly users: UsersService) {}

  @Query(() => [UserType], { name: 'users' })
  async listUsers() {
    return (await this.users.findAll()).map(toUserType);
  }

  @Query(() => UserType)
  async user(@Args('id', { type: () => ID }, ParseUUIDPipe) id: string) {
    return toUserType(await this.users.getById(id));
  }

  /** Adds a user with a system-generated password, returned once, which they must change at first sign-in. */
  @Mutation(() => UserWithTemporaryPasswordType)
  async createUser(@Args('input') input: CreateUserInput) {
    return withPassword(await this.users.createWithTemporaryPassword(input));
  }

  @Mutation(() => UserType)
  async updateUser(@Args('input') input: UpdateUserInput) {
    const { id, ...changes } = input;
    return toUserType(await this.users.update(id, changes));
  }

  /** Deactivating a user also ends their sessions. Nobody can deactivate the last user able to manage users. */
  @Mutation(() => UserType)
  async setUserActive(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @Args('isActive') isActive: boolean,
  ) {
    return toUserType(await this.users.setActive(id, isActive));
  }

  /** Gives the user a new system-generated password, returned once, and ends their sessions. */
  @Mutation(() => UserWithTemporaryPasswordType)
  async resetUserPassword(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
  ) {
    return withPassword(await this.users.resetPassword(id));
  }
}
