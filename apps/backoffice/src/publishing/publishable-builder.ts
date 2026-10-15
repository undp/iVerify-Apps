import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CategoriesService } from '../categories/categories.service';
import { AppConfig } from '../config/configuration';
import { Story } from '../database/entities/story.entity';
import { MediaService } from '../media/media.service';
import { VerdictsService } from '../verdicts/verdicts.service';
import { StorageError } from '../storage/object-storage';
import { PublishableStory, PublishingError } from './content-publisher';

/**
 * Assembles the publishing fields of a story: its own texts, and the names of its verdict and
 * category in the language the site is published in. This is all a bridge gets to see of a story.
 */
@Injectable()
export class PublishableBuilder {
  constructor(
    private readonly verdicts: VerdictsService,
    private readonly categories: CategoriesService,
    private readonly media: MediaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async build(story: Story): Promise<PublishableStory> {
    const { language } = this.config.get('publishing', { infer: true });
    const [verdict, category, image] = await Promise.all([
      story.verdictId
        ? this.verdicts.get(story.verdictId, language)
        : Promise.resolve(null),
      story.categoryId
        ? this.categories.get(story.categoryId, language)
        : Promise.resolve(null),
      this.media.imageForPublication(story).catch((error) => {
        // Not being able to read the picture is a failure to publish, to be tried again if it can be
        if (error instanceof StorageError) {
          throw new PublishingError(
            `The picture could not be read: ${error.message}`,
            error.retryable,
          );
        }
        throw error;
      }),
    ]);
    return {
      storyId: story.storyId,
      legacyId: story.checkId === null ? null : String(story.checkId),
      language,
      title: story.title,
      subtitle: story.subtitle,
      claim: story.claim,
      ratingJustification: story.ratingJustification,
      evidenceAndReferences: story.evidenceAndReferences,
      tags: story.tags,
      verdict: verdict?.name ?? null,
      category: category?.name ?? null,
      image,
    };
  }

  /**
   * A fingerprint of what the site is shown. Two builds with the same fingerprint publish the same
   * thing, so a story whose fingerprint differs from the one last sent has changed since.
   */
  fingerprint(publishable: PublishableStory): string {
    // The picture counts by its hash, so the fingerprint stays small
    const { image, ...rest } = publishable;
    return createHash('sha256')
      .update(
        JSON.stringify({
          ...rest,
          image: image && { hash: image.hash, mimeType: image.mimeType },
        }),
      )
      .digest('hex');
  }
}
