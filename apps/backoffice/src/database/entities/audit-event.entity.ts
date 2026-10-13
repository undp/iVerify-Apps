import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Who changed what, and when. Written in the same transaction as the change and never edited or
 * deleted (the database refuses both). Nothing here points at the users table, so a record survives
 * whatever happens to the user, and the actor's name and email are copied in as they were at the time.
 */
@Entity({ name: 'audit_events' })
@Index(['entityType', 'entityId', 'occurredAt'])
export class AuditEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'timestamptz', default: () => 'now()' })
  occurredAt: Date;

  /** Empty when the system itself made the change, for example creating the first Admin at start-up */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  actorId: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  actorName: string | null;

  @Column({ type: 'varchar', length: 320, nullable: true })
  actorEmail: string | null;

  /** What happened, as noun.verb: user.created, role.updated, story.published */
  @Index()
  @Column({ type: 'varchar', length: 100 })
  action: string;

  /** The kind of record that was changed: user, role, story, ... */
  @Column({ type: 'varchar', length: 50 })
  entityType: string;

  @Column({ type: 'varchar', length: 64 })
  entityId: string;

  /** Why, for actions that ask for a reason */
  @Column({ type: 'text', nullable: true })
  reason: string | null;

  /** What changed, for example { name: ['Old', 'New'] }. Never holds passwords, tokens or hashes. */
  @Column({ type: 'jsonb', nullable: true })
  changes: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;
}
