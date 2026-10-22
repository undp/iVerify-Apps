import { Provider, Type } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersResolver } from './users.resolver';
import { UsersService } from './users.service';

export const usersProviders: Provider[] = [UsersService, UsersResolver];

export const usersControllers: Type[] = [UsersController];
