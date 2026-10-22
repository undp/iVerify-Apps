import { createHash, randomUUID } from 'crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { UnitedwaveClientService } from '@iverify/unitedwave-client';
import { MeedanCheckClientService } from '@iverify/meedan-check-client';
import { S3Service } from '@iverify/s3';
import { TriageConfig } from './config';
import { IntakeRequest, IntakeValidationError } from '@iverify/backoffice-db';
import { BackofficeStores } from './backoffice/backoffice-stores';
import { TranslateService } from './TranslateService/TranslateService';

const RadioFilterConvert = {
  "Désinfo - Politique": "POLITIQUE",
  "Désinfo - Sécurité": "SÉCURITÉ",
  "Désinfo - Genre et Société":"GENRE ET SOCIÉTÉ",
  "Désinfo - Environment et Santé":"ENVIRONNEMENT ET SANTÉ",
  "Désinfo - Economie":"ECONOMIE"
}

@Injectable()
export class AppService {
  private readonly logger = new Logger('TriageAppService');


  constructor(
    private unitedwaveClient: UnitedwaveClientService,
    private checkClient: MeedanCheckClientService,
    private config: TriageConfig,
    private translate: TranslateService,
    private backoffice: BackofficeStores,
    private s3: S3Service
    ){}

  private get toBackoffice(): boolean {
    return this.config.intakeTarget === 'backoffice';
  }

  async pullRadioMessages(): Promise<any> {
    if (this.config.enableRadioMessages != 'true') {
      this.logger.log('Radio messages feature disabled')
      return
    }
    let startTime: string | undefined;
    try {
      startTime = this.toBackoffice
        ? await this.latestRadioStartInBackoffice()
        : await this.latestRadioStartInMeedan();
    } catch(e){
      this.logger.error('Finding where the last radio import stopped failed', e.message)
      return;
    }

  this.logger.log('Latest Meedan Radio Report Start time', startTime)
   const postsCount = await this.unitedwaveClient.getPostsCount(startTime).toPromise();
   this.logger.log('Latest unitedwaveClient count', postsCount)
   const postsPerPage = 50;
   const pageCount = Math.ceil(Number(postsCount) / postsPerPage);
   const pageIndex = pageCount - 1;
   let createdItems = [];
   let createdPosts = [];
   for (let page = pageIndex; page >= 0; page--) {
     const list = await this.unitedwaveClient
       .getPosts(page, startTime);
     for (let i = list.length - 1; i >= 0; i--) {
       const post = list[i];
       const title = ['radio', post?.keywords, post?.date_reported]
         .filter(Boolean)
         .join(' - ');
       const arr = post.filters.split(',');

       const realValue = arr.find((item) => RadioFilterConvert[item]) || '';
       const category:string = RadioFilterConvert[realValue] || '';

       console.log('posts-category', category, title);
       // check  duplication
       const isDuplicate = this.isDuplicatePost(post, createdPosts);
       if (!isDuplicate) {
        if (this.toBackoffice) {
          try {
            await this.backoffice.intakes.receive(this.radioRequest(post, title));
            createdItems = [...createdItems, post];
            createdPosts = [...createdPosts, post];
          } catch (error) {
            console.error('Error while creating item:', error.message);
          }
          continue;
        }
        try {
          const item = await this.checkClient.createItemFromRadio(
            post?.clip_url,
            title,
            post?.source_text,
            post?.date_reported
          ).toPromise();

          if (item && !item.error) {
            createdItems = [...createdItems, item];
            createdPosts = [...createdPosts, post];

            if (category) {
              const annotationList = item.data.createProjectMedia.project_media.tasks.edges;

              await this.checkClient.UpdateRadioCategory(category, annotationList).toPromise();
            }
          }
        } catch (error) {
          console.error('Error while creating item:', error);
        }
      }
     }
   }
    this.logger.log(`Created ${createdItems.length} items.`)
    return createdItems.length;
  }

  /** Where the radio import stopped last time, as the radio service wants it, from Meedan Check's latest radio item. */
  private async latestRadioStartInMeedan(): Promise<string | undefined> {
    const meedanResp = await this.checkClient.getLatestMeedanReport(this.config.checkRadioTag).toPromise()
    this.logger.log('Latest Meedan Radio Report', JSON.stringify(meedanResp))
    const lastMeedanReport = meedanResp?.data?.search?.medias?.edges
    if (lastMeedanReport?.length > 0) {
      return lastMeedanReport[0].node?.tasks?.edges?.find(task => task.node?.label === this.config.originalPostTimeField).node?.first_response_value
    }
    return undefined;
  }

  /** The same, from the time the back office received its newest radio intake. */
  private async latestRadioStartInBackoffice(): Promise<string | undefined> {
    const latest = await this.backoffice.intakes.latestReceivedAt('radio');
    return latest ? this.unitedwaveClient.formatDate(latest) : undefined;
  }

  /** A radio post as an intake. The same post sent twice makes one intake, whatever the time it is sent again. */
  private radioRequest(post, title: string): IntakeRequest {
    const reported = post?.date_reported ? new Date(post.date_reported) : null;
    const reference = createHash('sha1')
      .update([post?.clip_url, post?.clip_name, post?.source_text, post?.date_reported].join('|'))
      .digest('hex');
    return {
      channel: 'radio',
      url: post?.clip_url || undefined,
      title,
      content: post?.source_text || undefined,
      receivedAt: reported && !Number.isNaN(reported.getTime()) ? reported : undefined,
      externalReference: `radio:${reference}`,
    };
  }

  private isDuplicatePost(post, createdPosts) {
    return createdPosts.some((createdPost) =>
      createdPost.clip_url === post?.clip_url &&
      createdPost.clip_name === post?.clip_name &&
      createdPost.source_text === post?.source_text &&
      createdPost.date_reported === post?.date_reported
    );
  }

  /**
   * A tip from the website form. With the back office as target the files go to the bucket and the intake is written
   * to its database with their addresses; the answer is the intake that was made (or found again, for a retry).
   */
  private async sendTipToBackoffice(url?: string, content?: string, files?: any, email?: string) {
    const attachmentUrls: string[] = [];
    for (const file of files ?? []) {
      const name = String(file.originalname ?? 'file').replace(/\s+/g, '').replace(/[^\w.-]/g, '_');
      const key = `${this.config.submissionsKeyPrefix}triage/${randomUUID()}-${name}`;
      attachmentUrls.push(
        await this.s3.uploadFile(this.config.submissionsBucket, file.buffer, file.mimetype, key)
      );
    }
    try {
      const { intake, created } = await this.backoffice.intakes.receive({
        channel: 'website',
        url: url?.trim() || undefined,
        content: content?.trim() || undefined,
        email: email?.trim() || undefined,
        attachmentUrls: attachmentUrls.length ? attachmentUrls : undefined,
      });
      this.logger.log(`${created ? 'Created' : 'Already had'} ${intake.intakeId} from the website`);
      return { ...intake, created };
    } catch (error) {
      // What the sender got wrong is theirs to fix: answer 400 with the reason
      if (error instanceof IntakeValidationError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  async createItemFromWp(url?: string, content?: string, files?: any , email?: string){
    if (this.toBackoffice) {
      return await this.sendTipToBackoffice(url, content, files, email);
    }
    const lang = process.env && process.env.language ? process.env.language : 'en';
    let wp_key = this.translate.get('message_from_website', lang);
    if(!wp_key) wp_key = 'message_from_website';
    return await this.checkClient.createItemFromWp(url?.trim() || url, content, files, email, wp_key);
  }
}
