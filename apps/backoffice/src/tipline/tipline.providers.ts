import { Provider, Type } from '@nestjs/common';
import { TiplineBotService } from './tipline-bot.service';
import { TiplineController } from './tipline.controller';
import { TiplineResolver } from './tipline.resolver';
import { TiplineService } from './tipline.service';
import { GraphWhatsAppClient, WhatsAppClient } from './whatsapp-client';

export const tiplineProviders: Provider[] = [
  GraphWhatsAppClient,
  { provide: WhatsAppClient, useExisting: GraphWhatsAppClient },
  TiplineService,
  TiplineBotService,
  TiplineResolver,
];

export const tiplineControllers: Type[] = [TiplineController];
