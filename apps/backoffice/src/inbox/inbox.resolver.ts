import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators';
import { NotificationsPageType, toNotificationsPage } from './dto/inbox.types';
import { InboxService } from './inbox.service';

/** A person's own notifications. Whoever is signed in can read and mark theirs, and nobody else's. */
@Resolver()
export class InboxResolver {
  constructor(private readonly inbox: InboxService) {}

  @Query(() => NotificationsPageType, { name: 'myNotifications' })
  async myNotifications(
    @CurrentUser() user: AuthUser,
    @Args('limit', { type: () => Int, nullable: true }) limit?: number,
  ) {
    return toNotificationsPage(
      await this.inbox.list(user.id, limit ?? undefined),
    );
  }

  @Mutation(() => Boolean)
  async markNotificationRead(
    @CurrentUser() user: AuthUser,
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
  ) {
    await this.inbox.markRead(user.id, id);
    return true;
  }

  @Mutation(() => Boolean)
  async markAllNotificationsRead(@CurrentUser() user: AuthUser) {
    await this.inbox.markAllRead(user.id);
    return true;
  }
}
