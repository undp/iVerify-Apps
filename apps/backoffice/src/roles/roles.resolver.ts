import { Query, Resolver } from '@nestjs/graphql';
import { RequirePermissions } from '../common/decorators';
import { RoleType } from './dto/roles.types';
import { RolesService } from './roles.service';

@Resolver()
export class RolesResolver {
  constructor(private readonly roles: RolesService) {}

  /** The roles an admin can choose from when adding or editing a user. */
  @RequirePermissions('user.manage')
  @Query(() => [RoleType], { name: 'roles' })
  listRoles() {
    return this.roles.findAll();
  }
}
