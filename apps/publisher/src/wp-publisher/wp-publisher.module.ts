import { WpClientModule } from '@iverify/wp-client';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { SharedModule } from '../shared/shared.module';
import { WpPublisherHelper } from './wp-publisher-helper.service';
import { WpPublisherService } from './wp-publisher.service';
import { EmailModule } from '@iverify/email';

@Module({
  imports: [HttpModule, SharedModule, WpClientModule, EmailModule],
  providers: [WpPublisherService, WpPublisherHelper],
  exports: [WpPublisherService]
})
export class WpPublisherModule {}
