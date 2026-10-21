import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Criterion } from './criterion.entity';
import { Intake } from './intake.entity';
import { Story } from './story.entity';

/**
 * Whether a checklist item was ticked: an intake criterion when the intake was admitted, or a review
 * criterion in editorial review. The English text of the item is copied in, so the record still reads
 * correctly after an admin changes or removes the criterion.
 */
@Entity({ name: 'intake_checklist_results' })
@Unique(['intakeId', 'criterionId'])
export class IntakeChecklistResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  intakeId: string;

  @ManyToOne(() => Intake, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'intakeId' })
  intake?: Intake;

  @Column({ type: 'uuid', nullable: true })
  criterionId: string | null;

  @ManyToOne(() => Criterion, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'criterionId' })
  criterion?: Criterion | null;

  @Column({ type: 'varchar', length: 300 })
  text: string;

  /** Where the item came in its checklist when it was recorded, starting at 0 */
  @Column({ type: 'int', default: 0 })
  position: number;

  @Column({ type: 'boolean' })
  checked: boolean;
}

/** The same for the review criteria ticked on a story in editorial review, and the final quality check before publishing. */
@Entity({ name: 'story_review_checks' })
@Unique(['storyId', 'criterionId'])
export class StoryReviewCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  storyId: string;

  /** Which checklist it belongs to: the editorial review or the final quality check */
  @Column({ type: 'varchar', length: 20, default: 'review' })
  kind: 'review' | 'final';

  @ManyToOne(() => Story, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'storyId' })
  story?: Story;

  @Column({ type: 'uuid', nullable: true })
  criterionId: string | null;

  @ManyToOne(() => Criterion, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'criterionId' })
  criterion?: Criterion | null;

  @Column({ type: 'varchar', length: 300 })
  text: string;

  /** Where the item came in its checklist when it was recorded, starting at 0 */
  @Column({ type: 'int', default: 0 })
  position: number;

  @Column({ type: 'boolean' })
  checked: boolean;
}
