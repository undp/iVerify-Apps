import { Field, ObjectType, registerEnumType } from '@nestjs/graphql';
import { Publication } from '../../database/entities/publication.entity';

export enum PublicationActionEnum {
  PUBLISH = 'publish',
  UNPUBLISH = 'unpublish',
}
registerEnumType(PublicationActionEnum, {
  name: 'PublicationAction',
  description:
    'What was last asked for: sending the story to the site, or taking it off',
});

export enum PublicationStateEnum {
  QUEUED = 'queued',
  WORKING = 'working',
  DONE = 'done',
  FAILED = 'failed',
}
registerEnumType(PublicationStateEnum, {
  name: 'PublicationState',
  description:
    'QUEUED waits for the worker (or for its next try), WORKING is being sent, DONE is on the site, FAILED gave up',
});

@ObjectType('Publication')
export class PublicationType {
  @Field(() => PublicationActionEnum)
  action: PublicationActionEnum;

  @Field(() => PublicationStateEnum)
  state: PublicationStateEnum;

  @Field(() => String, {
    nullable: true,
    description: 'Where the story can be seen on the site',
  })
  url: string | null;

  @Field({ description: 'How many times it has been tried' })
  attempts: number;

  @Field(() => String, {
    nullable: true,
    description: 'Why the last try failed, or why it gave up',
  })
  lastError: string | null;

  @Field(() => Date, {
    nullable: true,
    description: 'When it will be tried again, while it is waiting for a retry',
  })
  nextAttemptAt: Date | null;

  @Field(() => String, { nullable: true })
  requestedByName: string | null;

  @Field()
  requestedAt: Date;

  @Field(() => Date, { nullable: true })
  finishedAt: Date | null;

  @Field(() => Date, {
    nullable: true,
    description: 'When the story was last sent to the site successfully',
  })
  publishedAt: Date | null;

  @Field(() => String, {
    nullable: true,
    description: 'Why the story was taken off, for an unpublish',
  })
  remark: string | null;
}

/** What the person publishing needs to know about the connection to the site. */
@ObjectType('PublishingStatus')
export class PublishingStatusType {
  @Field({
    description:
      'False when this deployment has no site to publish to; then nothing can be published',
  })
  configured: boolean;

  @Field({ description: 'The language names are published in' })
  language: string;
}

export const toPublicationType = (
  publication: Publication,
): PublicationType => ({
  action: publication.action as PublicationActionEnum,
  state: publication.state as PublicationStateEnum,
  url: publication.url,
  attempts: publication.attempts,
  lastError: publication.lastError,
  nextAttemptAt:
    publication.state === 'queued' ? publication.nextAttemptAt : null,
  requestedByName: publication.requestedByName,
  requestedAt: publication.requestedAt,
  finishedAt: publication.finishedAt,
  publishedAt: publication.publishedAt,
  remark: publication.remark,
});
