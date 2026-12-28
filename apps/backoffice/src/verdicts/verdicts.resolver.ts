import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import {
  CreateVerdictInput,
  toVerdictType,
  UpdateVerdictInput,
  VerdictType,
} from './dto/verdicts.types';
import { VerdictsService } from './verdicts.service';

@Resolver()
export class VerdictsResolver {
  constructor(private readonly verdicts: VerdictsService) {}

  /** In list order. Names and descriptions are in the language asked for (default English). */
  @Query(() => [VerdictType], { name: 'verdicts' })
  async listVerdicts(
    @Args('languageCode', { nullable: true }) languageCode?: string,
  ) {
    return (await this.verdicts.list(languageCode)).map(toVerdictType);
  }

  @RequirePermissions('config.manage')
  @Mutation(() => VerdictType)
  async createVerdict(
    @Args('input') input: CreateVerdictInput,
    @CurrentCaller() by: Caller,
  ) {
    return toVerdictType(await this.verdicts.create(input, by));
  }

  @RequirePermissions('config.manage')
  @Mutation(() => VerdictType)
  async updateVerdict(
    @Args('input') input: UpdateVerdictInput,
    @CurrentCaller() by: Caller,
  ) {
    const { id, ...changes } = input;
    return toVerdictType(await this.verdicts.update(id, changes, by));
  }

  /** `ids` must list every verdict once, in the order they should have. */
  @RequirePermissions('config.manage')
  @Mutation(() => [VerdictType])
  async reorderVerdicts(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @CurrentCaller() by: Caller,
  ) {
    return (await this.verdicts.reorder(ids, by)).map(toVerdictType);
  }

  @RequirePermissions('config.manage')
  @Mutation(() => Boolean)
  deleteVerdict(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return this.verdicts.remove(id, by);
  }
}
