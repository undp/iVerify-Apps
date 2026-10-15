import { Provider } from '@nestjs/common';
import { ContentPublisher } from '../publishing/content-publisher';
import { WordPressClient } from './wordpress.client';
import { WordPressPublisher } from './wordpress.publisher';

/**
 * The WordPress bridge. Everything else asks for a ContentPublisher; this is what it gets. Another
 * site type would be another bridge bound here.
 */
export const wordpressProviders: Provider[] = [
  WordPressClient,
  WordPressPublisher,
  { provide: ContentPublisher, useExisting: WordPressPublisher },
];
