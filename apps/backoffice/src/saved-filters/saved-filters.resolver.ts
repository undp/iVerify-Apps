import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import {
  CreateSavedFilterInput,
  SavedFilterScopeEnum,
  SavedFilterType,
  toSavedFilterType,
  UpdateSavedFilterInput,
} from './dto/saved-filters.types';
import { SavedFiltersService } from './saved-filters.service';

@Resolver(() => SavedFilterType)
export class SavedFiltersResolver {
  constructor(private readonly savedFilters: SavedFiltersService) {}

  /**
   * The saved filters of the Intake or the Stories list (both when no scope is given), in list order, for anyone
   * signed in to use. Names are in the language asked for (default English).
   */
  @Query(() => [SavedFilterType], { name: 'savedFilters' })
  async listSavedFilters(
    @Args('scope', { type: () => SavedFilterScopeEnum, nullable: true })
    scope?: SavedFilterScopeEnum,
    @Args('languageCode', { nullable: true }) languageCode?: string,
  ) {
    return (await this.savedFilters.list(scope, languageCode)).map(
      toSavedFilterType,
    );
  }

  @RequirePermissions('config.manage')
  @Mutation(() => SavedFilterType)
  async createSavedFilter(
    @Args('input') input: CreateSavedFilterInput,
    @CurrentCaller() by: Caller,
  ) {
    const { filters, ...rest } = input;
    return toSavedFilterType(
      await this.savedFilters.create(
        {
          ...rest,
          filters: Object.fromEntries(
            filters.map(({ key, value }) => [key, value]),
          ),
        },
        by,
      ),
    );
  }

  @RequirePermissions('config.manage')
  @Mutation(() => SavedFilterType)
  async updateSavedFilter(
    @Args('input') input: UpdateSavedFilterInput,
    @CurrentCaller() by: Caller,
  ) {
    const { id, ...changes } = input;
    return toSavedFilterType(await this.savedFilters.update(id, changes, by));
  }

  @RequirePermissions('config.manage')
  @Mutation(() => Boolean)
  deleteSavedFilter(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return this.savedFilters.remove(id, by);
  }
}
