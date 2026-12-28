import { Provider, Type } from '@nestjs/common';
import { VerdictsController } from './verdicts.controller';
import { VerdictsResolver } from './verdicts.resolver';
import { VerdictsService } from './verdicts.service';

export const verdictsProviders: Provider[] = [
  VerdictsService,
  VerdictsResolver,
];

export const verdictsControllers: Type[] = [VerdictsController];
