import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  fileFingerprint,
  Intake,
  mediaIdOf,
  mediaKey,
} from '@iverify/backoffice-db';
import { ObjectStorage } from '../storage/object-storage';

const BATCH = 50;
/** Storage failing for this many intakes in a row means it is down: stop, and try again at the next start */
const GIVE_UP_AFTER = 3;

/**
 * Takes the fingerprint of the files that came to the tipline before the fingerprints were kept, so that the same file
 * sent again is recognised against them too. It runs once in the background when the back office starts and stops when
 * nothing is left; intakes with nothing to do are not touched. Files on the web (the website form's) were not kept by
 * this back office, so those from before are left without one.
 */
@Injectable()
export class IntakeFingerprints implements OnApplicationBootstrap {
  private readonly logger = new Logger(IntakeFingerprints.name);

  constructor(
    @InjectRepository(Intake) private readonly intakes: Repository<Intake>,
    private readonly storage: ObjectStorage,
  ) {}

  onApplicationBootstrap(): void {
    // Not waited for: the back office is ready while this goes on
    void this.backfill().catch((error: Error) =>
      this.logger.error(`Fingerprinting old files stopped: ${error.message}`),
    );
  }

  /** How many intakes were completed. */
  async backfill(): Promise<number> {
    if (!this.storage.isConfigured()) return 0;
    const seen = new Set<string>();
    let completed = 0;
    // Intakes left for the next start stay in the search, so the next batch begins after them
    let left = 0;
    let failedInARow = 0;
    for (;;) {
      const batch = (
        await this.intakes
          .createQueryBuilder('intake')
          .where(
            'cardinality(intake.attachmentHashes) < cardinality(intake.attachmentUrls)',
          )
          .orderBy('intake.receivedAt', 'DESC')
          .addOrderBy('intake.id', 'ASC')
          .skip(left)
          .take(BATCH)
          .getMany()
      ).filter((intake) => !seen.has(intake.id));
      if (!batch.length) break;
      for (const intake of batch) {
        seen.add(intake.id);
        const hashes: string[] = [];
        let unreadable = false;
        for (const address of intake.attachmentUrls) {
          const hash = await this.fingerprintOf(address);
          if (hash === null) unreadable = true;
          hashes.push(hash ?? '');
        }
        // Storage was not working just now: leave it for the next start, rather than call these files unknown for good
        if (unreadable) {
          left += 1;
          failedInARow += 1;
          if (failedInARow >= GIVE_UP_AFTER) {
            this.logger.warn(
              'Storage is not answering: the rest of the older files will be fingerprinted at the next start',
            );
            return completed;
          }
          continue;
        }
        failedInARow = 0;
        // Only if nobody completed it meanwhile
        await this.intakes
          .createQueryBuilder()
          .update(Intake)
          .set({ attachmentHashes: hashes })
          .where('id = :id', { id: intake.id })
          .andWhere(
            'cardinality("attachmentHashes") < cardinality("attachmentUrls")',
          )
          .execute();
        completed += 1;
      }
    }
    if (completed) {
      this.logger.log(`Fingerprinted the files of ${completed} older intakes`);
    }
    return completed;
  }

  /**
   * The fingerprint of a file the tipline kept; an empty text when it is not one of those or is no longer there; null
   * when storage failed, which may pass.
   */
  private async fingerprintOf(address: string): Promise<string | null> {
    const id = mediaIdOf(address);
    if (!id) return '';
    try {
      const file = await this.storage.get(mediaKey(id));
      return file ? fileFingerprint(file.data) : '';
    } catch (error) {
      this.logger.warn(
        `A file of an older intake could not be read (${id}): ${(error as Error).message}`,
      );
      return null;
    }
  }
}
