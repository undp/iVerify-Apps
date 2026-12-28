import { Provider } from '@nestjs/common';
import { RoleManagementService } from './role-management.service';
import { RolesResolver } from './roles.resolver';
import { RolesService } from './roles.service';

export const rolesProviders: Provider[] = [
  RolesService,
  RoleManagementService,
  RolesResolver,
];
