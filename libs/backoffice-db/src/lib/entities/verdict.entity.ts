import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A verdict a story can be given (True, Misleading, ...). Its name and description are translations
 * of entity type "verdict".
 */
@Entity({ name: 'verdicts' })
export class Verdict {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** The icon image an admin uploaded (PNG, JPEG, WebP or SVG); not loaded unless asked for */
  @Column({ type: 'bytea', nullable: true, select: false })
  iconData: Buffer | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  iconMimeType: string | null;

  /** When the icon was last set; also tells browsers when to fetch it again */
  @Column({ type: 'timestamptz', nullable: true })
  iconUpdatedAt: Date | null;

  /** Hex colour such as #2e7d32 */
  @Column({ type: 'varchar', length: 7 })
  colour: string;

  /** Where the verdict comes in the list, starting at 1 */
  @Column({ type: 'int' })
  position: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
