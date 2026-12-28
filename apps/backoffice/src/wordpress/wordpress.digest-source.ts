import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import { DigestItem, DigestSource } from '../notifications/digest-source';
import { decodeEntities } from './entities';
import { WordPressClient } from './wordpress.client';

/**
 * Gives the digest what the WordPress site has: the subscribers of its newsletter plugin, which is
 * asked the way the old publisher asked, and the posts published lately with their pictures.
 */
@Injectable()
export class WordPressDigestSource extends DigestSource {
  private readonly logger = new Logger(WordPressDigestSource.name);

  constructor(
    private readonly client: WordPressClient,
    private readonly config: ConfigService<AppConfig, true>,
  ) {
    super();
  }

  isConfigured(): boolean {
    return (
      this.client.isConfigured() &&
      !!this.config.get('digest', { infer: true }).subscribersApiKey
    );
  }

  subscribers(): Promise<string[]> {
    const { subscribersApiKey } = this.config.get('digest', { infer: true });
    return this.client.listSubscribers(subscribersApiKey as string);
  }

  async itemsSince(since: Date): Promise<DigestItem[]> {
    const posts = await this.client.listPostsSince(since);
    return Promise.all(
      posts.map(async (post) => ({
        title: decodeEntities(post.title.rendered),
        link: post.link,
        thumbnailUrl: await this.thumbnail(post.featured_media),
        // WordPress gives the time in UTC without saying so
        publishedAt: new Date(`${post.date_gmt}Z`),
      })),
    );
  }

  /** A post without a picture, or whose picture cannot be read, is listed without one. */
  private async thumbnail(mediaId: number): Promise<string | null> {
    if (!mediaId) return null;
    try {
      return await this.client.mediaAddress(mediaId);
    } catch (error) {
      this.logger.warn(
        `Could not read the picture of a post: ${(error as Error).message}`,
      );
      return null;
    }
  }
}
