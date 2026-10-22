import { Provider } from '@nestjs/common';
import { IdCountersService } from '../common/id-counters.service';
import { IntakeResolver } from './intake.resolver';
import { IntakeService } from './intake.service';

/** Intakes are recorded by the triage service, straight into the database; here they are listed and decided. */
export const intakeProviders: Provider[] = [
  IdCountersService,
  IntakeService,
  IntakeResolver,
];
