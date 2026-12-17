import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Story } from './story.entity';

export const PUBLICATION_ACTIONS = ['publish', 'unpublish'] as const;
export type PublicationAction = (typeof PUBLICATION_ACTIONS)[number];

export const PUBLICATION_STATES = [
  'queued',
  'working',
  'done',
  'failed',
] as const;
export type PublicationState = (typeof PUBLICATION_STATES)[number];

/**
 * A story's trip to the public site and back: what was last asked for (publish or take off), where
 * it stands, and the bridge's handle on the item it made. One row per story, reused each time the
 * story is published or unpublished; the audit log keeps the history.
 *
 * Nothing here is specific to a site: the bridge's own handle is kept as text it alone understands.
 */
@Entity({ name: 'publications' })
@Index(['state', 'nextAttemptAt'])
export class Publication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'uuid' })
  storyId: string;

  @OneToOne(() => Story, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'storyId' })
  story?: Story;

  /** What was last asked for */
  @Column({ type: 'varchar', length: 12 })
  action: string;

  @Column({ type: 'varchar', length: 10 })
  state: string;

  /** The bridge's handle on the item it made; only the bridge reads it */
  @Column({ type: 'text', nullable: true })
  reference: string | null;

  /** Where the item can be seen, as the bridge reported */
  @Column({ type: 'text', nullable: true })
  url: string | null;

  /** A fingerprint of the publishing fields last sent, to tell whether the story has changed since */
  @Column({ type: 'varchar', length: 64, nullable: true })
  contentHash: string | null;

  /** Why the story was taken off (for an unpublish) */
  @Column({ type: 'text', nullable: true })
  remark: string | null;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  /** When the worker may try next; in the future after a failure that can be retried */
  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;

  @Column({ type: 'uuid', nullable: true })
  requestedById: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  requestedByName: string | null;

  @Column({ type: 'varchar', length: 320, nullable: true })
  requestedByEmail: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  requestedIp: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  requestedAt: Date;

  /**
   * When the worker took the current attempt, or last showed it was going on (each file sent); one that shows nothing for
   * a while is taken for stuck and picked up again
   */
  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  /** When the story was last sent to the site successfully */
  @Column({ type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
