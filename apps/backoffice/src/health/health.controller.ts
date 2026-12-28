import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public, SkipRateLimit } from '../common/decorators';
import { HealthService } from './health.service';

/** Plain REST health check for load balancers and container probes. */
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @SkipRateLimit()
  @Get()
  async check() {
    const report = await this.health.check();
    if (report.status !== 'ok') throw new ServiceUnavailableException(report);
    return report;
  }
}
