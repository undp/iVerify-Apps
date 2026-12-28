import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** The lists a filter can be saved for. */
export const SAVED_FILTER_SCOPES = ['intake', 'story'] as const;
export type SavedFilterScope = (typeof SAVED_FILTER_SCOPES)[number];

/**
 * A set of filters of the Intake or the Stories list that an admin saved for everyone to use again (the "folders" under
 * those two entries of the navigation). Its name is a translation of entity type "saved_filter". The filters are kept as
 * the list screen writes them in its address (`status`, `channel`, `period` ...), and are checked when saved.
 */
@Entity({ name: 'saved_filters' })
export class SavedFilter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 10 })
  scope: SavedFilterScope;

  /** Hex colour such as #2e7d32 */
  @Column({ type: 'varchar', length: 7 })
  colour: string;

  /** The filters, by name: `{ "status": "PUBLISHED", "channel": "whatsapp" }` */
  @Column({ type: 'jsonb' })
  filters: Record<string, string>;

  /** Where it comes in its list under Intake or Stories, starting at 1 */
  @Column({ type: 'int' })
  position: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
