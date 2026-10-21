import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { TriageConfig } from '../config';

/** What the back office takes for each submission it is sent (see POST /intake-requests there). */
export interface IntakeRequest {
  /** Lower case name of where it came from, such as `website` or `radio` */
  channel: string;
  url?: string;
  content?: string;
  title?: string;
  email?: string;
  attachmentUrls?: string[];
  /** Makes a retry answer with the intake that already exists instead of making a second one */
  externalReference?: string;
  receivedAt?: string;
}

export interface IntakeResult {
  id: string;
  intakeId: string;
  state: string;
  created: boolean;
}

/**
 * Sends what triage receives to the back office. The back office is reached at BACKOFFICE_URL inside the private
 * network: the route has no sign-in, so this address must never be one the internet can reach.
 */
@Injectable()
export class BackofficeIntakeClient {
  private readonly logger = new Logger('BackofficeIntakeClient');

  constructor(
    private readonly http: HttpService,
    private readonly config: TriageConfig,
  ) {}

  async submit(request: IntakeRequest): Promise<IntakeResult> {
    const response = await this.attempt(() =>
      firstValueFrom(
        this.http.post<IntakeResult>(
          this.address('/intake-requests'),
          request,
          {
            timeout: this.config.backofficeTimeoutMs,
          },
        ),
      ),
    );
    this.logger.log(
      `${response.data.created ? 'Created' : 'Already had'} ${response.data.intakeId} from ${request.channel}`,
    );
    return response.data;
  }

  /** When the newest intake of a channel was received, or null when it has none. */
  async latestReceivedAt(channel: string): Promise<Date | null> {
    const response = await this.attempt(() =>
      firstValueFrom(
        this.http.get<{ receivedAt: string | null }>(
          this.address('/intake-requests/latest'),
          {
            params: { channel },
            timeout: this.config.backofficeTimeoutMs,
          },
        ),
      ),
    );
    return response.data.receivedAt ? new Date(response.data.receivedAt) : null;
  }

  private address(path: string): string {
    const base = this.config.backofficeUrl?.replace(/\/+$/, '');
    if (!base) throw new Error('BACKOFFICE_URL is not set');
    return `${base}${path}`;
  }

  /** Tries up to three times, but only for a failure that may pass (no answer, or a server error), never for a refusal. */
  private async attempt<T>(call: () => Promise<T>): Promise<T> {
    let last: unknown;
    for (let tries = 1; tries <= 3; tries++) {
      try {
        return await call();
      } catch (error) {
        last = error;
        const status = (error as { response?: { status?: number } })?.response
          ?.status;
        if (status && status < 500) break;
        this.logger.warn(
          `The back office did not take it (try ${tries} of 3): ${(error as Error).message}`,
        );
      }
    }
    throw this.describe(last);
  }

  private describe(error: unknown): Error {
    const answer = (
      error as { response?: { status?: number; data?: { message?: unknown } } }
    )?.response;
    const message = answer?.data?.message;
    const text = Array.isArray(message) ? message.join('; ') : message;
    return Object.assign(
      new Error(
        text
          ? `The back office refused it: ${String(text)}`
          : `The back office could not be reached: ${(error as Error)?.message}`,
      ),
      { status: answer?.status && answer.status < 500 ? answer.status : 502 },
    );
  }
}
