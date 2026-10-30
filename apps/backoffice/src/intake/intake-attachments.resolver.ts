import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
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
