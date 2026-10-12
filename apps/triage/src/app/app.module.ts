import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule'

import { MeedanCheckClientModule } from '@iverify/meedan-check-client';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TriageConfig } from './config';
import { CronService } from './cron.service';
import { UnitedwaveClientModule } from '@iverify/unitedwave-client';
import { ApiClientModule, ApiClientService } from '@iverify/api-client';
import { TranslateService } from './TranslateService/TranslateService';
import { AuthModule } from '@iverify/auth';
import { AuthService } from '@iverify/auth';
@Module({
  imports: [
    HttpModule,
    MeedanCheckClientModule,
    UnitedwaveClientModule,
    ApiClientModule,
    ScheduleModule.forRoot(),
    AuthModule
  ],
  controllers: [AppController],
  providers: [AppService, TriageConfig, CronService, TranslateService, AuthService],
})
export class AppModule {}
