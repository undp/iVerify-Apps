import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CategoriesService } from '../categories/categories.service';
import { AppConfig } from '../config/configuration';
import { EvidenceItem, Story } from '@iverify/backoffice-db';
import { extensionOf } from '../media/image-info';
import { MediaService } from '../media/media.service';
import {
  evidenceFileKey,
  evidenceFileKind,
  evidenceOf,
} from '../stories/evidence';
import { textImageKey, textImagesIn } from '../stories/text-images';
import { VerdictsService } from '../verdicts/verdicts.service';
import { ObjectStorage, StorageError } from '../storage/object-storage';
import {
  PublishableEvidenceFile,
  PublishableStory,
  PublishableTextImage,
  PublishingError,
} from './content-publisher';

/** The endings of the files that are not pictures; the website tells a file's type by its ending */
const FILE_EXTENSIONS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'application/pdf': 'pdf',
};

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
    private readonly storage: ObjectStorage,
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
      evidenceFiles: this.evidenceFiles(story),
      textImages: this.textImages(story),
    };
  }

  /**
   * The pictures the justification shows. As with the files of the references, only what tells them apart is read here; a
   * picture is read when the bridge asks for it.
   */
  private textImages(story: Story): PublishableTextImage[] {
    return textImagesIn(story.ratingJustification, story.id).map(
      (image, index) => ({
        ...image,
        load: async () => {
          const label = `Picture ${index + 1} of the justification`;
          let stored;
          try {
            stored = await this.storage.get(
              textImageKey(story.storyId, image.id),
            );
          } catch (error) {
            if (error instanceof StorageError) {
              throw new PublishingError(
                `${label} could not be read: ${error.message}`,
                error.retryable,
              );
            }
            throw error;
          }
          if (!stored) {
            throw new PublishingError(
              `${label} is missing from storage: add it again`,
              false,
            );
          }
          return {
            data: stored.data,
            mimeType: stored.mimeType,
            fileName: `${story.storyId.toLowerCase()}-text-${index + 1}.${extensionOf(stored.mimeType)}`,
          };
        },
      }),
    );
  }

  /**
   * The files of the story's references. Only what tells them apart is read here, since this is built every time
   * the story is looked at; a file is read when the bridge asks for it (`load`), which it does only for one it has to send.
   */
  private evidenceFiles(story: Story): PublishableEvidenceFile[] {
    const files: PublishableEvidenceFile[] = [];
    evidenceOf(story).forEach((item: EvidenceItem, index) => {
      const file = item.file;
      if (!file) return;
      const kind = evidenceFileKind(file.mimeType) ?? 'image';
      const number = index + 1;
      const mimeType = file.mimeType.toLowerCase();
      const extension = FILE_EXTENSIONS[mimeType] ?? extensionOf(mimeType);
      files.push({
        number,
        id: item.id,
        title: item.title,
        link: item.link,
        kind,
        mimeType: file.mimeType,
        // Files kept before the hash was added are told apart by what the story says about them
        hash: file.hash ?? `${file.size}:${file.mimeType}:${file.name}`,
        fileName: `${story.storyId.toLowerCase()}-evidence-${number}.${extension}`,
        load: async () => {
          const label = `The file of reference [${number}] (${item.title})`;
          let stored;
          try {
            stored = await this.storage.get(
              evidenceFileKey(story.storyId, item.id),
            );
          } catch (error) {
            if (error instanceof StorageError) {
              throw new PublishingError(
                `${label} could not be read: ${error.message}`,
                error.retryable,
              );
            }
            throw error;
          }
          if (!stored) {
            throw new PublishingError(
              `${label} is missing from storage: add it again`,
              false,
            );
          }
          return stored.data;
        },
      });
    });
    return files;
  }

  /**
   * A fingerprint of what the site is shown. Two builds with the same fingerprint publish the same
   * thing, so a story whose fingerprint differs from the one last sent has changed since.
   */
  fingerprint(publishable: PublishableStory): string {
    // The picture counts by its hash, so the fingerprint stays small
    const { image, evidenceFiles, ...rest } = publishable;
    return createHash('sha256')
      .update(
        JSON.stringify({
          ...rest,
          // Left out: the pictures of the justification are in its text, by addresses that change when they do
          textImages: undefined,
          image: image && { hash: image.hash, mimeType: image.mimeType },
          // Left out when there are none, so a story published before the files were sent does not read as changed
          ...(evidenceFiles.length
            ? {
                evidenceFiles: evidenceFiles.map(
                  ({ id, number, hash, mimeType, title, link }) => ({
                    id,
                    number,
                    hash,
                    mimeType,
                    title,
                    link,
                  }),
                ),
              }
            : {}),
        }),
      )
      .digest('hex');
  }
}
