import { Provider, Type } from '@nestjs/common';
import { InvitationsService } from './invitations.service';
import { UsersController } from './users.controller';
import { UsersResolver } from './users.resolver';
import { UsersService } from './users.service';

export const usersProviders: Provider[] = [
  UsersService,
  InvitationsService,
  UsersResolver,
];

export const usersControllers: Type[] = [UsersController];
