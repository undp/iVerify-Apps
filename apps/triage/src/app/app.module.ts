import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule'

import { MeedanCheckClientModule } from '@iverify/meedan-check-client';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TriageConfig } from './config';
import { CronService } from './cron.service';
import { UnitedwaveClientModule } from '@iverify/unitedwave-client';
import { TranslateService } from './TranslateService/TranslateService';
import { AuthModule } from '@iverify/auth';
import { S3Module } from '@iverify/s3';
import { BackofficeIntakeClient } from './backoffice/backoffice-intake.client';
import { AuthService } from '@iverify/auth';
@Module({
  imports: [
    HttpModule,
    MeedanCheckClientModule,
    UnitedwaveClientModule,
    ScheduleModule.forRoot(),
    AuthModule,
    S3Module
  ],
  controllers: [AppController],
  providers: [AppService, TriageConfig, CronService, TranslateService, AuthService, BackofficeIntakeClient],
})
export class AppModule {}
