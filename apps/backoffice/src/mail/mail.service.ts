import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { AppConfig } from '../config/configuration';

export interface Email {
  /** Visible to the recipient; leave out for a message that goes to many people in `bcc` */
  to?: string;
  /** Recipients who must not see each other */
  bcc?: string[];
  subject: string;
  html: string;
  text: string;
}

const TIMEOUT_MS = 30_000;

/**
 * Sends email through the SMTP server in the settings. With no server set up it says so and sends
 * nothing, so every caller can ask first (`isConfigured`) and carry on without email.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  isConfigured(): boolean {
    const { host, from } = this.config.get('mail', { infer: true });
    return !!host && !!from;
  }

  /** Throws when the mail could not be handed to the server; the caller decides whether that matters. */
  async send(email: Email): Promise<void> {
    if (!this.isConfigured()) {
      throw new Error('Email is not set up');
    }
    const { from } = this.config.get('mail', { infer: true });
    await this.open().sendMail({
      from,
      to: email.to,
      bcc: email.bcc,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
    this.logger.log(
      `Sent "${email.subject}" to ${email.to ? 1 : (email.bcc?.length ?? 0)} recipient(s)`,
    );
  }

  /** The connection to the server, made the first time it is needed. */
  protected open(): Transporter {
    if (!this.transporter) {
      const { host, port, secure, user, password } = this.config.get('mail', {
        infer: true,
      });
      this.transporter = createTransport({
        host: host as string,
        port,
        secure,
        auth: user && password ? { user, pass: password } : undefined,
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,
      });
    }
    return this.transporter;
  }
}
