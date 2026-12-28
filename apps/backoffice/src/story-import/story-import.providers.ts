import { Provider } from '@nestjs/common';
import { StoryImportResolver } from './story-import.resolver';
import { StoryImportService } from './story-import.service';

export const storyImportProviders: Provider[] = [
  StoryImportService,
  StoryImportResolver,
];
