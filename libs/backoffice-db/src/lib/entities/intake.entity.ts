import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Story } from './story.entity';

export const INTAKE_STATES = ['new', 'admitted', 'rejected'] as const;
export type IntakeState = (typeof INTAKE_STATES)[number];

/**
 * Something received from a channel (the website form, radio, a tipline) that a supervisor admits for
 * fact-checking or rejects. Admitting creates a story; the two are separate records.
 */
@Entity({ name: 'intakes' })
@Unique(['channel', 'externalReference'])
@Index(['state', 'receivedAt'])
export class Intake {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** The readable ID people use, such as INTAKE-2026-0412 */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 30 })
  intakeId: string;

  /** Where it came from: website, radio, whatsapp, messenger, ... */
  @Index()
  @Column({ type: 'varchar', length: 30 })
  channel: string;

  /** The sender's reference for it, used to recognise a retry; unique within a channel */
  @Column({ type: 'varchar', length: 200, nullable: true })
  externalReference: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  title: string | null;

  /** The text that came with the submission */
  @Column({ type: 'text', default: '' })
  description: string;

  /** The link that was submitted, as it was sent */
  @Column({ type: 'text', nullable: true })
  url: string | null;

  /** The link with tracking parameters and the like removed, so the same link sent twice matches */
  @Index()
  @Column({ type: 'text', nullable: true })
  normalisedUrl: string | null;

  /** Addresses of files the sender attached (already stored by the sender of the request) */
  @Column({ type: 'text', array: true, default: '{}' })
  attachmentUrls: string[];

  /**
   * The fingerprint of each attached file, in the order of `attachmentUrls`; an empty text where it is not known. Two
   * intakes with a fingerprint in common were sent the same file. The GIN index that finds them is made by the migration
   * (TypeORM is told to leave it alone) and is what makes the search quick.
   */
  @Index('IDX_INTAKES_ATTACHMENT_HASHES', { synchronize: false })
  @Column({ type: 'text', array: true, default: '{}' })
  attachmentHashes: string[];

  /** Sensitive: only shown to users with intake.view_contact */
  @Column({ type: 'varchar', length: 320, nullable: true })
  senderEmail: string | null;

  @Column({ type: 'timestamptz' })
  receivedAt: Date;

  @Column({ type: 'varchar', length: 20, default: 'new' })
  state: string;

  @Column({ type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  /** Who admitted or rejected it, copied so it survives the user being removed */
  @Column({ type: 'uuid', nullable: true })
  decidedById: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  decidedByName: string | null;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  /** When the sender was told that their submission was fact-checked and published; null until then */
  @Column({ type: 'timestamptz', nullable: true })
  publishedNotifiedAt: Date | null;

  /** The story this intake was admitted into (several similar intakes can share one) */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  storyId: string | null;

  @ManyToOne(() => Story, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'storyId' })
  story?: Story | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
