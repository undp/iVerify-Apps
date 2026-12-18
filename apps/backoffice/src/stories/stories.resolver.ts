import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { StoryStatus } from '@iverify/backoffice-db';
import { AuthUser } from '../common/auth-user';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators';
import { PageInput } from '../common/paging';
import { TranslationsService } from '../translations/translations.service';
import {
  AdmitIntakeInput,
  AssignableUserType,
  ChecklistTickInput,
  StoryCountsType,
  StoryFilterInput,
  StoryPageType,
  StoryStatusChangeType,
  StoryStatusEnum,
  StoryTagType,
  toStoryStatusChangeType,
  StoryType,
  toAssignableUserType,
  toStoryCountsType,
  toStorySummaryType,
  toStoryType,
  UpdateStoryInput,
} from './dto/stories.types';
import { StoriesService } from './stories.service';

@Resolver()
export class StoriesResolver {
  constructor(
    private readonly stories: StoriesService,
    private readonly translations: TranslationsService,
  ) {}

  /** Newest first. Pass archived: true for the Archived Stories page. */
  @RequirePermissions('story.view')
  @Query(() => StoryPageType, { name: 'stories' })
  async listStories(
    @Args('filter', { nullable: true }) filter?: StoryFilterInput,
    @Args('page', { nullable: true }) page?: PageInput,
    @CurrentUser() user?: AuthUser,
  ): Promise<StoryPageType> {
    const result = await this.stories.list(filter, page, user);
    return {
      items: result.items.map(toStorySummaryType),
      total: result.total,
    };
  }

  /** How many live stories have each status, for the counts above the Stories table. */
  @RequirePermissions('story.view')
  @Query(() => StoryCountsType)
  async storyCounts(
    @CurrentUser() user: AuthUser,
    @Args('from', { type: () => Date, nullable: true }) from?: Date,
    @Args('to', { type: () => Date, nullable: true }) to?: Date,
  ) {
    return toStoryCountsType(await this.stories.counts(user, { from, to }));
  }

  /** The tags in use, most used first, for the tag field to suggest. */
  @RequirePermissions('story.view')
  @Query(() => [StoryTagType])
  async storyTags(@CurrentUser() user: AuthUser) {
    return this.stories.tagCounts(user);
  }

  /** `id` is the database ID or the Story ID (STO-2026-0031). */
  @RequirePermissions('story.view')
  @Query(() => StoryType)
  async story(
    @Args('id', { type: () => ID }) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return toStoryType(await this.stories.get(id, user));
  }

  /**
   * Users a story can be assigned to, for the assign menu, each with their role as the language of the person asking
   * shows it (the role's own name where it has no translation).
   */
  @RequirePermissions('story.assign')
  @Query(() => [AssignableUserType])
  async assignableUsers(
    @CurrentUser() viewer: AuthUser,
    @Args('sensitive', {
      type: () => Boolean,
      nullable: true,
      description:
        'For a story flagged as Sensitive: only the people who may handle sensitive stories',
    })
    sensitive?: boolean,
  ) {
    const users = await this.stories.assignableUsers(sensitive ?? false);
    const roleIds = [...new Set(users.map((user) => user.role.id))];
    const roles = await this.translations.resolve(
      'role',
      roleIds,
      viewer.language ?? undefined,
    );
    return users.map((user) =>
      toAssignableUserType(user, roles.get(user.role.id)?.name || undefined),
    );
  }

  /** Admit for Fact-Checking: creates the story (Pending) from a new intake. */
  @RequirePermissions('intake.manage')
  @Mutation(() => StoryType)
  async admitIntake(
    @Args('input') input: AdmitIntakeInput,
    @CurrentCaller() by: Caller,
  ) {
    const { intakeId, ...admit } = input;
    return toStoryType(await this.stories.admit(intakeId, admit, by));
  }

  /** A Pending story becomes In Progress. */
  @RequirePermissions('story.assign')
  @Mutation(() => StoryType)
  async assignStory(
    @Args('id', { type: () => ID }) id: string,
    @Args('userId', { type: () => ID }) userId: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.assign(id, userId, by));
  }

  @RequirePermissions('story.edit')
  @Mutation(() => StoryType)
  async updateStory(
    @Args('input') input: UpdateStoryInput,
    @CurrentCaller() by: Caller,
  ) {
    const { id, ...changes } = input;
    return toStoryType(await this.stories.update(id, changes, by));
  }

  /** Moves the story from In Progress to Ready for Review. */
  @RequirePermissions('story.edit')
  @Mutation(() => StoryType)
  async submitStoryForReview(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.submitForReview(id, by));
  }

  /**
   * Takes a submitted report back to In Progress so it can be edited, until the editor starts the review (ticks a
   * criterion or sets the verdict). `StoryType.reviewStarted` says whether it can still be done.
   */
  @RequirePermissions('story.edit')
  @Mutation(() => StoryType)
  async withdrawStoryFromReview(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.withdrawFromReview(id, by));
  }

  /**
   * The editor passes the editorial review: Ready for Review becomes Final Approval. Every item of
   * the review checklist must be ticked.
   */
  @RequirePermissions('story.review')
  @Mutation(() => StoryType)
  async approveStoryReview(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.approveReview(id, by));
  }

  /**
   * Shifts a story left to an earlier status. A remark is always required. Who may do it depends on
   * the status it leaves: story.assign from In Progress, story.review from Ready for Review,
   * story.publish from Final Approval and from Unpublished.
   */
  @RequireAnyPermission('story.assign', 'story.review', 'story.publish')
  @Mutation(() => StoryType)
  async moveStoryBack(
    @Args('id', { type: () => ID }) id: string,
    @Args('toStatus', { type: () => StoryStatusEnum })
    toStatus: StoryStatusEnum,
    @Args('remark') remark: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(
      await this.stories.moveBack(id, toStatus as StoryStatus, remark, by),
    );
  }

  /** The whole life of a story, oldest first, with the remark of every move. */
  @RequirePermissions('story.view')
  @Query(() => [StoryStatusChangeType])
  async storyHistory(
    @Args('id', { type: () => ID }) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return (await this.stories.history(id, user)).map(toStoryStatusChangeType);
  }

  /** Flags the story as Sensitive, or takes the flag off. Needs permission to assign stories and to handle sensitive ones. */
  @RequirePermissions('story.assign', 'story.handle_sensitive')
  @Mutation(() => StoryType)
  async setStorySensitive(
    @Args('id', { type: () => ID }) id: string,
    @Args('sensitive', { type: () => Boolean }) sensitive: boolean,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.setSensitive(id, sensitive, by));
  }

  /** Sets the verdict while the story is in review; null clears it. */
  @RequirePermissions('story.set_verdict')
  @Mutation(() => StoryType)
  async setStoryVerdict(
    @Args('id', { type: () => ID }) id: string,
    @Args('verdictId', { type: () => ID, nullable: true })
    verdictId: string | null,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(
      await this.stories.setVerdict(id, verdictId ?? null, by),
    );
  }

  /** Ticks items of the review checklist; items not sent stay as they were. */
  @RequirePermissions('story.review')
  @Mutation(() => StoryType)
  async setStoryReviewChecks(
    @Args('id', { type: () => ID }) id: string,
    @Args('checks', { type: () => [ChecklistTickInput] })
    checks: ChecklistTickInput[],
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.setReviewChecks(id, checks, by));
  }

  /** Ticks items of the final quality check; items not sent stay as they were. */
  @RequirePermissions('story.publish')
  @Mutation(() => StoryType)
  async setStoryFinalChecks(
    @Args('id', { type: () => ID }) id: string,
    @Args('checks', { type: () => [ChecklistTickInput] })
    checks: ChecklistTickInput[],
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.setFinalChecks(id, checks, by));
  }

  /** To Archived Stories. Nothing is deleted. */
  @RequirePermissions('story.archive')
  @Mutation(() => StoryType)
  async archiveStory(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
    @Args('reason', { nullable: true, description: 'Why, if the person says' })
    reason?: string,
  ) {
    return toStoryType(await this.stories.archive(id, by, reason));
  }

  @RequirePermissions('story.archive')
  @Mutation(() => StoryType)
  async restoreStory(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.stories.restore(id, by));
  }
}
