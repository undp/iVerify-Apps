import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CRITERION_KINDS = ['intake', 'review', 'final'] as const;
export type CriterionKind = (typeof CRITERION_KINDS)[number];

/**
 * One item of a checklist: the intake checklist shown when an intake is admitted, the review
 * checklist of the editorial review step, or the final quality check before publishing. Its text is a translation of entity type "criterion".
 */
@Entity({ name: 'criteria' })
@Index(['kind', 'position'])
export class Criterion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  kind: CriterionKind;

  /** Where the item comes in its checklist, starting at 1 */
  @Column({ type: 'int' })
  position: number;

  /**
   * Whether the item has to be ticked. Only the items of the intake checklist can be optional: an optional one does not
   * stop an intake from being admitted, and adds its `flag` to the story when it is ticked.
   */
  @Column({ type: 'boolean', default: true })
  required: boolean;

  /** The story flag a ticked optional item adds (a name of STORY_FLAGS), or null. Intake items only. */
  @Column({ type: 'varchar', length: 30, nullable: true })
  flag: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
