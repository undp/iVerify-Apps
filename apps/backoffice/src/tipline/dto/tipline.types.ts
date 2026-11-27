import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { MenuItemKind } from '@iverify/backoffice-db';
import {
  MenuItemView,
  MessageView,
  TIPLINE_LIMITS,
  TiplinePlatform,
} from '../tipline.service';
import { MESSAGE_DEFAULTS } from '../tipline-defaults';

export enum TiplineMenuKindEnum {
  SUBMIT_CLAIM = 'submit_claim',
  REPLY = 'reply',
}
registerEnumType(TiplineMenuKindEnum, {
  name: 'TiplineMenuKind',
  description:
    'SUBMIT_CLAIM asks the person for their claim; REPLY answers with a fixed text',
});

export enum TiplineChannelEnum {
  WHATSAPP = 'whatsapp',
  MESSENGER = 'messenger',
}
registerEnumType(TiplineChannelEnum, {
  name: 'TiplineChannel',
  description: 'A tipline channel whose bot can be switched on and off',
});

/** Where Meta is told to send what people write to the number or the Page: the triage service, which runs the bots. */
export const WHATSAPP_WEBHOOK_PATH = '/triage/tipline/whatsapp/webhook';
export const MESSENGER_WEBHOOK_PATH = '/triage/tipline/messenger/webhook';

@ObjectType('TiplinePlatform')
export class TiplinePlatformType {
  @Field({
    description:
      'The triage service has the settings of the platform (token, number or Page, secrets)',
  })
  configured: boolean;

  @Field({
    description:
      'Meta answered for the number or the Page with the token that is set',
  })
  online: boolean;

  @Field(() => String, { nullable: true })
  displayPhoneNumber: string | null;

  @Field(() => String, { nullable: true })
  verifiedName: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'The address that opens a conversation with the tipline',
  })
  entryPoint: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'Why it is not online, when it is set up and not online',
  })
  error: string | null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the triage service last checked the number; null when it never has',
  })
  checkedAt: Date | null;

  @Field({
    description:
      'The path of the webhook, to put after the public address of the triage service in the Meta app',
  })
  webhookPath: string;
}

export const toPlatformType = (
  platform: TiplinePlatform,
  webhookPath: string,
): TiplinePlatformType => ({
  ...platform,
  webhookPath,
});

@ObjectType('TiplineSettings')
export class TiplineSettingsType {
  @Field({
    description:
      'While false the WhatsApp bot only says it is not taking claims, and takes none',
  })
  whatsappEnabled: boolean;

  @Field({
    description: 'The same for Messenger, which has no bot yet',
  })
  messengerEnabled: boolean;
}

@ObjectType('TiplineMenuTranslation')
export class TiplineMenuTranslationType {
  @Field()
  languageCode: string;

  @Field()
  label: string;

  @Field()
  labelInherited: boolean;

  @Field()
  reply: string;

  @Field()
  replyInherited: boolean;
}

@ObjectType('TiplineMenuItem')
export class TiplineMenuItemType {
  @Field(() => ID)
  id: string;

  @Field(() => Int, {
    description: 'Where it comes in the menu, starting at 1',
  })
  position: number;

  @Field(() => TiplineMenuKindEnum)
  kind: MenuItemKind;

  @Field({ description: 'The label in the language asked for' })
  label: string;

  @Field({ description: 'The text it answers with, for a REPLY option' })
  reply: string;

  @Field(() => [TiplineMenuTranslationType], {
    description: 'Every language, for the admin form',
  })
  translations: TiplineMenuTranslationType[];
}

export const toMenuItemType = ({
  item,
  label,
  reply,
  translations,
}: MenuItemView): TiplineMenuItemType => ({
  id: item.id,
  position: item.position,
  kind: item.kind as MenuItemKind,
  label,
  reply,
  translations: translations.map((language) => ({
    languageCode: language.languageCode,
    label: language.texts.label,
    labelInherited: language.inherited.label,
    reply: language.texts.reply,
    replyInherited: language.inherited.reply,
  })),
});

@ObjectType('TiplineMessageTranslation')
export class TiplineMessageTranslationType {
  @Field()
  languageCode: string;

  @Field()
  text: string;

  @Field()
  inherited: boolean;
}

@ObjectType('TiplineMessageDefault')
export class TiplineMessageDefaultType {
  @Field()
  languageCode: string;

  @Field()
  text: string;
}

@ObjectType('TiplineMessage')
export class TiplineMessageType {
  @Field(() => ID)
  id: string;

  @Field({
    description:
      'Which message it is: welcome, menu_prompt, menu_button, claim_prompt, acknowledgement or inactive',
  })
  key: string;

  @Field({ description: 'The text in the language asked for' })
  text: string;

  @Field(() => [TiplineMessageTranslationType])
  translations: TiplineMessageTranslationType[];

  @Field(() => [TiplineMessageDefaultType], {
    description:
      'The text the bot starts with, in each language it has one in (English, French, Spanish). Other languages use their base language’s.',
  })
  defaults: TiplineMessageDefaultType[];
}

export const toMessageType = ({
  message,
  text,
  translations,
}: MessageView): TiplineMessageType => ({
  id: message.id,
  key: message.key,
  text,
  translations: translations.map((language) => ({
    languageCode: language.languageCode,
    text: language.texts.text,
    inherited: language.inherited.text,
  })),
  defaults: Object.entries(MESSAGE_DEFAULTS[message.key] ?? {}).map(
    ([languageCode, text]) => ({ languageCode, text }),
  ),
});

@InputType()
export class TiplineMenuTextInput {
  @Field()
  @IsString()
  @MaxLength(35)
  languageCode: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Leave out to keep it; send null or empty to go back to the inherited text. The English label is required.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(TIPLINE_LIMITS.label)
  label?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(TIPLINE_LIMITS.reply)
  reply?: string | null;
}

@InputType()
export class CreateTiplineMenuItemInput {
  @Field(() => TiplineMenuKindEnum)
  @IsEnum(TiplineMenuKindEnum)
  kind: MenuItemKind;

  @Field(() => [TiplineMenuTextInput], { description: 'Must include English' })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TiplineMenuTextInput)
  translations: TiplineMenuTextInput[];
}

@InputType()
export class UpdateTiplineMenuItemInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field(() => [TiplineMenuTextInput], {
    description: 'Only the languages and fields that are sent are changed',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TiplineMenuTextInput)
  translations: TiplineMenuTextInput[];
}

@InputType()
export class TiplineMessageTextInput {
  @Field()
  @IsString()
  @MaxLength(35)
  languageCode: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Leave out to keep it; send null or empty to go back to the inherited text. The English text is required.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  text?: string | null;
}

@InputType()
export class UpdateTiplineMessageInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field(() => [TiplineMessageTextInput])
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TiplineMessageTextInput)
  translations: TiplineMessageTextInput[];
}
