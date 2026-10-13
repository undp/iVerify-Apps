import { Provider } from '@nestjs/common';
import { RolesResolver } from './roles.resolver';
import { RolesService } from './roles.service';

export const rolesProviders: Provider[] = [RolesService, RolesResolver];
