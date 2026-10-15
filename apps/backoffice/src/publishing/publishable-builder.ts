import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CategoriesService } from '../categories/categories.service';
import { AppConfig } from '../config/configuration';
import { Story } from '../database/entities/story.entity';
import { VerdictsService } from '../verdicts/verdicts.service';
import { PublishableStory } from './content-publisher';

/**
 * Assembles the publishing fields of a story: its own texts, and the names of its verdict and
 * category in the language the site is published in. This is all a bridge gets to see of a story.
 */
@Injectable()
export class PublishableBuilder {
  constructor(
    private readonly verdicts: VerdictsService,
    private readonly categories: CategoriesService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async build(story: Story): Promise<PublishableStory> {
    const { language } = this.config.get('publishing', { infer: true });
    const [verdict, category] = await Promise.all([
      story.verdictId
        ? this.verdicts.get(story.verdictId, language)
        : Promise.resolve(null),
      story.categoryId
        ? this.categories.get(story.categoryId, language)
        : Promise.resolve(null),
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
    };
  }

  /**
   * A fingerprint of what the site is shown. Two builds with the same fingerprint publish the same
   * thing, so a story whose fingerprint differs from the one last sent has changed since.
   */
  fingerprint(publishable: PublishableStory): string {
    return createHash('sha256')
      .update(JSON.stringify(publishable))
      .digest('hex');
  }
}
