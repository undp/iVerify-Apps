import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { FailureLimit } from '../config/configuration';
import { FailedAttempt } from '../database/entities/failed-attempt.entity';

const PURGE_EVERY_MS = 60 * 60 * 1000;

/** What a key is made of is hashed, so the table never holds an email or IP address. */
export const hashKeyPart = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

const EXPIRED = `(
    ("failed_attempts"."lockedUntil" IS NULL
      AND "failed_attempts"."windowStartedAt" <= now() - make_interval(secs => $2::double precision))
    OR ("failed_attempts"."lockedUntil" IS NOT NULL AND "failed_attempts"."lockedUntil" <= now())
  )`;

// Counts one more attempt in one statement, so parallel requests cannot slip past each other.
// The counter starts again at 1 when its window has run out, or when a block has ended; a block
// that is still in place is never cut short by the window running out.
const COUNT_ATTEMPT = `
  INSERT INTO "failed_attempts" ("key", "failures", "windowStartedAt", "lockedUntil", "updatedAt")
  VALUES ($1, 1, now(), NULL, now())
  ON CONFLICT ("key") DO UPDATE SET
    "failures" = CASE WHEN ${EXPIRED} THEN 1 ELSE "failed_attempts"."failures" + 1 END,
    "windowStartedAt" = CASE WHEN ${EXPIRED} THEN now() ELSE "failed_attempts"."windowStartedAt" END,
    "lockedUntil" = CASE WHEN ${EXPIRED} THEN NULL ELSE "failed_attempts"."lockedUntil" END,
    "updatedAt" = now()
  RETURNING "failures",
    GREATEST(0, CEIL(EXTRACT(EPOCH FROM ("failed_attempts"."lockedUntil" - now()))))::int AS "retryAfter"
`;

// Wrapped in a SELECT so TypeORM hands back the rows.
const LOCK = `
  WITH locked AS (
    UPDATE "failed_attempts"
    SET "lockedUntil" = now() + make_interval(secs => $2::double precision), "updatedAt" = now()
    WHERE "key" = $1
    RETURNING "lockedUntil"
  )
  SELECT GREATEST(0, CEIL(EXTRACT(EPOCH FROM ("lockedUntil" - now()))))::int AS "retryAfter" FROM locked
`;

export interface Consumption {
  /** Seconds the caller has to wait; 0 when the attempt may go ahead */
  wait: number;
  /** True when this very attempt is the one that put the block in place */
  blockStarted: boolean;
}

/**
 * Counters shared by every instance of the app, kept in PostgreSQL. An attempt is counted before the
 * password is checked and the counter is cleared when the attempt succeeds, so a burst of parallel
 * requests is counted exactly.
 */
@Injectable()
export class FailedAttemptsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(FailedAttemptsService.name);
  private purgeTimer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(FailedAttempt)
    private readonly attempts: Repository<FailedAttempt>,
  ) {}

  onApplicationBootstrap(): void {
    void this.purgeOld();
    this.purgeTimer = setInterval(() => void this.purgeOld(), PURGE_EVERY_MS);
    this.purgeTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.purgeTimer);
  }

  /**
   * Counts an attempt for the key. More attempts than the limit allows inside the window block the key.
   */
  async consume(key: string, limit: FailureLimit): Promise<Consumption> {
    const [row] = await this.attempts.query(COUNT_ATTEMPT, [
      key,
      limit.windowSeconds,
    ]);
    if (row.retryAfter > 0)
      return { wait: row.retryAfter, blockStarted: false };
    if (row.failures <= limit.maxFailures)
      return { wait: 0, blockStarted: false };

    const [locked] = await this.attempts.query(LOCK, [key, limit.lockSeconds]);
    return {
      wait: locked?.retryAfter ?? limit.lockSeconds,
      blockStarted: true,
    };
  }

  /** Forgets the counters for these keys, for example after a successful login. */
  async reset(keys: string[]): Promise<void> {
    await this.attempts.query(
      `DELETE FROM "failed_attempts" WHERE "key" = ANY($1)`,
      [keys],
    );
  }

  /** Forgets every counter whose key starts with the prefix. The prefix must not contain % or _. */
  async resetPrefix(prefix: string): Promise<void> {
    await this.attempts.query(
      `DELETE FROM "failed_attempts" WHERE "key" LIKE $1`,
      [`${prefix}%`],
    );
  }

  private async purgeOld(): Promise<void> {
    try {
      await this.attempts.query(
        `DELETE FROM "failed_attempts" WHERE "updatedAt" < now() - interval '1 day'`,
      );
    } catch (error) {
      this.logger.warn(`Could not clean up old attempt counters: ${error}`);
    }
  }
}
