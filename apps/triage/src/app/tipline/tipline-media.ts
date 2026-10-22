import { Injectable } from '@nestjs/common';
import { mediaKey } from '@iverify/backoffice-db';
import { S3Service } from '@iverify/s3';
import { TriageConfig } from '../config';

/**
 * Keeps the files people send to a tipline in the back office's bucket, under the names the back office looks them up
 * by (it shows them to staff at GET /tipline/media/:id). They are private: only staff who are signed in see them.
 */
@Injectable()
export class TiplineMedia {
  constructor(
    private readonly s3: S3Service,
    private readonly config: TriageConfig,
  ) {}

  isConfigured(): boolean {
    return !!this.config.submissionsBucket;
  }

  async put(messageId: string, data: Buffer, mimeType: string): Promise<void> {
    await this.s3.uploadFile(
      this.config.submissionsBucket,
      data,
      mimeType,
      `${this.config.submissionsKeyPrefix}${mediaKey(messageId)}`,
      { acl: null },
    );
  }
}
