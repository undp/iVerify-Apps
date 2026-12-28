import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  PutObjectCommandInput,
  ObjectCannedACL,
} from '@aws-sdk/client-s3';

/**
 * Puts files in an S3 bucket. With nothing set it behaves as it always did (us-east-1, public-read objects, the
 * bucket's own address). For a deployment, these settings change that:
 *
 * - `S3_REGION` (or `AWS_REGION`): the region of the bucket.
 * - `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE=true`: an S3-compatible server instead of AWS (for trying things locally).
 * - `S3_OBJECT_ACL`: the ACL put on each object; empty for none, which a bucket with ACLs switched off needs (then
 *   make the files readable with a bucket policy instead).
 * - `S3_PUBLIC_BASE_URL`: the address files are served from (for example a CloudFront address), if it is not the bucket's.
 *
 * Credentials come from the usual AWS places: the task or instance role in AWS, or AWS_ACCESS_KEY_ID and
 * AWS_SECRET_ACCESS_KEY.
 */
@Injectable()
export class S3Service {
  private s3Client: S3Client;

  constructor() {
    const endpoint = process.env.S3_ENDPOINT || undefined;
    this.s3Client = new S3Client({
      region: process.env.S3_REGION || process.env.AWS_REGION || 'us-east-1',
      ...(endpoint
        ? {
            endpoint,
            forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
          }
        : {}),
    });
  }

  /**
   * Puts one file in the bucket and answers with its address. `options.acl` overrides S3_OBJECT_ACL for this file;
   * `null` puts no ACL, so the file is as private as the bucket (for files that are only served behind a sign-in).
   */
  async uploadFile(
    bucketName: string,
    buffer: Buffer | Readable,
    mimeType: string,
    fileKey: string,
    options: {
      acl?: string | null;
      contentDisposition?: string;
      /** The size in bytes; needed when the file comes as a stream, so it need not be kept whole in memory */
      contentLength?: number;
    } = {},
  ): Promise<string> {
    const acl =
      options.acl !== undefined
        ? options.acl
        : (process.env.S3_OBJECT_ACL ?? 'public-read');
    const commandInput: PutObjectCommandInput = {
      Bucket: bucketName,
      Key: fileKey,
      Body: buffer,
      ...(acl ? { ACL: acl as ObjectCannedACL } : {}),
      ...(options.contentDisposition
        ? { ContentDisposition: options.contentDisposition }
        : {}),
      ...(options.contentLength !== undefined
        ? { ContentLength: options.contentLength }
        : {}),
      ContentType: mimeType,
    };

    const command = new PutObjectCommand(commandInput);
    await this.s3Client.send(command);

    return this.addressOf(bucketName, fileKey);
  }

  /** The public address of a file that was put in the bucket. */
  addressOf(bucketName: string, fileKey: string): string {
    const base = process.env.S3_PUBLIC_BASE_URL?.replace(/\/+$/, '');
    if (base) return `${base}/${fileKey}`;
    const endpoint = process.env.S3_ENDPOINT?.replace(/\/+$/, '');
    if (endpoint) return `${endpoint}/${bucketName}/${fileKey}`;
    return `https://${bucketName}.s3.amazonaws.com/${fileKey}`;
  }
}
