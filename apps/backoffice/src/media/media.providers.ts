import { Provider, Type } from '@nestjs/common';
import {
  StoryImageController,
  StorySettingsController,
} from './media.controller';
import { MediaResolver } from './media.resolver';
import { MediaService } from './media.service';
import { RemoteImageFetcher } from './remote-image';

export const mediaProviders: Provider[] = [
  MediaService,
  MediaResolver,
  RemoteImageFetcher,
];

export const mediaControllers: Type[] = [
  StoryImageController,
  StorySettingsController,
];
