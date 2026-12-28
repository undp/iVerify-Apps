import { ParseUUIDPipe } from '@nestjs/common';
import {
  Args,
  ID,
  Int,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import { CategoriesService } from './categories.service';
import {
  CategoryType,
  CreateCategoryInput,
  toCategoryType,
  UpdateCategoryInput,
} from './dto/categories.types';

@Resolver(() => CategoryType)
export class CategoriesResolver {
  constructor(private readonly categories: CategoriesService) {}

  @ResolveField(() => Int, {
    description: 'How many stories are filed under it, archived ones too',
  })
  storyCount(@Parent() category: CategoryType): Promise<number> {
    return this.categories.countStories(category.id);
  }

  /** In list order. Names and descriptions are in the language asked for (default English). */
  @Query(() => [CategoryType], { name: 'categories' })
  async listCategories(
    @Args('languageCode', { nullable: true }) languageCode?: string,
  ) {
    return (await this.categories.list(languageCode)).map(toCategoryType);
  }

  @RequirePermissions('config.manage')
  @Mutation(() => CategoryType)
  async createCategory(
    @Args('input') input: CreateCategoryInput,
    @CurrentCaller() by: Caller,
  ) {
    return toCategoryType(await this.categories.create(input, by));
  }

  @RequirePermissions('config.manage')
  @Mutation(() => CategoryType)
  async updateCategory(
    @Args('input') input: UpdateCategoryInput,
    @CurrentCaller() by: Caller,
  ) {
    const { id, ...changes } = input;
    return toCategoryType(await this.categories.update(id, changes, by));
  }

  /** `ids` must list every category once, in the order they should have. */
  @RequirePermissions('config.manage')
  @Mutation(() => [CategoryType])
  async reorderCategories(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @CurrentCaller() by: Caller,
  ) {
    return (await this.categories.reorder(ids, by)).map(toCategoryType);
  }

  /** Refused while a story is filed under it. */
  @RequirePermissions('config.manage')
  @Mutation(() => Boolean)
  deleteCategory(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return this.categories.remove(id, by);
  }
}
