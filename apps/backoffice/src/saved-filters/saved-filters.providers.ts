import { Provider } from '@nestjs/common';
import { SavedFiltersResolver } from './saved-filters.resolver';
import { SavedFiltersService } from './saved-filters.service';

export const savedFiltersProviders: Provider[] = [
  SavedFiltersService,
  SavedFiltersResolver,
];
