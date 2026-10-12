import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ApiClientService } from './api-client.service';
import { ApiClientConfig } from './config';

@Module({
  controllers: [],
  imports: [HttpModule],
  providers: [ApiClientService, ApiClientConfig],
  exports: [ApiClientService],
})
export class ApiClientModule {}
