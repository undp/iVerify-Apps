import { Provider } from '@nestjs/common';
import { PublicationsService } from './publications.service';
import { PublishableBuilder } from './publishable-builder';
import {
  PublicationFreshnessResolver,
  PublishingResolver,
  StoryPublicationResolver,
} from './publishing.resolver';

/**
 * Publishing stories to the public site. It needs a ContentPublisher from a bridge (see the
 * wordpress folder) and knows nothing else about the site.
 */
export const publishingProviders: Provider[] = [
  PublishableBuilder,
  PublicationsService,
  PublishingResolver,
  StoryPublicationResolver,
  PublicationFreshnessResolver,
];
