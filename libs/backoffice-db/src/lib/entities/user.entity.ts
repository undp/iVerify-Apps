import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Role } from './role.entity';

@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Always stored in lower case */
  @Column({ type: 'varchar', length: 320, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Empty until the user sets a password (invitation flow) */
  @Column({ type: 'varchar', length: 255, nullable: true })
  passwordHash: string | null;

  /** True while the password is one an admin handed over; the user must replace it at their first sign-in */
  @Column({ type: 'boolean', default: false })
  mustChangePassword: boolean;

  /** When the password was last set, by the user or by an admin; null if it never was */
  @Column({ type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;

  /** The language the interface opens in for this user (a language code such as fr); null follows the default */
  @Column({ type: 'varchar', length: 10, nullable: true })
  language: string | null;

  /** The picture the person uploaded (PNG, JPEG or WebP); not loaded unless asked for */
  @Column({ type: 'bytea', nullable: true, select: false })
  avatarData: Buffer | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  avatarMimeType: string | null;

  /** When the picture was last set; also tells browsers when to fetch it again */
  @Column({ type: 'timestamptz', nullable: true })
  avatarUpdatedAt: Date | null;

  @Column({ type: 'uuid' })
  roleId: string;

  @ManyToOne(() => Role, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'roleId' })
  role: Role;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
