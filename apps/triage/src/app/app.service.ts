import { Injectable, Logger } from '@nestjs/common';
import { UnitedwaveClientService } from 'libs/unitedwave-client/src/lib/unitedwave-client.service';
import { MeedanCheckClientService } from '@iverify/meedan-check-client';
import { TriageConfig } from './config';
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
    private translate: TranslateService
    ){}

  async pullRadioMessages(): Promise<any> {
    if (this.config.enableRadioMessages != 'true') {
      this.logger.log('Radio messages feature disabled')
      return
    }
    let meedanResp;
    try {
      meedanResp = await this.checkClient.getLatestMeedanReport(this.config.checkRadioTag).toPromise()
      this.logger.log('Latest Meedan Radio Report', JSON.stringify(meedanResp))
    } catch(e){
      this.logger.error('Latest Meedan Radio Report failed', e.message)
      return;
    }

    let startTime = undefined
    if (meedanResp) {
      const lastMeedanReport = meedanResp?.data?.search?.medias?.edges
      if (lastMeedanReport.length > 0) {
        startTime = lastMeedanReport[0].node?.tasks?.edges?.find(task => task.node?.label === this.config.originalPostTimeField).node?.first_response_value
      }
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

  private isDuplicatePost(post, createdPosts) {
    return createdPosts.some((createdPost) =>
      createdPost.clip_url === post?.clip_url &&
      createdPost.clip_name === post?.clip_name &&
      createdPost.source_text === post?.source_text &&
      createdPost.date_reported === post?.date_reported
    );
  }

  async createItemFromWp(url?: string, content?: string, files?: any , email?: string){
    const lang = process.env && process.env.language ? process.env.language : 'en';
    let wp_key = this.translate.get('message_from_website', lang);
    if(!wp_key) wp_key = 'message_from_website';
    return await this.checkClient.createItemFromWp(url?.trim() || url, content, files, email, wp_key);
  }
}
