import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { StoryIntakeType } from '../stories/dto/stories.types';
import { IntakeType } from './dto/intake.types';
import { AttachmentKindsService } from './attachment-kinds.service';

@Resolver(() => IntakeType)
export class IntakeAttachmentsResolver {
  constructor(private readonly kinds: AttachmentKindsService) {}

  @ResolveField(() => [String], {
    description:
      'What each attachment is, in the order of attachmentUrls: image, audio, video, document or file',
  })
  attachmentKinds(@Parent() intake: IntakeType): Promise<string[]> {
    return this.kinds.of(intake.attachmentUrls);
  }
}

/** The same for the intakes shown inside a story, so the story can say what the request came with. */
@Resolver(() => StoryIntakeType)
export class StoryIntakeAttachmentsResolver {
  constructor(private readonly kinds: AttachmentKindsService) {}

  @ResolveField(() => [String], {
    description:
      'What each attachment is, in the order of attachmentUrls: image, audio, video, document or file',
  })
  attachmentKinds(@Parent() intake: StoryIntakeType): Promise<string[]> {
    return this.kinds.of(intake.attachmentUrls);
  }
}
