import { Provider } from '@nestjs/common';
import { RolesService } from './roles.service';

export const rolesProviders: Provider[] = [RolesService];
