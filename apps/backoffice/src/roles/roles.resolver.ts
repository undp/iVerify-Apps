import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators';
import { PERMISSION_DESCRIPTIONS, PERMISSIONS } from '../common/permissions';
import {
  CreateRoleInput,
  PermissionType,
  RoleType,
  toRoleType,
  UpdateRoleInput,
} from './dto/roles.types';
import { RoleManagementService } from './role-management.service';

@Resolver()
export class RolesResolver {
  constructor(private readonly roles: RoleManagementService) {}

  /** The roles with their permissions, for the permission grid and for choosing a role when editing a user. */
  @RequireAnyPermission('user.manage', 'role.manage')
  @Query(() => [RoleType], { name: 'roles' })
  async listRoles(
    @Args('languageCode', { type: () => String, nullable: true })
    languageCode?: string,
  ) {
    return (await this.roles.list(languageCode)).map(toRoleType);
  }

  /** Every permission the system knows, in the order the grid should show them. */
  @RequirePermissions('role.manage')
  @Query(() => [PermissionType], { name: 'permissions' })
  listPermissions(): PermissionType[] {
    return PERMISSIONS.map((name) => ({
      name,
      group: name.split('.')[0],
      description: PERMISSION_DESCRIPTIONS[name],
    }));
  }

  @RequirePermissions('role.manage')
  @Mutation(() => RoleType)
  async createRole(
    @Args('input') input: CreateRoleInput,
    @CurrentCaller() by: Caller,
  ) {
    return toRoleType(await this.roles.create(input, by));
  }

  /**
   * Renames a role or replaces its permissions. Refused when it would leave nobody active
   * able to manage users or roles.
   */
  @RequirePermissions('role.manage')
  @Mutation(() => RoleType)
  async updateRole(
    @Args('input') input: UpdateRoleInput,
    @CurrentCaller() by: Caller,
  ) {
    const { id, ...changes } = input;
    return toRoleType(await this.roles.update(id, changes, by));
  }

  /** Only a role without users can be deleted. */
  @RequirePermissions('role.manage')
  @Mutation(() => Boolean)
  deleteRole(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return this.roles.remove(id, by);
  }
}
