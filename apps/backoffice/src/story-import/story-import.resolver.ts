import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import { StoryImportService } from './story-import.service';
import {
  ImportStoriesInput,
  StoryImportResultType,
  toResultType,
} from './story-import.types';

@Resolver()
export class StoryImportResolver {
  constructor(private readonly imports: StoryImportService) {}

  /**
   * Adds stories read from Meedan Check, up to 100 at a time. A story whose check ID is already here
   * is left alone, so the same stories can be sent again safely. Every story gets its own result.
   */
  @RequirePermissions('story.import')
  @Mutation(() => [StoryImportResultType])
  async importStories(
    @Args('input') input: ImportStoriesInput,
    @CurrentCaller() by: Caller,
  ) {
    const results = await this.imports.import(
      input.items,
      input.dryRun ?? false,
      by,
      input.importImages ?? false,
    );
    return results.map(toResultType);
  }
}
