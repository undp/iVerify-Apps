import { UnitedwaveClientConfig } from './config';
import { UnitedwaveClientService } from './unitedwave-client.service';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

@Module({
  imports: [HttpModule],
  controllers: [],
  providers: [UnitedwaveClientService, UnitedwaveClientConfig],
  exports: [UnitedwaveClientService],
})
export class UnitedwaveClientModule {}
