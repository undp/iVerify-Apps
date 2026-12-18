import type { EvidenceItem } from './evidence-item';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Category } from './category.entity';
import { User } from './user.entity';
import { Verdict } from './verdict.entity';

/** The fixed list of statuses; admins cannot change it. */
export const STORY_STATUSES = [
  'pending',
  'in_progress',
  'ready_for_review',
  'final_approval',
  'published',
  'unpublished',
] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];

/**
 * A claim being fact-checked. Created by admitting an intake; the intake (and any similar ones
 * grouped with it) stay as separate records pointing at the story.
 */
@Entity({ name: 'stories' })
@Index(['archivedAt', 'status'])
export class Story {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** The readable ID people use, such as STO-2026-0031 */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 30 })
  storyId: string;

  @Column({ type: 'varchar', length: 300 })
  title: string;

  /** The claim as submitted, editable when the intake is admitted */
  @Column({ type: 'text', default: '' })
  description: string;

  @Index()
  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  assigneeId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigneeId' })
  assignee?: User | null;

  /** Step 1: the tools and techniques used, in order, so an editor can repeat the checks */
  @Column({ type: 'text', default: '' })
  methodology: string;

  /** Step 1: what the fact-checker found, sources and notes */
  @Column({ type: 'text', default: '' })
  researchNotes: string;

  /** Step 2: describes the picture for people who cannot see it */
  @Column({ type: 'text', default: '' })
  imageAltText: string;

  /** Step 2, the report. These four match what the WordPress post expects today. */
  @Column({ type: 'text', default: '' })
  claim: string;

  @Column({ type: 'text', default: '' })
  subtitle: string;

  @Column({ type: 'text', default: '' })
  ratingJustification: string;

  /** The evidence as text, as published. Written from `evidenceItems` whenever those are saved. */
  @Column({ type: 'text', default: '' })
  evidenceAndReferences: string;

  /** The references one by one; null for a story whose evidence was written as text before they were kept so */
  @Column({ type: 'jsonb', nullable: true })
  evidenceItems: EvidenceItem[] | null;

  /** Free text tags */
  @Column({ type: 'text', array: true, default: '{}' })
  tags: string[];

  /** The risk flags (names of STORY_FLAGS) that optional intake questions ticked at admission gave the story */
  @Column({ type: 'text', array: true, default: '{}' })
  flags: string[];

  @Index()
  @Column({ type: 'uuid', nullable: true })
  verdictId: string | null;

  /** A verdict that stories use cannot be deleted */
  @ManyToOne(() => Verdict, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'verdictId' })
  verdict?: Verdict | null;

  /** The verdict the fact-checker proposes while writing the report; the editor's own is `verdictId` */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  proposedVerdictId: string | null;

  /** A verdict that stories propose cannot be deleted either */
  @ManyToOne(() => Verdict, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proposedVerdictId' })
  proposedVerdict?: Verdict | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  categoryId: string | null;

  /** A category that stories are filed under cannot be deleted */
  @ManyToOne(() => Category, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categoryId' })
  category?: Category | null;

  /**
   * The ID Meedan Check gave this item, for a story that was imported from a Meedan workspace. It lets
   * the story be matched with a post that Meedan-era publishing made. Stories made here have none.
   */
  @Index({ unique: true })
  @Column({ type: 'int', nullable: true })
  checkId: number | null;

  /** When the story's picture was set, or null while it has none (the picture is in StoryImage) */
  @Column({ type: 'timestamptz', nullable: true })
  imageUpdatedAt: Date | null;

  /** Bumped by every change, so two people editing at once can be told apart */
  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  /** Set while the story is in Archived Stories (the trash) */
  @Index()
  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  archivedByName: string | null;

  /** Why it was archived, if the person said */
  @Column({ type: 'text', nullable: true })
  archivedReason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
