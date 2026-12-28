import { Provider } from '@nestjs/common';
import { TranslationsService } from '../translations/translations.service';
import { LanguagesResolver } from './languages.resolver';
import { LanguagesService } from './languages.service';

/** The system's languages, and the lookup of texts written per language (they need each other). */
export const languagesProviders: Provider[] = [
  LanguagesService,
  TranslationsService,
  LanguagesResolver,
];
