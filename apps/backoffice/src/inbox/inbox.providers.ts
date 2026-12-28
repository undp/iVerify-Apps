import { Provider } from '@nestjs/common';
import { InboxResolver } from './inbox.resolver';
import { InboxService } from './inbox.service';

export const inboxProviders: Provider[] = [InboxService, InboxResolver];
