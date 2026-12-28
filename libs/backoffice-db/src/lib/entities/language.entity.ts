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

/**
 * A language the system can show texts in. English, French and Spanish are built in; admins add
 * others, each with a base language it inherits every text from until a text is edited.
 */
@Entity({ name: 'languages' })
// Only one language can be the default: a unique index over just the rows where isDefault is true
@Index('UQ_LANGUAGES_DEFAULT', ['isDefault'], {
  unique: true,
  where: '"isDefault"',
})
export class Language {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Always lower case, for example en, fr, pt-cv */
  @Column({ type: 'varchar', length: 35, unique: true })
  code: string;

  /** How the language is called, in its own words */
  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** The language texts fall back to. Only English, the end of every chain, has none. */
  @Column({ type: 'uuid', nullable: true })
  baseLanguageId: string | null;

  @ManyToOne(() => Language, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'baseLanguageId' })
  baseLanguage: Language | null;

  /** English, French and Spanish: delivered with the system, so they cannot be changed or removed */
  @Column({ type: 'boolean', default: false })
  isBuiltIn: boolean;

  /** The language new users and the website start in; exactly one language is the default */
  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
