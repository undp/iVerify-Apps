import { Provider, Type } from '@nestjs/common';
import { TiplineController } from './tipline.controller';
import { TiplineResolver } from './tipline.resolver';
import { TiplineService } from './tipline.service';

/** The tipline settings and the files people sent. The bots themselves run in the triage service. */
export const tiplineProviders: Provider[] = [TiplineService, TiplineResolver];

export const tiplineControllers: Type[] = [TiplineController];
