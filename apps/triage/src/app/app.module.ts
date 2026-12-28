import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TriageConfig } from './config';
import { CronService } from './cron.service';
import { UnitedwaveClientModule } from '@iverify/unitedwave-client';
import { AuthModule } from '@iverify/auth';
import { S3Module } from '@iverify/s3';
import { BackofficeStores } from './backoffice/backoffice-stores';
import {
  tiplineControllers,
  tiplineProviders,
} from './tipline/tipline.providers';
import { AuthService } from '@iverify/auth';
@Module({
  imports: [
    HttpModule,
    UnitedwaveClientModule,
    ScheduleModule.forRoot(),
    AuthModule,
    S3Module,
  ],
  controllers: [AppController, ...tiplineControllers],
  providers: [
    AppService,
    TriageConfig,
    CronService,
    AuthService,
    BackofficeStores,
    ...tiplineProviders,
  ],
})
export class AppModule {}
