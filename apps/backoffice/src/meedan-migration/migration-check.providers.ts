import { Provider } from '@nestjs/common';
import { MeedanClient } from './meedan.client';
import { MigrationCheckResolver } from './migration-check.resolver';
import { MigrationCheckService } from './migration-check.service';

export const migrationCheckProviders: Provider[] = [
  MeedanClient,
  MigrationCheckService,
  MigrationCheckResolver,
];
