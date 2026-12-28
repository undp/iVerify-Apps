import { Provider, Type } from '@nestjs/common';
import { MessengerBotService } from './messenger-bot.service';
import { GraphMessengerClient, MessengerClient } from './messenger-client';
import { TiplineBotService } from './tipline-bot.service';
import { TiplineController } from './tipline.controller';
import { TiplineMedia } from './tipline-media';
import { TiplineStatusService } from './tipline-status.service';
import { GraphWhatsAppClient, WhatsAppClient } from './whatsapp-client';

/** The WhatsApp and Messenger tiplines: the webhooks, the bots, the files they keep and the status they report to the back office. */
export const tiplineProviders: Provider[] = [
  GraphWhatsAppClient,
  { provide: WhatsAppClient, useExisting: GraphWhatsAppClient },
  GraphMessengerClient,
  { provide: MessengerClient, useExisting: GraphMessengerClient },
  TiplineMedia,
  TiplineBotService,
  MessengerBotService,
  TiplineStatusService,
];

export const tiplineControllers: Type[] = [TiplineController];
