import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';

export const INVITATION_PURPOSES = ['invite', 'reset'] as const;
export type InvitationPurpose = (typeof INVITATION_PURPOSES)[number];

/**
 * A link that lets a person set their own password: sent to a new user, or to one whose password an admin reset. Only a hash
 * of the secret in the link is kept, so the link cannot be rebuilt from the database. It works once, and until it expires.
 */
@Entity({ name: 'user_invitations' })
@Index(['userId', 'createdAt'])
export class UserInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  /** SHA-256 of the secret in the link, in hex */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  tokenHash: string;

  /** A new user's first link, or a reset of a password */
  @Column({ type: 'varchar', length: 10, default: 'invite' })
  purpose: InvitationPurpose;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  /** When the link was used; null while it can still be */
  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
