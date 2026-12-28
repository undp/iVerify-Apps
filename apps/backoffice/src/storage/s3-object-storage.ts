import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import { ObjectStorage, StorageError, StoredObject } from './object-storage';

/** What of the S3 client is used, so that a test can stand in for it. */
export interface S3Like {
  send(command: unknown): Promise<unknown>;
}

const TIMEOUT_MS = 30_000;

const statusOf = (error: unknown): number | null => {
  const status = (error as { $metadata?: { httpStatusCode?: number } })
    ?.$metadata?.httpStatusCode;
  return typeof status === 'number' ? status : null;
};

const isMissing = (error: unknown): boolean =>
  statusOf(error) === 404 ||
  ['NoSuchKey', 'NotFound'].includes((error as { name?: string })?.name ?? '');

/**
 * Keeps files in an S3 bucket (or an S3-compatible server). The bucket stays private: files are read
 * back through the back office, never by an address that anyone can open. Credentials come from the
 * usual AWS places, so in AWS the task's role is all that is needed.
 */
@Injectable()
export class S3ObjectStorage extends ObjectStorage {
  private s3: S3Like | null = null;

  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  isConfigured(): boolean {
    return !!this.settings().bucket;
  }

  async put(key: string, data: Buffer, mimeType: string): Promise<void> {
    await this.run('store', () =>
      this.client().send(
        new PutObjectCommand({
          Bucket: this.bucket(),
          Key: this.keyed(key),
          Body: data,
          ContentType: mimeType,
        }),
      ),
    );
  }

  async get(key: string): Promise<StoredObject | null> {
    try {
      const answer = (await this.run('read', () =>
        this.client().send(
          new GetObjectCommand({ Bucket: this.bucket(), Key: this.keyed(key) }),
        ),
      )) as {
        Body?: { transformToByteArray(): Promise<Uint8Array> };
        ContentType?: string;
      };
      if (!answer.Body) return null;
      return {
        data: Buffer.from(await answer.Body.transformToByteArray()),
        mimeType: answer.ContentType ?? 'application/octet-stream',
      };
    } catch (error) {
      if (error instanceof StorageError && error.missing) {
        return null;
      }
      throw error;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.run('check', () =>
        this.client().send(
          new HeadObjectCommand({
            Bucket: this.bucket(),
            Key: this.keyed(key),
          }),
        ),
      );
      return true;
    } catch (error) {
      if (error instanceof StorageError && error.missing) {
        return false;
      }
      throw error;
    }
  }

  async mimeType(key: string): Promise<string | null> {
    try {
      const answer = (await this.run('check', () =>
        this.client().send(
          new HeadObjectCommand({
            Bucket: this.bucket(),
            Key: this.keyed(key),
          }),
        ),
      )) as { ContentType?: string };
      return answer.ContentType ?? 'application/octet-stream';
    } catch (error) {
      if (error instanceof StorageError && error.missing) {
        return null;
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.run('remove', () =>
        this.client().send(
          new DeleteObjectCommand({
            Bucket: this.bucket(),
            Key: this.keyed(key),
          }),
        ),
      );
    } catch (error) {
      if (error instanceof StorageError && error.missing) {
        return;
      }
      throw error;
    }
  }

  /** The connection, made the first time it is needed. */
  protected client(): S3Like {
    if (!this.s3) {
      const { region, endpoint, forcePathStyle } = this.settings();
      this.s3 = new S3Client({
        region,
        endpoint,
        forcePathStyle,
        // Only checksum what S3 insists on, which S3-compatible servers also cope with
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        requestHandler: {
          requestTimeout: TIMEOUT_MS,
          connectionTimeout: TIMEOUT_MS,
        },
      }) as unknown as S3Like;
    }
    return this.s3;
  }

  private settings() {
    return this.config.get('storage', { infer: true });
  }

  private bucket(): string {
    const { bucket } = this.settings();
    if (!bucket) throw new StorageError('File storage is not set up', false);
    return bucket;
  }

  private keyed(key: string): string {
    return `${this.settings().keyPrefix}${key}`;
  }

  /** Turns whatever S3 says into a StorageError that says whether to try again. */
  private async run<T>(what: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof StorageError) throw error;
      if (isMissing(error)) {
        throw new StorageError(
          `Could not ${what} the file: there is none`,
          false,
          true,
        );
      }
      const status = statusOf(error);
      // Refused (bad credentials, no such bucket, no permission): someone has to fix it
      const retryable =
        status === null || status === 408 || status === 429 || status >= 500;
      const reason = (error as Error)?.message ?? 'unknown error';
      throw new StorageError(
        `Could not ${what} the file in storage: ${reason}`,
        retryable,
      );
    }
  }
}
