import { Field, ObjectType, Query, Resolver } from '@nestjs/graphql';
import { Public, SkipRateLimit } from '../common/decorators';
import { HealthService } from './health.service';

@ObjectType('Health')
export class HealthType {
  @Field()
  status: string;

  @Field()
  database: string;

  @Field()
  checkedAt: Date;
}

@Resolver()
export class HealthResolver {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @SkipRateLimit()
  @Query(() => HealthType, { name: 'health' })
  getHealth() {
    return this.healthService.check();
  }
}
