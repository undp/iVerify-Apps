import { Provider, Type } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthResolver } from './health.resolver';
import { HealthService } from './health.service';

export const healthControllers: Type[] = [HealthController];
export const healthProviders: Provider[] = [HealthService, HealthResolver];
