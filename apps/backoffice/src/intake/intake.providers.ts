import { Provider, Type } from '@nestjs/common';
import { IdCountersService } from '../common/id-counters.service';
import { IntakeController } from './intake.controller';
import { IntakeResolver } from './intake.resolver';
import { IntakeService } from './intake.service';

export const intakeProviders: Provider[] = [
  IdCountersService,
  IntakeService,
  IntakeResolver,
];

export const intakeControllers: Type[] = [IntakeController];
