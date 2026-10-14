import { Provider } from '@nestjs/common';
import { StoriesResolver } from './stories.resolver';
import { StoriesService } from './stories.service';

export const storiesProviders: Provider[] = [StoriesService, StoriesResolver];
