import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TiplineChannelStatus } from '@iverify/backoffice-db';
import { BackofficeStores } from '../backoffice/backoffice-stores';
import { MessengerClient } from './messenger-client';
import { WhatsAppClient } from './whatsapp-client';

const NOT_SET_UP: TiplineChannelStatus = {
  configured: false,
  online: false,
  displayPhoneNumber: null,
  verifiedName: null,
  entryPoint: null,
  error: null,
};

/**
 * Asks Meta about the WhatsApp number and the Messenger Page when triage starts and every five minutes, and records
 * what it found in the back office's database, where the tipline settings show it. Only the triage service has the token, so the back
 * office cannot ask itself.
 */
@Injectable()
export class TiplineStatusService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TiplineStatusService.name);

  constructor(
    private readonly whatsapp: WhatsAppClient,
    private readonly messenger: MessengerClient,
    private readonly backoffice: BackofficeStores,
  ) {}

  onApplicationBootstrap(): void {
    // Not awaited: a slow answer from Meta must not hold up the start
    void this.record();
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async record(): Promise<void> {
    if (!this.backoffice.enabled) return;
    await this.recordOne('whatsapp', () => this.check());
    await this.recordOne('messenger', () => this.checkMessenger());
  }

  private async recordOne(
    channel: 'whatsapp' | 'messenger',
    check: () => Promise<TiplineChannelStatus>,
  ): Promise<void> {
    try {
      await this.backoffice.tipline.recordStatus(channel, await check());
    } catch (error) {
      this.logger.warn(
        `The ${channel} status could not be recorded: ${(error as Error).message}`,
      );
    }
  }

  /** What Meta says about the number with the token that is set. */
  async check(): Promise<TiplineChannelStatus> {
    if (!this.whatsapp.isConfigured()) return NOT_SET_UP;
    try {
      const account = await this.whatsapp.account();
      const digits = account.displayPhoneNumber.replace(/\D/g, '');
      return {
        configured: true,
        online: true,
        displayPhoneNumber: account.displayPhoneNumber || null,
        verifiedName: account.verifiedName || null,
        entryPoint: digits ? `https://wa.me/${digits}` : null,
        error: null,
      };
    } catch (error) {
      return {
        ...NOT_SET_UP,
        configured: true,
        error: (error as Error).message,
      };
    }
  }

  /**
   * What Meta says about the Page with the token that is set. A Page whose messages Meta does not send to the app is
   * reported as offline with the reason, since that is what a Page that was only half set up looks like (the webhook
   * address checks out, and nothing ever arrives).
   */
  async checkMessenger(): Promise<TiplineChannelStatus> {
    if (!this.messenger.isConfigured()) return NOT_SET_UP;
    try {
      const page = await this.messenger.page();
      const status: TiplineChannelStatus = {
        configured: true,
        online: true,
        displayPhoneNumber: null,
        verifiedName: page.name || null,
        entryPoint: page.entryPoint,
        error: null,
      };
      const fields = await this.messenger.subscribedFields();
      if (fields && !fields.includes('messages')) {
        return {
          ...status,
          online: false,
          error:
            "Meta is not sending this Page's messages to the app: subscribe the app to the Page with the messages field",
        };
      }
      return status;
    } catch (error) {
      return {
        ...NOT_SET_UP,
        configured: true,
        error: (error as Error).message,
      };
    }
  }
}
