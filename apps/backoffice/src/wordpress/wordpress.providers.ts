import { Provider } from '@nestjs/common';
import { DigestSource } from '../notifications/digest-source';
import { ContentPublisher } from '../publishing/content-publisher';
import { WordPressClient } from './wordpress.client';
import { WordPressDigestSource } from './wordpress.digest-source';
import { WordPressPublisher } from './wordpress.publisher';

/**
 * The WordPress bridge. Everything else asks for a ContentPublisher; this is what it gets. Another
 * site type would be another bridge bound here.
 */
export const wordpressProviders: Provider[] = [
  WordPressClient,
  WordPressPublisher,
  WordPressDigestSource,
  { provide: ContentPublisher, useExisting: WordPressPublisher },
  { provide: DigestSource, useExisting: WordPressDigestSource },
];
