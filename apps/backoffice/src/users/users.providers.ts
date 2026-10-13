import { Provider } from '@nestjs/common';
import { UsersService } from './users.service';

export const usersProviders: Provider[] = [UsersService];
