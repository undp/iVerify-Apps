import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import {
  CreateTiplineMenuItemInput,
  TiplineMenuItemType,
  TiplineMessageType,
  TiplinePlatformType,
  TiplineSettingsType,
  toMenuItemType,
  toMessageType,
  toPlatformType,
  UpdateTiplineMenuItemInput,
  UpdateTiplineMessageInput,
} from './dto/tipline.types';
import { TiplineService } from './tipline.service';

/** The tipline settings in Configurations. All of it needs config.manage. */
@Resolver()
@RequirePermissions('config.manage')
export class TiplineResolver {
  constructor(private readonly tipline: TiplineService) {}

  @Query(() => TiplineSettingsType)
  async tiplineSettings(): Promise<TiplineSettingsType> {
    return { botPaused: await this.tipline.isPaused() };
  }

  /** Whether WhatsApp is set up and answers. It asks Meta, so it is a query of its own. */
  @Query(() => TiplinePlatformType)
  async tiplineWhatsapp(): Promise<TiplinePlatformType> {
    return toPlatformType(await this.tipline.whatsappPlatform());
  }

  @Mutation(() => TiplineSettingsType)
  async setTiplineBotPaused(
    @Args('paused') paused: boolean,
    @CurrentCaller() by: Caller,
  ): Promise<TiplineSettingsType> {
    const settings = await this.tipline.setPaused(paused, by);
    return { botPaused: settings.botPaused };
  }

  @Query(() => [TiplineMenuItemType], { name: 'tiplineMenu' })
  async listMenu(
    @Args('languageCode', { nullable: true }) languageCode?: string,
  ) {
    return (await this.tipline.listMenu(languageCode)).map(toMenuItemType);
  }

  @Mutation(() => TiplineMenuItemType)
  async createTiplineMenuItem(
    @Args('input') input: CreateTiplineMenuItemInput,
    @CurrentCaller() by: Caller,
  ) {
    return toMenuItemType(
      await this.tipline.createMenuItem(input.kind, input.translations, by),
    );
  }

  @Mutation(() => TiplineMenuItemType)
  async updateTiplineMenuItem(
    @Args('input') input: UpdateTiplineMenuItemInput,
    @CurrentCaller() by: Caller,
  ) {
    return toMenuItemType(
      await this.tipline.updateMenuItem(input.id, input.translations, by),
    );
  }

  @Mutation(() => Boolean)
  deleteTiplineMenuItem(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return this.tipline.removeMenuItem(id, by);
  }

  /** `ids` must list every menu option once, in the order they should have. */
  @Mutation(() => [TiplineMenuItemType])
  async reorderTiplineMenu(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @CurrentCaller() by: Caller,
  ) {
    return (await this.tipline.reorderMenu(ids, by)).map(toMenuItemType);
  }

  @Query(() => [TiplineMessageType], { name: 'tiplineMessages' })
  async listMessages(
    @Args('languageCode', { nullable: true }) languageCode?: string,
  ) {
    return (await this.tipline.listMessages(languageCode)).map(toMessageType);
  }

  @Mutation(() => TiplineMessageType)
  async updateTiplineMessage(
    @Args('input') input: UpdateTiplineMessageInput,
    @CurrentCaller() by: Caller,
  ) {
    return toMessageType(
      await this.tipline.updateMessage(input.id, input.translations, by),
    );
  }
}
