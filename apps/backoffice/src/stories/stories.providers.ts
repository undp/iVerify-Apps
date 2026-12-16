import { Provider, Type } from '@nestjs/common';
import { EvidenceController } from './evidence.controller';
import { StoriesResolver } from './stories.resolver';
import { StoriesService } from './stories.service';
import { TextImageController } from './text-image.controller';

export const storiesProviders: Provider[] = [StoriesService, StoriesResolver];

export const storiesControllers: Type[] = [
  EvidenceController,
  TextImageController,
];
