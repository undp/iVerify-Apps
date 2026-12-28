import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * One row for each day a digest was started. The date is the key, so when several instances of the
 * app wake up at the same time only one gets to send it, and a restart never sends a day's digest twice.
 */
@Entity({ name: 'digest_runs' })
export class DigestRun {
  /** The day, in the digest's time zone, as YYYY-MM-DD */
  @PrimaryColumn({ type: 'date' })
  runDate: string;

  @CreateDateColumn({ type: 'timestamptz' })
  startedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  /** How many addresses it went to */
  @Column({ type: 'int', nullable: true })
  subscribers: number | null;

  /** How many fact-checks it listed */
  @Column({ type: 'int', nullable: true })
  items: number | null;

  /** Why it did not finish, if it did not */
  @Column({ type: 'text', nullable: true })
  error: string | null;
}
