import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import { TiplineSettings } from '@iverify/backoffice-db';
import {
  CreateTiplineMenuItemInput,
  MESSENGER_WEBHOOK_PATH,
  TiplineChannelEnum,
  TiplineMenuItemType,
  TiplineMessageType,
  TiplinePlatformType,
  TiplineSettingsType,
  toMenuItemType,
  toMessageType,
  toPlatformType,
  UpdateTiplineMenuItemInput,
  UpdateTiplineMessageInput,
  WHATSAPP_WEBHOOK_PATH,
} from './dto/tipline.types';
import { TiplineService } from './tipline.service';

/** The tipline settings in Configurations. All of it needs config.manage. */
@Resolver()
@RequirePermissions('config.manage')
export class TiplineResolver {
  constructor(private readonly tipline: TiplineService) {}

  @Query(() => TiplineSettingsType)
  async tiplineSettings(): Promise<TiplineSettingsType> {
    return toSettingsType(await this.tipline.getSettings());
  }

  /** Whether WhatsApp is set up and answers, as the triage service last checked. */
  @Query(() => TiplinePlatformType)
  async tiplineWhatsapp(): Promise<TiplinePlatformType> {
    return toPlatformType(
      await this.tipline.whatsappPlatform(),
      WHATSAPP_WEBHOOK_PATH,
    );
  }

  /** Whether the Messenger Page is set up and answers, as the triage service last checked. */
  @Query(() => TiplinePlatformType)
  async tiplineMessenger(): Promise<TiplinePlatformType> {
    return toPlatformType(
      await this.tipline.messengerPlatform(),
      MESSENGER_WEBHOOK_PATH,
    );
  }

  /** Switches a channel's bot on or off. */
  @Mutation(() => TiplineSettingsType)
  async setTiplineChannelEnabled(
    @Args('channel', { type: () => TiplineChannelEnum })
    channel: TiplineChannelEnum,
    @Args('enabled') enabled: boolean,
    @CurrentCaller() by: Caller,
  ): Promise<TiplineSettingsType> {
    return toSettingsType(
      await this.tipline.setChannelEnabled(channel, enabled, by),
    );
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

const toSettingsType = (settings: TiplineSettings): TiplineSettingsType => ({
  whatsappEnabled: settings.whatsappEnabled,
  messengerEnabled: settings.messengerEnabled,
});
