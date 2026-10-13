import { Provider } from '@nestjs/common';
import { CriteriaResolver } from './criteria.resolver';
import { CriteriaService } from './criteria.service';

export const criteriaProviders: Provider[] = [
  CriteriaService,
  CriteriaResolver,
];
