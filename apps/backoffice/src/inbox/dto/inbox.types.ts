import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { UserNotification } from '@iverify/backoffice-db';
import { NotificationPage } from '../inbox.service';

@ObjectType('Notification')
export class NotificationType {
  @Field(() => ID)
  id: string;

  @Field({
    description:
      'What happened: story_assigned, story_ready_for_review, story_final_approval, story_returned, story_withdrawn, story_sensitive, story_published or story_unpublished',
  })
  kind: string;

  @Field(() => String, {
    nullable: true,
    description: 'The Story ID, such as STORY-2026-014',
  })
  storyNumber: string | null;

  @Field(() => String, { nullable: true })
  storyTitle: string | null;

  @Field(() => String, { nullable: true, description: 'Who did it' })
  byName: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'The remark that came with it',
  })
  remark: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'The status the story was moved to',
  })
  toStatus: string | null;

  @Field()
  createdAt: Date;

  @Field(() => Date, {
    nullable: true,
    description: 'When it was read; null while it is new',
  })
  readAt: Date | null;
}

@ObjectType('NotificationsPage')
export class NotificationsPageType {
  @Field(() => [NotificationType])
  items: NotificationType[];

  @Field(() => Int, {
    description: 'How many have not been read, among all of them',
  })
  unreadCount: number;
}

export const toNotificationType = (
  row: UserNotification,
): NotificationType => ({
  id: row.id,
  kind: row.kind,
  storyNumber: row.payload?.storyNumber ?? null,
  storyTitle: row.payload?.storyTitle ?? null,
  byName: row.payload?.byName ?? null,
  remark: row.payload?.remark ?? null,
  toStatus: row.payload?.toStatus ?? null,
  createdAt: row.createdAt,
  readAt: row.readAt,
});

export const toNotificationsPage = ({
  items,
  unreadCount,
}: NotificationPage): NotificationsPageType => ({
  items: items.map(toNotificationType),
  unreadCount,
});
