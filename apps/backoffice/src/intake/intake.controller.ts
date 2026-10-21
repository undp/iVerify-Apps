import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Public, SkipRateLimit } from '../common/decorators';
import { INTAKE_LIMITS, IntakeService } from './intake.service';

/** What the triage service posts for each submission it forwards. */
export class IntakeRequestBody {
  @IsString()
  @MaxLength(INTAKE_LIMITS.channel)
  channel: string;

  @IsOptional()
  @IsString()
  @MaxLength(INTAKE_LIMITS.url)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(INTAKE_LIMITS.description)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(INTAKE_LIMITS.title)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(INTAKE_LIMITS.email)
  email?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachmentUrls?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(INTAKE_LIMITS.externalReference)
  externalReference?: string;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  receivedAt?: Date;
}

interface StatusResponse {
  status(code: number): unknown;
}

/**
 * The one route through which intakes arrive. Only the triage service calls it, from inside the same
 * private network, so it has no sign-in: the load balancer must never route `/intake-requests` to the
 * internet. Triage turns whatever a channel delivers (website form, radio, tipline) into this shape.
 */
@Controller('intake-requests')
export class IntakeController {
  constructor(private readonly intakes: IntakeService) {}

  @Public()
  // Every request comes from the triage service's address, so a limit per address would limit everybody
  @SkipRateLimit()
  @Post()
  @HttpCode(201)
  async receive(
    @Body() body: IntakeRequestBody,
    @Res({ passthrough: true }) response: StatusResponse,
  ) {
    const { intake, created } = await this.intakes.receive(body);
    // A retry of something already received answers 200 with the same intake
    if (!created) response.status(200);
    return {
      id: intake.id,
      intakeId: intake.intakeId,
      state: intake.state,
      created,
    };
  }

  /**
   * When the newest intake of a channel was received (`{ receivedAt: null }` when there is none). The same private
   * network rule applies as for the route above.
   */
  @Public()
  @SkipRateLimit()
  @Get('latest')
  async latest(@Query('channel') channel?: string) {
    if (!channel?.trim()) {
      throw new BadRequestException('A channel is required');
    }
    const receivedAt = await this.intakes.latestReceivedAt(channel);
    return { receivedAt: receivedAt ? receivedAt.toISOString() : null };
  }
}
