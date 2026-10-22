import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * How people get in or are kept out: logins, blocks, password changes. Kept apart from the audit log
 * because there can be very many of them, they hold IP addresses, and they are deleted after the
 * retention period (SECURITY_LOG_RETENTION_DAYS). Rows are never edited.
 *
 * The text typed as an email is deliberately not stored: people sometimes type a password there.
 */
@Entity({ name: 'security_events' })
export class SecurityEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'timestamptz', default: () => 'now()' })
  occurredAt: Date;

  /** login.succeeded, login.failed, login.blocked, password.changed, ... */
  @Index()
  @Column({ type: 'varchar', length: 50 })
  type: string;

  /** The account concerned, when there is one */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  /** Extra facts, for example { retryAfterSeconds: 900 } */
  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;
}
