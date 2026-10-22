import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A counter of recent attempts for one rate limit key (see rate-limit/). The key is a hash, so the
 * table holds no email addresses or IP addresses.
 */
@Entity({ name: 'failed_attempts' })
export class FailedAttempt {
  @PrimaryColumn({ type: 'varchar', length: 255 })
  key: string;

  @Column({ type: 'int' })
  failures: number;

  /** When the current counting window started */
  @Column({ type: 'timestamptz' })
  windowStartedAt: Date;

  /** Attempts are refused until this time; empty when not blocked */
  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Index()
  @Column({ type: 'timestamptz' })
  updatedAt: Date;
}
