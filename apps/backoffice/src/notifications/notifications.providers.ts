import { Provider } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { DigestService } from './digest.service';
import { SubmitterNotifier } from './submitter-notifier';

/** The email the platform sends. The digest's source is bound with the bridge that implements it. */
export const notificationsProviders: Provider[] = [
  MailService,
  SubmitterNotifier,
  DigestService,
];
