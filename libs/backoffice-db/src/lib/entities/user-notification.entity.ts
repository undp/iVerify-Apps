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

/**
 * Something that happened that a person should know about, such as a story given to them or sent back. It keeps
 * what happened (`kind`) and the facts of it (`payload`), and the screen words it in the person's language.
 */
@Entity({ name: 'user_notifications' })
@Index(['userId', 'createdAt'])
export class UserNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  /** What happened, such as story_assigned */
  @Column({ type: 'varchar', length: 40 })
  kind: string;

  /** The facts: the story's number and title, who did it, the remark if there was one */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  payload: Record<string, string | null>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  /** When the person read it; null while it is new */
  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;
}
