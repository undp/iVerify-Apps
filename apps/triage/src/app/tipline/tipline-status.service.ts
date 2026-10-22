import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TiplineChannelStatus } from '@iverify/backoffice-db';
import { BackofficeStores } from '../backoffice/backoffice-stores';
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
 * Asks Meta about the WhatsApp number when triage starts and every five minutes, and records what it found in the
 * back office's database, where the tipline settings show it. Only the triage service has the token, so the back
 * office cannot ask itself.
 */
@Injectable()
export class TiplineStatusService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TiplineStatusService.name);

  constructor(
    private readonly whatsapp: WhatsAppClient,
    private readonly backoffice: BackofficeStores,
  ) {}

  onApplicationBootstrap(): void {
    // Not awaited: a slow answer from Meta must not hold up the start
    void this.record();
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async record(): Promise<void> {
    if (!this.backoffice.enabled) return;
    try {
      await this.backoffice.tipline.recordStatus(
        'whatsapp',
        await this.check(),
      );
    } catch (error) {
      this.logger.warn(
        `The WhatsApp status could not be recorded: ${(error as Error).message}`,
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
}
