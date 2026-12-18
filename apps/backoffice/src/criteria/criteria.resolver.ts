import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import { CriteriaService } from './criteria.service';
import {
  CreateCriterionInput,
  CriterionKindEnum,
  CriterionType,
  toCriterionType,
  UpdateCriterionInput,
} from './dto/criteria.types';

@Resolver()
export class CriteriaResolver {
  constructor(private readonly criteria: CriteriaService) {}

  /** One checklist in list order. Items are in the language asked for (default English). */
  @Query(() => [CriterionType], { name: 'criteria' })
  async listCriteria(
    @Args('kind', { type: () => CriterionKindEnum }) kind: CriterionKindEnum,
    @Args('languageCode', { nullable: true }) languageCode?: string,
  ) {
    return (await this.criteria.list(kind, languageCode)).map(toCriterionType);
  }

  @RequirePermissions('config.manage')
  @Mutation(() => CriterionType)
  async createCriterion(
    @Args('input') input: CreateCriterionInput,
    @CurrentCaller() by: Caller,
  ) {
    return toCriterionType(
      await this.criteria.create(input.kind, input.translations, by, {
        required: input.required,
        flag: input.flag,
      }),
    );
  }

  @RequirePermissions('config.manage')
  @Mutation(() => CriterionType)
  async updateCriterion(
    @Args('input') input: UpdateCriterionInput,
    @CurrentCaller() by: Caller,
  ) {
    return toCriterionType(
      await this.criteria.update(input.id, input.translations, by, {
        required: input.required,
        flag: input.flag,
      }),
    );
  }

  /** `ids` must list every item of that checklist once, in the order they should have. */
  @RequirePermissions('config.manage')
  @Mutation(() => [CriterionType])
  async reorderCriteria(
    @Args('kind', { type: () => CriterionKindEnum }) kind: CriterionKindEnum,
    @Args('ids', { type: () => [ID] }) ids: string[],
    @CurrentCaller() by: Caller,
  ) {
    return (await this.criteria.reorder(kind, ids, by)).map(toCriterionType);
  }

  @RequirePermissions('config.manage')
  @Mutation(() => Boolean)
  deleteCriterion(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return this.criteria.remove(id, by);
  }
}
