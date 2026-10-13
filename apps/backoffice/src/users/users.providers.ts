import { Provider } from '@nestjs/common';
import { UsersResolver } from './users.resolver';
import { UsersService } from './users.service';

export const usersProviders: Provider[] = [UsersService, UsersResolver];
