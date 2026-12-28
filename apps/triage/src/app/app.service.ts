import { createHash, randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { open, stat } from 'fs/promises';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { UnitedwaveClientService } from '@iverify/unitedwave-client';
import { S3Service } from '@iverify/s3';
import { TriageConfig } from './config';
import {
  fileFingerprint,
  fileFingerprintOfStream,
  IntakeRequest,
  IntakeValidationError,
} from '@iverify/backoffice-db';
import { BackofficeStores } from './backoffice/backoffice-stores';

const UPLOAD_MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/x-mp3': 'audio/mpeg',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'application/ogg': 'audio/ogg',
  'audio/wave': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
};

/**
 * The only types a file is stored with in the bucket, which serves its files publicly: pictures, PDF, audio and video.
 * Any other file (a web page, a vector picture, a script) is kept as plain binary, so it is never served as something a
 * browser would run.
 */
const STORED_AS_SENT = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
]);

/**
 * What the file is called in the bucket and in the download. Any kind of file may be sent, so a type that is not
 * written as type/subtype (or is missing) becomes a plain binary file.
 */
const normalizeUploadMime = (mimeType: unknown): string => {
  const raw = String(mimeType ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const mime = UPLOAD_MIME_ALIASES[raw] ?? raw;
  return /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(mime)
    ? mime
    : 'application/octet-stream';
};

/** The first bytes of an uploaded file, without reading all of it. */
const headOf = async (file: any, length: number): Promise<Buffer> => {
  if (Buffer.isBuffer(file?.buffer)) return file.buffer.subarray(0, length);
  if (!file?.path) return Buffer.alloc(0);
  const handle = await open(file.path, 'r');
  try {
    const head = Buffer.alloc(length);
    const { bytesRead } = await handle.read(head, 0, length, 0);
    return head.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
};

const MAX_UPLOAD_FILES = 5;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const RadioFilterConvert = {
  'Désinfo - Politique': 'POLITIQUE',
  'Désinfo - Sécurité': 'SÉCURITÉ',
  'Désinfo - Genre et Société': 'GENRE ET SOCIÉTÉ',
  'Désinfo - Environment et Santé': 'ENVIRONNEMENT ET SANTÉ',
  'Désinfo - Economie': 'ECONOMIE',
};

@Injectable()
export class AppService {
  private readonly logger = new Logger('TriageAppService');

  constructor(
    private unitedwaveClient: UnitedwaveClientService,
    private config: TriageConfig,
    private backoffice: BackofficeStores,
    private s3: S3Service,
  ) {}

  async pullRadioMessages(): Promise<any> {
    if (this.config.enableRadioMessages != 'true') {
      this.logger.log('Radio messages feature disabled');
      return;
    }
    let startTime: string | undefined;
    try {
      startTime = await this.latestRadioStartInBackoffice();
    } catch (e) {
      this.logger.error(
        'Finding where the last radio import stopped failed',
        e.message,
      );
      return;
    }

    this.logger.log('Latest radio import start time', startTime);
    const postsCount = await this.unitedwaveClient
      .getPostsCount(startTime)
      .toPromise();
    this.logger.log('Latest unitedwaveClient count', postsCount);
    const postsPerPage = 50;
    const pageCount = Math.ceil(Number(postsCount) / postsPerPage);
    const pageIndex = pageCount - 1;
    let createdItems = [];
    let createdPosts = [];
    for (let page = pageIndex; page >= 0; page--) {
      const list = await this.unitedwaveClient.getPosts(page, startTime);
      for (let i = list.length - 1; i >= 0; i--) {
        const post = list[i];
        const title = ['radio', post?.keywords, post?.date_reported]
          .filter(Boolean)
          .join(' - ');
        const arr = (post.filters ?? '').split(',');

        const realValue = arr.find((item) => RadioFilterConvert[item]) || '';
        const category: string = RadioFilterConvert[realValue] || '';

        console.log('posts-category', category, title);
        // check  duplication
        const isDuplicate = this.isDuplicatePost(post, createdPosts);
        if (!isDuplicate) {
          try {
            await this.backoffice.intakes.receive(
              this.radioRequest(post, title),
            );
            createdItems = [...createdItems, post];
            createdPosts = [...createdPosts, post];
          } catch (error) {
            console.error('Error while creating item:', error.message);
          }
        }
      }
    }
    this.logger.log(`Created ${createdItems.length} items.`);
    return createdItems.length;
  }

  /** Where the radio import stopped last time, as the radio service wants it: the time the back office received its newest radio intake. */
  private async latestRadioStartInBackoffice(): Promise<string | undefined> {
    const latest = await this.backoffice.intakes.latestReceivedAt('radio');
    return latest ? this.unitedwaveClient.formatDate(latest) : undefined;
  }

  /** A radio post as an intake. The same post sent twice makes one intake, whatever the time it is sent again. */
  private radioRequest(post, title: string): IntakeRequest {
    const reported = post?.date_reported ? new Date(post.date_reported) : null;
    const reference = createHash('sha1')
      .update(
        [
          post?.clip_url,
          post?.clip_name,
          post?.source_text,
          post?.date_reported,
        ].join('|'),
      )
      .digest('hex');
    return {
      channel: 'radio',
      url: post?.clip_url || undefined,
      title,
      content: post?.source_text || undefined,
      receivedAt:
        reported && !Number.isNaN(reported.getTime()) ? reported : undefined,
      externalReference: `radio:${reference}`,
    };
  }

  private isDuplicatePost(post, createdPosts) {
    return createdPosts.some(
      (createdPost) =>
        createdPost.clip_url === post?.clip_url &&
        createdPost.clip_name === post?.clip_name &&
        createdPost.source_text === post?.source_text &&
        createdPost.date_reported === post?.date_reported,
    );
  }

  /**
   * A tip from the website form. The files go to the bucket and the intake is written to the back office's database
   * with their addresses; the answer is the intake that was made (or found again, for a retry).
   */
  async createItemFromWp(
    url?: string,
    content?: string,
    files?: any,
    email?: string,
  ) {
    const uploadList = Array.isArray(files) ? files : [];
    if (uploadList.length > MAX_UPLOAD_FILES) {
      throw new BadRequestException(
        `At most ${MAX_UPLOAD_FILES} files may be uploaded`,
      );
    }
    for (const file of uploadList) {
      const mime = normalizeUploadMime(file?.mimetype);
      const size = Buffer.isBuffer(file?.buffer)
        ? file.buffer.length
        : Number(file?.size) || 0;
      if (size > MAX_UPLOAD_BYTES) {
        throw new BadRequestException('Uploaded file exceeds the 50 MB limit');
      }
      if (
        mime === 'application/pdf' &&
        !(await headOf(file, 1024)).includes('%PDF-', 0, 'latin1')
      ) {
        throw new BadRequestException('File is not a valid PDF');
      }
    }
    const attachmentUrls: string[] = [];
    const attachmentHashes: string[] = [];
    for (const file of uploadList) {
      const mime = normalizeUploadMime(file?.mimetype);
      const name = String(file.originalname ?? 'file')
        .replace(/\s+/g, '')
        .replace(/[^\w.-]/g, '_')
        .slice(-100);
      const key = `${this.config.submissionsKeyPrefix}triage/${randomUUID()}-${name}`;
      const stored = STORED_AS_SENT.has(mime)
        ? mime
        : 'application/octet-stream';
      const options = { contentDisposition: 'attachment' };
      if (file.path) {
        // Written to the disk by the upload: read as a stream, so a file of 50 MB is never kept whole in memory
        attachmentHashes.push(
          await fileFingerprintOfStream(createReadStream(file.path)),
        );
        const stream = createReadStream(file.path);
        try {
          attachmentUrls.push(
            await this.s3.uploadFile(
              this.config.submissionsBucket,
              stream,
              stored,
              key,
              { ...options, contentLength: (await stat(file.path)).size },
            ),
          );
        } finally {
          // Also when the upload failed halfway: the file is not left open
          stream.destroy();
        }
      } else {
        attachmentUrls.push(
          await this.s3.uploadFile(
            this.config.submissionsBucket,
            file.buffer,
            stored,
            key,
            options,
          ),
        );
        attachmentHashes.push(fileFingerprint(file.buffer));
      }
    }
    try {
      const { intake, created } = await this.backoffice.intakes.receive({
        channel: 'website',
        url: url?.trim() || undefined,
        content: content?.trim() || undefined,
        email: email?.trim() || undefined,
        attachmentUrls: attachmentUrls.length ? attachmentUrls : undefined,
        attachmentHashes: attachmentHashes.length
          ? attachmentHashes
          : undefined,
      });
      this.logger.log(
        `${created ? 'Created' : 'Already had'} ${intake.intakeId} from the website`,
      );
      return { ...intake, created };
    } catch (error) {
      // What the sender got wrong is theirs to fix: answer 400 with the reason
      if (error instanceof IntakeValidationError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }
}
