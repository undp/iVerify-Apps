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

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
