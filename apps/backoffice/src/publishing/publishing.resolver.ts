import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators';
import { StoryType, toStoryType } from '../stories/dto/stories.types';
import { StoriesService } from '../stories/stories.service';
import {
  PublicationType,
  PublishingStatusType,
  toPublicationType,
} from './dto/publishing.types';
import { PublicationsService } from './publications.service';

@Resolver()
export class PublishingResolver {
  constructor(private readonly publications: PublicationsService) {}

  /** Whether stories can be published from this deployment, for the Publish button. */
  @Query(() => PublishingStatusType)
  publishingStatus(): PublishingStatusType {
    return {
      configured: this.publications.isConfigured(),
      language: this.publications.language,
    };
  }

  /**
   * Queues sending the story to the site. A story in Final Approval is published; a Published story
   * that was edited is sent again to update what the site shows. The story's `publication` shows
   * how it is getting on, and the status becomes Published once the site has it.
   */
  @RequirePermissions('story.publish')
  @Mutation(() => StoryType)
  async publishStory(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.publications.requestPublish(id, by));
  }

  /** Queues taking a published story off the site; a remark is required. */
  @RequirePermissions('story.unpublish')
  @Mutation(() => StoryType)
  async unpublishStory(
    @Args('id', { type: () => ID }) id: string,
    @Args('remark') remark: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(
      await this.publications.requestUnpublish(id, remark, by),
    );
  }

  /** Tries again a publication that gave up, once whatever was wrong has been fixed. */
  @RequireAnyPermission('story.publish', 'story.unpublish')
  @Mutation(() => StoryType)
  async retryStoryPublication(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.publications.retry(id, by));
  }

  /**
   * Emails again the people who sent the claim in and have not been told that the story is published (those whose
   * email failed, or who were added since). Those already told are not emailed twice.
   */
  @RequirePermissions('story.publish')
  @Mutation(() => StoryType)
  async resendSubmitterEmails(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toStoryType(await this.publications.resendSubmitterEmails(id, by));
  }
}

/** Adds `publication` to a story, so the stories themselves know nothing about publishing. */
@Resolver(() => StoryType)
export class StoryPublicationResolver {
  constructor(private readonly publications: PublicationsService) {}

  @ResolveField('publication', () => PublicationType, {
    nullable: true,
    description:
      'How the story is getting on with the site; null if it was never sent',
  })
  async publication(@Parent() story: StoryType) {
    const publication = await this.publications.findForStory(story.id);
    return (
      publication && { ...toPublicationType(publication), storyId: story.id }
    );
  }
}

/** Whether a sent story has changed since, worked out only when someone asks for it. */
@Resolver(() => PublicationType)
export class PublicationFreshnessResolver {
  constructor(
    private readonly publications: PublicationsService,
    private readonly stories: StoriesService,
  ) {}

  @ResolveField('upToDate', () => Boolean, {
    nullable: true,
    description:
      'Whether what the site shows is the story as it reads now. Null while the story is not on the site',
  })
  async upToDate(@Parent() parent: PublicationType & { storyId: string }) {
    if (parent.state !== 'done' || parent.action !== 'publish') return null;
    const publication = await this.publications.findForStory(parent.storyId);
    if (!publication) return null;
    const { story } = await this.stories.get(parent.storyId);
    if (story.status !== 'published') return null;
    return this.publications.isUpToDate(story, publication);
  }
}
