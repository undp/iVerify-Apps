import { ApiClientModule } from '@iverify/api-client';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { SharedModule } from '../shared/shared.module';
import { ApiPublisherService } from './api-publisher.service';
import { ApiPublisherHelper } from './helper';

@Module({
  imports: [HttpModule, SharedModule, ApiClientModule],
  providers: [ApiPublisherService, ApiPublisherHelper],
  exports: [ApiPublisherService]
})
export class ApiPublisherModule {}
