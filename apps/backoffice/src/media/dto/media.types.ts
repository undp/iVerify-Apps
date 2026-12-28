import { Field, InputType, Int, ObjectType } from '@nestjs/graphql';
import { IsInt, Max, Min } from 'class-validator';
import { StorySettingsView } from '../media.service';

@ObjectType('StorySettings')
export class StorySettingsType {
  @Field(() => Int, { description: 'Pictures are cropped to width : height' })
  aspectWidth: number;

  @Field(() => Int)
  aspectHeight: number;

  @Field({
    description:
      'Where the default thumbnail can be fetched (sign in is needed); it is used for a story without a picture',
  })
  thumbnailUrl: string;

  @Field({
    description:
      'Whether there is a place to keep pictures. When there is not, no picture can be set and stories are published without one',
  })
  storageConfigured: boolean;
}

@InputType()
export class SetAspectRatioInput {
  @Field(() => Int)
  @IsInt()
  @Min(1)
  @Max(1000)
  width: number;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  @Max(1000)
  height: number;
}

export const toStorySettingsType = (
  view: StorySettingsView,
): StorySettingsType => ({ ...view });
