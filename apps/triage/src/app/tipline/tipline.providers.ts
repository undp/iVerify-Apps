import { Provider, Type } from '@nestjs/common';
import { TiplineBotService } from './tipline-bot.service';
import { TiplineController } from './tipline.controller';
import { TiplineMedia } from './tipline-media';
import { TiplineStatusService } from './tipline-status.service';
import { GraphWhatsAppClient, WhatsAppClient } from './whatsapp-client';

/** The WhatsApp tipline: the webhook, the bot, the files it keeps and the status it reports to the back office. */
export const tiplineProviders: Provider[] = [
  GraphWhatsAppClient,
  { provide: WhatsAppClient, useExisting: GraphWhatsAppClient },
  TiplineMedia,
  TiplineBotService,
  TiplineStatusService,
];

export const tiplineControllers: Type[] = [TiplineController];
