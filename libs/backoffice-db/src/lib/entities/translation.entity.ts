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
import { Language } from './language.entity';

/**
 * One text of one record in one language, for example the name of a verdict in French. A language
 * without a row for a text uses the text of its base language, see TranslationsService.
 */
@Entity({ name: 'translations' })
@Unique(['languageId', 'entityType', 'entityId', 'field'])
@Index(['entityType', 'entityId'])
export class Translation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  languageId: string;

  @ManyToOne(() => Language, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'languageId' })
  language: Language;

  /** The kind of record the text belongs to: verdict, criterion, ... */
  @Column({ type: 'varchar', length: 50 })
  entityType: string;

  @Column({ type: 'varchar', length: 64 })
  entityId: string;

  /** Which text of the record: name, description, text, ... */
  @Column({ type: 'varchar', length: 50 })
  field: string;

  @Column({ type: 'text' })
  value: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
