import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import {
  SetAspectRatioInput,
  StorySettingsType,
  toStorySettingsType,
} from './dto/media.types';
import { MediaService } from './media.service';

@Resolver()
export class MediaResolver {
  constructor(private readonly media: MediaService) {}

  /** Anyone signed in can read them: the crop tool needs the aspect ratio. */
  @Query(() => StorySettingsType, { name: 'storySettings' })
  async storySettings() {
    return toStorySettingsType(await this.media.view());
  }

  @RequirePermissions('config.manage')
  @Mutation(() => StorySettingsType)
  async setStoryAspectRatio(
    @Args('input') input: SetAspectRatioInput,
    @CurrentCaller() by: Caller,
  ) {
    return toStorySettingsType(
      await this.media.setAspectRatio(input.width, input.height, by),
    );
  }
}
