import { Provider } from '@nestjs/common';
import { CategoriesResolver } from './categories.resolver';
import { CategoriesService } from './categories.service';

export const categoriesProviders: Provider[] = [
  CategoriesService,
  CategoriesResolver,
];
